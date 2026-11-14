"""Create one sequential continuation attempt; never build or read private inputs."""
from __future__ import annotations
import argparse,datetime,hashlib,json,re,subprocess
from pathlib import Path,PurePosixPath
import xml.etree.ElementTree as ET
from scripts.launch_recovery03 import prepare_local87_retry as prior
from scripts.launch_recovery03 import verification as v

ROOT=prior.r2.ROOT
APP=prior.r2.APP
BASE_POLICY='f7c76a7a77c427021c47fde37eace208469437d5571735918e4ddeb67eee5074'
NETWORK_BASELINE='2567bcc753a786a0e74c14a0275b55ac7eb69f8d0b8174e8aaf03a3ed8b0a438'
JOB_SHA='62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
R5_CONTRACT_SHA='2cea54e377fc4c9b2d8d9eb649f527332d2699f745f7898f9f5deff62102f962'
read=prior.read_plain
create=prior.create
digest=prior.digest
require=prior.require

def number(attempt):
    require(re.fullmatch(r'local87-r(?:[6-9]|[1-9][0-9]+)',attempt) is not None,'CONTINUATION_ATTEMPT_ID')
    return int(attempt[9:])

def validate_authorization(raw,now):
    auth=json.loads(raw)
    exact={'schemaVersion':1,'batchId':'local87-continuation','status':'OWNER_APPROVED',
           'task':'RELEASE-004-LAUNCH-RECOVERY-03','sourceSha':APP,'firstAttemptNumber':6,
           'attemptPolicy':'SEQUENTIAL_UNTIL_VERIFIED_AAB','stopOnSuccess':True,
           'baselinePolicySha256':BASE_POLICY,'policyChangeScope':'APPEND_ONLY_VERIFIED_PUBLIC_DEPENDENCIES',
           'maximumAttemptSeconds':1200,'maximumReceivedBytes':8*1024**3,'maximumRootBytes':10*1024**3,
           'minimumFreeBytes':8*1024**3+128*1024**2,'maximumOutputBytes':4*1024**2,
           'networkBaselineSha256':NETWORK_BASELINE,'playUpload':False,'deviceInstall':False,
           'productionChange':False,'priorAttemptsPreserved':True}
    require(all(auth.get(k)==value for k,value in exact.items()),'CONTINUATION_AUTHORIZATION_SCOPE')
    require(not ({'maximumAttempts','deadlineUtc'} & auth.keys()),'CONTINUATION_NO_REPLACEMENT_CAP')
    require(Path(auth['candidateRoot']).resolve()==ROOT.resolve(),'CONTINUATION_AUTHORIZATION_ROOT')
    require(isinstance(auth.get('userApproval'),str) and bool(auth['userApproval'].strip()),'CONTINUATION_USER_APPROVAL')
    start=datetime.datetime.fromisoformat(auth['startedUtc'].replace('Z','+00:00'))
    require(start.tzinfo is not None and start<=now,'CONTINUATION_START')
    require(type(auth['minimumReceivedChargeBytes']) is int and 1284078020<=auth['minimumReceivedChargeBytes']<8*1024**3-64*1024**2,'CONTINUATION_CARRYOVER')
    return auth

def safe(root,relative):
    p=PurePosixPath(relative)
    require(not p.is_absolute() and '..' not in p.parts and '\\' not in relative and ':' not in relative,'PUBLIC_RELATIVE_PATH')
    path=root.joinpath(*p.parts)
    for parent in path.parents:
        v._plain(parent,True)
        if parent==root:break
    return path

def inventory_row(root,path):
    raw=read(path)
    return {'relativePath':path.relative_to(root).as_posix(),'bytes':len(raw),'sha256':digest(raw)}

def append_only(previous,candidate):
    before=v._pins(previous);after=v._pins(candidate)
    require(before and all(after.get(k)==values for k,values in before.items()),'PUBLIC_POLICY_EXISTING_PIN_CHANGED')
    old=ET.fromstring(previous);new=ET.fromstring(candidate)
    old.remove(old.find('{'+v.NS+'}components'));new.remove(new.find('{'+v.NS+'}components'))
    def shape(e):return (e.tag,tuple(sorted(e.attrib.items())),(e.text or '').strip(),tuple(shape(c) for c in e))
    require(shape(old)==shape(new),'PUBLIC_POLICY_CONFIGURATION_CHANGED')
    return before,after

