import {createHash, randomBytes} from 'crypto';
import {chmodSync, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, symlinkSync, writeFileSync, promises as fsp} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {encryptSnapshot} from '../../scripts/recovery/encryptedSnapshot';
import {OpenRecoveryKeyEnvelopeInput, RecoveryKeyEnvelopeBinding, RecoveryKeyMaterial, sealRecoveryKeyEnvelope, verifyRecoveryKeyEnvelope, verifyTransferredRecoveryPackage, withOpenedRecoveryKeys} from '../../scripts/recovery/recoveryKeyEnvelope';
const hash=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const roots:string[]=[];
function fixture(){
  const root=realpathSync.native(mkdtempSync(join(tmpdir(),'key-envelope-fixture-')));roots.push(root);chmodSync(root,0o700);
  const binding:RecoveryKeyEnvelopeBinding={generation:'synthetic-g1',sourceSha:'a'.repeat(40),inventorySha256:'b'.repeat(64)};
  const keys:RecoveryKeyMaterial[]=[{family:'results',generation:'k-1',key:randomBytes(32)},{family:'billing',generation:'k-2',key:randomBytes(32)}];
  const input={file:join(root,'keys.enc'),wrappingKey:randomBytes(32),binding,keys,mode:'synthetic-only' as const};
  const open=(sha256:string):OpenRecoveryKeyEnvelopeInput=>({...input,expectedKeys:keys.map(({family,generation})=>({family,generation})),trustedSha256:sha256});
  return{root,input,open};
}
// Newly created synthetic ciphertext/evidence is retained, including failures.

test('in-memory keys authenticate and reproduce exactly, without plaintext files or caller-key mutation',async()=>{
  const f=fixture(),before=f.input.keys.map(e=>Buffer.from(e.key)),wrapping=Buffer.from(f.input.wrappingKey);
  const receipt=await sealRecoveryKeyEnvelope(f.input);
  expect(receipt).toMatchObject({status:'KEY_ENVELOPE_SEALED',keyCount:2,plaintextFilesCreated:0,wrappingKeyStored:false,productionApproval:false});
  expect(receipt.sha256).toBe(hash(readFileSync(f.input.file)));expect(receipt.bytes).toBe(statSync(f.input.file).size);
  expect(readdirSync(f.root)).toEqual(['keys.enc']);
  const ciphertext=readFileSync(f.input.file);for(const key of [...before,wrapping])expect(ciphertext.includes(key)).toBe(false);
  expect(ciphertext.toString()).not.toContain('billing');expect(ciphertext.toString()).not.toContain('synthetic-g1');
  let received:readonly RecoveryKeyMaterial[]=[];
  const value=await withOpenedRecoveryKeys(f.open(receipt.sha256),async keys=>{received=keys;for(const key of keys)expect(key.key).toEqual(f.input.keys.find(e=>e.family===key.family)!.key);return'REPRODUCED_IN_MEMORY';});
  expect(value).toBe('REPRODUCED_IN_MEMORY');for(const key of received)expect(key.key).toEqual(Buffer.alloc(32));
  expect(f.input.wrappingKey).toEqual(wrapping);f.input.keys.forEach((key,i)=>expect(key.key).toEqual(before[i]));
});

test('callback failure zeroes plaintext buffers and emits no callback message or secret',async()=>{
  const f=fixture(),receipt=await sealRecoveryKeyEnvelope(f.input);let captured:readonly RecoveryKeyMaterial[]=[];
  await expect(withOpenedRecoveryKeys(f.open(receipt.sha256),async keys=>{captured=keys;throw Error('SYNTHETIC_SECRET_TEXT_DO_NOT_EMIT');})).rejects.toThrow(/^RECOVERY_KEYS_IO_OR_AUTHENTICATION_FAILED$/);
  expect(captured).toHaveLength(2);for(const key of captured)expect(key.key).toEqual(Buffer.alloc(32));
});

