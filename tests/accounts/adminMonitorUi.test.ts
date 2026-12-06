import React from 'react';
import {AdminMonitorSection} from '../../src/features/settings/AdminMonitorSection';
import {SettingsMenuRow} from '../../src/features/settings/SettingsMenu';
import {adminMonitorV2Fixture,adminAutomationBudgetFixture} from '../helpers/adminBudget';
import {AdminOperationsError} from '../../src/config/adminMonitor';
let slots:any[]=[],cursor=0,effects:(()=>void)[]=[],cleanups:Record<number,()=>void>={},tree:any;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=cursor++;if(!(i in slots))slots[i]=v;return [slots[i],(x:any)=>{slots[i]=typeof x==='function'?x(slots[i]):x;}];},useRef:(v:any)=>{const i=cursor++;return slots[i]??(slots[i]={current:v});},useEffect:(fn:()=>any,deps:any[]=[])=>{const i=cursor++,old=slots[i];if(!old||deps.some((x,j)=>!Object.is(x,old[j]))){slots[i]=deps;effects.push(()=>{cleanups[i]?.();const off=fn();if(off)cleanups[i]=off;});}}}));
jest.mock('react-native',()=>({Text:'Text',TextInput:'TextInput',View:'View',Modal:'Modal',ActivityIndicator:'Spinner',TouchableOpacity:'TouchableOpacity',StyleSheet:{create:(v:any)=>v},AppState:{currentState:'active',addEventListener:jest.fn(()=>({remove:jest.fn()}))},Alert:{alert:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',PageScroll:'PageScroll',Screen:'Screen',ScreenHeader:'ScreenHeader',SafeWindow:'SafeWindow',ui:{}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:[...nodes(v.props?.actions),...nodes(v.props?.children)])];
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id),row=()=>nodes(tree).find(n=>n.type===SettingsMenuRow);
const button=(label:string)=>nodes(tree).find(n=>n.props?.label===label);
const confirm=()=>require('react-native').Alert.alert.mock.calls.at(-1)[2][1].onPress();
const draw=()=>{cursor=0;tree=AdminMonitorSection({experience,accountAccess});effects.splice(0).forEach(fn=>fn());};
const settle=async()=>{for(let i=0;i<12;i++){await Promise.resolve();draw();}};
let experience:any,client:any,accountAccess:any;
const now=Date.UTC(2026,9,19,12),sample={version:1,generatedAtMs:now,collectionStartedAtMs:now,operationsUpdatedAtMs:null,operationsDegraded:false,days:[],costs:{status:'available',currency:'usd',periodStartMs:Date.UTC(2026,9,1),periodEndMs:now,syncedAtMs:now,total:1.2345,days:[]}};
beforeEach(()=>{slots=[];cursor=0;effects=[];cleanups={};jest.clearAllMocks();accountAccess=undefined;client={operationsAccess:jest.fn(async()=>true),operationsStatus:jest.fn(async()=>sample)};experience={controller:client,state:{phase:'ready'}};});
afterEach(()=>{Object.values(cleanups).forEach(fn=>fn());jest.useRealTimers();});
const openOwner=async()=>{client.operationsCapabilities=jest.fn(async()=>({admin:true,budgetAdmin:true}));client.operationsStatusV2??=jest.fn(async()=>adminAutomationBudgetFixture());draw();await settle();row().props.onPress();await settle();};
const openDetails=()=>{if(!find('operations-details')){find('operations-details-toggle').props.onPress();draw();}};
const openTrial=()=>{if(!find('operations-trial')){find('operations-trial-toggle').props.onPress();draw();}};
const observeMountedScroll=()=>{
 const page=nodes(tree).find(n=>n.type==='PageScroll');expect(page).toBeDefined();
 const scrollTo=jest.fn();if(page.props.scrollRef)page.props.scrollRef.current={scrollTo};return scrollTo;
};
const heldBudget=()=>{const value=adminAutomationBudgetFixture();value.budget.control={state:'held',reason:'reconciliation_required',changedAtMs:Date.now()};return value;};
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
test('owner v2 renders separated budgets with top action bar, header help toggle and polls only while open in foreground',async()=>{
 jest.useFakeTimers();const native=require('react-native');native.AppState.currentState='active';client.operationsCapabilities=jest.fn(async()=>({admin:true,budgetAdmin:true}));client.operationsStatusV2=jest.fn(async()=>adminMonitorV2Fixture());
 draw();await settle();expect(client.operationsStatusV2).not.toHaveBeenCalled();row().props.onPress();await settle();expect(find('operations-budget')).toBeDefined();
 const header=nodes(tree).find(n=>n.type==='ScreenHeader');
 expect(nodes(header.props.actions).some(n=>n.props?.testID==='operations-info-toggle')).toBe(true);
 const budgetStr=JSON.stringify(find('operations-budget'));
 expect(budgetStr).toContain('AI 재개');expect(budgetStr).toContain('AI 중단');expect(budgetStr).toContain('예산 정책 편집');expect(budgetStr).toContain('새로고침');
 expect(find('operations-overview')).toBeDefined();expect(find('operations-actual-cost').props.children).toBe('$1.25');
 expect(find('operations-details')).toBeUndefined();expect(find('operations-trial')).toBeUndefined();
 expect(JSON.stringify(tree)).not.toContain('합산하지 않습니다');expect(JSON.stringify(tree)).not.toContain('시험·출처 미확인 구매');
 openDetails();
 expect(JSON.stringify(find('operations-details'))).toContain('추정 사용액 · 이번 달 UTC');expect(JSON.stringify(find('operations-details'))).toContain('전체 기간');expect(JSON.stringify(find('operations-details'))).toContain('실제 구매 잔여 제공 비용');
 find('operations-info-toggle').props.onPress();draw();
 expect(JSON.stringify(find('operations-info'))).toContain('이번 달 KST');expect(JSON.stringify(find('operations-info'))).toContain('합산하지 않습니다');expect(JSON.stringify(find('operations-info'))).toContain('시험·출처 미확인 구매');
 find('operations-info-toggle').props.onPress();draw();expect(find('operations-info')).toBeUndefined();
 const scrollTo=observeMountedScroll();jest.advanceTimersByTime(30000);await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(2);expect(scrollTo).not.toHaveBeenCalled();
 const change=native.AppState.addEventListener.mock.calls.at(-1)[1];change('background');jest.advanceTimersByTime(60000);await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(2);
 change('active');await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(3);expect(scrollTo).not.toHaveBeenCalled();
 nodes(tree).find(n=>n.type==='ScreenHeader').props.onBack();draw();jest.advanceTimersByTime(60000);await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(3);
});
test('stop requires confirmation and a confirmation from a closed account view cannot mutate',async()=>{
 const native=require('react-native');client.operationsCapabilities=jest.fn(async()=>({admin:true,budgetAdmin:true}));client.operationsStatusV2=jest.fn(async()=>adminMonitorV2Fixture());client.operationsControl=jest.fn(async()=>adminMonitorV2Fixture());
 draw();await settle();row().props.onPress();await settle();nodes(tree).find(n=>n.props?.label==='AI 중단').props.onPress();expect(client.operationsControl).not.toHaveBeenCalled();
 const confirm=native.Alert.alert.mock.calls.at(-1)[2][1].onPress;nodes(tree).find(n=>n.type==='ScreenHeader').props.onBack();draw();confirm();await settle();expect(client.operationsControl).not.toHaveBeenCalled();
 row().props.onPress();await settle();nodes(tree).find(n=>n.props?.label==='AI 중단').props.onPress();native.Alert.alert.mock.calls.at(-1)[2][1].onPress();await settle();expect(client.operationsControl).toHaveBeenCalledWith({expectedRevision:3,action:'stop'});
});
test('required budget is distinct from server-applied limit, pending provider confirmation and unknown amounts',async()=>{
 const status=adminMonitorV2Fixture();status.budget.limits.effectiveLimitMicros=200000000;status.budget.limits.appliedServerLimitMicros=150000000;status.budget.limits.projectStatus='pending';status.budget.control={state:'held',reason:'policy_pending',changedAtMs:Date.now()};client.operationsStatusV2=jest.fn(async()=>status);
 await openOwner();openDetails();expect(find('operations-applied-limit').props.children).toBe('240,000원 · $150.00');expect(find('operations-effective-limit').props.children.join('')).toBe('남은 횟수 대비 필요 예산 320,000원 · $200.00');expect(find('operations-project-limit').props.children).toContain('적용 대기');expect(find('operations-project-limit').props.children).toContain('확인 불가');expect(find('operations-control-state').props.children).toBe('보호를 위해 대기');expect(find('operations-next-step').props.children).toContain('정책은 저장됐지만');
 status.budget.limits.appliedServerLimitMicros=null;button('새로고침').props.onPress();await settle();expect(find('operations-applied-limit').props.children).toBe('확인 불가');
});

test('observed inactive response and test projection cannot masquerade as an applied operating cap',async()=>{
 const status=adminMonitorV2Fixture();status.budget.provider={observedAtMs:status.generatedAtMs,thresholdMicros:20000000,enforcement:'inactive'};status.budget.costs.testPurchaseProjectedMicros=1000000;client.operationsStatusV2=jest.fn(async()=>status);
 await openOwner();openDetails();openTrial();expect(find('operations-provider-observation').props.children.join('')).toContain('$20.00 · 응답 상태 inactive');
 expect(find('operations-test-purchase-projection').props.children.join('')).toContain('1,600원 · $1.00');
 expect(find('operations-project-limit').props.children).not.toContain('적용 확인');
 expect(find('operations-applied-limit').props.children).toBe('304,000원 · $190.00');
 expect(JSON.stringify(tree)).not.toContain('운영 한도를 자동 증액하지 않습니다');
 find('operations-info-toggle').props.onPress();draw();
 expect(JSON.stringify(find('operations-info'))).toContain('운영 한도를 자동 증액하지 않습니다');
 expect(JSON.stringify(find('operations-info'))).toContain('실제 요청 차단 여부는 별도로');
 find('operations-info-toggle').props.onPress();draw();
 status.budget.provider.observedAtMs=status.generatedAtMs-900001;status.budget.costs.testPurchaseProjectedMicros=0;button('새로고침').props.onPress();await settle();
 expect(JSON.stringify(tree)).toContain('공급자 응답 갱신이 필요');
 expect(find('operations-test-purchase-projection').props.children.join('')).toContain('$0.00');
 delete status.budget.provider;delete status.budget.costs.testPurchaseProjectedMicros;button('새로고침').props.onPress();await settle();
 expect(find('operations-provider-observation').props.children.join('')).toContain('응답 상태 unknown');
 expect(find('operations-test-purchase-projection').props.children.join('')).toContain('확인 불가');
});

test('disk display shows aggregate capacity and a local warning, clearing unknown and stale metrics without commands',async()=>{
 const status=adminMonitorV2Fixture();Object.assign(status.budget.infrastructure,{diskCapacityGb:10,diskUsedGb:9.25,diskAlert:'disk_90_percent'});
 client.operationsStatusV2=jest.fn(async()=>status);client.operationsControl=jest.fn();client.operationsUpdatePolicy=jest.fn();await openOwner();openDetails();
 expect(find('operations-disk-usage').props.children.join('')).toBe('사용량 9.25 GB / 용량 10 GB');expect(find('operations-disk-alert').props.children).toContain('90% 이상');
 expect(JSON.stringify(tree)).not.toContain('DB 파일만의 크기는 아닙니다');
 find('operations-info-toggle').props.onPress();draw();
 expect(JSON.stringify(find('operations-info'))).toContain('DB 파일만의 크기는 아닙니다');expect(JSON.stringify(find('operations-info'))).toContain('메일 발송 여부를 뜻하지 않습니다');
 find('operations-info-toggle').props.onPress();draw();
 status.budget.infrastructure.diskUsedGb=0;status.budget.infrastructure.diskAlert='none';button('새로고침').props.onPress();await settle();expect(find('operations-disk-usage').props.children.join('')).toContain('사용량 0 GB');expect(find('operations-disk-alert').props.children).toContain('90% 미만');
 status.budget.infrastructure.diskUsedGb=null;status.budget.infrastructure.diskAlert='unknown';button('새로고침').props.onPress();await settle();expect(find('operations-disk-usage').props.children.join('')).toBe('사용량 확인 불가 / 용량 10 GB');expect(find('operations-disk-alert').props.children).toBe('디스크 사용 상태 확인 불가');
 status.budget.infrastructure.status='stale';button('새로고침').props.onPress();await settle();expect(find('operations-disk-usage').props.children.join('')).toBe('사용량 확인 불가 / 용량 확인 불가');
 status.budget.infrastructure.status='fresh';delete status.budget.infrastructure.diskUsedGb;delete status.budget.infrastructure.diskCapacityGb;delete status.budget.infrastructure.diskAlert;button('새로고침').props.onPress();await settle();expect(find('operations-disk-alert').props.children).toBe('디스크 사용 상태 확인 불가');
 expect(client.operationsControl).not.toHaveBeenCalled();expect(client.operationsUpdatePolicy).not.toHaveBeenCalled();
});
test('background refresh cannot cancel a valid confirmation and a double confirmation sends only once',async()=>{
 jest.useFakeTimers();require('react-native').AppState.currentState='active';client.operationsControl=jest.fn(async()=>adminMonitorV2Fixture());await openOwner();const scrollTo=observeMountedScroll();
 button('AI 재개').props.onPress();expect(scrollTo).not.toHaveBeenCalled();require('react-native').Alert.alert.mock.calls.at(-1)[2][0].onPress();expect(scrollTo).not.toHaveBeenCalled();expect(client.operationsControl).not.toHaveBeenCalled();
 button('AI 중단').props.onPress();const accept=require('react-native').Alert.alert.mock.calls.at(-1)[2][1].onPress;
 jest.advanceTimersByTime(30000);await settle();expect(client.operationsStatusV2).toHaveBeenCalledTimes(2);accept();accept();await settle();expect(client.operationsControl).toHaveBeenCalledTimes(1);expect(client.operationsControl).toHaveBeenCalledWith({expectedRevision:3,action:'stop'});
});
test('confirmation during an in-flight poll wins over its stale response and preserves the write lock',async()=>{
 jest.useFakeTimers();require('react-native').AppState.currentState='active';let finishRead!:(v:any)=>void,finishWrite!:(v:any)=>void;client.operationsControl=jest.fn(()=>new Promise(r=>finishWrite=r));await openOwner();button('AI 중단').props.onPress();client.operationsStatusV2.mockImplementationOnce(()=>new Promise(r=>finishRead=r));jest.advanceTimersByTime(30000);draw();confirm();draw();expect(client.operationsControl).toHaveBeenCalledTimes(1);
 finishRead(adminMonitorV2Fixture());await settle();expect(button('새로고침').props.busy).toBe(true);const stopped=adminMonitorV2Fixture();stopped.budget.control={state:'stopped',reason:'manual_stop',changedAtMs:Date.now()};finishWrite(stopped);await settle();expect(find('operations-control-state').props.children).toBe('중단');expect(button('새로고침').props.busy).toBe(false);
});
test('a changed server revision is submitted as captured and rejected without replay or optimistic state',async()=>{
 jest.useFakeTimers();require('react-native').AppState.currentState='active';client.operationsControl=jest.fn(async()=>{throw new AdminOperationsError('OPERATIONS_CONFLICT');});await openOwner();button('AI 중단').props.onPress();const changed=adminMonitorV2Fixture();changed.budget.policy.revision=4;client.operationsStatusV2.mockResolvedValue(changed);jest.advanceTimersByTime(30000);await settle();confirm();await settle();expect(client.operationsControl).toHaveBeenCalledWith({expectedRevision:3,action:'stop'});expect(find('operations-control-state').props.children).toBe('운영 중');expect(JSON.stringify(tree)).toContain('다른 변경이 반영');jest.advanceTimersByTime(30000);await settle();expect(client.operationsControl).toHaveBeenCalledTimes(1);expect(JSON.stringify(tree)).toContain('다른 변경이 반영');
});
test('policy validates inputs then captures revision and amounts until explicit server readback',async()=>{
 let finish!:(v:any)=>void;client.operationsUpdatePolicy=jest.fn(()=>new Promise(r=>finish=r));await openOwner();openDetails();button('예산 정책 편집').props.onPress();draw();find('operations-budget-cap-input').props.onChangeText('-1');draw();button('예산 변경 저장').props.onPress();draw();expect(require('react-native').Alert.alert).not.toHaveBeenCalled();expect(client.operationsUpdatePolicy).not.toHaveBeenCalled();
 find('operations-budget-cap-input').props.onChangeText('250000');find('operations-budget-buffer-input').props.onChangeText('30.25');draw();button('예산 변경 저장').props.onPress();confirm();draw();expect(client.operationsUpdatePolicy).toHaveBeenCalledWith({expectedRevision:3,freeMonthlyBudgetKrw:250000,safetyBufferBps:3025,totalMonthlyBudgetKrw:400000});expect(find('operations-applied-limit').props.children).toBe('304,000원 · $190.00');const result=adminMonitorV2Fixture();result.budget.policy.revision=4;result.budget.policy.freeMonthlyBudgetKrw=250000;result.budget.policy.safetyBufferBps=3025;result.budget.limits.effectiveLimitMicros=220000000;result.budget.control={state:'held',reason:'policy_pending',changedAtMs:Date.now()};finish(result);await settle();expect(find('operations-applied-limit').props.children).toBe('304,000원 · $190.00');expect(find('operations-effective-limit').props.children.join('')).toContain('$220.00');expect(find('operations-control-state').props.children).toBe('보호를 위해 대기');
});
test('an account switch invalidates an outstanding confirmation and removes financial details',async()=>{
 client.operationsControl=jest.fn(async()=>adminMonitorV2Fixture());await openOwner();const previous=client;button('AI 중단').props.onPress();experience={controller:{operationsCapabilities:async()=>({admin:false,budgetAdmin:false})},state:{phase:'ready'}};draw();confirm();await settle();expect(previous.operationsControl).not.toHaveBeenCalled();expect(row()).toBeUndefined();expect(find('operations-applied-limit')).toBeUndefined();
});
const requireReauthentication=async(providers:string[])=>{
 const state={phase:'ready',configured:true,generation:7,account:{issuer:'synthetic',subject:'synthetic-owner',providers}};
 accountAccess={state,controller:{snapshot:jest.fn(()=>state),signInGoogle:jest.fn(async()=>{}),reauthenticateEmail:jest.fn(async()=>{})}};
 client.operationsControl=jest.fn(async()=>{throw new AdminOperationsError('OPERATIONS_REAUTH_REQUIRED');});await openOwner();button('AI 중단').props.onPress();confirm();await settle();
};
test('reauthentication stays actionable through polling and existing Google sign-in never replays a budget command',async()=>{
 jest.useFakeTimers();require('react-native').AppState.currentState='active';await requireReauthentication(['google.com']);expect(find('operations-reauth')).toBeDefined();expect(button('AI 중단').props.disabled).toBe(true);jest.advanceTimersByTime(30000);await settle();expect(find('operations-reauth-google')).toBeDefined();expect(JSON.stringify(tree)).toContain('다시 로그인한 뒤');find('operations-reauth-google').props.onPress();await settle();expect(accountAccess.controller.signInGoogle).toHaveBeenCalledTimes(1);expect(client.operationsControl).toHaveBeenCalledTimes(1);expect(find('operations-dialog').props.visible).toBe(false);expect(find('operations-applied-limit')).toBeUndefined();
});
test('email reauthentication clears its secret on background and sends it only to the existing auth controller',async()=>{
 await requireReauthentication(['password']);expect(find('operations-reauth-google')).toBeUndefined();expect(find('operations-reauth-password').props.secureTextEntry).toBe(true);find('operations-reauth-password').props.onChangeText('synthetic-password');draw();const change=require('react-native').AppState.addEventListener.mock.calls.at(-1)[1];change('background');draw();expect(find('operations-reauth-password').props.value).toBe('');expect(accountAccess.controller.reauthenticateEmail).not.toHaveBeenCalled();find('operations-reauth-password').props.onChangeText('synthetic-password');draw();find('operations-reauth-email').props.onPress();draw();expect(find('operations-reauth-password').props.value).toBe('');await settle();expect(accountAccess.controller.reauthenticateEmail).toHaveBeenCalledWith('synthetic-password');expect(client.operationsControl).toHaveBeenCalledTimes(1);expect(JSON.stringify(tree)).not.toContain('synthetic-password');
});
test('a stale account snapshot prevents reauthentication and provider errors never appear in the financial screen',async()=>{
 await requireReauthentication(['google.com']);accountAccess.controller.snapshot.mockReturnValue({...accountAccess.state,generation:8});find('operations-reauth-google').props.onPress();await settle();expect(accountAccess.controller.signInGoogle).not.toHaveBeenCalled();accountAccess.controller.snapshot.mockReturnValue(accountAccess.state);accountAccess.controller.signInGoogle.mockRejectedValue(Error('synthetic-sensitive-provider-detail'));find('operations-reauth-google').props.onPress();await settle();expect(find('operations-reauth')).toBeDefined();expect(JSON.stringify(tree)).toContain('로그인을 확인하지 못했어요');expect(JSON.stringify(tree)).not.toContain('synthetic-sensitive-provider-detail');expect(client.operationsControl).toHaveBeenCalledTimes(1);
});

test('legacy budget never assumes a total ceiling and cannot enable new financial changes',async()=>{
 client.operationsStatusV2=jest.fn(async()=>adminMonitorV2Fixture());client.operationsUpdatePolicy=jest.fn();client.operationsControl=jest.fn();client.operationsTrial=jest.fn();await openOwner();openDetails();
 expect(find('operations-monthly-maximum').props.children).toContain('확인 불가');expect(find('operations-upgrade-required')).toBeDefined();
 expect(button('예산 정책 편집').props.disabled).toBe(true);expect(button('AI 재개').props.disabled).toBe(true);expect(find('operations-trial-start')).toBeUndefined();
 button('예산 정책 편집').props.onPress();button('AI 재개').props.onPress();draw();expect(find('operations-budget-maximum-input')).toBeUndefined();
 expect(require('react-native').Alert.alert).not.toHaveBeenCalled();expect(button('AI 중단').props.disabled).toBe(false);
 expect(find('operations-real-paid-balance').props.children.join('')).toContain('확인 불가');expect(find('operations-test-paid-balance').props.children.join('')).toContain('확인 불가');
});

test('real and trial balances, clipped target and shortage remain separate without treating trial as revenue',async()=>{
 const status=adminAutomationBudgetFixture();status.budget.automation!.requiredMicros=300000000;status.budget.automation!.shortfallMicros=50000000;status.budget.limits.effectiveLimitMicros=250000000;client.operationsStatusV2=jest.fn(async()=>status);await openOwner();openDetails();openTrial();
 expect(find('operations-monthly-maximum').props.children.join('')).toBe('관리자 월 최대액 400,000원');
 expect(find('operations-effective-limit').props.children.join('')).toContain('$300.00');expect(find('operations-target-limit').props.children.join('')).toContain('$250.00');
 expect(find('operations-budget-shortfall').props.children.join('')).toContain('80,000원 · $50.00');
 expect(find('operations-real-paid-balance').props.children.join('')).toBe('실구매 남음 20회 · 예약 1회');expect(find('operations-test-paid-balance').props.children.join('')).toBe('테스트 구매 남음 10회 · 예약 0회');
 expect(JSON.stringify(tree)).toContain('남은 이용권은 보존');
 find('operations-info-toggle').props.onPress();draw();
 expect(JSON.stringify(find('operations-info'))).toContain('테스트 구매는 실제 매출이 아닙니다');
 find('operations-info-toggle').props.onPress();draw();
 expect(find('operations-trial-contribution').props.children.join('')).toContain('시험 반영 요청액 (월 최대액 적용 전)');
});

test('confirmed policy application explicitly asks for resume instead of falsely claiming an unfinished sync',async()=>{
 const status=adminAutomationBudgetFixture();status.budget.control={state:'held',reason:'policy_pending',changedAtMs:Date.now()};status.budget.limits.projectStatus='applied';client.operationsStatusV2=jest.fn(async()=>status);await openOwner();
 expect(find('operations-control-state').props.children).toBe('보호를 위해 대기');expect(find('operations-next-step').props.children).toContain('AI 재개를 눌러 주세요');expect(button('AI 재개').props.disabled).toBe(false);
});

test('global maximum is explicit and free allocation cannot exceed it',async()=>{
 client.operationsUpdatePolicy=jest.fn(async()=>adminAutomationBudgetFixture());await openOwner();button('예산 정책 편집').props.onPress();draw();
 expect(find('operations-budget-maximum-input').props.value).toBe('400000');
 for(const maximum of ['0','-1','1.5','1000000001','199999']){
  find('operations-budget-maximum-input').props.onChangeText(maximum);draw();button('예산 변경 저장').props.onPress();draw();
 }
 expect(require('react-native').Alert.alert).not.toHaveBeenCalled();expect(client.operationsUpdatePolicy).not.toHaveBeenCalled();
 find('operations-budget-maximum-input').props.onChangeText('500000');draw();button('예산 변경 저장').props.onPress();confirm();await settle();
 expect(client.operationsUpdatePolicy).toHaveBeenCalledWith({expectedRevision:3,freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,totalMonthlyBudgetKrw:500000});
});

test('bounded trial starts only after confirmation and ends with a separate command without selecting another account',async()=>{
 const status=adminAutomationBudgetFixture();client.operationsStatusV2=jest.fn(async()=>status);
 const active=adminAutomationBudgetFixture();active.budget.policy.revision=4;active.budget.automation!.trial={state:'active',budgetMicros:1000000,remainingMicros:1000000,expiresAtMs:Date.now()+900000,projectedMicros:500000};
 client.operationsTrial=jest.fn(async()=>active);await openOwner();openTrial();find('operations-trial-budget-input').props.onChangeText('1600');draw();find('operations-trial-start').props.onPress();
 expect(client.operationsTrial).not.toHaveBeenCalled();expect(require('react-native').Alert.alert.mock.calls.at(-1)[1]).toContain('실제 OpenAI 한도가 바뀔 수');
 const accept=require('react-native').Alert.alert.mock.calls.at(-1)[2][1].onPress;accept();accept();await settle();
 expect(client.operationsTrial).toHaveBeenCalledTimes(1);expect(client.operationsTrial).toHaveBeenCalledWith({expectedRevision:3,action:'start',budgetKrw:1600,durationMinutes:15});
 expect(find('operations-trial-start')).toBeUndefined();expect(find('operations-trial-state').props.children.join('')).toContain('시험 진행 중');expect(find('operations-trial-contribution').props.children.join('')).toContain('$0.50');
 find('operations-trial-stop').props.onPress();confirm();await settle();expect(client.operationsTrial).toHaveBeenLastCalledWith({expectedRevision:4,action:'stop'});expect(client.operationsTrial).toHaveBeenCalledTimes(2);
});

test.each([['0','15'],['400001','15'],['1600','0'],['1600','61'],['1.5','15'],['1600','1.5']])('trial rejects invalid amount/time %s/%s before confirmation',async(amount,minutes)=>{
 client.operationsTrial=jest.fn();await openOwner();openTrial();find('operations-trial-budget-input').props.onChangeText(amount);find('operations-trial-minutes-input').props.onChangeText(minutes);draw();find('operations-trial-start').props.onPress();draw();
 expect(require('react-native').Alert.alert).not.toHaveBeenCalled();expect(client.operationsTrial).not.toHaveBeenCalled();expect(JSON.stringify(tree)).toContain('시험 예산은 월 최대액 이내');
});

test.each(['syncing','uncertain'] as const)('pending or uncertain provider state disables trial and policy commands (%s)',async(state)=>{
 const status=adminAutomationBudgetFixture();status.budget.automation!.syncState=state;client.operationsStatusV2=jest.fn(async()=>status);client.operationsTrial=jest.fn();await openOwner();openTrial();
 expect(find('operations-trial-start').props.disabled).toBe(true);expect(button('예산 정책 편집').props.disabled).toBe(true);expect(button('AI 재개').props.disabled).toBe(true);expect(button('AI 중단').props.disabled).toBe(false);
 find('operations-trial-start').props.onPress();button('AI 재개').props.onPress();expect(require('react-native').Alert.alert).not.toHaveBeenCalled();expect(client.operationsTrial).not.toHaveBeenCalled();
});

test('closing a trial confirmation clears its settings and never replays it in a later account',async()=>{
 client.operationsTrial=jest.fn();await openOwner();openTrial();find('operations-trial-budget-input').props.onChangeText('1600');draw();find('operations-trial-start').props.onPress();const accept=require('react-native').Alert.alert.mock.calls.at(-1)[2][1].onPress;
 nodes(tree).find(n=>n.type==='ScreenHeader').props.onBack();draw();accept();await settle();expect(client.operationsTrial).not.toHaveBeenCalled();row().props.onPress();await settle();openTrial();expect(find('operations-trial-budget-input').props.value).toBe('');
});

test('trial conflict shows no optimistic increase and expired trial is distinguished from active trial',async()=>{
 client.operationsTrial=jest.fn(async()=>{throw new AdminOperationsError('OPERATIONS_CONFLICT');});await openOwner();openTrial();find('operations-trial-budget-input').props.onChangeText('1600');draw();find('operations-trial-start').props.onPress();confirm();await settle();
 expect(find('operations-trial-state').props.children.join('')).toContain('진행 중인 시험 없음');expect(find('operations-trial-contribution').props.children.join('')).toContain('$0.00');expect(JSON.stringify(tree)).toContain('다른 변경이 반영');expect(client.operationsTrial).toHaveBeenCalledTimes(1);
 const expired=adminAutomationBudgetFixture();expired.budget.automation!.trial={state:'expired',budgetMicros:1000000,remainingMicros:0,expiresAtMs:Date.now()-1000,projectedMicros:0};client.operationsStatusV2.mockResolvedValue(expired);button('새로고침').props.onPress();await settle();
 expect(find('operations-trial-state').props.children.join('')).toContain('시험 시간 만료');expect(find('operations-trial-stop')).toBeUndefined();expect(client.operationsTrial).toHaveBeenCalledTimes(1);
});

test.each([
 ['OPERATIONS_REAUTH_REQUIRED','다시 로그인한 뒤'],
 ['OPERATIONS_CONFLICT','다른 변경이 반영'],
 ['OPERATIONS_UNAVAILABLE','예산 상태를 확인할 수 없어요'],
] as const)('confirmed resume brings %s feedback into view without replay',async(code,message)=>{
 jest.useFakeTimers();require('react-native').AppState.currentState='active';
 client.operationsStatusV2=jest.fn(async()=>heldBudget());
 client.operationsControl=jest.fn(async()=>{throw new AdminOperationsError(code);});
 await openOwner();const scrollTo=observeMountedScroll();
 button('AI 재개').props.onPress();expect(client.operationsControl).not.toHaveBeenCalled();expect(scrollTo).not.toHaveBeenCalled();
 confirm();await settle();
 expect(client.operationsControl).toHaveBeenCalledTimes(1);expect(client.operationsControl).toHaveBeenCalledWith({expectedRevision:3,action:'resume'});
 expect(find('operations-control-state').props.children).toBe('보호를 위해 대기');expect(JSON.stringify(tree)).toContain(message);
 if(code==='OPERATIONS_REAUTH_REQUIRED'){
  expect(find('operations-reauth')).toBeDefined();expect(button('AI 재개').props.disabled).toBe(true);
 }
 expect(scrollTo).toHaveBeenCalledTimes(1);expect(scrollTo).toHaveBeenCalledWith({y:0,animated:true});
 jest.advanceTimersByTime(30000);await settle();
 expect(client.operationsControl).toHaveBeenCalledTimes(1);expect(scrollTo).toHaveBeenCalledTimes(1);expect(JSON.stringify(tree)).toContain(message);
});

test.each(['running','held'] as const)('confirmed resume reveals only the returned %s state',async(state)=>{
 client.operationsStatusV2=jest.fn(async()=>heldBudget());const result=heldBudget();
 if(state==='running')result.budget.control={state:'running',reason:'none',changedAtMs:Date.now()};
 let finish!:(value:any)=>void;client.operationsControl=jest.fn(()=>new Promise(resolve=>finish=resolve));
 await openOwner();const scrollTo=observeMountedScroll();button('AI 재개').props.onPress();confirm();draw();
 expect(find('operations-control-state').props.children).toBe('보호를 위해 대기');expect(scrollTo).not.toHaveBeenCalled();
 finish(result);await settle();
 expect(find('operations-control-state').props.children).toBe(state==='running'?'운영 중':'보호를 위해 대기');
 expect(scrollTo).toHaveBeenCalledTimes(1);expect(scrollTo).toHaveBeenCalledWith({y:0,animated:true});expect(client.operationsControl).toHaveBeenCalledTimes(1);
});

test.each(['close','account-switch'] as const)('late resume result after %s cannot scroll or reopen the financial view',async(boundary)=>{
 client.operationsStatusV2=jest.fn(async()=>heldBudget());let finish!:(value:any)=>void;
 client.operationsControl=jest.fn(()=>new Promise(resolve=>finish=resolve));await openOwner();const previous=client,scrollTo=observeMountedScroll();
 button('AI 재개').props.onPress();confirm();draw();expect(previous.operationsControl).toHaveBeenCalledTimes(1);
 if(boundary==='close')nodes(tree).find(n=>n.type==='ScreenHeader').props.onBack();
 else experience={controller:{operationsCapabilities:async()=>({admin:false,budgetAdmin:false})},state:{phase:'ready'}};
 draw();const running=heldBudget();running.budget.control={state:'running',reason:'none',changedAtMs:Date.now()};finish(running);await settle();
 expect(scrollTo).not.toHaveBeenCalled();expect(find('operations-control-state')).toBeUndefined();expect(previous.operationsControl).toHaveBeenCalledTimes(1);
 if(boundary==='close')expect(find('operations-dialog').props.visible).toBe(false);else expect(row()).toBeUndefined();
});

test('uncertain syncState offers reconcile-sync resume button that invokes owner resume on confirmation',async()=>{
 const status=adminAutomationBudgetFixture();status.budget.control={state:'held',reason:'provider_unavailable',changedAtMs:Date.now()};
 status.budget.automation!.syncState='uncertain';
 const resumed=adminAutomationBudgetFixture();resumed.budget.control={state:'running',reason:'none',changedAtMs:Date.now()};
 resumed.budget.automation!.syncState='idle';
 client.operationsStatusV2=jest.fn(async()=>status);
 client.operationsControl=jest.fn(async()=>resumed);
 await openOwner();
 const btn=find('operations-reconcile-sync');
 expect(btn).toBeDefined();
 expect(btn.props.disabled).toBe(false);
 btn.props.onPress();
 expect(client.operationsControl).not.toHaveBeenCalled();
 confirm();await settle();
 expect(client.operationsControl).toHaveBeenCalledWith({expectedRevision:3,action:'resume'});
 expect(find('operations-control-state').props.children).toBe('운영 중');
 expect(find('operations-reconcile-sync')).toBeUndefined();
});

test('renders visual limit meters with warning/limit markers and capacity limits when provided',async()=>{
 const status=adminAutomationBudgetFixture();
 status.budget.capacity={freeDailyUsed:160,freeDailyLimit:200,globalDailyUsed:165,globalDailyLimit:200,globalConcurrencyLimit:8,accountRequestsPerMinute:12};
 client.operationsStatusV2=jest.fn(async()=>status);
 await openOwner();
 expect(find('operations-meter-monthly-spend')).toBeDefined();
 expect(find('operations-meter-required')).toBeDefined();
 const freeMeter=find('operations-meter-free-daily');
 expect(freeMeter).toBeDefined();
 expect(JSON.stringify(freeMeter)).toContain('160 / 200회 · 80%');
 expect(JSON.stringify(freeMeter)).toContain('#D97706');
 expect(find('operations-capacity-limits').props.children.join('')).toBe('동시 처리 한도 8건 · 전체 일일 165/200회 · 분당 12회/계정');
 expect(find('operations-issues')).toBeDefined();
 expect(JSON.stringify(find('operations-issues'))).toContain('오늘 무료 일일 횟수가 80% 이상 사용되었습니다.');
});

test('healthy status shows operations-ok and hides issues box',async()=>{
 const status=adminAutomationBudgetFixture();
 status.budget.capacity={freeDailyUsed:10,freeDailyLimit:200,globalDailyUsed:10,globalDailyLimit:200,globalConcurrencyLimit:8,accountRequestsPerMinute:12};
 client.operationsStatusV2=jest.fn(async()=>status);
 await openOwner();
 expect(find('operations-issues')).toBeUndefined();
 expect(find('operations-ok').props.children).toBe('현재 이상 없음');
});
