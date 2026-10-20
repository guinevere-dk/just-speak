jest.mock('expo-sqlite/kv-store',()=>({__esModule:true,default:{getItemAsync:jest.fn(async(k:string)=>mockKv.get(k)??null),setItemAsync:jest.fn(async(k:string,v:string)=>{mockKv.set(k,v);})}}));
const mockKv=new Map<string,string>();
import {aiDataDisclosure,requireCurrentDisclosure} from '../../src/services/aiDataDisclosure';
import {activateGatewaySession,bindAccountGateway} from '../../src/accounts/gatewaySession';
import {GatewayTransport} from '../../src/ai/adapters/gatewayTransport';
import {vaultFixture,accountA,accountB} from '../accounts/fixture';
afterEach(()=>{activateGatewaySession(null);mockKv.clear();jest.restoreAllMocks();});
import {createDisclosureAcknowledgement,DisclosureActionGate} from '../../src/services/aiDataDisclosure';
import {AI_DATA_DISCLOSURE_VERSION as version} from '../../src/config/aiDataDisclosure';
const fixture=()=>{const data=new Map<string,string>();const storage={getItemAsync:jest.fn(async(k:string)=>data.get(k)??null),setItemAsync:jest.fn(async(k:string,v:string)=>{data.set(k,v);})};
 let active=true;const scope=(key:string)=>({key,assertActive:()=>{if(!active)throw Error('SYNTHETIC_STALE');}});
 const ack=(key:string)=>(createDisclosureAcknowledgement as any)(storage,scope(key));return {data,storage,ack,invalidate:()=>{active=false;}};};
const deferred=()=>{let resolve!:()=>void;const promise=new Promise<void>(r=>{resolve=r;});return {resolve,promise};};
test('guest and account A acknowledgement never authorizes account B, including a copied record',async()=>{
 const f=fixture(),guest=f.ack('guest:local'),a=f.ack('account:a'),b=f.ack('account:b');
 await guest.acknowledge();expect(await a.readVersion()).toBeNull();await a.acknowledge();expect(await b.readVersion()).toBeNull();
 expect(await f.ack('account:a').readVersion()).toBe(version);
 const rows=[...f.data.entries()],aRow=rows.find(([key])=>key.endsWith('account:a'))!;
 f.data.set(aRow[0].replace('account:a','account:b'),aRow[1]);expect(await b.readVersion()).toBeNull();
});
test('legacy global confirmation is not promoted into an account',async()=>{
 const f=fixture();await createDisclosureAcknowledgement(f.storage).acknowledge();expect(await f.ack('account:a').readVersion()).toBeNull();
});
test('invalidation during durable save never authorizes a late pending action or a different account',async()=>{
 const f=fixture(),hold=deferred(),action=jest.fn(async()=>{}),states:any[]=[];const gate=new DisclosureActionGate(f.ack('account:a'),s=>states.push(s));
 await gate.run(action);f.storage.setItemAsync.mockImplementationOnce(async(k:string,v:string)=>{await hold.promise;f.data.set(k,v);});
 const work=gate.confirm();f.invalidate();hold.resolve();await work;expect(action).not.toHaveBeenCalled();expect(states.at(-1).phase).toBe('prompt');
});
test('invalidated scope is rejected before any storage read or write',async()=>{
 const f=fixture(),ack=f.ack('account:a');f.invalidate();await expect(ack.acknowledge()).rejects.toBeDefined();await expect(ack.readVersion()).rejects.toBeDefined();
 expect(f.storage.getItemAsync).not.toHaveBeenCalled();expect(f.storage.setItemAsync).not.toHaveBeenCalled();
});

test('inline feedback acknowledgement cannot continue after its initiating account is invalidated',async()=>{
 const f=fixture(),hold=deferred(),action=jest.fn(async()=>{}),gate=new DisclosureActionGate(f.ack('account:a'),()=>{});
 f.storage.setItemAsync.mockImplementationOnce(async(k,v)=>{await hold.promise;f.data.set(k,v);});
 const work=gate.run(action,false,true);await Promise.resolve();await Promise.resolve();f.invalidate();hold.resolve();await work;
 expect(action).not.toHaveBeenCalled();expect(await f.ack('account:b').readVersion().catch(()=>null)).toBeNull();
});

test('native preferences use separate guest/account keys even when first login claims the same local profile',async()=>{
 const f=await vaultFixture();try{const guest=await f.coordinator.guest();activateGatewaySession(guest);await aiDataDisclosure.acknowledge();
 const a=await f.claim(accountA);expect(a.snapshot.profileId).toBe(guest.snapshot.profileId);activateGatewaySession(a);expect(await aiDataDisclosure.readVersion()).toBeNull();await aiDataDisclosure.acknowledge();
 const b=await f.claim(accountB,'separate');activateGatewaySession(b);expect(await aiDataDisclosure.readVersion()).toBeNull();
 const again=await f.coordinator.login(accountA);activateGatewaySession(again);expect(await aiDataDisclosure.readVersion()).toBe(version);
 expect(JSON.stringify([...mockKv])).not.toContain(accountA.subject);expect(JSON.stringify([...mockKv])).not.toContain(accountA.issuer);
 }finally{f.close();}
});
test('gate captures the initiating native owner and cannot acknowledge a newly selected account',async()=>{
 const f=await vaultFixture();try{const a=await f.claim(accountA);activateGatewaySession(a);const action=jest.fn(async()=>{}),gate=new DisclosureActionGate(aiDataDisclosure,()=>{});
 await gate.run(action);const b=await f.claim(accountB,'separate');activateGatewaySession(b);await gate.confirm();
 expect(action).not.toHaveBeenCalled();expect(await aiDataDisclosure.readVersion()).toBeNull();expect(mockKv.size).toBe(0);
 }finally{f.close();}
});
test('real account transport rechecks its captured owner before serialization or HTTP',async()=>{
 const f=await vaultFixture(),fetch=jest.spyOn(global,'fetch').mockResolvedValue({status:200,text:async()=>'{}'} as Response);try{
 const a=await f.claim(accountA);activateGatewaySession(a);const client={sessionKey:()=> 'synthetic',gatewayOrigin:()=> 'https://synthetic.example',gatewayHeaders:async()=>({}),allowance:async()=>({} as any)};
 bindAccountGateway(a,client);const transport=new GatewayTransport({gatewayBaseUrl:'https://synthetic.example',session:a});const serialize=jest.fn(()=>({synthetic:true}));
 await expect(transport.json('/api/v1/generate-answer',{toJSON:serialize})).rejects.toMatchObject({code:'DATA_PROCESSING_DISCLOSURE_REQUIRED'});expect(fetch).not.toHaveBeenCalled();expect(serialize).not.toHaveBeenCalled();
 await aiDataDisclosure.acknowledge();await transport.json('/api/v1/generate-answer',{toJSON:serialize});expect(fetch).toHaveBeenCalledTimes(1);
 const b=await f.claim(accountB,'separate');activateGatewaySession(b);bindAccountGateway(b,client);await expect(requireCurrentDisclosure(undefined,b)).rejects.toMatchObject({code:'DATA_PROCESSING_DISCLOSURE_REQUIRED'});
 await expect(transport.json('/api/v1/generate-answer',{toJSON:serialize})).rejects.toBeDefined();expect(fetch).toHaveBeenCalledTimes(1);
 }finally{f.close();}
});
