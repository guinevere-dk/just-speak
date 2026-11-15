'use strict';
const {buildLegacyRuntimeWorkflow,NODE_SHA,TS_SRI}=require('./buildLegacyRuntimeWorkflow.cjs');
const HELPER='c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5';
const UPLOAD='ea165f8d65b6e75b540449e92b4886f43607fa02',DOWNLOAD='d3f86a106a0bac45b974a628896c90dbdf5c8093';
const WORKFLOW_FILE='account-recovery-linux-controls.yml';
const check=(v,c)=>{if(!v)throw Error('RECOVERY_WORKFLOW_'+c);};
// Embedded before any archive executable is run. The received bundle is bound
// to the trusted preparation job output, then exact regular-file records only.
const TRANSFER_VERIFY=String.raw`import hashlib,io,json,os,pathlib,re,sys,tarfile
archive,destination,expected,candidate=sys.argv[1:]
def require(value):
    if not value: raise ValueError('PUBLIC_TRANSFER_REJECTED')
require(re.fullmatch('[a-f0-9]{64}',expected) and re.fullmatch('[a-f0-9]{40}',candidate))
require(pathlib.Path(archive).stat().st_size<=100*1024*1024)
raw=pathlib.Path(archive).read_bytes()
require(len(raw)<=100*1024*1024 and hashlib.sha256(raw).hexdigest()==expected)
root=pathlib.Path(destination)
require(root.is_absolute() and root.is_dir() and not root.is_symlink() and not any(root.iterdir()))
with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as tar:
    members=[]; total=0
    for member in tar:
        total+=member.size; members.append(member)
        require(len(members)<=600 and 0<=member.size<=40*1024*1024 and total<=160*1024*1024)
    regular={}; names=set()
    for m in members:
        name=m.name.rstrip('/') if m.isdir() else m.name
        require(re.fullmatch('[A-Za-z0-9_./+-]+',name) and not any(x in ('','.','..') for x in name.split('/')))
        require(not name.startswith('/') and name not in names and (m.isfile() or m.isdir()))
        names.add(name)
        if m.isfile(): regular[name]=m
    require('transfer-manifest.json' in regular and regular['transfer-manifest.json'].size<=256*1024)
    manifest=json.loads(tar.extractfile(regular['transfer-manifest.json']).read())
    require(manifest['format']=='legacy-recovery-public-transfer-v1' and manifest['candidateSha']==candidate)
    require(manifest['helperRevision']=='c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5')
    records=manifest['files']; require(isinstance(records,dict) and len(records)<512)
    require(set(regular)==set(records)|{'transfer-manifest.json'})
    allowed_roots={'node.tar.xz','typescript.tgz','native-verifier.cjs'}
    prepared_roots={'package.json','package-lock.json','legacyRuntimeSmoke.cjs','legacyRecoveryLinuxProbe.cjs','recovery-inputs.json','run-legacy-recovery-linux.sh'}
    toolkits={'scripts/recovery/'+x+'.js' for x in ('legacyMaintenanceLauncher','legacyOperatorControl','sqliteSnapshotCapture','recoveryKeyEnvelope','encryptedSnapshot','syntheticPcBackupDrill')}
    toolkits.add('src/server/accounts/accountRecoveryInventory.js')
    def allowed(name):
        if name in allowed_roots: return True
        if name.startswith('prepared/toolkit/'): return name[len('prepared/toolkit/'):] in toolkits
        if name.startswith(('prepared/account/','prepared/gateway/')):
            tail=name.split('/',2)[2]
            return tail in {'artifact.json','package.json','package-lock.json'} or re.fullmatch(r'app/src/[A-Za-z0-9_./-]+[.]js',tail)
        return name.startswith('prepared/') and name[len('prepared/'):] in prepared_roots
    for name,row in records.items():
        require(allowed(name))
        require(isinstance(row,dict) and set(row)=={'bytes','sha256'} and type(row['bytes']) is int and row['bytes']>=0)
        require(re.fullmatch('[a-f0-9]{64}',row['sha256']) and regular[name].size==row['bytes'])
    required={'node.tar.xz','typescript.tgz','native-verifier.cjs','prepared/recovery-inputs.json','prepared/run-legacy-recovery-linux.sh'}
    require(required<=records.keys())
    for name in names-set(regular): require(any(x.startswith(name+'/') for x in records))
    for name,m in regular.items():
        content=tar.extractfile(m).read(m.size+1); require(len(content)==m.size)
        if name in records: require(hashlib.sha256(content).hexdigest()==records[name]['sha256'])
        target=root.joinpath(*name.split('/')); target.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
        fd=os.open(target,os.O_CREAT|os.O_EXCL|os.O_WRONLY|getattr(os,'O_NOFOLLOW',0),0o600)
        with os.fdopen(fd,'wb') as stream: stream.write(content); stream.flush(); os.fsync(stream.fileno())
print('PUBLIC_TRANSFER_VERIFIED')`;

