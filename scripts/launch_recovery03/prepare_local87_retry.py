"""Prepare one explicitly approved local retry; never launch builds or read keys."""
from __future__ import annotations
import argparse,datetime,hashlib,json,subprocess
from pathlib import Path
from scripts.androidQaAutonomous06.prepare import plain
from scripts.launch_recovery03 import prepare_local87_r2 as r2

ATTEMPTS=('local87-r3','local87-r4','local87-r5')
AUTH_SHA='a06811ef09520cb3ac8bf487769553f4c7a9af173aa2f6118a34d8842d9bd684'
ORIGINAL_SHA='ea7dc5fd6c8270721404eb21f1e75a3b4a08f614fd2b74b7499ef83849d5954f'
MANIFEST_SHA='0c4c6bd12f005b03b5d367f0546e9bf27e25dfbab868f1cdebc17858a6e58236'
TRANSFORM_INIT='C:/b/r03-w87-f8200aa/control/local87-transform/local87-transform-repository.init.gradle'
R5_TRANSFORM_INIT='C:/b/r03-w87-f8200aa/control/local87-r5/local87-transform-repository.init.gradle'
LINT_INIT='C:/b/r03-w87-f8200aa/control/local87-lint/local87-lint-repository.init.gradle'

def require(ok,code):
    if not ok:raise ValueError(code)

def digest(raw):return hashlib.sha256(raw).hexdigest()

def validate_authorization(raw,attempt,now):
    require(attempt in ATTEMPTS,'ATTEMPT_NOT_APPROVED')
    require(digest(raw)==AUTH_SHA,'AUTHORIZATION_DIGEST')
    auth=json.loads(raw)
    require(auth['status']=='OWNER_APPROVED' and auth['attemptIds']==list(ATTEMPTS)
            and auth['maximumAttempts']==3 and auth['sourceSha']==r2.APP,'AUTHORIZATION_SCOPE')
    start=datetime.datetime.fromisoformat(auth['startedUtc'].replace('Z','+00:00'))
    end=datetime.datetime.fromisoformat(auth['deadlineUtc'].replace('Z','+00:00'))
    require(start<=now<end and end-start==datetime.timedelta(hours=1),'BATCH_DEADLINE')
    return auth

def wrapper_retry(original,attempt):
    require(attempt in ATTEMPTS,'ATTEMPT_NOT_APPROVED')
    result=r2.wrapper_r2(original)
    pairs=((b'signed-local87-r2',('signed-'+attempt).encode()),
           (b'/control/local87-r2/local87-release-repository.init.gradle',('/control/'+attempt+'/local87-release-repository.init.gradle').encode()))
    for before,after in pairs:
        require(result.count(before)==1,'RETRY_WRAPPER_ANCHOR')
        result=result.replace(before,after)
    if attempt in ('local87-r4','local87-r5'):
        before=b"    $gradleArguments += @('-I','C:/b/r03-w87-f8200aa/control/"+attempt.encode()+b"/local87-release-repository.init.gradle'"
        after=b"    $gradleArguments += @('-I','"+TRANSFORM_INIT.encode()+b"','-I','C:/b/r03-w87-f8200aa/control/"+attempt.encode()+b"/local87-release-repository.init.gradle'"
        require(result.count(before)==1,'TRANSFORM_WRAPPER_ANCHOR')
        result=result.replace(before,after)
    if attempt=='local87-r5':
        require(result.count(TRANSFORM_INIT.encode())==1,'R5_TRANSFORM_WRAPPER_ANCHOR')
        result=result.replace(TRANSFORM_INIT.encode(),R5_TRANSFORM_INIT.encode())
        before=b"'-Dmyopic.local87.taskRoot=C:/b/r03-w87-f8200aa'"
        require(result.count(before)==1,'R5_LINT_WRAPPER_ANCHOR')
        result=result.replace(before,b"'-I','"+LINT_INIT.encode()+b"', "+before)
    return result

def validate_prior(marker,receipt):
    require(marker.get('sourceSha')==r2.APP and marker.get('maximumAttempts')==1,'PRIOR_MARKER')
    require(receipt.get('sourceSha')==r2.APP and receipt.get('wrapperAttempts')==1
            and receipt.get('status')=='WRAPPER_FAILED' and receipt.get('exitCode')==1
            and receipt.get('signedAabApprovalConsumed') is True
            and receipt.get('activeProcessesAfterStop')==0 and receipt.get('privateInputsUnchanged') is True,
            'PRIOR_ATTEMPT_NOT_SAFELY_CLOSED')