def package(root,relative,previous,expected_manifest=None):
    require(re.fullmatch(r'control/local87-public-r(?:[6-9]|[1-9][0-9]+)',relative) is not None,'PUBLIC_PACKAGE_PATH')
    folder=safe(root,relative);v._plain(folder,True)
    manifest_path=folder/'public-repository-manifest.json';raw=read(manifest_path);manifest=json.loads(raw)
    require(manifest.get('schema')==1 and manifest.get('status')=='OFFICIAL_PUBLIC_FILES_AUTHENTICATED','PUBLIC_PACKAGE_STATUS')
    candidate_path=folder/'verification-metadata.xml';candidate=read(candidate_path)
    require(manifest['policySha256']==digest(candidate),'PUBLIC_PACKAGE_POLICY')
    if expected_manifest is not None:
        require(digest(raw)==expected_manifest,'PREVIOUS_PUBLIC_PACKAGE_CHANGED')
        append_only(candidate,previous)
        candidate=previous
    else:
        require(manifest['basePolicySha256']==digest(previous) or candidate==previous,'PUBLIC_PACKAGE_POLICY')
    before,after=append_only(previous,candidate)
    proof_path=folder/'official-proof/artifact-observations.jsonl';proof=read(proof_path)
    require(digest(proof)==manifest['officialProofSha256'],'PUBLIC_PACKAGE_PROOF')
    observations={tuple(r['key']):r for r in map(json.loads,proof.splitlines())}
    rows=manifest['files'];require(0<len(rows)<=1500 and len({tuple(r['key']) for r in rows})==len(rows),'PUBLIC_PACKAGE_COUNT')
    inputs=[inventory_row(root,p) for p in (manifest_path,candidate_path,proof_path)];keys=set();gavs=set()
    for row in rows:
        key=tuple(row['key']);require(len(key)==4 and all(v._PART.fullmatch(p) and '..' not in p for p in key),'PUBLIC_PACKAGE_GAV')
        g,a,version,name=key
        require(version.lower() not in ('latest','release','latest.release','latest.integration') and not version.lower().endswith('-snapshot'),'PUBLIC_PACKAGE_FIXED_VERSION')
        relative_file='/'.join((g.replace('.','/'),a,version,name))
        require(row['relativePath']==relative_file,'PUBLIC_PACKAGE_MAVEN_PATH')
        data=read(safe(root,relative+'/public-maven/'+relative_file));sha=digest(data)
        require(len(data)==row['bytes'] and sha==row['sha256'] and sha in after.get(key,()),'PUBLIC_PACKAGE_FILE')
        observed=observations.get(key,{})
        urls={base+'/'+relative_file for base in v.REPOSITORIES}
        require(observed.get('bytes')==len(data) and observed.get('sha256')==sha and observed.get('officialUrl') in urls,'PUBLIC_PACKAGE_OFFICIAL_ORIGIN')
        checks=observed.get('publishedChecksums',{})
        require(checks and all(k in ('sha256','sha1') and hashlib.new(k,data).hexdigest()==val for k,val in checks.items()),'PUBLIC_PACKAGE_OFFICIAL_CHECKSUM')
        inputs.append({'relativePath':relative+'/public-maven/'+relative_file,'bytes':len(data),'sha256':sha});keys.add(key);gavs.add(key[:3])
    require(set(after)-set(before)<=keys,'PUBLIC_POLICY_UNPROVEN_ADDITION')
    return candidate,inputs,sorted(gavs),digest(raw)

def legacy_inputs(root,contract):
    inputs=[]
    for folder,field in [('local87-r2','publicRepositoryManifestSha256'),('local87-transform','transformManifestSha256'),('local87-lint','lintManifestSha256')]:
        manifest_path=root/'control'/folder/'public-repository-manifest.json';raw=read(manifest_path)
        require(digest(raw)==contract[field],'LEGACY_PUBLIC_MANIFEST_DRIFT')
        inputs.append(inventory_row(root,manifest_path))
        for row in json.loads(raw)['files']:
            path=safe(root,'control/'+folder+'/public-maven/'+row['relativePath']);actual=inventory_row(root,path)
            require(actual['bytes']==row['bytes'] and actual['sha256']==row['sha256'],'LEGACY_PUBLIC_INPUT_DRIFT');inputs.append(actual)
    return inputs

