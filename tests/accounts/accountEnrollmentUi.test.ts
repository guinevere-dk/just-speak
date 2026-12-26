import React from 'react';
import {AccountEnrollmentBoundary} from '../../src/features/profile/AccountEnrollmentBoundary';
import {StartupCover} from '../../src/features/profile/StartupCover';
import {AccountAgeForm} from '../../src/features/profile/AccountAgeForm';
import {AccountAgeSettings} from '../../src/features/profile/AccountAgeSettings';
import {SettingsMenuRow} from '../../src/features/settings/SettingsMenu';
let slots:any[]=[],cursor=0,effects:(()=>void)[]=[],cleanups:Record<number,()=>void>={},tree:any;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],(x:any)=>{slots[i]=typeof x==='function'?x(slots[i]):x;}];},useRef:(v:any)=>{const i=cursor++;return slots[i]??(slots[i]={current:v});},useEffect:(fn:()=>any,deps:any[])=>{const i=cursor++,old=slots[i];if(!old||deps.some((x,j)=>!Object.is(x,old[j]))){slots[i]=deps;effects.push(()=>{cleanups[i]?.();const off=fn();if(off)cleanups[i]=off;});}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',Modal:'Modal',ActivityIndicator:'Spinner',TouchableOpacity:'TouchableOpacity'}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',PageScroll:'PageScroll',Screen:'Screen',ScreenHeader:'ScreenHeader',SafeWindow:'SafeWindow',ui:{}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:nodes(v.props?.children))];
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id),form=()=>nodes(tree).find(n=>n.type===AccountAgeForm);
const draw=(fn:()=>any)=>{cursor=0;tree=fn();effects.splice(0).forEach(fn=>fn());};
const settle=async(fn:()=>any)=>{for(let i=0;i<12;i++){await Promise.resolve();draw(fn);}};
const adult={band:'19_plus' as const,guardianPermission:false},receipt={...adult,assurance:'self_declared' as const,policyVersion:1,recordedAtMs:10000};
let auth:any,view:any,record:any,controller:any,service:any,render:()=>any;
beforeEach(()=>{slots=[];cursor=0;effects=[];cleanups={};jest.clearAllMocks();auth={phase:'ready',generation:1,session:{},account:{issuer:'synthetic',subject:'a',emailVerified:true}};view={phase:'consent',busy:false,service:{version:2,accepted:false}};record={draft:null,confirmed:null};controller={snapshot:()=>auth,onboardingRecord:jest.fn(async()=>record),beginOnboarding:jest.fn(async()=>record.draft),rememberOnboarding:jest.fn(async()=>{}),logout:jest.fn(async()=>{})};service={snapshot:()=>view,connect:jest.fn(async()=>{view={...view,phase:'consent',busy:false};}),accept:jest.fn(async()=>{view={phase:'ready',busy:false,allowance:{plan:'free',remaining:3,total:3,exhausted:false,renewsAtMs:999999},service:{version:2,accepted:true,ageDeclaration:receipt}};}),updateAge:jest.fn(async(age:any)=>{view={phase:'ready',busy:false,allowance:{plan:'free',remaining:3,total:3,exhausted:false,renewsAtMs:999999},service:{version:2,accepted:true,ageDeclaration:{...receipt,...age}}};})};render=()=>AccountEnrollmentBoundary({controller,accountState:auth,experience:{controller:service,state:view} as any,children:'synthetic-learning'});});
afterEach(()=>Object.values(cleanups).forEach(fn=>fn()));
test('first Google or legacy account gets one enrollment screen and only server acceptance reveals learning',async()=>{
 draw(render);expect(JSON.stringify(tree)).not.toContain('synthetic-learning');await settle(render);expect(form()).toBeDefined();expect(service.accept).not.toHaveBeenCalled();
 await form().props.onSubmit(adult);await settle(render);expect(service.accept).toHaveBeenCalledWith(2,adult);expect(JSON.stringify(tree)).toContain('synthetic-learning');expect(controller.rememberOnboarding).toHaveBeenCalledTimes(1);
});
test('a returning confirmed user enters learning immediately during connecting/refresh/error, while re-consent revokes entry',async()=>{
 record={draft:null,confirmed:receipt};view={phase:'connecting',busy:true,service:null,allowance:null};draw(render);await settle(render);
 expect(JSON.stringify(tree)).toContain('synthetic-learning');expect(service.connect).not.toHaveBeenCalled();expect(service.accept).not.toHaveBeenCalled();
 view={...view,phase:'ready',busy:true,service:{version:2,accepted:true,ageDeclaration:receipt},allowance:null};draw(render);
 expect(JSON.stringify(tree)).toContain('synthetic-learning');
 view={...view,phase:'error',busy:false,error:true};draw(render);
 expect(JSON.stringify(tree)).toContain('synthetic-learning');
 view={...view,phase:'consent',busy:false,error:false,service:{version:2,accepted:false},allowance:null};draw(render);
 expect(JSON.stringify(tree)).not.toContain('synthetic-learning');expect(form()).toBeDefined();
});
test('email signup delivers only its saved explicit age/terms once after verification; no second age form',async()=>{
 record={draft:{id:'signup-a',version:2,age:adult,attempted:false},confirmed:null};draw(render);await settle(render);expect(controller.beginOnboarding).toHaveBeenCalledTimes(1);expect(service.accept).toHaveBeenCalledTimes(1);expect(service.accept).toHaveBeenCalledWith(2,adult);expect(form()).toBeUndefined();expect(JSON.stringify(tree)).toContain('synthetic-learning');
});
test('an interrupted or ambiguous prior delivery is never silently replayed; explicit retry checks status then continues',async()=>{
 record={draft:{id:'signup-a',version:2,age:adult,attempted:true},confirmed:null};draw(render);await settle(render);expect(service.accept).not.toHaveBeenCalled();expect(find('enrollment-retry')).toBeDefined();find('enrollment-retry').props.onPress();await settle(render);expect(service.connect).toHaveBeenCalledTimes(1);expect(service.accept).toHaveBeenCalledTimes(1);
});
test('late signup delivery and an old enrollment action cannot accept for a changed account generation',async()=>{
 let finish!:(value:any)=>void;record={draft:{id:'signup-a',version:2,age:adult,attempted:false},confirmed:null};controller.beginOnboarding.mockImplementation(()=>new Promise(r=>finish=r));draw(render);await settle(render);auth={...auth,generation:2,session:{},account:{...auth.account,subject:'b'}};finish(record.draft);await settle(render);expect(service.accept).not.toHaveBeenCalled();
});
test('settings changes age explicitly and records only the verified updated receipt, with no signup/consent replay',async()=>{
 view={phase:'ready',busy:false,allowance:{plan:'free',remaining:3,total:3,exhausted:false,renewsAtMs:999999},service:{version:2,accepted:true,ageDeclaration:receipt}};const settings=()=>AccountAgeSettings({experience:{controller:service,state:view} as any,controller,state:auth});draw(settings);draw(settings);
 const row=nodes(tree).find(n=>n.type===SettingsMenuRow);row.props.onPress();draw(settings);await form().props.onSubmit({band:'16_18',guardianPermission:true});draw(settings);expect(service.updateAge).toHaveBeenCalledWith({band:'16_18',guardianPermission:true});expect(service.accept).not.toHaveBeenCalled();expect(controller.rememberOnboarding).toHaveBeenCalledTimes(1);expect(find('settings-age-dialog').props.visible).toBe(false);
});

