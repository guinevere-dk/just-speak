import {createHash} from 'crypto';
import {existsSync, lstatSync, readFileSync, readdirSync, realpathSync} from 'fs';
import {join, relative} from 'path';
import {runSyntheticPcBackupDrill} from '../../scripts/recovery/syntheticPcBackupDrill';
jest.setTimeout(30000);
const hash=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
// Every generated fixture is retained. No existing input path or real vault is
// supplied, and neither this test nor the drill removes its failed evidence.
function files(root:string,dir=root):string[]{
 expect(realpathSync.native(dir)).toBe(dir);expect(lstatSync(dir).isSymbolicLink()).toBe(false);
 return readdirSync(dir).flatMap(name=>{const file=join(dir,name),st=lstatSync(file);expect(st.isSymbolicLink()).toBe(false);
  return st.isDirectory()?files(root,file):[relative(root,file)];});
}

test('two real synthetic SQLite services complete capture, encryption, exclusive PC copy and independent-receipt checks',async()=>{
 const result=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY'}),{report,fixtureRoot}=result;
 expect(report).toMatchObject({mode:'SYNTHETIC_ONLY',status:'SYNTHETIC_DRILL_PASS',phase:'complete',failureCode:null,
  keyBuffersCleared:true,fakeEscrow:'IN_MEMORY_TEST_ONLY',independentKeyCustodyVerified:false,productionWriterFenceVerified:false,
  realVaultConnectorImplemented:false,externalTransferConnectorImplemented:false,productionApproval:false,restoreExecuted:false,automaticResume:false,filesDeleted:0});
 expect(report.services).toHaveLength(2);expect(report.services[0]).toMatchObject({role:'account',rowsVerified:6,copiedFiles:9,keyCount:1,keyReproductionVerified:true});
 expect(report.services[1]).toMatchObject({role:'gateway',rowsVerified:1,copiedFiles:3,keyCount:0,keyEnvelopeSha256:null});
 expect(report.keyBufferCount).toBeGreaterThanOrEqual(5);expect(result.reportSha256).toBe(hash(JSON.stringify(report)));
 for(const role of ['account','gateway']){
  const encrypted=join(fixtureRoot,'encrypted',role,'snapshot'),received=join(fixtureRoot,'pc',role,'snapshot');
  expect(readdirSync(received).sort()).toEqual(readdirSync(encrypted).sort());
  for(const name of readdirSync(encrypted))expect(readFileSync(join(received,name))).toEqual(readFileSync(join(encrypted,name)));
 }
 const outputFiles=files(fixtureRoot);expect(outputFiles.length).toBe(38);
 expect(outputFiles.some(file=>/(?:key|password|secret)\.(?:txt|json|key|pem|p12)$/i.test(file))).toBe(false);
 const allCiphertext=Buffer.concat(outputFiles.filter(file=>file.startsWith('pc')).map(file=>readFileSync(join(fixtureRoot,file))));
 expect(allCiphertext.toString()).not.toContain('SYNTHETIC_ONLY_account');
 const published=JSON.stringify(report);expect(published).not.toContain(fixtureRoot);expect(published).not.toMatch(/[A-Za-z]:[\\/]|\/(?:Users|home)\/|sk-(?:proj|admin)-|BEGIN PRIVATE KEY/);
});

test('fake escrow failure is explicit and happens before creating or opening synthetic databases',async()=>{
 const {report,fixtureRoot}=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault:'escrow-readback-failure'});
 expect(report).toMatchObject({status:'SYNTHETIC_DRILL_FAILED',phase:'fake-key-custody',failureCode:'SYNTHETIC_PC_DRILL_FAKE_ESCROW_READBACK_FAILED',keyBuffersCleared:true});
 expect(report.services).toEqual([]);expect(readdirSync(fixtureRoot)).toEqual([]);expect(report.independentKeyCustodyVerified).toBe(false);
});