function buildLegacyRecoveryWorkflow({candidateSha}){
 check(typeof candidateSha==='string'&&/^[a-f0-9]{40}$/.test(candidateSha),'SHA');
 const original=buildLegacyRuntimeWorkflow({candidateSha,runNumber:1}),match=original.match(/        run: \|\n([\s\S]+)$/);check(match,'BASE_SHAPE');
 const base=match[1].trimEnd().split('\n').map(line=>line.slice(10)).join('\n');
 const split='mkdir "$work/install"\n';check(base.split(split).length===2,'BASE_SPLIT');
 let preparation=base.slice(0,base.indexOf(split)).replace('scripts/recovery/prepareLegacyRuntimeCi.cjs','scripts/recovery/prepareLegacyRecoveryLinux.cjs');
 check(preparation.includes('prepareLegacyRecoveryLinux.cjs --repo "$PWD" --revision '+candidateSha),'PREP_BINDING');
 preparation+=`bash -n "$work/prepared/run-legacy-recovery-linux.sh"
cp scripts/recovery/verifyLegacyNativeArchive.cjs "$work/native-verifier.cjs"
"$nodebin" - "$work" ${candidateSha} <<'TRANSFER_MANIFEST'
const fs=require('fs'),p=require('path'),c=require('crypto');
const [root,candidateSha]=process.argv.slice(2),files={};let total=0;
const hash=b=>c.createHash('sha256').update(b).digest('hex');
function add(name){if(!/^[A-Za-z0-9_./+-]+$/.test(name)||name.split('/').some(x=>!x||x==='.'||x==='..'))throw Error('TRANSFER_PATH');
 const f=p.join(root,name),s=fs.lstatSync(f);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>40*1024*1024)throw Error('TRANSFER_FILE');
 const b=fs.readFileSync(f);total+=b.length;if(total>160*1024*1024)throw Error('TRANSFER_SIZE');files[name]={bytes:b.length,sha256:hash(b)};}
function walk(rel){const folder=p.join(root,rel),s=fs.lstatSync(folder);if(!s.isDirectory()||s.isSymbolicLink())throw Error('TRANSFER_DIRECTORY');
 for(const name of fs.readdirSync(folder)){const r=rel+'/'+name,s=fs.lstatSync(p.join(root,r));if(s.isDirectory())walk(r);else add(r);}}
walk('prepared');for(const n of ['node.tar.xz','typescript.tgz','native-verifier.cjs'])add(n);
if(Object.keys(files).length>=512)throw Error('TRANSFER_COUNT');
const text=JSON.stringify({format:'legacy-recovery-public-transfer-v1',candidateSha,helperRevision:'${HELPER}',files},null,2)+String.fromCharCode(10);
fs.writeFileSync(p.join(root,'transfer-manifest.json'),text,{flag:'wx',mode:0o600});
TRANSFER_MANIFEST
tar -czf "$work/public-inputs.tar.gz" -C "$work" prepared node.tar.xz typescript.tgz native-verifier.cjs transfer-manifest.json
test "$(stat -c %s "$work/public-inputs.tar.gz")" -lt 104857600
echo "archive_path=$work/public-inputs.tar.gz" >> "$GITHUB_OUTPUT"
echo "bundle_sha=$(sha256sum "$work/public-inputs.tar.gz" | cut -d' ' -f1)" >> "$GITHUB_OUTPUT"
`;
 // Preserve the reviewed npm/native proof and exact namespace/collector block.
 let execution=split+base.slice(base.indexOf(split)+split.length);
 check(execution.includes('scripts/recovery/verifyLegacyNativeArchive.cjs')&&execution.includes('"$PWD/scripts/recovery/runLegacyRuntimeLinux.sh"'),'EXECUTION_ANCHOR');
 execution=execution.replace('scripts/recovery/verifyLegacyNativeArchive.cjs','"$work/native-verifier.cjs"')
  .replace('"$PWD/scripts/recovery/runLegacyRuntimeLinux.sh"','"$work/prepared/run-legacy-recovery-linux.sh"');
 const receive=`set -euo pipefail
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_RUN_NUMBER" = 1
test "$GITHUB_RUN_ATTEMPT" = 1
test "$GITHUB_REF" = refs/heads/p1-ai-quality-spike
test "$(uname -m)" = x86_64
umask 077
work=$(mktemp -d "$RUNNER_TEMP/recovery-runtime-XXXXXX")
test "$(find "$PUBLIC_ARTIFACT_DIR" -mindepth 1 -maxdepth 1 -type f | wc -l)" -eq 1
test "$(find "$PUBLIC_ARTIFACT_DIR" -mindepth 1 -maxdepth 1 | wc -l)" -eq 1
test ! -L "$PUBLIC_ARTIFACT_DIR/public-inputs.tar.gz"
python3 - "$PUBLIC_ARTIFACT_DIR/public-inputs.tar.gz" "$work" "$BUNDLE_SHA" ${candidateSha} <<'VERIFY_TRANSFER'
${TRANSFER_VERIFY}
VERIFY_TRANSFER
echo '${NODE_SHA}  '"$work/node.tar.xz" | sha256sum --check --status
tar -xJf "$work/node.tar.xz" -C "$work"
nodehome="$work/node-v24.15.0-linux-x64"
nodebin="$nodehome/bin/node"
test "$("$nodebin" --version)" = v24.15.0
"$nodebin" -e 'const fs=require("fs"),c=require("crypto");if(c.createHash("sha512").update(fs.readFileSync(process.argv[1])).digest("base64")!=="${TS_SRI}")throw Error("COMPILER_SRI");' "$work/typescript.tgz"
mkdir "$work/home" "$work/npm-cache"
bash -n "$work/prepared/run-legacy-recovery-linux.sh"
`;
 check(preparation.length<21000&&(receive+execution).length<21000,'STEP_LENGTH');
 const conditions="github.event_name == 'workflow_dispatch' && inputs.costs_zero_confirmed == true && github.run_number == 1 && github.run_attempt == 1";
 const lines=[
  'name: Account recovery Linux controls','run-name: Bound local controls and recovery synthetic proof','# Candidate '+candidateSha,
  'on:','  workflow_dispatch:','    inputs:','      costs_zero_confirmed:','        description: Free allowance and zero paid budget checked immediately before this run','        required: true','        type: boolean','        default: false',
  'permissions: {}','concurrency:','  group: account-recovery-linux-controls-once','  cancel-in-progress: false','jobs:',
  '  prepare:','    if: '+conditions,'    runs-on: ubuntu-24.04','    timeout-minutes: 10','    permissions:','      contents: read','    outputs:',
  '      bundle_sha: ${{ steps.public.outputs.bundle_sha }}','    steps:',
  '      - name: Fixed trusted source preparation only','        uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683','        with:',
  '          ref: '+candidateSha,'          fetch-depth: 0','          persist-credentials: false',
  '      - name: Build exact public transfer inputs','        id: public','        shell: bash','        run: |',...preparation.trimEnd().split('\n').map(x=>'          '+x),
  '      - name: Transfer public allowlist only','        uses: actions/upload-artifact@'+UPLOAD,'        with:',
  '          name: account-recovery-linux-public-v1','          path: ${{ steps.public.outputs.archive_path }}','          if-no-files-found: error','          retention-days: 1','          compression-level: 0','          include-hidden-files: false',
  '  execute:','    needs: prepare','    if: '+conditions,'    runs-on: ubuntu-24.04','    timeout-minutes: 10','    permissions: {}','    steps:',
  '      - name: Receive same-run public inputs only','        uses: actions/download-artifact@'+DOWNLOAD,'        with:',
  '          name: account-recovery-linux-public-v1','          path: ${{ runner.temp }}/recovery-public-download',
  '      - name: Validate transfer and run isolated controls probe','        shell: bash','        env:',
  '          BUNDLE_SHA: ${{ needs.prepare.outputs.bundle_sha }}','          PUBLIC_ARTIFACT_DIR: ${{ runner.temp }}/recovery-public-download','        run: |',
  ...(receive+execution).split('\n').map(x=>'          '+x),'',
 ];return lines.join('\n');
}
module.exports={buildLegacyRecoveryWorkflow,TRANSFER_VERIFY,WORKFLOW_FILE,UPLOAD,DOWNLOAD};
