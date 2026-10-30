import React from 'react';
import {Linking} from 'react-native';
import {AccountDeletionSection} from '../../src/features/settings/AccountDeletionSection';
let slots:any[]=[],cursor=0,effects:(()=>any)[]=[],cleanups:(()=>void)[]=[],tree:any;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const n=cursor++;if(!(n in slots))slots[n]=v;return [slots[n],(x:any)=>{slots[n]=typeof x==='function'?x(slots[n]):x;}];},useRef:(v:any)=>{const n=cursor++;return slots[n]??(slots[n]={current:v});},useEffect:(fn:()=>any)=>{const n=cursor++;if(!(n in slots)){slots[n]=true;effects.push(fn);}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',Modal:'Modal',TouchableOpacity:'TouchableOpacity',Linking:{openURL:jest.fn(async()=>{})}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider',SafeAreaView:'SafeAreaView'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',ScreenHeader:'ScreenHeader',PageScroll:'PageScroll',Screen:'Screen',ui:{}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...(v.type==='Modal'&&!v.props.visible?[]:nodes(v.props?.children))];
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const draw=(experience?:any,onOpenBackup?:()=>void,onOpenBilling?:()=>void)=>{cursor=0;tree=AccountDeletionSection({experience,onOpenBackup,onOpenBilling});effects.splice(0).forEach(fn=>{const off=fn();if(off)cleanups.push(off);});};
const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
const receipt={requestId:'adr_11111111-1111-1111-1111-111111111111',status:'requested',requestedAtMs:1};
beforeEach(()=>{slots=[];cursor=0;effects=[];cleanups=[];jest.clearAllMocks();});afterEach(()=>cleanups.splice(0).forEach(fn=>fn()));
test('mount is inert, settings entry opens the notice, and Android Back closes it',()=>{
 draw();expect(Linking.openURL).not.toHaveBeenCalled();expect(find('account-deletion-submit')).toBeUndefined();find('account-deletion-open').props.onPress();draw();
 expect(find('account-deletion-email')).toBeDefined();expect(find('account-deletion-contact')).toBeDefined();find('account-deletion-dialog').props.onRequestClose();draw();expect(find('account-deletion-email')).toBeUndefined();
});
test('email action only opens a draft and never claims that a deletion request was accepted',async()=>{
 draw();find('account-deletion-open').props.onPress();draw();const send=find('account-deletion-email').props.onPress;send();send();await flush();draw();
 expect(Linking.openURL).toHaveBeenCalledTimes(1);expect((Linking.openURL as jest.Mock).mock.calls[0][0]).toMatch(/^mailto:/);expect(find('account-deletion-message').props.children).toContain('전송해야');expect(find('account-deletion-submit')).toBeUndefined();
});
test('double press sends one authenticated request and displays accepted separately from completed',async()=>{
 let release!:(v:any)=>void;const controller={deletionRequestsAvailable:()=>true,requestDeletion:jest.fn(()=>new Promise(r=>release=r))},experience:any={controller};
 draw(experience);find('account-deletion-open').props.onPress();draw(experience);const send=find('account-deletion-submit').props.onPress;send();send();expect(controller.requestDeletion).toHaveBeenCalledTimes(1);release(receipt);await flush();draw(experience);
 expect(find('account-deletion-message').props.children).toContain('접수');expect(find('account-deletion-message').props.children).not.toContain('완료');expect(Linking.openURL).not.toHaveBeenCalled();
});
test('a changed account cannot receive a late receipt and the busy control becomes usable again',async()=>{
 let release!:(v:any)=>void;const a:any={controller:{deletionRequestsAvailable:()=>true,requestDeletion:jest.fn(()=>new Promise(r=>release=r))}},b:any={controller:{deletionRequestsAvailable:()=>true,requestDeletion:jest.fn(async()=>receipt)}};
 draw(a);find('account-deletion-open').props.onPress();draw(a);find('account-deletion-submit').props.onPress();draw(b);release(receipt);await flush();draw(b);
 expect(find('account-deletion-message')).toBeUndefined();expect(find('account-deletion-submit').props.disabled).toBe(false);expect(b.controller.requestDeletion).not.toHaveBeenCalled();
});
test('a network failure is unconfirmed and closing the pending dialog stays possible',async()=>{
 const experience:any={controller:{deletionRequestsAvailable:()=>true,requestDeletion:jest.fn(async()=>{throw Error('SYNTHETIC_UNCERTAIN');})}};
 draw(experience);find('account-deletion-open').props.onPress();draw(experience);find('account-deletion-submit').props.onPress();await flush();draw(experience);
 expect(find('account-deletion-message').props.children).toContain('접수 여부');find('account-deletion-close').props.onBack();draw(experience);expect(find('account-deletion-email')).toBeUndefined();
});

test('native modal owns top/bottom safe insets and keeps a fixed close header',()=>{
 draw();find('account-deletion-open').props.onPress();draw();expect(find('account-deletion-safe-area').props.edges).toEqual(['top','bottom','left','right']);expect(find('account-deletion-close').props.title).toBe('계정 삭제 요청');expect(find('account-deletion-manage-subscription').props.variant).toBe('secondary');expect(find('account-deletion-email').props.icon).toBe('mail');expect(find('account-deletion-details')).toBeUndefined();
});
test('full retention and operator notices remain accessible but collapsed; opening notices sends nothing',()=>{
 draw();find('account-deletion-open').props.onPress();draw();find('account-deletion-details-toggle').props.onPress();draw();const details=find('account-deletion-details');expect(details).toBeDefined();const notice=JSON.stringify(details);expect(notice).toContain('24시간');expect(notice).toContain('사업자등록번호');expect(notice).toContain('일회성 5·15·30회권');expect(notice).toContain('자동결제는 없습니다');expect(notice).toContain('과거 Google Play 구독');expect(notice).toContain('남은 구매 횟수의 처리가 확정되지는 않습니다');expect(notice).toContain('백업은 자동으로 지워지지 않습니다');expect(Linking.openURL).not.toHaveBeenCalled();find('account-deletion-details-toggle').props.onPress();draw();expect(find('account-deletion-details')).toBeUndefined();
});
test('server request and email fallback stay distinct, and subscription management never submits deletion',()=>{
 const onBilling=jest.fn(),controller={deletionRequestsAvailable:()=>true,requestDeletion:jest.fn(async()=>receipt)};draw({controller},undefined,onBilling);find('account-deletion-open').props.onPress();draw({controller},undefined,onBilling);expect(find('account-deletion-submit').props.label).toBe('계정 삭제 요청');expect(find('account-deletion-email')).toBeUndefined();const navigate=find('account-deletion-manage-subscription').props.onPress;navigate();navigate();draw({controller},undefined,onBilling);expect(onBilling).toHaveBeenCalledTimes(1);expect(find('account-deletion-dialog').props.visible).toBe(false);expect(Linking.openURL).not.toHaveBeenCalled();expect(controller.requestDeletion).not.toHaveBeenCalled();
});

test('backup CTA closes deletion notice, navigates once and never submits or opens email',()=>{
 const onBackup=jest.fn(),controller={deletionRequestsAvailable:()=>true,requestDeletion:jest.fn()};draw({controller},onBackup);find('account-deletion-open').props.onPress();draw({controller},onBackup);const button=find('account-deletion-open-backup');expect(button.props.label).toBe('백업하러 가기');button.props.onPress();button.props.onPress();draw({controller},onBackup);expect(onBackup).toHaveBeenCalledTimes(1);expect(find('account-deletion-dialog').props.visible).toBe(false);expect(controller.requestDeletion).not.toHaveBeenCalled();expect(Linking.openURL).not.toHaveBeenCalled();
});
test('pending deletion blocks backup navigation and unavailable routes never show a dead button',async()=>{
 draw();find('account-deletion-open').props.onPress();draw();expect(find('account-deletion-open-backup')).toBeUndefined();
 slots=[];let finish!:(v:any)=>void;const onBackup=jest.fn(),controller={deletionRequestsAvailable:()=>true,requestDeletion:jest.fn(()=>new Promise(r=>finish=r))};draw({controller},onBackup);find('account-deletion-open').props.onPress();draw({controller},onBackup);find('account-deletion-submit').props.onPress();draw({controller},onBackup);expect(find('account-deletion-open-backup').props.disabled).toBe(true);find('account-deletion-open-backup').props.onPress();expect(onBackup).not.toHaveBeenCalled();finish(receipt);await flush();
});

test('pending deletion or unmounted notice blocks subscription navigation',async()=>{
 const onBilling=jest.fn();let finish!:(v:any)=>void;const controller={deletionRequestsAvailable:()=>true,requestDeletion:jest.fn(()=>new Promise(r=>finish=r))};
 draw({controller},undefined,onBilling);find('account-deletion-open').props.onPress();draw({controller},undefined,onBilling);const action=find('account-deletion-manage-subscription').props.onPress;find('account-deletion-submit').props.onPress();draw({controller},undefined,onBilling);expect(find('account-deletion-manage-subscription').props.disabled).toBe(true);action();expect(onBilling).not.toHaveBeenCalled();finish(receipt);await flush();cleanups.splice(0).forEach(fn=>fn());action();expect(onBilling).not.toHaveBeenCalled();
});
