"""Read-only post-build audit. No key/Firebase/binding/log reads or process launch."""
import argparse,json
from scripts.overnight_v89.prepare import APP,BASE_APP,OLD,ROOT,POLICY,relative,read,sha,require,git
from pathlib import Path

def audit(contract_sha):
    contract=json.loads(read(ROOT/'control/launch-contract.json',contract_sha))
    require(contract['appSha']==APP and contract['strictPolicySha256']==POLICY,'AUDIT_IDENTITY')
    rows=json.loads(read(ROOT/'control/input-manifest.json',contract['inputManifestSha256']))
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

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--contract-sha256',required=True);args=p.parse_args()
    print(json.dumps(audit(args.contract_sha256)))
