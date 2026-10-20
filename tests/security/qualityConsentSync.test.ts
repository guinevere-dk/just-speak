import Database from 'better-sqlite3';
import {mkdtempSync,rmSync} from 'fs';import {join} from 'path';import {tmpdir} from 'os';
import {NodeDatabaseAdapter} from '../../src/data/nodeDatabase';import {migrateDatabase} from '../../src/data/migrations';
import {getQualityConsent,setQualityConsent,uploadQualityCaseIfConsented} from '../../src/services/qualitySignalService';
import {qualityConsentStatusCopy} from '../../src/config/qualitySignal';import {GatewayTransport} from '../../src/ai/adapters/gatewayTransport';
import {createVaultDatabase} from '../../src/accounts/learningAccess';import {vaultFixture,accountA,accountB} from '../accounts/fixture';
afterEach(()=>jest.restoreAllMocks());
test('failed remote withdrawal keeps durable local OFF across reopen and never claims server deletion',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'verory-quality-sync-')),file=join(dir,'synthetic.sqlite');let raw=new Database(file),db=new NodeDatabaseAdapter(raw);
 const remote=jest.spyOn(GatewayTransport.prototype,'json').mockRejectedValue(Error('PRIVATE_NETWORK_DETAIL'));
 try{await migrateDatabase(db);await db.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)',['test','Synthetic','now','now']);
 await db.runAsync('INSERT INTO quality_improvement_consents VALUES(?,?,?,?,?)',['test',1,0,'allowed','before']);
 const saved=await setQualityConsent(db,'test',false,false);expect(saved).toMatchObject({text_allowed:0,remote_status:'unconfirmed'});
 expect(qualityConsentStatusCopy(saved)).toContain('서버 철회·삭제 여부는 아직 미확인');expect(JSON.stringify(saved)).not.toContain('PRIVATE_NETWORK_DETAIL');
 raw.close();raw=new Database(file);db=new NodeDatabaseAdapter(raw);const reopened=await getQualityConsent(db,'test');
 expect(reopened).toMatchObject({text_allowed:0,remote_status:'unconfirmed'});expect(await uploadQualityCaseIfConsented(db,'test','not-a-record')).toBe(false);
 remote.mockResolvedValue({text_allowed:false,audio_allowed:false});expect(await setQualityConsent(db,'test',false,false)).toMatchObject({remote_status:'confirmed'});
 expect(remote.mock.calls.at(-1)).toEqual(['/api/v1/quality/consent',{text_allowed:false,audio_allowed:false}]);
 expect((await db.getFirstAsync<any>('PRAGMA user_version')).user_version).toBe(8);
 }finally{raw.close();rmSync(dir,{recursive:true,force:true});}
});
test.each([{}, {text_allowed:true,audio_allowed:false},{text_allowed:'false',audio_allowed:false}])('missing, mismatched or malformed remote receipt is unconfirmed',async response=>{
 const raw=new Database(':memory:'),db=new NodeDatabaseAdapter(raw);try{await migrateDatabase(db);await db.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)',['test','Synthetic','now','now']);
 jest.spyOn(GatewayTransport.prototype,'json').mockResolvedValue(response);expect(await setQualityConsent(db,'test',false,false)).toMatchObject({remote_status:'unconfirmed',text_allowed:0});
 }finally{raw.close();}
});
test('account choice remains owner-local, does not enable research transport, and preserves learning/audio',async()=>{
 const f=await vaultFixture(),remote=jest.spyOn(GatewayTransport.prototype,'json');try{
 const a=await f.claim(accountA),hash=f.hash(),before=await a.learning.getAnswerItems();const dbA=createVaultDatabase(a);
 expect(await setQualityConsent(dbA,a.snapshot.profileId,true,false)).toMatchObject({text_allowed:1,remote_status:'local_only'});
 const b=await f.claim(accountB,'separate'),dbB=createVaultDatabase(b);expect(await getQualityConsent(dbB,b.snapshot.profileId)).toMatchObject({text_allowed:0,remote_status:'local_only'});
 const again=await f.coordinator.login(accountA);expect(await getQualityConsent(createVaultDatabase(again),again.snapshot.profileId)).toMatchObject({text_allowed:1});
 expect(await again.learning.getAnswerItems()).toEqual(before);expect(f.hash()).toBe(hash);expect(remote).not.toHaveBeenCalled();
 }finally{f.close();}
});