test.each(['wrong-key','binding','inventory','incomplete','extra','receipt','tamper','truncate','append'])('rejects %s without decrypted files or callback invocation',async kind=>{
  const f=fixture(),receipt=await sealRecoveryKeyEnvelope(f.input),input=f.open(receipt.sha256),callback=jest.fn(async()=>{});
  if(kind==='wrong-key')input.wrappingKey=randomBytes(32);
  if(kind==='binding')input.binding={...input.binding,generation:'different'};
  if(kind==='inventory')input.binding={...input.binding,inventorySha256:'c'.repeat(64)};
  if(kind==='incomplete')input.expectedKeys=input.expectedKeys.slice(0,1);
  if(kind==='extra')input.expectedKeys=[...input.expectedKeys,{family:'legal',generation:'k-3'}];
  if(kind==='receipt')input.trustedSha256='0'.repeat(64);
  if(kind==='tamper'){const data=readFileSync(input.file);data[15]^=1;writeFileSync(input.file,data);input.trustedSha256=hash(data);}
  if(kind==='truncate')writeFileSync(input.file,Buffer.alloc(20));
  if(kind==='append')writeFileSync(input.file,Buffer.concat([readFileSync(input.file),Buffer.from('extra')]));
  await expect(withOpenedRecoveryKeys(input,callback)).rejects.toThrow(/^RECOVERY_KEYS_/);expect(callback).not.toHaveBeenCalled();expect(readdirSync(f.root)).toEqual(['keys.enc']);
});

test('changed ciphertext during callback fails and zeroes opened buffers',async()=>{
  const f=fixture(),receipt=await sealRecoveryKeyEnvelope(f.input);let captured:readonly RecoveryKeyMaterial[]=[];
  await expect(withOpenedRecoveryKeys(f.open(receipt.sha256),async keys=>{captured=keys;const content=readFileSync(f.input.file);content[20]^=1;writeFileSync(f.input.file,content);})).rejects.toThrow('FILE_CHANGED');
  for(const key of captured)expect(key.key).toEqual(Buffer.alloc(32));
});

test('random nonce separates otherwise identical envelopes and collision never overwrites output',async()=>{
  const f=fixture(),first=await sealRecoveryKeyEnvelope(f.input),before=readFileSync(f.input.file);
  await expect(sealRecoveryKeyEnvelope(f.input)).rejects.toThrow(/^RECOVERY_KEYS_/);expect(readFileSync(f.input.file)).toEqual(before);
  const second=await sealRecoveryKeyEnvelope({...f.input,file:join(f.root,'second.enc')});expect(second.sha256).not.toBe(first.sha256);
});

test('fsync failure retains ciphertext evidence but returns no successful key receipt',async()=>{
  const f=fixture(),original=fsp.open.bind(fsp),spy=jest.spyOn(fsp,'open').mockImplementation(async(...args:Parameters<typeof fsp.open>)=>{
    const opened=await original(...args);if(String(args[0])===f.input.file)opened.sync=async()=>{throw Error('SYNTHETIC_FSYNC');};return opened;
  });
  try{await expect(sealRecoveryKeyEnvelope(f.input)).rejects.toThrow('IO_OR_AUTHENTICATION_FAILED');expect(existsSync(f.input.file)).toBe(true);expect(statSync(f.input.file).size).toBeGreaterThan(28);}
  finally{spy.mockRestore();}
});

test.each(['duplicate','unknown-family','bad-generation','short-key','short-wrapper','empty','extra-property'])('invalid %s is rejected before creating output',async kind=>{
  const f=fixture();
  if(kind==='duplicate')f.input.keys.push(f.input.keys[0]);
  if(kind==='unknown-family')(f.input.keys[0] as any).family='openai-api';
  if(kind==='bad-generation')(f.input.keys[0] as any).generation='../private';
  if(kind==='short-key')f.input.keys[0].key=Buffer.alloc(31);
  if(kind==='short-wrapper')f.input.wrappingKey=Buffer.alloc(31);
  if(kind==='empty')f.input.keys=[];
  if(kind==='extra-property')(f.input.keys[0] as any).secretName='not-allowed';
  await expect(sealRecoveryKeyEnvelope(f.input)).rejects.toThrow(/^RECOVERY_KEYS_/);expect(existsSync(f.input.file)).toBe(false);
});

test('seal snapshots mutable caller inputs before asynchronous filesystem work',async()=>{
  const f=fixture(),expected=f.input.keys.map(e=>({...e,key:Buffer.from(e.key)})),originalWrapping=Buffer.from(f.input.wrappingKey),binding={...f.input.binding};
  const work=sealRecoveryKeyEnvelope(f.input);f.input.wrappingKey.fill(0);f.input.keys.forEach(e=>e.key.fill(0));(f.input.binding as any).generation='changed';
  const receipt=await work;
  await withOpenedRecoveryKeys({...f.open(receipt.sha256),binding,wrappingKey:originalWrapping},async keys=>{for(const key of keys)expect(key.key).toEqual(expected.find(e=>e.family===key.family)!.key);});
});