test.each(['unknown-source-file','protected-source-directory'] as const)('%s demonstrates the current real mixed-root execution blocker with no ignore override',async fault=>{
 const {report,fixtureRoot}=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault});
 expect(report).toMatchObject({status:'SYNTHETIC_DRILL_FAILED',phase:'account-capture',failureCode:'SQLITE_CAPTURE_FILE_SET_MISMATCH',keyBuffersCleared:true});
 expect(report.services).toEqual([]);expect(existsSync(join(fixtureRoot,'snapshots','account'))).toBe(false);
 const protectedEntry=join(fixtureRoot,'sources','account',fault==='protected-source-directory'?'secrets':'unclassified.bin');
 expect(existsSync(protectedEntry)).toBe(true);
 if(fault==='protected-source-directory')expect(readdirSync(protectedEntry)).toEqual([]);
});

test('losing second-service HOLD retains the completed first service but never marks the whole generation complete',async()=>{
 const {report,fixtureRoot}=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault:'hold-lost'});
 expect(report).toMatchObject({status:'SYNTHETIC_DRILL_FAILED',phase:'gateway-capture',failureCode:'SQLITE_CAPTURE_HOLD_NOT_VERIFIED',keyBuffersCleared:true,automaticResume:false});
 expect(report.services.map(service=>service.role)).toEqual(['account']);
 expect(existsSync(join(fixtureRoot,'pc','account','snapshot','complete.json'))).toBe(true);
 expect(existsSync(join(fixtureRoot,'snapshots','gateway'))).toBe(false);
});

test('partial encrypted transfer is retained and cannot receive a verified generation receipt',async()=>{
 const {report,fixtureRoot}=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault:'partial-transfer'});
 expect(report).toMatchObject({status:'SYNTHETIC_DRILL_FAILED',phase:'account-transfer',failureCode:'SYNTHETIC_PC_DRILL_SYNTHETIC_PARTIAL_TRANSFER',keyBuffersCleared:true,filesDeleted:0});
 expect(report.services).toEqual([]);expect(readdirSync(join(fixtureRoot,'pc','account','snapshot'))).toEqual(['0000.enc']);
 expect(existsSync(join(fixtureRoot,'encrypted','account','snapshot','complete.json'))).toBe(true);
 expect(existsSync(join(fixtureRoot,'snapshots','account','accounts.sqlite'))).toBe(true);
});

test.each(['ciphertext-tamper','key-envelope-tamper'] as const)('%s is rejected after the actual copy and all owned key buffers are cleared',async fault=>{
 const {report,fixtureRoot}=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault});
 expect(report).toMatchObject({status:'SYNTHETIC_DRILL_FAILED',phase:'account-verify',keyBuffersCleared:true,filesDeleted:0});
 expect(report.failureCode).toMatch(/^RECOVERY_KEYS_/);expect(report.services).toEqual([]);
 const tail=fault==='ciphertext-tamper'?join('snapshot','0000.enc'):'keys.enc';
 expect(readFileSync(join(fixtureRoot,'pc','account',tail))).not.toEqual(readFileSync(join(fixtureRoot,'encrypted','account',tail)));
 expect(existsSync(join(fixtureRoot,'sources','account','accounts.sqlite'))).toBe(true);
});

test('no production mode, caller source path, key, vault, transfer callback or unknown fault is accepted',async()=>{
 for(const value of [{mode:'PRODUCTION'},{mode:'SYNTHETIC_ONLY',sourceDirectory:'/var/data'},
  {mode:'SYNTHETIC_ONLY',key:Buffer.alloc(32)},{mode:'SYNTHETIC_ONLY',vault:()=>{}},
  {mode:'SYNTHETIC_ONLY',transfer:()=>{}},{mode:'SYNTHETIC_ONLY',fault:'arbitrary-code'}]){
  await expect(runSyntheticPcBackupDrill(value as any)).rejects.toThrow('MODE_OR_INPUT_INVALID');
 }
});

test('each call owns a new private fixture root and cannot reuse or overwrite earlier drill evidence',async()=>{
 const first=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault:'escrow-readback-failure'});
 const second=await runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault:'escrow-readback-failure'});
 expect(first.fixtureRoot).not.toBe(second.fixtureRoot);expect(first.report.generation).not.toBe(second.report.generation);
 expect(existsSync(first.fixtureRoot)).toBe(true);expect(existsSync(second.fixtureRoot)).toBe(true);
 expect(readdirSync(first.fixtureRoot)).toEqual([]);
});