def read_plain(path):
    plain(path);return path.read_bytes()

def create(path,raw):
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('xb') as f:f.write(raw)
    plain(path)

def rebind_policy(raw,new_sha):
    require(len(new_sha)==64 and all(c in '0123456789abcdef' for c in new_sha),'R5_POLICY_PIN')
    require(new_sha!=r2.AFTER and raw.count(r2.AFTER.encode())==1,'R5_POLICY_BINDING')
    return raw.replace(r2.AFTER.encode(),new_sha.encode())

def apply_r5_policy(policy_path,archive_path,previous,candidate,expected_sha):
    require(digest(previous)==r2.AFTER and read_plain(policy_path)==previous,'R5_PREVIOUS_POLICY_DRIFT')
    require(digest(candidate)==expected_sha and expected_sha!=r2.AFTER,'R5_CANDIDATE_POLICY_DRIFT')
    create(archive_path,previous)
    require(read_plain(policy_path)==previous,'R5_PREVIOUS_POLICY_DRIFT')
    policy_path.write_bytes(candidate)
    require(read_plain(policy_path)==candidate,'R5_APPLIED_POLICY_DRIFT')

def public_reports(root):
    reports=root/'source/android/build/reports';result=[];total=0
    if not reports.exists():return result
    pending=[reports]
    while pending:
        folder=pending.pop();plain(folder,True)
        for p in sorted(folder.iterdir()):
            if p.is_dir():plain(p,True);pending.append(p)
            else:
                raw=read_plain(p);total+=len(raw)
                require(len(result)<128 and total<=32*1024**2,'PUBLIC_REPORT_ARCHIVE_LIMIT')
                result.append((p.relative_to(root),raw))
    return result