def repair_public_verification(raw):
    """Capture harmless native stderr while retaining every signature rejection."""
    old=b"""    $jarVerify = & (Join-Path $jdkBin 'jarsigner.exe') -verify $bundle 2>&1
    if ($LASTEXITCODE -ne 0 -or (($jarVerify | Out-String) -notmatch 'jar verified')) { throw 'Bundle JAR signature invalid.' }
    $certificate = & (Join-Path $jdkBin 'keytool.exe') -printcert -jarfile $bundle 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Bundle certificate unavailable.' }
"""
    new=b"""    # Windows PowerShell 5 treats native stderr as an error under Stop.
    # These public verification commands also print JAVA_TOOL_OPTIONS to stderr.
    $verificationErrorPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $jarVerify = & (Join-Path $jdkBin 'jarsigner.exe') -J-Duser.language=en -J-Duser.country=US -verify $bundle 2>&1
        $jarVerifyExit = $LASTEXITCODE
        if ($jarVerifyExit -ne 0 -or (($jarVerify | Out-String) -notmatch 'jar verified')) { throw 'Bundle JAR signature invalid.' }
        $certificate = & (Join-Path $jdkBin 'keytool.exe') -J-Duser.language=en -J-Duser.country=US -printcert -jarfile $bundle 2>&1
        $certificateExit = $LASTEXITCODE
        if ($certificateExit -ne 0) { throw 'Bundle certificate unavailable.' }
    } finally { $ErrorActionPreference = $verificationErrorPreference }
"""
    if b'\r\n' in raw:old=old.replace(b'\n',b'\r\n');new=new.replace(b'\n',b'\r\n')
    require(raw.count(old)==1,'CONTINUATION_PUBLIC_VERIFICATION_ANCHOR')
    return raw.replace(old,new)

def wrapper(original,attempt,public_init_names=('local87-public-repository.init.gradle',)):
    number(attempt);raw=prior.wrapper_retry(original,'local87-r5')
    raw=raw.replace(b'signed-local87-r5',('signed-'+attempt).encode()).replace(b'/control/local87-r5/',('/control/'+attempt+'/').encode())
    require(raw.count(prior.LINT_INIT.encode())==1,'CONTINUATION_LINT_ANCHOR')
    raw=raw.replace(prior.LINT_INIT.encode(),('C:/b/r03-w87-f8200aa/control/'+attempt+'/local87-lint-repository.init.gradle').encode())
    anchor=b"'-Dmyopic.local87.taskRoot=C:/b/r03-w87-f8200aa'"
    require(raw.count(anchor)==1,'CONTINUATION_EXTRA_INIT_ANCHOR')
    require(public_init_names and len(set(public_init_names))==len(public_init_names),'CONTINUATION_PUBLIC_INIT_NAMES')
    for name in public_init_names:
        require(re.fullmatch(r'local87-public-repository(?:-r[0-9]+)?\.init\.gradle',name) is not None,'CONTINUATION_PUBLIC_INIT_NAME')
    additions=b''.join(b"'-I','C:/b/r03-w87-f8200aa/control/"+attempt.encode()+b'/'+name.encode()+b"', " for name in public_init_names)
    raw=raw.replace(anchor,additions+anchor)
    return repair_public_verification(raw) if number(attempt)>=9 else raw