test('a confirmed returning user stays mounted across background reads and errors without waiting for initial allowance',async()=>{
 record={draft:null,confirmed:receipt};view={phase:'connecting',busy:true,service:null,allowance:null};draw(render);await settle(render);
 expect(JSON.stringify(tree)).toContain('synthetic-learning');expect(service.connect).not.toHaveBeenCalled();expect(service.accept).not.toHaveBeenCalled();
 view={phase:'ready',busy:true,service:{version:2,accepted:true,ageDeclaration:receipt},allowance:{remaining:0,total:3,exhausted:true}};draw(render);expect(JSON.stringify(tree)).toContain('synthetic-learning');
 view={...view,busy:false};draw(render);expect(JSON.stringify(tree)).toContain('synthetic-learning');
 view={...view,phase:'connecting',busy:true,allowance:null};draw(render);expect(JSON.stringify(tree)).toContain('synthetic-learning');
 view={...view,phase:'error',busy:false,error:true};draw(render);expect(JSON.stringify(tree)).toContain('synthetic-learning');
});

test('initial status failure offers retry without a local bypass for a newly enrolled account',async()=>{
 view={phase:'error',busy:false,service:null,allowance:null,error:true};draw(render);await settle(render);
 expect(tree.type).toBe(StartupCover);expect(tree.props.failed).toBe(true);expect(tree.props.onLocalRecords).toBeUndefined();expect(service.connect).not.toHaveBeenCalled();
 tree.props.onRetry();await settle(render);expect(service.connect).toHaveBeenCalledTimes(1);expect(form()).toBeDefined();expect(JSON.stringify(tree)).not.toContain('synthetic-learning');
});

test('a late retry cannot open an unconfirmed different account generation',async()=>{
 record={draft:null,confirmed:null};view={phase:'error',busy:false,service:null,error:true};draw(render);await settle(render);const retry=tree.props.onRetry;
 auth={...auth,generation:2,session:{}};retry();expect(service.connect).not.toHaveBeenCalled();expect(JSON.stringify(tree)).not.toContain('synthetic-learning');
});

test('an unconfirmed ready state without verified allowance remains a retry gate rather than an empty learner screen',async()=>{
 record={draft:null,confirmed:null};view={phase:'ready',busy:false,service:{version:2,accepted:true,ageDeclaration:receipt},allowance:null};draw(render);await settle(render);
 expect(tree.type).toBe(StartupCover);expect(tree.props.failed).toBe(true);expect(JSON.stringify(tree)).not.toContain('synthetic-learning');
});

test('initial rate-limit failure passes only the fixed coordinator retry copy to the one-line startup cover',async()=>{
 view={phase:'error',busy:false,service:null,allowance:null,error:true,message:'잠시 후 다시 확인해 주세요.'};draw(render);await settle(render);
 expect(tree.type).toBe(StartupCover);expect(tree.props.failureMessage).toBe(view.message);expect(JSON.stringify(tree)).not.toContain('synthetic-learning');expect(service.accept).not.toHaveBeenCalled();
});
