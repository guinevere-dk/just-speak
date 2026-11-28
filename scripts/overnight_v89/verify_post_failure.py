"""Separate read-only AAB validation after the exact R2 wrapper postcheck failure.

The original WRAPPER_FAILED/null Gradle receipt is never edited or promoted.
An independently verified existing AAB, successful Gradle log and immutable
source chain produce a new validation record. No rebuild or private input read.
"""
from __future__ import annotations
import argparse,importlib.util,json,os,re
from pathlib import Path
from scripts.overnight_v89 import prepare as p
from scripts.overnight_v89 import audit as a
from scripts.overnight_v89.verify import verified_source,manifest_checks,ManifestError

LOG='source/.local-beta/verification-client-20261017/signed-v89-r1/gradle-redacted.log'
AAB='source/android/app/build/outputs/bundle/internalPlayRelease/app-internalPlayRelease.aab'
AAB_BYTES=26437077


def validate_argv_proof(raw,wrapper_sha):
    p.require(0<len(raw)<=8192,'ARGV_PROOF_SIZE');proof=json.loads(raw)
    p.require(set(proof)=={'schemaVersion','mode','wrapperSha256','records','nodeRecorderSha256','probeScriptSha256','buildCalls','privateInputsRead'}
        and proof['schemaVersion']==1 and proof['mode']=='SYNTHETIC_NATIVE_ARGV_ONLY' and proof['wrapperSha256']==wrapper_sha
        and proof['buildCalls']==proof['privateInputsRead']==0 and len(proof['records'])==2
        and all(re.fullmatch('[a-f0-9]{64}',proof[key] or '') for key in ('nodeRecorderSha256','probeScriptSha256')),'ARGV_PROOF_BINDING')
    for record,major in zip(proof['records'],('5.','7.')):
        p.require(set(record)=={'version','unquoted','quoted'} and re.fullmatch(r'\d+(?:\.\d+){2,3}',record['version'])
            and record['version'].startswith(major) and record['unquoted']==['-J-Duser','.language=en','-J-Duser','.country=US']
            and record['quoted']==['-J-Duser.language=en','-J-Duser.country=US'],'ARGV_REPRODUCTION_REQUIRED')


def successful_gradle_log(raw):
    p.require(0<len(raw)<=4*1024**2,'GRADLE_LOG_LIMIT')
    text=raw.decode('utf-8-sig',errors='strict')
    success=re.findall(r'(?m)^BUILD SUCCESSFUL in [0-9a-z ]+\r?$',text)
    p.require(len(success)==1 and not re.search(r'(?m)^BUILD FAILED\b|^FAILURE:|^> Task .* FAILED\r?$',text),'GRADLE_SUCCESS_LOG_REQUIRED')
    for task in ('signInternalPlayReleaseBundle','bundleInternalPlayRelease'):
        p.require(len(re.findall(r'(?m)^> Task :app:'+task+r'\r?$',text))==1,'GRADLE_SIGN_BUNDLE_TASK_REQUIRED')
    p.require(len(re.findall(r'(?m)^282 actionable tasks: 282 executed\r?$',text))==1,'GRADLE_EXECUTED_TASK_EVIDENCE')
    return {'observedSuccessfulBuilds':1,'executedTasks':282,'signAndBundleTasksObserved':True,
        'evidenceType':'REDACTED_LOG_PLUS_INDEPENDENT_ARTIFACT_VERIFICATION_NOT_A_REWRITTEN_PROCESS_EXIT'}


