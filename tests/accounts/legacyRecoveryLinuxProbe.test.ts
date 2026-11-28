import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {execFileSync} from 'child_process';
const prep=require('../../scripts/recovery/prepareLegacyRecoveryLinux.cjs');
const probe=require('../../scripts/recovery/legacyRecoveryLinuxProbe.cjs');
const root=path.resolve('artifacts','linux-recovery-probe-'+Date.now()+'-'+process.pid);fs.mkdirSync(root);
const prepared=prep.makePreparation({repoRoot:process.cwd(),probe:fs.readFileSync('scripts/recovery/legacyRecoveryLinuxProbe.cjs','utf8')});
let index=0;
function emit(change?:(files:Record<string,string>)=>void){const p={...prepared,files:{...prepared.files}};change?.(p.files);const dir=path.join(root,'case-'+(++index));prep.writePreparation(dir,p);return dir;}

test('committed helper/source and exact input manifest bind both opt-in packages without executing runtime',()=>{
 const dir=emit(),checked=probe.verifyInput(dir,prepared.manifestSha256);
 expect(checked.manifest.helperRevision).toBe('c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5');
 expect(checked.manifest.actualRuntimeScope).toBe('GATEWAY_MOCK_AND_ACCOUNT_COLD_HOLD');
 for(const role of ['account','gateway']){const artifact=JSON.parse(checked.payload[role+'/artifact.json']);expect(artifact.operatorControl.protocol).toBe(1);
  expect(artifact.helperSources.every((s:any)=>s.revision===prep.HELPER_REVISION&&!s.workingSourceOverride)).toBe(true);
  expect(crypto.createHash('sha256').update(checked.payload[role+'/artifact.json']).digest('hex')).toBe(checked.manifest.artifacts[role]);}
 expect(checked.manifest.productionApproval).toBe(false);
});
test.each(['changed','extra','missing'])('%s public package is rejected before a toolkit import',kind=>{
 const dir=emit(files=>{if(kind==='changed')files['toolkit/scripts/recovery/legacyMaintenanceLauncher.js']+='\n';if(kind==='extra')files['extra.js']='throw Error("SHOULD_NOT_RUN")';if(kind==='missing')delete files['toolkit/scripts/recovery/recoveryKeyEnvelope.js'];});
 expect(()=>probe.verifyInput(dir,prepared.manifestSha256)).toThrow('RECOVERY_LINUX_');
});
test('wrong input identity, hardlinks and second preparation cannot replace evidence',()=>{
 const dir=emit();expect(()=>probe.verifyInput(dir,'0'.repeat(64))).toThrow('MANIFEST_SHA');
 fs.linkSync(path.join(dir,'package.json'),path.join(root,'preserved-public-link.json'));
 expect(()=>probe.verifyInput(dir,prepared.manifestSha256)).toThrow('FILE_BOUNDARY');
 expect(()=>prep.writePreparation(dir,prepared)).toThrow('NEW_OUTPUT_REQUIRED');
});
test('toolkit is public compiled closure with no npm install/CI execution or native require during loading',()=>{
 const checked=probe.verifyInput(emit(),prepared.manifestSha256),native=jest.fn(()=>{throw Error('NO_NATIVE_EXPECTED');}),graph=probe.loadGraph(checked,native);
 const launcher=graph.load('toolkit/scripts/recovery/legacyMaintenanceLauncher.js');
 expect(typeof launcher.verifyLegacyPackageDirectory).toBe('function');expect(native).not.toHaveBeenCalled();
 expect(graph.load('toolkit/scripts/recovery/legacyMaintenanceLauncher.js')).toBe(launcher);
 expect(()=>graph.load('toolkit/../../unexpected.js')).toThrow('MODULE');
});
test('derived runner preserves exact isolation/collector and changes only the reviewed entry call',()=>{
 const base=execFileSync('git',['cat-file','blob',prep.HELPER_REVISION+':scripts/recovery/runLegacyRuntimeLinux.sh'],{encoding:'utf8'});
 expect(prep.deriveRunner(base,prepared.manifestSha256)).toBe(prepared.runner);
 for(const boundary of ['mount --make-rprivate /','--no-new-privs --bounding-set=-all','test -z "$(ip route show table all)"','fs.constants.O_NOFOLLOW','s.size>524288','env -i PATH=/node/bin HOME=/home LANG=C.UTF-8'])expect(prepared.runner).toContain(boundary);
 expect(prepared.runner).toContain('--manifest-sha '+prepared.manifestSha256);
 expect(prepared.runner).not.toContain('/input/legacyRuntimeSmoke.cjs \\');
 expect(()=>prep.deriveRunner(base+'\n',prepared.manifestSha256)).toThrow('RUNNER_BINDING');
});
test('application network guard denies external fetch and socket before connecting',async()=>{
 const network=probe.networkBoundary();
 try{await expect(global.fetch('https://synthetic.invalid')).rejects.toThrow('NETWORK_DENIED');
  const net=require('net');expect(()=>new net.Socket().connect({host:'203.0.113.1',port:443})).toThrow('NETWORK_DENIED');
  expect(network.snapshot()).toMatchObject({denied:2,externalRequestsSent:0});
 }finally{network.restore();}
});
test('real CLI refuses wrong arguments and non-Linux platform before any runtime/fixture access',async()=>{
 await expect(probe.main([])).rejects.toThrow('CLI');
 if(process.platform!=='linux')await expect(probe.main(['--manifest-sha',prepared.manifestSha256,'--report','/out/runtime.json'])).rejects.toThrow('RUNTIME');
});
