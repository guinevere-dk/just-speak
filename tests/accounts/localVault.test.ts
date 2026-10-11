import Database from 'better-sqlite3';
import { unlinkSync, writeFileSync, linkSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { randomUUID } from 'crypto';
import { vaultFixture, accountA, accountB } from './fixture';
import { NodeVaultMarker, openNodeVaultRegistry } from '../../src/accounts/nodeVaultStorage';
import { NodeDatabaseAdapter } from '../../src/data/nodeDatabase';
import { LocalVaultRegistry } from '../../src/accounts/localVaultRegistry';
import { ACCOUNT_VAULT_ENABLED } from '../../src/accounts/contracts';

let fixture:Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async()=>{fixture=await vaultFixture();});
afterEach(()=>fixture.close());
test('claim/logout/B/login/A restore preserves every DB8 learning row, ID, reveal and original byte hash',async()=>{
  const before=await fixture.snapshot(),hash=fixture.hash();
  const guest=await fixture.coordinator.guest();
  expect(await fixture.storage.registry.guestRecordCount()).toBe(1);
  expect((await guest.learning.getAnswerItems())[0].id).toBe('baseline');
  const a=await fixture.claim();
  expect(a.snapshot.profileId).toBe(guest.snapshot.profileId);
  await expect(guest.learning.getLearningRecordById('baseline')).rejects.toThrow('VAULT_SESSION_STALE');
  expect((await a.learning.getFeedbackRevealState('baseline'))?.progress_index).toBe(2);
  const freshGuest=await fixture.coordinator.logout();
  expect(await freshGuest.learning.getAnswerItems()).toEqual([]);
  await expect(freshGuest.learning.getLearningRecordById('baseline')).rejects.toThrow('VAULT_ACCESS_DENIED');
  const b=await fixture.claim(accountB,'separate');
  expect(await b.learning.getAnswerItems()).toEqual([]);
  await expect(b.learning.getAudioAssetById(fixture.f.audio.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  const restored=await fixture.coordinator.login(accountA);
  expect((await restored.learning.getLearningRecordById('baseline')).note_id).toBe(fixture.f.note.id);
  expect((await restored.learning.getPracticeHistory(fixture.f.note.id)).attempts).toHaveLength(1);
  expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
  expect((await fixture.db.getFirstAsync<{user_version:number}>('PRAGMA user_version'))!.user_version).toBe(8);
  expect(ACCOUNT_VAULT_ENABLED).toBe(false);
});
test('declined guest connection stays guest; returning account never automatically imports later guest notes',async()=>{
  const a=await fixture.claim(accountA,'separate');expect(await a.learning.getAnswerItems()).toEqual([]);
  const guest=await fixture.coordinator.logout();expect((await guest.learning.getAnswerItems())[0].id).toBe('baseline');
  expect((await fixture.coordinator.login(accountA)).snapshot.profileId).toBe(a.snapshot.profileId);
});
test('restart restores ownership and hides claimed notes without modifying learning rows',async()=>{
  const a=await fixture.claim(),before=await fixture.snapshot();
  const restarted=await fixture.reopen();
  expect(await (await restarted.guest()).learning.getAnswerItems()).toEqual([]);
  expect((await restarted.login(accountA)).snapshot.profileId).toBe(a.snapshot.profileId);
  expect(await fixture.snapshot()).toBe(before);
});
test('no explicit decision and stale count/revision cannot claim guest data',async()=>{
  await expect(fixture.coordinator.login(accountA)).rejects.toThrow('VAULT_EXPLICIT_DECISION_REQUIRED');
  const g=await fixture.storage.registry.guest();
  await expect(fixture.coordinator.login(accountA,{kind:'connect',expectedGuestProfileId:g.profileId,expectedRevision:g.revision,expectedRecordCount:99})).rejects.toThrow('VAULT_CONNECTION_DECISION_STALE');
  expect(await fixture.storage.registry.account(accountA)).toBeNull();
  expect((await (await fixture.coordinator.guest()).learning.getAnswerItems())[0].id).toBe('baseline');
  await fixture.claim();
  await expect(fixture.coordinator.login(accountB,{kind:'connect',expectedGuestProfileId:g.profileId,expectedRevision:g.revision,expectedRecordCount:1})).rejects.toThrow('VAULT_CONNECTION_DECISION_STALE');
  expect(await fixture.storage.registry.account(accountB)).toBeNull();
});
test('interruption after profile creation/before registry commit leaves only an invisible empty profile; retry claims once',async()=>{
  const native=new Database(fixture.storage.registryPath);
  native.exec("CREATE TRIGGER synthetic_claim_interrupt BEFORE UPDATE ON vault_bindings BEGIN SELECT RAISE(ABORT,'synthetic interrupt'); END");
  // Exact schema rejects unexpected objects before any claim is made.
  await expect(fixture.claim()).rejects.toThrow('VAULT_REGISTRY_SCHEMA_INVALID');
  native.exec('DROP TRIGGER synthetic_claim_interrupt');native.close();
  const guest=await fixture.storage.registry.guest();
  // A failing learning profile insert simulates interruption before metadata.
  const original=fixture.db.withExclusiveTransactionAsync.bind(fixture.db);
  const spy=jest.spyOn(fixture.db,'withExclusiveTransactionAsync').mockImplementationOnce(async()=>{throw Error('synthetic interrupted creation');});
  await expect(fixture.claim()).rejects.toThrow('synthetic interrupted creation');spy.mockRestore();
  expect(fixture.db.withExclusiveTransactionAsync).toBeDefined();
  expect((await fixture.storage.registry.guest()).profileId).toBe(guest.profileId);
  const a=await fixture.claim();
  expect((await fixture.coordinator.login(accountA)).snapshot.profileId).toBe(a.snapshot.profileId);
  expect((await original(db=>db.getAllAsync('SELECT * FROM user_question_notes')))).toHaveLength(1);
});
test.each(['marker','store','schema','foreign-reference'] as const)('missing/corrupt %s fails closed after initialization',async kind=>{
  await fixture.claim();fixture.storage.close();
  if(kind==='marker')unlinkSync(fixture.storage.markerPath);
  if(kind==='store')unlinkSync(fixture.storage.registryPath);
  if(kind==='schema'){const db=new Database(fixture.storage.registryPath);db.pragma('user_version=9');db.close();}
  if(kind==='foreign-reference'){const db=new Database(fixture.storage.registryPath);db.pragma('foreign_keys=OFF');db.prepare('UPDATE vault_bindings SET profile_id=? WHERE owner_key!=?').run('unknown-profile','guest');db.close();}
  await expect(openNodeVaultRegistry(fixture.root,fixture.db,randomUUID)).rejects.toThrow();
  // Test closes storage itself because the factory never returned an opened replacement.
  expect((await fixture.db.getAllAsync('SELECT * FROM question_learning_records'))).toHaveLength(1);
});
test('bootstrap with initialized marker and empty registry never labels old data guest again',async()=>{
  const native=new Database(':memory:');const registry=new NodeDatabaseAdapter(native);
  await expect(LocalVaultRegistry.open(registry,fixture.db,{read:async()=> 'synthetic-initialized',writeOnce:async()=>{throw Error('must not write');}},randomUUID)).rejects.toThrow('VAULT_REGISTRY_MISSING_OR_INTERRUPTED');
  native.close();
});
test('nonisolated learning path and linked registry paths reject without changing DB8',async()=>{
  const other=join(fixture.root,'linked');linkSync(fixture.storage.registryPath,other);
  await expect(openNodeVaultRegistry(fixture.root,fixture.db,randomUUID)).rejects.toThrow('VAULT_STORAGE_PATH_UNSAFE');
  unlinkSync(other);
  await expect(LocalVaultRegistry.open(fixture.db,fixture.db,{read:async()=>null,writeOnce:async()=>{}},randomUUID)).rejects.toThrow('VAULT_REGISTRY_NOT_ISOLATED');
});
test('corrupt marker JSON denies reopen rather than creating another guest',async()=>{
  writeFileSync(fixture.storage.markerPath,'not JSON');
  await expect(fixture.coordinator.guest()).rejects.toThrow();
});
test.each([false,true])('interrupted claim (automatic=%s) rolls back ownership writes; restart retry succeeds once',async automatic=>{
  const native=new Database(fixture.storage.registryPath),adapter=new NodeDatabaseAdapter(native);
  native.pragma('foreign_keys=ON');
  const registry=await LocalVaultRegistry.open(adapter,fixture.db,new NodeVaultMarker(fixture.storage.markerPath),randomUUID);
  const guest=await registry.guest(),before=await fixture.snapshot();
  const original=adapter.runAsync.bind(adapter);
  const spy=jest.spyOn(adapter,'runAsync').mockImplementation(async(sql,params)=>{
    if(sql==='INSERT INTO vault_bindings VALUES(?,?)')throw Error('synthetic interruption after ownership update');
    return original(sql,params);
  });
  try {
    const decision={kind:'connect' as const,expectedGuestProfileId:guest.profileId,expectedRevision:guest.revision,expectedRecordCount:1};
    const claim=()=>automatic?registry.establishAccountAutomatically(accountA,()=>{}):registry.establishAccount(accountA,decision);
    await expect(claim()).rejects.toThrow('synthetic interruption');spy.mockRestore();
    expect(await registry.account(accountA)).toBeNull();expect((await registry.guest()).profileId).toBe(guest.profileId);
    expect(await fixture.snapshot()).toBe(before);
    expect((await fixture.db.getAllAsync('SELECT * FROM local_profiles'))).toHaveLength(2);
    const reopened=await LocalVaultRegistry.open(adapter,fixture.db,new NodeVaultMarker(fixture.storage.markerPath),randomUUID);
    const recovered=automatic?await reopened.establishAccountAutomatically(accountA,()=>{}):await reopened.establishAccount(accountA,decision);
    expect(recovered.profileId).toBe(guest.profileId);
    expect((await claim()).profileId).toBe(recovered.profileId);
    expect((await fixture.db.getAllAsync('SELECT * FROM local_profiles'))).toHaveLength(3);
  } finally {spy.mockRestore();native.close();}
});
test('automatic concurrent A/B claims allocate distinct scopes and repeated callbacks never rebind guest data',async()=>{
  const registry=fixture.storage.registry,guest=await registry.guest(),before=await fixture.snapshot(),hash=fixture.hash();
  const [a,b]=await Promise.all([registry.establishAccountAutomatically(accountA,()=>{}),registry.establishAccountAutomatically(accountB,()=>{})]);
  expect(a.profileId).not.toBe(b.profileId);expect([a.profileId,b.profileId].filter(id=>id===guest.profileId)).toHaveLength(1);
  const revision=(await registry.guest()).revision;
  const duplicates=await Promise.all([registry.establishAccountAutomatically(accountA,()=>{}),registry.establishAccountAutomatically(accountA,()=>{})]);
  expect(duplicates.map(v=>v.profileId)).toEqual([a.profileId,a.profileId]);expect((await registry.guest()).revision).toBe(revision);
  expect(await fixture.snapshot()).toBe(before);expect(fixture.hash()).toBe(hash);
});
test('an invalidated callback aborts the automatic binding transaction after the ownership write',async()=>{
  const native=new Database(fixture.storage.registryPath),adapter=new NodeDatabaseAdapter(native);native.pragma('foreign_keys=ON');
  const registry=await LocalVaultRegistry.open(adapter,fixture.db,new NodeVaultMarker(fixture.storage.markerPath),randomUUID),guest=await registry.guest();
  let stale=false;const run=adapter.runAsync.bind(adapter);
  const spy=jest.spyOn(adapter,'runAsync').mockImplementation(async(sql,params)=>{
    const result=await run(sql,params);if(sql.startsWith('UPDATE vault_bindings SET owner_key='))stale=true;return result;
  });
  try{
    await expect(registry.establishAccountAutomatically(accountA,()=>{if(stale)throw Error('VAULT_SESSION_STALE');})).rejects.toThrow('VAULT_SESSION_STALE');
    spy.mockRestore();expect(await registry.account(accountA)).toBeNull();expect((await registry.guest()).profileId).toBe(guest.profileId);
    expect((await registry.establishAccountAutomatically(accountA,()=>{})).profileId).toBe(guest.profileId);
  }finally{spy.mockRestore();native.close();}
});
test('concurrent A/B decisions cannot claim the same guest; duplicate same-account calls remain idempotent',async()=>{
  const g=await fixture.storage.registry.guest();
  const decision={kind:'connect' as const,expectedGuestProfileId:g.profileId,expectedRevision:g.revision,expectedRecordCount:1};
  const results=await Promise.allSettled([fixture.storage.registry.establishAccount(accountA,decision),fixture.storage.registry.establishAccount(accountB,decision)]);
  expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect(results.filter(r=>r.status==='rejected')).toHaveLength(1);
  const winner=await fixture.storage.registry.account(accountA)?accountA:accountB;
  const duplicates=await Promise.all([fixture.storage.registry.establishAccount(winner,decision),fixture.storage.registry.establishAccount(winner,decision)]);
  expect(duplicates[0].profileId).toBe(g.profileId);expect(duplicates[1].profileId).toBe(g.profileId);
});