def bound_failed_inputs(root,contract_sha,receipt_sha,log_sha,aab_sha):
    p.require(all(re.fullmatch('[a-f0-9]{64}',v or '') for v in (contract_sha,receipt_sha,log_sha,aab_sha)),'EXPECTED_DIGEST_REQUIRED')
    control=root/'control';new=control/'v89-r2'
    contract=json.loads(p.read(new/'launch-contract.json',contract_sha))
    p.require(contract['task']==p.TASK and contract['appSha']==p.APP and contract['attemptId']=='v89-r2'
        and contract['candidateRoot']==str(root).replace('/','\\') and contract['versionCode']==89 and contract['versionName']=='1.1.10'
        and contract['strictPolicySha256']==p.POLICY and contract['jobSha256']==p.JOB
        and contract['continuationReason']=='PS5_JSON_ARRAY_ENUMERATION' and contract['wrapperAttemptNamespace']=='v89-r1','FAILED_CONTRACT_IDENTITY')
    receipt=json.loads(p.read(new/'v89-launch-receipt.json',receipt_sha))
    p.require(receipt['task']==p.TASK and receipt['sourceSha']==p.APP and receipt['versionCode']==89 and receipt['versionName']=='1.1.10'
        and receipt['attemptId']=='v89-r2' and receipt['contractSha256']==contract_sha and receipt['authorizationSha256']==contract['authorizationSha256']
        and receipt['status']=='WRAPPER_FAILED' and receipt['failureCode']=='WRAPPER_NONZERO'
        and type(receipt['wrapperAttempts']) is int and receipt['wrapperAttempts']==1 and receipt['gradleInvocationCount'] is None
        and receipt['signedAabApprovalConsumed'] is True and type(receipt['exitCode']) is int and receipt['exitCode']==1
        and type(receipt['activeProcessesAfterStop']) is int and receipt['activeProcessesAfterStop']==0
        and receipt['privateInputsUnchanged'] is True and receipt['wrapperAttemptNamespace']=='v89-r1'
        and receipt['previousReceiptSha256']==contract['previousReceiptSha256'],'EXACT_POSTCHECK_FAILURE_REQUIRED')
    p.read(control/'authorization.json',contract['authorizationSha256'])
    p.read(new/'run-v89.ps1',contract['launcherSha256'])
    wrapper=p.read(root/'source/scripts/buildAndroidPlayBundle-v89-r1.ps1',contract['wrapperSha256'])
    p.require(b"jarsigner.exe') -J-Duser.language=en -J-Duser.country=US" in wrapper
        and b"keytool.exe') -J-Duser.language=en -J-Duser.country=US" in wrapper,'EXACT_POSTCHECK_ARGV_PATTERN')
    p.read(new/'input-manifest.json',contract['inputManifestSha256'])
    p.read(control/'launch-contract.json',contract['previousContractSha256'])
    previous=json.loads(p.read(control/'v89-r1/v89-launch-receipt.json',contract['previousReceiptSha256']))
    p.require(previous['task']==p.TASK and previous['sourceSha']==p.APP and previous['attemptId']=='v89-r1'
        and previous['status']=='BLOCKED' and previous['failureCode']=='V89_INPUT_COUNT' and type(previous['wrapperAttempts']) is int and previous['wrapperAttempts']==0
        and previous['privateInputsUnchanged'] is None and previous['signedAabApprovalConsumed'] is False
        and previous['gradleInvocationCount'] is None and previous['contractSha256']==contract['previousContractSha256']
        and previous['authorizationSha256']==contract['authorizationSha256'],'PREVIOUS_FAILURE_CHAIN')
    stdout=p.read(new/'wrapper.stdout.local.log',receipt['stdoutSha256']);stderr=p.read(new/'wrapper.stderr.local.log',receipt['stderrSha256'])
    p.require(stdout.decode('utf-8-sig').strip()=='PLAY_UPLOAD_SIGNING_BUILD_FAILED: check external inputs and .local-beta/09b-a/play-aab/gradle-redacted.log if present.'
        and stderr==b'','EXACT_WRAPPER_FAILURE_MARKER')
    gradle=successful_gradle_log(p.read(root/LOG,log_sha))
    raw=p.read(root/AAB,aab_sha)
    p.require(len(raw)==AAB_BYTES,'EXACT_NEW_AAB_SIZE')
    return contract,receipt,gradle


