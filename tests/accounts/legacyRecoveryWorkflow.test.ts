import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {execFileSync,spawnSync} from 'child_process';
const yaml=require('js-yaml');
const {buildLegacyRecoveryWorkflow,TRANSFER_VERIFY,WORKFLOW_FILE,UPLOAD,DOWNLOAD}=require('../../scripts/recovery/buildLegacyRecoveryWorkflow.cjs');
const {NODE_SHA,TS_SRI}=require('../../scripts/recovery/buildLegacyRuntimeWorkflow.cjs');
const candidateSha='a'.repeat(40),workflow=buildLegacyRecoveryWorkflow({candidateSha}),doc=yaml.load(workflow);
const root=path.resolve('artifacts','recovery-workflow-'+Date.now()+'-'+process.pid);fs.mkdirSync(root);
const hash=(x:Buffer|string)=>crypto.createHash('sha256').update(x).digest('hex');let sequence=0;

test('new workflow is manual once, cost gated, bounded and has distinct permission jobs',()=>{
 expect(WORKFLOW_FILE).toBe('account-recovery-linux-controls.yml');expect(Object.keys(doc.on)).toEqual(['workflow_dispatch']);
 expect(doc.on.workflow_dispatch.inputs.costs_zero_confirmed.default).toBe(false);expect(doc.permissions).toEqual({});
 expect(Object.keys(doc.jobs)).toEqual(['prepare','execute']);expect(doc.jobs.prepare.permissions).toEqual({contents:'read'});expect(doc.jobs.execute.permissions).toEqual({});
 expect(doc.jobs.execute.needs).toBe('prepare');
 for(const job of Object.values(doc.jobs) as any[]){expect(job.if).toContain('github.run_number == 1');expect(job.if).toContain('github.run_attempt == 1');expect(job.if).toContain('costs_zero_confirmed == true');expect(job['timeout-minutes']).toBeLessThanOrEqual(15);expect(job['runs-on']).toBe('ubuntu-24.04');}
 expect(doc.concurrency['cancel-in-progress']).toBe(false);
});
test('fixed source checkout is preparation-only and no credentials or secrets enter execute env',()=>{
 const checkout=doc.jobs.prepare.steps[0];expect(checkout.uses).toBe('actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683');
 expect(checkout.with.ref).toBe(candidateSha);expect(checkout.with['persist-credentials']).toBe(false);
 expect(doc.jobs.execute.steps.every((s:any)=>!String(s.uses).includes('checkout'))).toBe(true);
 expect(doc.jobs.execute.steps[1].env).toEqual({BUNDLE_SHA:'${{ needs.prepare.outputs.bundle_sha }}',PUBLIC_ARTIFACT_DIR:'${{ runner.temp }}/recovery-public-download'});
 expect(workflow).not.toMatch(/secrets\.|github\.token|GITHUB_TOKEN|id-token|pull_request|schedule:|write-all/);
});
test('public artifact is immutable same-run input, one-day retention and no wildcard output upload',()=>{
 const upload=doc.jobs.prepare.steps[2],download=doc.jobs.execute.steps[0];expect(upload.uses).toBe('actions/upload-artifact@'+UPLOAD);expect(download.uses).toBe('actions/download-artifact@'+DOWNLOAD);
 expect(upload.with.name).toBe(download.with.name);expect(upload.with['retention-days']).toBe(1);expect(upload.with['if-no-files-found']).toBe('error');expect(upload.with['include-hidden-files']).toBe(false);
 expect(upload.with.path).toBe('${{ steps.public.outputs.archive_path }}');expect(Object.keys(download.with).sort()).toEqual(['name','path']);
});
test('old public Node/compiler/native and isolated execution boundaries remain ordered',()=>{
 const prepare=doc.jobs.prepare.steps[1].run,execute=doc.jobs.execute.steps[1].run;
 expect(prepare).toContain('test "$(git rev-parse HEAD)" = '+candidateSha);
 expect(prepare).toContain('prepareLegacyRecoveryLinux.cjs --repo "$PWD" --revision '+candidateSha);
 expect(prepare).toContain(NODE_SHA);expect(prepare).toContain(TS_SRI);expect(execute).toContain(NODE_SHA);expect(execute).toContain(TS_SRI);
 expect(execute.indexOf('VERIFY_TRANSFER')).toBeLessThan(execute.indexOf('tar -xJf'));
 expect(execute).toContain('--ignore-scripts --omit=dev --no-audit --no-fund --fetch-retries=0');expect(execute).toContain('"$work/native-verifier.cjs"');
 expect(execute.indexOf('"$work/native-verifier.cjs"')).toBeLessThan(execute.indexOf('timeout --signal=TERM'));
 expect(execute).toContain('timeout --signal=TERM --kill-after=5s 180s sudo -n unshare --mount --net --pid --fork --kill-child=KILL');
 expect(execute).toContain('env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin LANG=C.UTF-8 /bin/bash "$work/prepared/run-legacy-recovery-linux.sh"');
 expect(execute).toContain('b.length>524288');expect(execute).not.toContain('$PWD/scripts/');expect(execute).not.toMatch(/curl|wget|git checkout|npm rebuild|npm install/);
 expect(prepare.length).toBeLessThan(21000);expect(execute.length).toBeLessThan(21000);
});
test.each(['main','A'.repeat(40),'a'.repeat(39),'a'.repeat(40)+'; unsafe'])('unbound SHA is rejected: %s',value=>{
 expect(()=>buildLegacyRecoveryWorkflow({candidateSha:value})).toThrow('RECOVERY_WORKFLOW_SHA');
});

