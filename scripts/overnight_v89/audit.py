"""Read-only post-build audit. No key/Firebase/binding/log reads or process launch."""
import argparse,json,re
from scripts.overnight_v89.prepare import APP,BASE_APP,OLD,ROOT,POLICY,JOB,TASK,relative,read,sha,require,git
from pathlib import Path

def load_completed_attempt(root,contract_sha,receipt_sha,attempt='v89-r1'):
    require(attempt in ('v89-r1','v89-r2'),'ATTEMPT_SELECTION')
    require(all(re.fullmatch('[a-f0-9]{64}',v or '') for v in (contract_sha,receipt_sha)),'ATTEMPT_DIGEST_REQUIRED')
    control=root/'control';contract_control=control/attempt if attempt=='v89-r2' else control
    contract=json.loads(read(contract_control/'launch-contract.json',contract_sha))
    require(contract['task']==TASK and contract['appSha']==APP and contract['versionCode']==89 and contract['versionName']=='1.1.10'
        and contract['attemptId']==attempt and contract['candidateRoot']==str(root).replace('/','\\')
        and contract['strictPolicySha256']==POLICY and contract['jobSha256']==JOB,'ATTEMPT_CONTRACT_IDENTITY')
    receipt=json.loads(read(control/attempt/'v89-launch-receipt.json',receipt_sha))
    require(receipt['task']==TASK and receipt['sourceSha']==APP and receipt['versionCode']==89 and receipt['versionName']=='1.1.10'
        and receipt['attemptId']==attempt and receipt['contractSha256']==contract_sha and receipt['authorizationSha256']==contract['authorizationSha256']
        and all(type(receipt[key]) is int for key in ('wrapperAttempts','gradleInvocationCount','exitCode','activeProcessesAfterStop'))
        and receipt['status']=='WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED' and receipt['wrapperAttempts']==1
        and receipt['gradleInvocationCount']==1 and receipt['signedAabApprovalConsumed'] is True and receipt['exitCode']==0
        and receipt['activeProcessesAfterStop']==0 and receipt['privateInputsUnchanged'] is True and receipt['failureCode'] is None,
        'WRAPPER_COMPLETION_REQUIRED')
    read(control/'authorization.json',contract['authorizationSha256'])
    read(contract_control/'run-v89.ps1',contract['launcherSha256'])
    read(root/'source/scripts/buildAndroidPlayBundle-v89-r1.ps1',contract['wrapperSha256'])
    read(contract_control/'input-manifest.json',contract['inputManifestSha256'])
    if attempt=='v89-r2':
        require(contract['continuationReason']=='PS5_JSON_ARRAY_ENUMERATION' and contract['wrapperAttemptNamespace']=='v89-r1'
            and receipt['wrapperAttemptNamespace']=='v89-r1' and receipt['previousReceiptSha256']==contract['previousReceiptSha256'],
            'CONTINUATION_RECEIPT_BINDING')
        read(control/'launch-contract.json',contract['previousContractSha256'])
        previous=json.loads(read(control/'v89-r1/v89-launch-receipt.json',contract['previousReceiptSha256']))
        require(previous['task']==TASK and previous['sourceSha']==APP and previous['attemptId']=='v89-r1'
            and previous['contractSha256']==contract['previousContractSha256'] and previous['authorizationSha256']==contract['authorizationSha256']
            and previous['status']=='BLOCKED' and previous['failureCode']=='V89_INPUT_COUNT' and previous['wrapperAttempts']==0
            and type(previous['wrapperAttempts']) is int
            and previous['privateInputsUnchanged'] is None and previous['signedAabApprovalConsumed'] is False
            and previous['gradleInvocationCount'] is None,'PREVIOUS_WRAPPER_NOT_UNUSED')
    return contract,contract_control


def audit_immutable_inputs(contract,contract_control):
    rows=json.loads(read(contract_control/'input-manifest.json',contract['inputManifestSha256']))
    # Generated output/cache entries are deliberately not mistaken for immutable
    # product/Node inputs. Every prepared original source and Node byte is checked.
    checked=0
    for row in rows:
        path=relative(row['relativePath'])
        if path.startswith('source/'):
            read(ROOT/path,row['sha256'],row['bytes']);checked+=1
    origins=json.loads(read(ROOT/'control/original-public-manifest.json',contract['originalPublicManifestSha256']))
    for row in origins:
        path=relative(row['relativePath'])
        require(path.startswith(('source/node_modules/','home/.gradle/','control/local87-','control/playWindowsJob.cs')) or path=='source/package-lock.json','AUDIT_ORIGINAL_SCOPE')
        # Exact approved public namespaces + digest-bound list are the boundary.
        # Words such as Babel's classPrivateField are not operational secrets.
        read(OLD/path,row['sha256'],row['bytes'])
    repo=Path(__file__).resolve().parents[2]
    refs={'release/minimal-88-20261103':BASE_APP,'release/isolated-play-signing-20261104':'b48b187cc959e177dea71d8363c3daacdee7bfad',
          'release/account-p0-completion-20261104':'8d31ca303c7ab3cc40b910c667c013d537d5f9bf'}
    for name,pin in refs.items():require(git(repo,'rev-parse',name).decode().strip()==pin,'FROZEN_REF_CHANGED')
    return {'status':'V89_SOURCE_AND_ORIGINAL_PUBLIC_INPUTS_UNCHANGED','sourceSha':APP,'stagedSourceAndNodeFiles':checked,
            'originalPublicFiles':len(origins),'frozenReferences':len(refs),'privateInputsRead':0,'gradleCalls':0,
            'newGeneratedOutputsExcluded':True,'AAB_READY':False}


def audit(contract_sha,receipt_sha,attempt='v89-r1'):
    contract,contract_control=load_completed_attempt(ROOT,contract_sha,receipt_sha,attempt)
    result=audit_immutable_inputs(contract,contract_control)
    load_completed_attempt(ROOT,contract_sha,receipt_sha,attempt)
    result.update(attemptId=attempt,contractSha256=contract_sha,receiptSha256=receipt_sha)
    return result

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--contract-sha256',required=True);p.add_argument('--receipt-sha256',required=True)
    p.add_argument('--attempt',choices=('v89-r1','v89-r2'),default='v89-r1');args=p.parse_args()
    print(json.dumps(audit(args.contract_sha256,args.receipt_sha256,args.attempt)))
