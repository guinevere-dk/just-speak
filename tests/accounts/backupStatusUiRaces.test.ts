jest.mock('react-native-safe-area-context',()=>({SafeAreaView:'SafeAreaView'}));
import React from 'react';
import {LearningTransferSection} from '../../src/features/settings/LearningTransferSection';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockWrites=0;
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(initial:any)=>{const slot=mockCursor++;if(!(slot in mockSlots))mockSlots[slot]=initial;return[mockSlots[slot],(value:any)=>{mockWrites++;mockSlots[slot]=typeof value==='function'?value(mockSlots[slot]):value;}];},
 useRef:(initial:any)=>{const slot=mockCursor++;return mockSlots[slot]??(mockSlots[slot]={current:initial});},
 useEffect:(effect:()=>any,deps:any[])=>{const slot=mockCursor++,old=mockSlots[slot];if(!old||deps.some((v,i)=>!Object.is(v,old.deps[i]))){mockSlots[slot]={deps,cleanup:old?.cleanup};mockEffects.push(()=>{mockSlots[slot].cleanup?.();mockSlots[slot].cleanup=effect();});}}
}));
jest.mock('react-native',()=>({Platform:{OS:'android',Version:35},Keyboard:{dismiss:jest.fn()},Modal:'Modal',ScrollView:'ScrollView',KeyboardAvoidingView:'KeyboardAvoidingView',TouchableOpacity:'TouchableOpacity',Text:'Text',TextInput:'TextInput',View:'View'}));
jest.mock('../../src/ui/primitives',()=>({Icon:'Icon',ActionButton:'ActionButton',ui:{}}));
jest.mock('../../src/accounts/learningTransferService',()=>({...jest.requireActual('../../src/accounts/learningTransferService'),readLocalBackupStatus:jest.fn(),inspectLocalLearning:jest.fn(),exportLocalLearning:jest.fn(),verifyLocalLearning:jest.fn(),restoreLocalLearning:jest.fn(),selectLocalLearningFile:jest.fn(),forgetLocalLearningSelection:jest.fn(async()=>{})}));
const service=jest.requireMock('../../src/accounts/learningTransferService');
const never={savedAt:null,verifiedAt:null,state:'never',excludedRecordings:0};
const saved={savedAt:'2026-10-17T09:00:00.000Z',verifiedAt:null,state:'saved',excludedRecordings:0};
const verified={...saved,verifiedAt:'2026-10-17T09:01:00.000Z',state:'verified'};
const nodes=(node:any):any[]=>node&&typeof node==='object'?(Array.isArray(node)?node.flatMap(nodes):[node,...nodes(node.props?.children)]):[];
const deferred=()=>{let resolve!:(value:any)=>void,reject!:(reason:any)=>void;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
let state:any,controller:any,tree:any,requireConsent=false;
const render=()=>{mockCursor=0;tree=LearningTransferSection({controller,state,mode:'backup',requireConsent});mockEffects.splice(0).forEach(effect=>effect());};
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const settle=async()=>{for(let i=0;i<16;i++)await Promise.resolve();};
const text=()=>JSON.stringify(tree);
const perform=async(action:string)=>{find('transfer-'+action).props.onPress();await settle();render();find('transfer-password').props.onChangeText('synthetic-archive-password');if(action==='export')find('transfer-password-confirm').props.onChangeText('synthetic-archive-password');render();find('transfer-password-submit').props.onPress();await settle();render();};
const unmount=()=>{for(const slot of mockSlots)if(slot?.cleanup){slot.cleanup();slot.cleanup=undefined;}};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockWrites=0;requireConsent=false;jest.resetAllMocks();
 state={phase:'ready',generation:1,account:{emailVerified:true},session:{snapshot:{ownerKey:'synthetic-owner'}}};controller={snapshot:()=>state};
 service.readLocalBackupStatus.mockResolvedValue(never);service.inspectLocalLearning.mockResolvedValue({notes:1,recordings:1,bytes:12,withinLimits:true});
 service.selectLocalLearningFile.mockResolvedValue({kind:'learning-file-selection'});service.exportLocalLearning.mockResolvedValue({statusRecorded:true});service.verifyLocalLearning.mockResolvedValue({counts:{user_question_notes:1},statusRecorded:true});
});
afterEach(unmount);
test('a delayed pre-export verified status cannot overwrite a newer saved-but-unverified status',async()=>{
 const old=deferred();service.readLocalBackupStatus.mockReturnValueOnce(old.promise).mockResolvedValueOnce(saved);render();await perform('export');
 expect(find('backup-freshness').props.children).toBe('저장 완료 · 파일 확인 전');old.resolve(verified);await settle();render();
 expect(find('backup-freshness').props.children).toBe('저장 완료 · 파일 확인 전');expect(text()).not.toContain('현재 기록 · 파일 확인 완료');
});
test('a delayed earlier status error cannot erase the status from a successful reopen verification',async()=>{
 const old=deferred();service.readLocalBackupStatus.mockReturnValueOnce(old.promise).mockResolvedValueOnce(verified);render();await perform('verify');
 expect(find('backup-freshness').props.children).toContain('파일 확인 완료');old.reject(Error('synthetic-old-read-failed'));await settle();render();expect(find('backup-freshness').props.children).toContain('파일 확인 완료');
});
test.each(['export','verify'])('a late verified status cannot hide failed receipt storage after actual %s success',async action=>{
 const old=deferred();service.readLocalBackupStatus.mockReturnValueOnce(old.promise);
 service.exportLocalLearning.mockResolvedValueOnce({statusRecorded:false});service.verifyLocalLearning.mockResolvedValueOnce({counts:{user_question_notes:1},statusRecorded:false});
 render();await perform(action);old.resolve(verified);await settle();render();
 expect(find('backup-freshness').props.children).toBe('백업 상태를 확인해 주세요.');expect(text()).toContain(action==='export'?'파일은 저장했어요. 백업 상태는 파일 확인으로 다시 확인해 주세요.':'검증 상태 기록은 확인하지 못했어요.');
});
test('a status from the previous account generation cannot publish even before React rerenders',async()=>{
 const old=deferred();service.readLocalBackupStatus.mockReturnValueOnce(old.promise);render();const writes=mockWrites;state={...state,generation:2};old.resolve(verified);await settle();expect(mockWrites).toBe(writes);render();await settle();render();expect(find('backup-freshness').props.children).not.toContain('파일 확인 완료');
});
test('revoking consent synchronously invalidates the pending status before the next render',async()=>{
 requireConsent=true;const old=deferred();service.readLocalBackupStatus.mockReturnValueOnce(old.promise);render();find('transfer-consent').props.onPress();render();find('transfer-consent').props.onPress();const writes=mockWrites;old.resolve(verified);await settle();expect(mockWrites).toBe(writes);render();expect(find('transfer-export').props.disabled).toBe(true);expect(find('backup-freshness').props.children).not.toContain('파일 확인 완료');
});
test('a delayed post-export refresh cannot overwrite a later explicit inspection',async()=>{
 const refresh=deferred();service.readLocalBackupStatus.mockResolvedValueOnce(never).mockReturnValueOnce(refresh.promise).mockResolvedValueOnce({...saved,state:'changed'});
 render();await settle();await perform('export');find('transfer-inspect').props.onPress();await settle();render();expect(find('backup-freshness').props.children).toContain('새로 백업해 주세요');refresh.resolve(verified);await settle();render();expect(find('backup-freshness').props.children).toContain('새로 백업해 주세요');
});
test('unmount suppresses late status writes',async()=>{
 const old=deferred();service.readLocalBackupStatus.mockReturnValueOnce(old.promise);render();unmount();const writes=mockWrites;old.resolve(verified);await settle();expect(mockWrites).toBe(writes);
});