test('actual generated manifest JavaScript emits parseable exact public digests',()=>{
 const area=path.join(root,'manifest');fs.mkdirSync(area);fs.mkdirSync(path.join(area,'prepared'));
 for(const file of ['node.tar.xz','typescript.tgz','native-verifier.cjs'])fs.writeFileSync(path.join(area,file),'SYNTHETIC_PUBLIC_'+file);
 fs.writeFileSync(path.join(area,'prepared','package.json'),'{}');
 const script=doc.jobs.prepare.steps[1].run.match(/<<'TRANSFER_MANIFEST'\n([\s\S]+?)\nTRANSFER_MANIFEST/)[1];
 execFileSync(process.execPath,['-',area,candidateSha],{input:script,stdio:['pipe','pipe','pipe']});
 const manifest=JSON.parse(fs.readFileSync(path.join(area,'transfer-manifest.json'),'utf8'));
 expect(manifest.candidateSha).toBe(candidateSha);expect(Object.keys(manifest.files)).toHaveLength(4);
 for(const [name,row]of Object.entries(manifest.files) as [string,any][])expect(hash(fs.readFileSync(path.join(area,name)))).toBe(row.sha256);
});

const ARCHIVE_FIXTURE=String.raw`import io,json,hashlib,tarfile,sys
target,kind,candidate=sys.argv[1:]
data={'node.tar.xz':b'PUBLIC_NODE_FIXTURE','typescript.tgz':b'PUBLIC_TYPESCRIPT_FIXTURE','native-verifier.cjs':b'PUBLIC_VERIFIER_FIXTURE','prepared/recovery-inputs.json':b'{}','prepared/run-legacy-recovery-linux.sh':b'SYNTHETIC_ONLY','prepared/account/app/src/foo.js':b'module.exports={synthetic:true}','prepared/gateway/app/src/answer-generation.v1.js':b'module.exports={synthetic:true}'}
if kind=='private-path': data['prepared/password.p12']=b'SYNTHETIC_NOT_A_KEY'
if kind=='traversal': data['../escape']=b'SYNTHETIC'
records={name:{'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()} for name,raw in data.items()}
if kind=='content-tamper': data['native-verifier.cjs']=b'X'+data['native-verifier.cjs'][1:]
manifest={'format':'legacy-recovery-public-transfer-v1','candidateSha':candidate,'helperRevision':'c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5','files':records}
data['transfer-manifest.json']=json.dumps(manifest).encode()
with tarfile.open(target,'w:gz') as tar:
    for name,raw in data.items():
        info=tarfile.TarInfo(name);info.size=len(raw);tar.addfile(info,io.BytesIO(raw))
    if kind=='symlink':
        info=tarfile.TarInfo('prepared/alias');info.type=tarfile.SYMTYPE;info.linkname='/outside';tar.addfile(info)
    if kind=='duplicate':
        info=tarfile.TarInfo('node.tar.xz');info.size=1;tar.addfile(info,io.BytesIO(b'X'))
    if kind=='extra-directory':
        info=tarfile.TarInfo('unexpected');info.type=tarfile.DIRTYPE;tar.addfile(info)
`;
function transfer(kind:string){
 const area=path.join(root,'archive-'+(++sequence));fs.mkdirSync(area);const archive=path.join(area,'public.tar.gz'),out=path.join(area,'output');fs.mkdirSync(out);
 execFileSync('python',['-B','-c',ARCHIVE_FIXTURE,archive,kind,candidateSha],{stdio:['ignore','pipe','pipe']});
 const result=spawnSync('python',['-B','-c',TRANSFER_VERIFY,archive,out,kind==='bundle-hash'?'0'.repeat(64):hash(fs.readFileSync(archive)),kind==='candidate'?'b'.repeat(40):candidateSha],{encoding:'utf8'});
 if(result.error)throw result.error;return{result,out};
}
test('actual embedded Python verifier accepts a bound regular-file fixture without running any payload',()=>{
 const {result,out}=transfer('valid');expect(result.status).toBe(0);expect(result.stdout).toContain('PUBLIC_TRANSFER_VERIFIED');expect(fs.readFileSync(path.join(out,'native-verifier.cjs'),'utf8')).toBe('PUBLIC_VERIFIER_FIXTURE');
});
test('entire real prepared Account/Gateway/toolkit file set passes generated JS manifest and Python transfer verification',()=>{
 const prep=require('../../scripts/recovery/prepareLegacyRecoveryLinux.cjs'),area=path.join(root,'real-public-set');fs.mkdirSync(area);
 const prepared=prep.makePreparation({repoRoot:process.cwd(),probe:fs.readFileSync('scripts/recovery/legacyRecoveryLinuxProbe.cjs','utf8')});
 prep.writePreparation(path.join(area,'prepared'),prepared);
 for(const name of ['node.tar.xz','typescript.tgz'])fs.writeFileSync(path.join(area,name),'PUBLIC_ARCHIVE_PLACEHOLDER_NOT_EXECUTED');
 fs.writeFileSync(path.join(area,'native-verifier.cjs'),fs.readFileSync('scripts/recovery/verifyLegacyNativeArchive.cjs'));
 const producer=doc.jobs.prepare.steps[1].run.match(/<<'TRANSFER_MANIFEST'\n([\s\S]+?)\nTRANSFER_MANIFEST/)[1];
 execFileSync(process.execPath,['-',area,candidateSha],{input:producer,stdio:['pipe','pipe','pipe']});
 const pack=String.raw`import pathlib,tarfile,sys
root=pathlib.Path(sys.argv[1])
with tarfile.open(root/'full.tar.gz','w:gz') as tar:
    for name in ('prepared','node.tar.xz','typescript.tgz','native-verifier.cjs','transfer-manifest.json'): tar.add(root/name,arcname=name)
`;
 execFileSync('python',['-B','-c',pack,area],{stdio:['ignore','pipe','pipe']});
 const archive=path.join(area,'full.tar.gz'),out=path.join(area,'received');fs.mkdirSync(out);
 const result=spawnSync('python',['-B','-c',TRANSFER_VERIFY,archive,out,hash(fs.readFileSync(archive)),candidateSha],{encoding:'utf8'});
 if(result.error)throw result.error;expect(result.status).toBe(0);expect(result.stdout).toContain('PUBLIC_TRANSFER_VERIFIED');
 expect(fs.readFileSync(path.join(out,'prepared/account/app/src/server/accounts/accountVerificationRuntime.js'))).toEqual(fs.readFileSync(path.join(area,'prepared/account/app/src/server/accounts/accountVerificationRuntime.js')));
});
test.each(['bundle-hash','candidate','private-path','traversal','content-tamper','symlink','duplicate','extra-directory'])('actual transfer verifier rejects %s and keeps partial evidence',kind=>{
 const {result}=transfer(kind);expect(result.status).not.toBe(0);expect(result.stdout).not.toContain('PUBLIC_TRANSFER_VERIFIED');
});