test('hardlinked envelope and linked parent are rejected without touching existing ciphertext',async()=>{
  const f=fixture(),receipt=await sealRecoveryKeyEnvelope(f.input);linkSync(f.input.file,join(f.root,'retained-hardlink.enc'));
  await expect(verifyRecoveryKeyEnvelope(f.open(receipt.sha256))).rejects.toThrow('PATH_BOUNDARY');
  const g=fixture(),target=join(g.root,'private'),alias=join(g.root,'alias');mkdirSync(target,{mode:0o700});symlinkSync(target,alias,process.platform==='win32'?'junction':'dir');
  await expect(sealRecoveryKeyEnvelope({...g.input,file:join(alias,'keys.enc')})).rejects.toThrow('PATH_BOUNDARY');expect(existsSync(join(target,'keys.enc'))).toBe(false);
});

test('PC receiver authenticates copied encrypted snapshot and key envelope against independent receipts',async()=>{
  const f=fixture(),source=join(f.root,'source'),cipher=join(f.root,'cipher'),received=join(f.root,'pc-cipher');mkdirSync(source,{mode:0o700});
  const original=Buffer.from('SYNTHETIC_DATA_NOT_A_LIVE_DB');writeFileSync(join(source,'accounts.sqlite'),original,{flag:'wx',mode:0o600});const snapshotKey=randomBytes(32);
  const snapshot=await encryptSnapshot({sourceDirectory:source,outputDirectory:cipher,key:snapshotKey,generation:f.input.binding.generation,sourceSha:f.input.binding.sourceSha,
    files:[{file:'accounts.sqlite',bytes:original.length,sha256:hash(original)}]});
  const keyReceipt=await sealRecoveryKeyEnvelope(f.input);mkdirSync(received,{mode:0o700});for(const name of readdirSync(cipher))copyFileSync(join(cipher,name),join(received,name));
  const receiverKeys=join(f.root,'pc-keys.enc');copyFileSync(f.input.file,receiverKeys);
  const input={snapshotDirectory:received,snapshotKey,trustedSnapshotReceiptSha256:snapshot.receiptSha256,keyEnvelope:{...f.open(keyReceipt.sha256),file:receiverKeys}};
  expect(await verifyTransferredRecoveryPackage(input)).toMatchObject({status:'TRANSFER_BYTES_VERIFIED_NOT_RESTORE',snapshotFiles:1,keyCount:2,restoreExecuted:false,independentFreshnessVerified:false,productionApproval:false});
  renameSync(join(received,'0000.enc'),join(f.root,'retained-missing.enc'));
  await expect(verifyTransferredRecoveryPackage(input)).rejects.toThrow(/^RECOVERY_KEYS_/);
});

test('receiver refuses generation mismatch even when both independent ciphertext receipts are individually valid',async()=>{
  const f=fixture(),source=join(f.root,'source'),cipher=join(f.root,'cipher');mkdirSync(source);writeFileSync(join(source,'store.sqlite'),'SYNTHETIC');const snapshotKey=randomBytes(32);
  const snapshot=await encryptSnapshot({sourceDirectory:source,outputDirectory:cipher,key:snapshotKey,generation:'other-generation',sourceSha:f.input.binding.sourceSha,
    files:[{file:'store.sqlite',bytes:9,sha256:hash('SYNTHETIC')}]});
  const receipt=await sealRecoveryKeyEnvelope(f.input);
  await expect(verifyTransferredRecoveryPackage({snapshotDirectory:cipher,snapshotKey,trustedSnapshotReceiptSha256:snapshot.receiptSha256,keyEnvelope:f.open(receipt.sha256)})).rejects.toThrow('TRANSFER_BINDING_MISMATCH');
});

(process.platform==='linux'?test:test.skip)('native Linux private owner/modes are enforced for envelope and receiver directory',async()=>{
  const f=fixture(),input={...f.input,mode:'linux-private' as const},receipt=await sealRecoveryKeyEnvelope(input);expect(statSync(input.file).mode&0o777).toBe(0o600);
  expect((await verifyRecoveryKeyEnvelope({...f.open(receipt.sha256),mode:'linux-private'})).keyCount).toBe(2);
  chmodSync(input.file,0o644);await expect(verifyRecoveryKeyEnvelope({...f.open(receipt.sha256),mode:'linux-private'})).rejects.toThrow('PRIVATE_BOUNDARY');
  const g=fixture();chmodSync(g.root,0o755);await expect(sealRecoveryKeyEnvelope({...g.input,mode:'linux-private'})).rejects.toThrow('PRIVATE_BOUNDARY');expect(existsSync(g.input.file)).toBe(false);
});