def prepare(attempt,repo_root,now=None):
    root=r2.ROOT.resolve(strict=True);repo=Path(repo_root).resolve(strict=True)
    control=root/'control';plain(root,True);plain(control,True)
    authorization=read_plain(control/'local87-r3-r5-authorization.json')
    auth=validate_authorization(authorization,attempt,now or datetime.datetime.now(datetime.timezone.utc))
    require(Path(auth['candidateRoot']).resolve()==root,'AUTHORIZATION_ROOT')
    target=control/attempt;wrapper_path=root/'source/scripts'/('buildAndroidPlayBundle-'+attempt+'.ps1')
    require(not target.exists() and not wrapper_path.exists(),'ATTEMPT_OUTPUT_EXISTS')
    previous='local87-r'+str(int(attempt[-1])-1)
    previous_control=control/previous;plain(previous_control,True)
    marker_raw=read_plain(previous_control/'signed-build-attempt.json')
    receipt_raw=read_plain(previous_control/'local87-launch-receipt.json')
    validate_prior(json.loads(marker_raw),json.loads(receipt_raw))
    bundle_folder=root/'source/android/app/build/outputs/bundle'
    require(not any(bundle_folder.glob('*/*.aab')),'EXISTING_AAB_REQUIRES_REVIEW')
    policy=read_plain(root/'source/android/gradle/verification-metadata.xml')
    require(digest(policy)==r2.AFTER,'APPLIED_POLICY_DRIFT')
    old_contract=json.loads(read_plain(control/'local87-r2/launch-contract.json'))
    job=read_plain(control/'playWindowsJob.cs')
    require(digest(job)==old_contract['jobSha256'],'WINDOWS_JOB_DRIFT')
    source_manifest=read_plain(control/'source-manifest.json')
    original=subprocess.check_output(['git','-C',str(repo),'show',r2.APP+':scripts/buildAndroidPlayBundle.ps1'])
    require(digest(original)==ORIGINAL_SHA,'FROZEN_WRAPPER_DIGEST')
    wrapper=wrapper_retry(original,attempt)
    manifest=read_plain(control/'local87-r2/public-repository-manifest.json')
    require(digest(manifest)==MANIFEST_SHA,'EXISTING_PUBLIC_REPOSITORY_MANIFEST')
    template=Path(__file__).with_name('local87-release-repository.init.gradle').read_text()
    require(template.count('__MANIFEST_SHA256__')==1 and 'project.repositories.maven {' in template,'FIXED_INIT_TEMPLATE')
    rendered=template.replace('__MANIFEST_SHA256__',MANIFEST_SHA).encode()
    transform=None
    if attempt in ('local87-r4','local87-r5'):
        from scripts.launch_recovery03.local87_transform_repository import verify_ready
        transform=verify_ready(root)
    lint=None;candidate_policy=None;transform_copy=None;policy_sha=r2.AFTER
    if attempt=='local87-r5':
        from scripts.launch_recovery03.local87_lint_repository import verify_ready as verify_lint_ready
        lint=verify_lint_ready(root);policy_sha=lint['policySha256']
        candidate_policy=read_plain(control/'local87-lint/verification-metadata-r5.xml')
        require(digest(candidate_policy)==policy_sha,'R5_CANDIDATE_POLICY_DRIFT')
        rendered=rebind_policy(rendered,policy_sha)
        original_transform=read_plain(control/'local87-transform/local87-transform-repository.init.gradle')
        require(digest(original_transform)==transform['initSha256'],'R5_TRANSFORM_INIT_DRIFT')
        transform_copy=rebind_policy(original_transform,policy_sha)
        transform={**transform,'initSha256':digest(transform_copy)}
    reports=public_reports(root)
    target.mkdir();archive=target/'prior-public-reports';archive.mkdir()
    preserved=[]
    for relative,raw in reports:
        create(archive/relative,raw);preserved.append({'path':relative.as_posix(),'bytes':len(raw),'sha256':digest(raw)})
    create(target/'previous-marker.json',marker_raw);create(target/'previous-receipt.json',receipt_raw)
    create(wrapper_path,wrapper);create(target/'local87-release-repository.init.gradle',rendered)
    if transform_copy is not None:
        create(target/'local87-transform-repository.init.gradle',transform_copy)
    contract={**old_contract,'attemptId':attempt,'wrapperSha256':digest(wrapper),'wrapperMetadataOnlyChange':False,
              'originalWrapperSha256':ORIGINAL_SHA,'authorizationSha256':digest(authorization),
              'strictPolicySha256':policy_sha,'initSha256':digest(rendered),'publicRepositoryManifestSha256':MANIFEST_SHA,
              'sourceManifestSha256':digest(source_manifest),'priorReceiptSha256':digest(receipt_raw),
              'priorMarkerSha256':digest(marker_raw),'batchId':auth['batchId'],'batchDeadlineUtc':auth['deadlineUtc']}
    if transform is not None:
        contract.update(transformInitSha256=transform['initSha256'],
                        transformManifestSha256=transform['manifestSha256'])
    if lint is not None:
        contract.update(lintInitSha256=lint['initSha256'],lintManifestSha256=lint['manifestSha256'])
    create(target/'launch-contract.json',(json.dumps(contract,indent=2)+'\n').encode())
    result={'status':'APPROVED_ATTEMPT_PREPARED','attemptId':attempt,'authorizationSha256':digest(authorization),
            'sourceSha':r2.APP,'wrapperSha256':digest(wrapper),'initSha256':digest(rendered),
            'policySha256':policy_sha,'reusedPublicRepository':'control/local87-r2/public-maven',
            'publicRepositoryManifestSha256':MANIFEST_SHA,'newAarCopies':0,'publicReportsArchived':preserved,
            'previousAttemptPreserved':previous,'GradleCalls':0,'privateInputsRead':0,'originalInputsChanged':0}
    if transform is not None:
        result.update(transformInitSha256=transform['initSha256'],
                      transformManifestSha256=transform['manifestSha256'])
    if lint is not None:
        apply_r5_policy(root/'source/android/gradle/verification-metadata.xml',
                        target/'prior-evidence/verification-metadata.xml',policy,candidate_policy,policy_sha)
        result.update(lintInitSha256=lint['initSha256'],lintManifestSha256=lint['manifestSha256'],
                      previousPolicySha256=r2.AFTER,previousPolicyPreserved=True)
    create(target/'preparation.json',(json.dumps(result,indent=2)+'\n').encode())
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--attempt',choices=ATTEMPTS,required=True)
    args=parser.parse_args();print(json.dumps(prepare(args.attempt,Path(__file__).resolve().parents[2]),indent=2))
