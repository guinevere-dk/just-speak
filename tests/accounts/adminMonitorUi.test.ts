import React from 'react';
import {AdminMonitorSection} from '../../src/features/settings/AdminMonitorSection';
import {SettingsMenuRow} from '../../src/features/settings/SettingsMenu';
import {adminMonitorV2Fixture} from '../helpers/adminBudget';
let slots:any[]=[],cursor=0,effects:(()=>void)[]=[],cleanups:Record<number,()=>void>={},tree:any;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],(x:any)=>{slots[i]=typeof x==='function'?x(slots[i]):x;}];},useRef:(v:any)=>{const i=cursor++;return slots[i]??(slots[i]={current:v});},useEffect:(fn:()=>any,deps:any[]=[])=>{const i=cursor++,old=slots[i];if(!old||deps.some((x,j)=>!Object.is(x,old[j]))){slots[i]=deps;effects.push(()=>{cleanups[i]?.();const off=fn();if(off)cleanups[i]=off;});}}}));
jest.mock('react-native',()=>({Text:'Text',TextInput:'TextInput',View:'View',Modal:'Modal',ActivityIndicator:'Spinner',TouchableOpacity:'TouchableOpacity',StyleSheet:{create:(v:any)=>v},AppState:{currentState:'active',addEventListener:jest.fn(()=>({remove:jest.fn()}))},Alert:{alert:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',PageScroll:'PageScroll',Screen:'Screen',ScreenHeader:'ScreenHeader',SafeWindow:'SafeWindow',ui:{}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:nodes(v.props?.children))];
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id),row=()=>nodes(tree).find(n=>n.type===SettingsMenuRow);
const draw=()=>{cursor=0;tree=AdminMonitorSection({experience});effects.splice(0).forEach(fn=>fn());};
const settle=async()=>{for(let i=0;i<12;i++){await Promise.resolve();draw();}};
let experience:any,client:any;
const now=Date.UTC(2026,9,19,12),sample={version:1,generatedAtMs:now,collectionStartedAtMs:now,operationsUpdatedAtMs:null,operationsDegraded:false,days:[],costs:{status:'available',currency:'usd',periodStartMs:Date.UTC(2026,9,1),periodEndMs:now,syncedAtMs:now,total:1.2345,days:[]}};
beforeEach(()=>{slots=[];cursor=0;effects=[];cleanups={};jest.clearAllMocks();client={operationsAccess:jest.fn(async()=>true),operationsStatus:jest.fn(async()=>sample)};experience={controller:client,state:{phase:'ready'}};});
afterEach(()=>{Object.values(cleanups).forEach(fn=>fn());jest.useRealTimers();});
test('no normal-account menu or financial fetch; server capability required before showing admin entry',async()=>{
 client.operationsAccess.mockResolvedValue(false);draw();expect(row()).toBeUndefined();await settle();expect(row()).toBeUndefined();expect(client.operationsStatus).not.toHaveBeenCalled();
});
test('admin opens concise actual costs; accounting details are available only through explicit info expansion',async()=>{
 draw();await settle();expect(row()).toBeDefined();expect(client.operationsStatus).not.toHaveBeenCalled();row().props.onPress();await settle();expect(find('operations-actual-cost').props.children).toBe('$1.2345');expect(find('operations-info')).toBeUndefined();expect(JSON.stringify(tree)).not.toContain('청구서');expect(JSON.stringify(tree)).not.toContain('수집 시작');expect(client.operationsStatus).toHaveBeenCalledTimes(1);
 find('operations-info-toggle').props.onPress();draw();expect(find('operations-info')).toBeDefined();expect(JSON.stringify(tree)).toContain('청구서');expect(JSON.stringify(tree)).toContain('UTC 기준');find('operations-info-toggle').props.onPress();draw();expect(find('operations-info')).toBeUndefined();
});
test('unconfigured costs never display a made-up zero; errors clear financial view',async()=>{
 client.operationsStatus.mockResolvedValue({...sample,costs:{...sample.costs,status:'unconfigured',total:null,syncedAtMs:null}});draw();await settle();row().props.onPress();await settle();expect(find('operations-actual-cost').props.children).toBe('확인 불가');client.operationsStatus.mockRejectedValue(Error('synthetic-revoked'));
 nodes(tree).find(n=>n.type==='ActionButton').props.onPress();await settle();expect(find('operations-actual-cost')).toBeUndefined();expect(JSON.stringify(tree)).toContain('다시 확인해 주세요');
});
test('account switch rejects late admin capability and never carries money into the next account',async()=>{
 let resolve!:(v:boolean)=>void;client.operationsAccess.mockImplementation(()=>new Promise(r=>resolve=r));draw();experience={controller:{operationsAccess:async()=>false,operationsStatus:jest.fn()},state:{phase:'ready'}};draw();resolve(true);await settle();expect(row()).toBeUndefined();
});
test('closing while read is pending cannot resurrect the old financial view',async()=>{
 let resolve!:(v:any)=>void;client.operationsStatus.mockImplementation(()=>new Promise(r=>resolve=r));draw();await settle();row().props.onPress();draw();nodes(tree).find(n=>n.type==='ScreenHeader').props.onBack();draw();resolve(sample);await settle();expect(find('operations-dialog').props.visible).toBe(false);expect(find('operations-actual-cost')).toBeUndefined();
});
test('a tiny nonzero supplier amount is never rounded into a zero-dollar label',async()=>{
 client.operationsStatus.mockResolvedValue({...sample,costs:{...sample.costs,total:0.0000001}});draw();await settle();row().props.onPress();await settle();expect(find('operations-actual-cost').props.children).toBe('<$0.000001');
});
test('owner v2 renders separated budgets and polls only while open in foreground',async()=>{
 jest.useFakeTimers();const native=require('react-native');native.AppState.currentState='active';client.operationsCapabilities=jest.fn(async()=>({admin:true,budgetAdmin:true}));client.operationsStatusV2=jest.fn(async()=>adminMonitorV2Fixture());
 draw();await settle();expect(client.operationsStatusV2).not.toHaveBeenCalled();row().props.onPress();await settle();expect(find('operations-budget')).toBeDefined();expect(JSON.stringify(tree)).toContain('추정 사용액 · 이번 달 UTC');expect(JSON.stringify(tree)).toContain('이번 달 KST');expect(JSON.stringify(tree)).toContain('합산하지 않습니다');expect(JSON.stringify(tree)).toContain('전체 기간');expect(JSON.stringify(tree)).toContain('실제 구매 잔여 제공 비용');expect(JSON.stringify(tree)).toContain('시험·출처 미확인 구매');expect(find('operations-actual-cost').props.children).toBe('$1.25');
 jest.advanceTimersByTime(30000);await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(2);
 const change=native.AppState.addEventListener.mock.calls.at(-1)[1];change('background');jest.advanceTimersByTime(60000);await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(2);
 change('active');await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(3);
 nodes(tree).find(n=>n.type==='ScreenHeader').props.onBack();draw();jest.advanceTimersByTime(60000);await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(3);
});
test('stop requires confirmation and a confirmation from a closed account view cannot mutate',async()=>{
 const native=require('react-native');client.operationsCapabilities=jest.fn(async()=>({admin:true,budgetAdmin:true}));client.operationsStatusV2=jest.fn(async()=>adminMonitorV2Fixture());client.operationsControl=jest.fn(async()=>adminMonitorV2Fixture());
 draw();await settle();row().props.onPress();await settle();nodes(tree).find(n=>n.props?.label==='AI 중단').props.onPress();expect(client.operationsControl).not.toHaveBeenCalled();
 const confirm=native.Alert.alert.mock.calls.at(-1)[2][1].onPress;nodes(tree).find(n=>n.type==='ScreenHeader').props.onBack();draw();confirm();await settle();expect(client.operationsControl).not.toHaveBeenCalled();
 row().props.onPress();await settle();nodes(tree).find(n=>n.props?.label==='AI 중단').props.onPress();native.Alert.alert.mock.calls.at(-1)[2][1].onPress();await settle();expect(client.operationsControl).toHaveBeenCalledWith({expectedRevision:3,action:'stop'});
});