def validate_unlimited_receive(raw,auth_sha,now):
    auth=json.loads(raw)
    exact={'schemaVersion':1,'status':'OWNER_APPROVED','task':'RELEASE-004-LAUNCH-RECOVERY-03','sourceSha':APP,
           'continuationAuthorizationSha256':auth_sha,'receivePolicy':'UNLIMITED_OWNER_APPROVED','maximumReceivedBytes':None,
           'originalNetworkContinuity':'UNKNOWN_AFTER_WINDOWS_COUNTER_RESET','lastProvenCumulativeReceivedBytes':1698860581,
           'lastProvenReceiptSha256':'a0c4b15dc6eec15fa5ae740f6ffe57ea23a8dfd355e9c89b79e412a97f989e4c',
           'attemptPolicy':'SEQUENTIAL_UNTIL_VERIFIED_AAB','stopOnSuccess':True,'maximumAttemptSeconds':1200,
           'maximumRootBytes':10*1024**3,'minimumFreeBytes':8*1024**3+128*1024**2,'maximumOutputBytes':4*1024**2,
           'playUpload':False,'deviceInstall':False,'productionChange':False,'priorEvidencePreserved':True}
    require(all(k in auth and auth[k]==value for k,value in exact.items()) and Path(auth['candidateRoot']).resolve()==ROOT.resolve(),'UNLIMITED_RECEIVE_APPROVAL_REQUIRED')
    approved=datetime.datetime.fromisoformat(auth['approvedUtc'].replace('Z','+00:00'))
    require(approved.tzinfo is not None and approved<=now and isinstance(auth.get('userApproval'),str) and bool(auth['userApproval'].strip()),'UNLIMITED_RECEIVE_APPROVAL_REQUIRED')
    return auth

def validate_continuation_prior(marker,receipt,unlimited=False):
    require(marker.get('sourceSha')==APP and marker.get('maximumAttempts')==1,'PRIOR_MARKER')
    stopped=(receipt.get('sourceSha')==APP and receipt.get('wrapperAttempts')==1 and receipt.get('signedAabApprovalConsumed') is True
             and receipt.get('activeProcessesAfterStop')==0 and receipt.get('privateInputsUnchanged') is True)
    failed=receipt.get('status')=='WRAPPER_FAILED' and type(receipt.get('exitCode')) is int and receipt['exitCode']!=0
    timed_out=receipt.get('status')=='BLOCKED' and (receipt.get('failureCode')=='ACTIVITY_TIMEOUT' or receipt.get('jobFailureCode')=='PLAY_ISOLATED_CHILD_TIMEOUT')
    resource_ok=(receipt.get('sampledStoragePeakBytes',10*1024**3)<10*1024**3-640*1024**2
                 and (unlimited or receipt.get('totalReceivedChargeBytes',8*1024**3)<8*1024**3-64*1024**2)
                 and receipt.get('finalFreeBytes',0)>=8*1024**3+128*1024**2 and 'finalResourceCheck' not in receipt)
    require(stopped and (failed or timed_out) and resource_ok,'CONTINUATION_PRIOR_NOT_SAFELY_CLOSED')

def prior_packages(root,folder,marker,auth_sha):
    contract=json.loads(read(folder/'launch-contract.json'))
    require(contract['appSha']==APP and contract['authorizationSha256']==auth_sha and contract['wrapperSha256']==marker['wrapperSha256'],'CONTINUATION_PRIOR_CONTRACT')
    raw=read(folder/'public-inputs.json');require(digest(raw)==contract['publicInventorySha256'],'CONTINUATION_PRIOR_INVENTORY')
    found={};rows=json.loads(raw)
    for row in rows:
        match=re.fullmatch(r'(control/local87-public-r(?:[6-9]|[1-9][0-9]+))/public-repository-manifest\.json',row['relativePath'])
        if match:found[match[1]]=row['sha256']
    require(found,'CONTINUATION_PRIOR_PACKAGES_MISSING')
    return found,rows

def npm_supplement(root,relative,previous):
    require(re.fullmatch(r'control/local87-npm-r(?:[6-9]|[1-9][0-9]+)',relative) is not None,'NPM_SUPPLEMENT_PATH')
    from scripts.launch_recovery03.local87_npm_provenance import verify_ready
    proof=verify_ready(root,relative)
    candidate=read(safe(root,relative+'/verification-metadata.xml'))
    require(digest(candidate)==proof['policySha256'],'NPM_SUPPLEMENT_POLICY_HASH')
    append_only(previous,candidate)
    return candidate,proof['publicFiles']

