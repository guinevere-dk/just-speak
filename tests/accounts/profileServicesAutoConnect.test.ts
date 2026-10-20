import React from 'react';
import {ProfileServices} from '../../src/features/profile/ProfileServices';

let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockInstances:any[]=[],mockFailure=false,mockPhase='ready';
const mockAccept=jest.fn(),mockPurchase=jest.fn(),mockAi=jest.fn();
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useEffect:(fn:()=>any,deps:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||deps.some((v,j)=>!Object.is(v,old.deps[j]))){const slot={deps,off:undefined as any};mockSlots[i]=slot;mockEffects.push(()=>{old?.off?.();slot.off=fn();});}},useSyncExternalStore:(_:any,get:()=>any)=>get()}));
jest.mock('../../src/features/profile/AccountEnrollmentBoundary',()=>({AccountEnrollmentBoundary:'AccountEnrollmentBoundary',EnrollmentLoading:'EnrollmentLoading'}));
jest.mock('react-native',()=>({AppState:{addEventListener:jest.fn(()=>({remove:jest.fn()}))}}));
jest.mock('../../src/services/betaParticipationService',()=>({onBetaChange:jest.fn(()=>jest.fn())}));
jest.mock('../../src/commerce/billing/subscriptionClient',()=>({androidBillingStore:jest.fn(()=>{throw Error('NO_CHECKOUT_IN_TEST');})}));
jest.mock('../../src/accounts/accountExperience',()=>({AccountExperience:jest.fn().mockImplementation((vault:any)=>{
 const instance={vault,snapshot:()=>({phase:mockPhase,busy:false}),connect:jest.fn(async()=>{if(mockFailure)throw Error('SYNTHETIC_NETWORK');}),refresh:jest.fn(async()=>{}),restore:jest.fn(async()=>{}),resume:jest.fn(async()=>{}),dispose:jest.fn(),accept:mockAccept,purchase:mockPurchase,beforeAnswer:mockAi};mockInstances.push(instance);return instance;
})}));
const configuration:any={endpoint:{baseUrl:'https://synthetic.invalid'}};
const state:any={phase:'ready',generation:1,session:{},account:{issuer:'synthetic',subject:'account-a',emailVerified:true}};
const controller:any={getIdToken:jest.fn(async()=> 'synthetic-only')};
function draw(value:any=state,config:any=configuration){mockCursor=0;const tree=ProfileServices({controller,state:value,configuration:config,children:()=>null});mockEffects.splice(0).forEach(fn=>fn());return tree;}
async function flush(){for(let i=0;i<8;i++)await Promise.resolve();}
function cleanup(){mockSlots.forEach(slot=>slot?.off?.());}
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockInstances=[];mockFailure=false;mockPhase='ready';jest.clearAllMocks();});
afterEach(()=>{cleanup();expect(mockAccept).not.toHaveBeenCalled();expect(mockPurchase).not.toHaveBeenCalled();expect(mockAi).not.toHaveBeenCalled();});

test('verified restored login automatically connects once without a profile button or local entitlement grant',async()=>{
 draw();await flush();draw();draw();await flush();expect(mockInstances).toHaveLength(1);expect(mockInstances[0].connect).toHaveBeenCalledTimes(1);expect(controller.getIdToken).not.toHaveBeenCalled();
});
test.each([{account:null},{account:{...state.account,emailVerified:false}},{phase:'verification'},{phase:'error'},{session:null}])('unverified or unavailable identity never starts account requests: %j',async change=>{
 draw({...state,...change});await flush();expect(mockInstances).toHaveLength(0);
});
test('unconfigured local preview remains offline',async()=>{draw(state,null);await flush();expect(mockInstances).toHaveLength(0);});
test('cleanup before the deferred start prevents a stale login request',async()=>{draw();cleanup();await flush();expect(mockInstances[0].connect).not.toHaveBeenCalled();expect(mockInstances[0].dispose).toHaveBeenCalled();});
test('account switch disposes the old coordinator and only the current generation connects',async()=>{
 draw();const old=mockInstances[0],next={...state,generation:2,session:{},account:{...state.account,subject:'account-b'}};draw(next);await flush();expect(old.dispose).toHaveBeenCalledTimes(1);expect(old.connect).not.toHaveBeenCalled();expect(mockInstances[1].connect).toHaveBeenCalledTimes(1);draw(next);await flush();expect(mockInstances[1].connect).toHaveBeenCalledTimes(1);
});
test('a failed connection never loops when the UI renders again',async()=>{mockFailure=true;draw();await flush();for(let i=0;i<5;i++)draw();await flush();expect(mockInstances[0].connect).toHaveBeenCalledTimes(1);});
test('required first-use consent remains pending until an explicit user action',async()=>{mockPhase='consent';draw();await flush();draw();expect(mockInstances[0].connect).toHaveBeenCalledTimes(1);expect(mockAccept).not.toHaveBeenCalled();});

test('foreground resumes status without triggering a Play restore, including repeated active events',async()=>{
 const {AppState}=require('react-native');draw();await flush();const change=AppState.addEventListener.mock.calls[0][1],instance=mockInstances[0];
 change('background');change('active');change('active');await flush();expect(instance.resume).toHaveBeenCalledTimes(1);expect(instance.restore).not.toHaveBeenCalled();
 cleanup();change('background');change('active');expect(instance.resume).toHaveBeenCalledTimes(1);
});