def verify(args):
    root=p.ROOT;output=Path(args.output_dir).absolute();artifact_base=Path.cwd().resolve()/'artifacts'
    p.require(output.resolve().is_relative_to(artifact_base) and not output.exists() and output.parent.is_dir(),'NEW_WORKSPACE_OUTPUT_REQUIRED')
    for parent in output.parents:p.plain(parent,True)
    pins=(args.contract_sha256,args.receipt_sha256,args.gradle_log_sha256,args.aab_sha256)
    contract,receipt,gradle=bound_failed_inputs(root,*pins)
    proof_path=Path(args.argv_proof).resolve(strict=True)
    p.require(proof_path.is_relative_to(artifact_base) and re.fullmatch('[a-f0-9]{64}',args.argv_proof_sha256 or ''),'PUBLIC_ARGV_PROOF_REQUIRED')
    validate_argv_proof(p.read(proof_path,args.argv_proof_sha256),contract['wrapperSha256'])
    source=a.audit_immutable_inputs(contract,root/'control/v89-r2')
    canonical=Path(args.evidence_repo).resolve(strict=True);path=canonical/'scripts/launch_recovery03/verify_local87_aab.py'
    raw=verified_source(p.read(path));spec=importlib.util.spec_from_file_location('v89_separate_postfailure_verifier',path)
    module=importlib.util.module_from_spec(spec);exec(compile(raw,str(path),'exec'),module.__dict__);module.APP_SHA=p.APP
    def bound(raw):
        try:return manifest_checks(raw)
        except ManifestError as error:raise module.VerificationFailure(str(error)) from None
    module.manifest_checks=bound
    args.aab=str(root/AAB);args.prior_aab=str(canonical/'artifacts/notes-header-release-20261026/Maeil_OPIc_v87_notes_header.aab')
    args.policy=str(root/'source/android/play-upload-signing-policy.json');args.output_dir=str(output)
    result=module.verify(args)
    # Failed original metadata remains byte-identical even after public tools run.
    bound_failed_inputs(root,*pins)
    validate_argv_proof(p.read(proof_path,args.argv_proof_sha256),contract['wrapperSha256'])
    artifact=json.loads(p.read(output/'aab-verification.json'))
    verified=result==0 and artifact['status']=='SIGNED_AAB_ARTIFACT_VERIFIED' and artifact['aabSha256']==args.aab_sha256
    report={'schemaVersion':1,'task':p.TASK,'status':'POST_FAILURE_AAB_ARTIFACT_VERIFIED' if verified else 'POST_FAILURE_VERIFICATION_FAILED',
        'sourceSha':p.APP,'attemptId':'v89-r2','contractSha256':args.contract_sha256,'originalReceiptSha256':args.receipt_sha256,
        'gradleLogSha256':args.gradle_log_sha256,'aabSha256':args.aab_sha256,'originalWrapperStatus':receipt['status'],
        'originalWrapperExitCode':receipt['exitCode'],'originalGradleInvocationCount':receipt['gradleInvocationCount'],
        'originalReceiptPreserved':True,'gradleEvidence':gradle,'sourceAudit':source,
        'independentArtifactReceiptSha256':p.sha(p.read(output/'aab-verification.json')),
        'wrapperPostcheckCause':'POWERSHELL_UNQUOTED_J_OPTION_SPLIT_DOT_LANGUAGE_EN',
        'causeEvidence':'PINNED_WRAPPER_ARGV_PATTERN_AND_FAILURE_MARKER; SEPARATE_SYNTHETIC_PS5_PS7_ARGV_REPRODUCTION',
        'nativeArgvProofSha256':args.argv_proof_sha256,
        'newBuildCalls':0,'newSigningCalls':0,
        'privateInputsRead':0,'productionApproval':False,'AAB_READY':False,'PRODUCTION_NO_GO':True,
        'limitation':'Artifact validation does not repair the original wrapper receipt or establish device QA, server readiness or release approval.'}
    with (output/'post-failure-validation.json').open('xb') as stream:stream.write(p.encoded(report));stream.flush();os.fsync(stream.fileno())
    print(json.dumps(report));return 0 if verified else 1


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('contract-sha256','receipt-sha256','gradle-log-sha256','aab-sha256','evidence-repo','output-dir','argv-proof','argv-proof-sha256'):parser.add_argument('--'+name,required=True)
    parser.add_argument('--jdk',default='C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot')
    parser.add_argument('--cache-root',default='C:/opbuild/myopic-e091cb37/gradle-home/caches/modules-2/files-2.1')
    raise SystemExit(verify(parser.parse_args()))
