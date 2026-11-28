"""Create only the R2 control records after the exact unused R1 preflight failure.

No public-input recopy, original modification, protected read, build or download.
The untouched R1 wrapper namespace is reused only because it was never invoked.
"""
from __future__ import annotations
import argparse, json, re
from pathlib import Path
from scripts.overnight_v89 import prepare as p

EXPECTED_BASE_INPUT_FILES = 31751
PREFIX = 'control/v89-r2'
OLD_METADATA = ('control/input-manifest.json','control/launch-contract.json','control/preparation.json')
OLD_RECEIPT = 'control/v89-r1/v89-launch-receipt.json'


def file_set(root):
    result={}
    for path in p.files_under(root,50000):
        rel=path.relative_to(root).as_posix();p.relative(rel)
        p.require(rel.casefold() not in result,'CASE_COLLISION')
        result[rel.casefold()]=rel
    return set(result.values())


def record(rel,raw,trust):
    return {'relativePath':rel,'bytes':len(raw),'sha256':p.sha(raw),'trust':trust}


def prepare_continuation(repo,contract_sha,receipt_sha,preflight_only=False,now=None):
    p.require(p.os.name=='nt','WINDOWS_REQUIRED')
    p.require(all(re.fullmatch('[a-f0-9]{64}',v or '') for v in (contract_sha,receipt_sha)),'EXPECTED_HASH_REQUIRED')
    repo=Path(repo).resolve(strict=True);root=p.ROOT
    p.plain(root,True);p.require(not (root/PREFIX).exists(),'NEW_ATTEMPT_REQUIRED')
    contract_raw=p.read(root/OLD_METADATA[1],contract_sha);old=json.loads(contract_raw)
    p.require(old['task']==p.TASK and old['appSha']==p.APP and old['candidateRoot']==str(root).replace('/','\\')
        and old['attemptId']=='v89-r1' and old['versionCode']==89 and old['versionName']=='1.1.10'
        and old['jobSha256']==p.JOB and old['strictPolicySha256']==p.POLICY and old['publicOnly'] is True
        and old['protectedInputsTransferred']==old['downloadCalls']==old['gradleCalls']==0,'PREVIOUS_CONTRACT_IDENTITY')
    auth=p.read(root/'control/authorization.json',old['authorizationSha256']);p.validate_auth(auth,now)
    receipt_raw=p.read(root/OLD_RECEIPT,receipt_sha);receipt=json.loads(receipt_raw)
    p.require(receipt['task']==p.TASK and receipt['sourceSha']==p.APP and receipt['attemptId']=='v89-r1'
        and receipt['contractSha256']==contract_sha and receipt['authorizationSha256']==old['authorizationSha256']
        and receipt['status']=='BLOCKED' and receipt['failureCode']=='V89_INPUT_COUNT'
        and type(receipt['wrapperAttempts']) is int and receipt['wrapperAttempts']==0
        and receipt['privateInputsUnchanged'] is None and receipt['signedAabApprovalConsumed'] is False
        and receipt['gradleInvocationCount'] is None,'PREVIOUS_WRAPPER_NOT_UNUSED')
    manifest_raw=p.read(root/OLD_METADATA[0],old['inputManifestSha256']);rows=json.loads(manifest_raw)
    p.require(type(rows) is list and len(rows)==old['inputFiles']==EXPECTED_BASE_INPUT_FILES,'PREVIOUS_INPUT_COUNT')
    known={}
    for row in rows:
        p.require(type(row) is dict and set(row)=={'relativePath','bytes','sha256','trust'},'INPUT_SCHEMA')
        rel=p.relative(row['relativePath'])
        p.require(rel.startswith(('source/','home/.gradle/','control/')) and rel not in OLD_METADATA and rel!=OLD_RECEIPT
            and not rel.startswith(PREFIX+'/') and rel.casefold() not in known
            and type(row['bytes']) is int and 0<=row['bytes']<=512*1024**2
            and re.fullmatch('[a-f0-9]{64}',row['sha256'] or ''),'INPUT_RECORD')
        known[rel.casefold()]=row
    # Inspect names and link boundaries first; never open undeclared file bodies.
    expected={r['relativePath'] for r in rows}|set(OLD_METADATA)|{OLD_RECEIPT}
    p.require(file_set(root)==expected,'UNDECLARED_OR_MISSING_FILE')
    p.require(sum(r['bytes'] for r in rows)==old['inputBytes'],'PREVIOUS_INPUT_BYTES')
    for row in rows:p.read(root/row['relativePath'],row['sha256'],row['bytes'])
    p.require(known['control/run-v89.ps1']['sha256']==old['launcherSha256']
        and known['source/scripts/buildandroidplaybundle-v89-r1.ps1']['sha256']==old['wrapperSha256'], 'PREVIOUS_EXECUTABLE_BINDING')
    old_prep=p.read(root/OLD_METADATA[2]);prep=json.loads(old_prep)
    p.require(prep['status']=='V89_PUBLIC_INPUTS_PREPARED' and prep['sourceSha']==p.APP
        and prep['contractSha256']==contract_sha and prep['authorizationSha256']==old['authorizationSha256']
        and prep['privateInputsRead']==prep['downloads']==prep['gradleCalls']==0,'PREVIOUS_PREPARATION')
    launcher=p.read(repo/'scripts/overnight_v89/launch.ps1')
    p.require(b'$parsedRows=ConvertFrom-Json -InputObject' in launcher and b'$rows=@($parsedRows)' in launcher
        and b'V89_PREVIOUS_WRAPPER_NOT_UNUSED' in launcher,'CONTINUATION_LAUNCHER')
    additions=[record(OLD_METADATA[0],manifest_raw,'PRESERVED_R1_MANIFEST'),record(OLD_METADATA[1],contract_raw,'PRESERVED_R1_CONTRACT'),
        record(OLD_METADATA[2],old_prep,'PRESERVED_R1_PREPARATION'),record(OLD_RECEIPT,receipt_raw,'PINNED_UNUSED_R1_FAILURE'),
        record(PREFIX+'/run-v89.ps1',launcher,'REVIEWED_PS5_ARRAY_FIX_R2_LAUNCHER')]
    new_rows=rows+additions;new_manifest=p.encoded(new_rows)
    contract={**old,'attemptId':'v89-r2','launcherSha256':p.sha(launcher),'inputManifestSha256':p.sha(new_manifest),
        'inputFiles':len(new_rows),'inputBytes':sum(r['bytes'] for r in new_rows),'previousContractSha256':contract_sha,
        'previousReceiptSha256':receipt_sha,'continuationReason':'PS5_JSON_ARRAY_ENUMERATION','wrapperAttemptNamespace':'v89-r1',
        'previousWrapperAttempts':0,'existingPublicFilesRecopied':0}
    new_contract=p.encoded(contract)
    result={'status':'V89_R2_PUBLIC_INPUTS_PREFLIGHT' if preflight_only else 'V89_R2_PUBLIC_INPUTS_PREPARED',
        'sourceSha':p.APP,'attemptId':'v89-r2','contractSha256':p.sha(new_contract),'authorizationSha256':old['authorizationSha256'],
        'previousContractSha256':contract_sha,'previousReceiptSha256':receipt_sha,'inputFiles':len(new_rows),
        'existingPublicFilesRecopied':0,'existingEvidenceChanged':False,'privateInputsRead':0,'downloads':0,'gradleCalls':0,
        'newControlFiles':4,'wrapperAttemptNamespace':'v89-r1','previousWrapperAttempts':0,'AAB_READY':False}
    p.require(sum(r['bytes'] for r in new_rows)+len(new_manifest)+len(new_contract)<p.MAX_ROOT-640*1024**2,'ROOT_STORAGE_LIMIT')
    if preflight_only:return result
    # Every destination is new. A failed write is retained and prevents replay.
    (root/PREFIX).mkdir()
    stage=p.Stager(root)
    stage.put(PREFIX+'/run-v89.ps1',launcher,'REVIEWED_PS5_ARRAY_FIX_R2_LAUNCHER')
    stage.put(PREFIX+'/input-manifest.json',new_manifest,'R2_EXACT_SET_INCLUDING_R1_EVIDENCE')
    stage.put(PREFIX+'/launch-contract.json',new_contract,'R2_NEW_IMMUTABLE_CONTRACT')
    stage.put(PREFIX+'/preparation.json',p.encoded(result),'R2_PREPARATION_RECEIPT')
    p.require(file_set(root)==expected|set(stage.rows),'FINAL_EXACT_SET')
    # The original source/cache/records remain byte-identical, including R1 failure.
    for row in new_rows:p.read(root/row['relativePath'],row['sha256'],row['bytes'])
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--previous-contract-sha256',required=True);parser.add_argument('--previous-receipt-sha256',required=True)
    parser.add_argument('--preflight',action='store_true');args=parser.parse_args()
    print(json.dumps(prepare_continuation(Path(__file__).resolve().parents[2],args.previous_contract_sha256,args.previous_receipt_sha256,args.preflight)))