def prepare(attempt,public_package,repo_root,npm_package=None):
    n=number(attempt);root=ROOT.resolve(strict=True);control=root/'control';repo=Path(repo_root).resolve(strict=True)
    for parent in reversed((root,*root.parents)):v._plain(parent,True)
    auth_raw=read(control/'local87-continuation-authorization.json');auth=validate_authorization(auth_raw,datetime.datetime.now(datetime.timezone.utc))
    unlimited_path=control/'local87-unlimited-receive-authorization.json';unlimited_sha=None
    if unlimited_path.exists():
        unlimited_raw=read(unlimited_path);validate_unlimited_receive(unlimited_raw,digest(auth_raw),datetime.datetime.now(datetime.timezone.utc));unlimited_sha=digest(unlimited_raw)
    target=control/attempt;wrapper_path=root/'source/scripts'/('buildAndroidPlayBundle-'+attempt+'.ps1')
    require(not target.exists() and not wrapper_path.exists(),'CONTINUATION_OUTPUT_EXISTS')
    require(not any((root/'source/android/app/build/outputs/bundle').glob('*/*.aab')),'SUCCESS_ARTIFACT_REVIEW_REQUIRED')
    previous=[];packages={};inherited_inputs=[]
    for i in range(1,n):
        folder=control if i==1 else control/('local87-r'+str(i))
        marker_raw=read(folder/'signed-build-attempt.json');receipt_raw=read(folder/'local87-launch-receipt.json')
        marker=json.loads(marker_raw);receipt=json.loads(receipt_raw)
        if i<6:prior.validate_prior(marker,receipt)
        else:validate_continuation_prior(marker,receipt,unlimited_sha is not None)
        if receipt.get('originalContinuityUnknown') is True:
            require(unlimited_sha is not None and marker.get('unlimitedReceiveAuthorizationSha256')==receipt.get('unlimitedReceiveAuthorizationSha256')==unlimited_sha,'UNLIMITED_RECEIVE_PRIOR_AUTHORIZATION')
        if i>1:require(marker['attemptId']==receipt['attemptId']=='local87-r'+str(i),'CONTINUATION_PRIOR_IDENTITY')
        if i>=6:
            require(marker['authorizationSha256']==receipt['authorizationSha256']==digest(auth_raw),'CONTINUATION_PRIOR_AUTHORIZATION')
            prior_package_pins,prior_inputs=prior_packages(root,folder,marker,digest(auth_raw));inherited_inputs+=prior_inputs
            for path,sha in prior_package_pins.items():
                require(path not in packages or packages[path]==sha,'CONTINUATION_PRIOR_PACKAGE_CHANGED')
                packages[path]=sha
        previous.append({'attemptId':'' if i==1 else 'local87-r'+str(i),'markerSha256':digest(marker_raw),'receiptSha256':digest(receipt_raw)})
    for folder in control.iterdir():
        match=re.fullmatch(r'local87-r([0-9]+)',folder.name)
        if match:require(int(match[1])<n,'CONTINUATION_OUT_OF_SEQUENCE')
    r5_raw=read(control/'local87-r5/launch-contract.json');require(digest(r5_raw)==R5_CONTRACT_SHA,'FROZEN_R5_CONTRACT')
    r5=json.loads(r5_raw);policy_path=root/'source/android/gradle/verification-metadata.xml';old=read(policy_path)
    candidate,inputs,gavs,package_sha=package(root,public_package,old,packages.get(public_package))
    packages[public_package]=package_sha
    if npm_package:
        candidate,npm_inputs=npm_supplement(root,npm_package,candidate);inputs+=npm_inputs
    for row in {r['relativePath']:r for r in inherited_inputs}.values():
        actual=inventory_row(root,safe(root,row['relativePath']))
        require(actual==row,'CONTINUATION_INHERITED_PUBLIC_INPUT_CHANGED');inputs.append(row)
    package_details=[]
    for path,sha in packages.items():
        _,prior_inputs,prior_gavs,_=package(root,path,candidate,sha)
        inputs+=prior_inputs;package_details.append((path,sha,prior_gavs))
    baseline=read(control/'local87-lint/verification-metadata-r5.xml');require(digest(baseline)==BASE_POLICY,'CONTINUATION_BASE_POLICY')
    append_only(baseline,candidate);inputs+=legacy_inputs(root,r5)
    original=subprocess.check_output(['git','-C',str(repo),'show',APP+':scripts/buildAndroidPlayBundle.ps1'])
    require(digest(original)==prior.ORIGINAL_SHA,'FROZEN_WRAPPER_DIGEST')
    require(digest(read(control/'playWindowsJob.cs'))==JOB_SHA,'WINDOWS_JOB_DRIFT')
    init_rows=[];init_bytes={}
    for name,field,folder in [('local87-release-repository.init.gradle','initSha256','local87-r5'),('local87-transform-repository.init.gradle','transformInitSha256','local87-r5'),('local87-lint-repository.init.gradle','lintInitSha256','local87-lint')]:
        raw=read(control/folder/name);require(digest(raw)==r5[field] and raw.count(BASE_POLICY.encode())==1,'FROZEN_R5_INIT')
        init_bytes[name]=raw.replace(BASE_POLICY.encode(),digest(candidate).encode())
    template=Path(__file__).with_name('local87-continuation-repository.init.gradle').read_text()
    claimed=set();public_names=[]
    for path,sha,gavs in reversed(package_details):
        selected=[gav for gav in gavs if tuple(gav) not in claimed];claimed.update(map(tuple,gavs))
        if not selected:continue
        name='local87-public-repository'+('' if len(packages)==1 else '-'+path.rsplit('-',1)[1])+'.init.gradle'
        init_bytes[name]=template.replace('__PUBLIC_PACKAGE__',path).replace('__PUBLIC_MANIFEST_SHA256__',sha).replace('__POLICY_SHA256__',digest(candidate)).replace('__EXACT_FILTER__','\n'.join("            includeVersion('%s', '%s', '%s')" % gav for gav in selected)).encode()
        public_names.append(name)
    wrapped=wrapper(original,attempt,public_names)
    reports=prior.public_reports(root);target.mkdir()
    for rel,raw in reports:create(target/'prior-public-reports'/rel,raw)
    create(target/'prior-evidence/verification-metadata.xml',old)
    for name,raw in init_bytes.items():
        create(target/name,raw);init_rows.append({'relativePath':(target/name).relative_to(root).as_posix(),'sha256':digest(raw)})
    create(wrapper_path,wrapped)
    unique={r['relativePath']:r for r in inputs};inventory=(json.dumps(list(unique.values()),indent=2)+'\n').encode();create(target/'public-inputs.json',inventory)
    contract={'schemaVersion':1,'appSha':APP,'candidateRoot':str(root),'attemptId':attempt,'attemptNumber':n,
              'batchId':auth['batchId'],'authorizationSha256':digest(auth_raw),'jobSha256':JOB_SHA,
              'wrapperSha256':digest(wrapped),'originalWrapperSha256':prior.ORIGINAL_SHA,'strictPolicySha256':digest(candidate),
              'publicInventorySha256':digest(inventory),'inits':init_rows,'previousAttempts':previous,'publicPackages':packages,
              'sourceManifestSha256':digest(read(control/'source-manifest.json'))}
    create(target/'launch-contract.json',(json.dumps(contract,indent=2)+'\n').encode())
    require(read(policy_path)==old,'CONTINUATION_POLICY_CHANGED_DURING_PREPARE')
    if candidate!=old:policy_path.write_bytes(candidate)
    require(read(policy_path)==candidate,'CONTINUATION_POLICY_APPLY_FAILED')
    result={'status':'CONTINUATION_ATTEMPT_PREPARED','attemptId':attempt,'policySha256':digest(candidate),'authorizationSha256':digest(auth_raw),'publicInputs':len(unique),'initCount':len(init_rows),'previousAttemptsPreserved':n-1,'GradleCalls':0,'privateInputsRead':0}
    create(target/'preparation.json',(json.dumps(result,indent=2)+'\n').encode());return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--attempt',required=True);parser.add_argument('--public-package',required=True);parser.add_argument('--npm-package')
    args=parser.parse_args();print(json.dumps(prepare(args.attempt,args.public_package,Path(__file__).resolve().parents[2],args.npm_package),indent=2))
