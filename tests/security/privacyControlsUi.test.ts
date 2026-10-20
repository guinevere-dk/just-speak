import React from 'react';
import {QualityImprovementSection} from '../../src/features/settings/QualityImprovementSection';
import {getQualityConsent,setQualityConsent} from '../../src/services/qualitySignalService';
import {useAiDisclosure} from '../../src/features/settings/AiDataDisclosure';
import {aiDataDisclosure} from '../../src/services/aiDataDisclosure';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanup:Record<number,()=>void>={},tree:any;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=typeof v==='function'?v():v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useMemo:(fn:()=>any,deps:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||deps.some((d,j)=>!Object.is(d,old.deps[j])))mockSlots[i]={deps,value:fn()};return mockSlots[i].value;},useEffect:(fn:()=>any,deps:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||deps.some((d,j)=>!Object.is(d,old[j]))){mockSlots[i]=deps;mockEffects.push(()=>{mockCleanup[i]?.();const clean=fn();if(typeof clean==='function')mockCleanup[i]=clean;});}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',Modal:'Modal',StyleSheet:{create:(s:any)=>s},AppState:{addEventListener:()=>({remove:jest.fn()})}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',PageScroll:'PageScroll',SafeWindow:'SafeWindow',Screen:'Screen',ui:{}}));
jest.mock('../../src/services/qualitySignalService',()=>({getQualityConsent:jest.fn(),setQualityConsent:jest.fn()}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);const draw=(fn:()=>any)=>{mockCursor=0;tree=fn();mockEffects.splice(0).forEach(f=>f());};
const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};const defer=()=>{let resolve!:(v:any)=>void;const promise=new Promise<any>(r=>{resolve=r;});return {resolve,promise};};
const saved=(id='a',text=1,status='unconfirmed')=>({user_id:id,text_allowed:text,audio_allowed:0,first_prompt_state:'allowed',updated_at:'synthetic',remote_status:status});
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockCleanup={};jest.clearAllMocks();});
afterEach(()=>{Object.values(mockCleanup).forEach(f=>f());jest.restoreAllMocks();});
test('load failure disables grants and reports a safe retry without inventing OFF or confirmation',async()=>{
 const props:any={db:{},userId:'a'},view=()=>QualityImprovementSection(props);(getQualityConsent as jest.Mock).mockRejectedValue(Error('PRIVATE_DETAIL'));
 draw(view);await flush();draw(view);expect(find('quality-text-consent').props.disabled).toBe(true);expect(find('quality-consent-error').props.children).not.toContain('PRIVATE_DETAIL');
 (getQualityConsent as jest.Mock).mockResolvedValue(saved('a',0));find('quality-consent-reload').props.onPress();await flush();draw(view);expect(find('quality-text-consent').props.disabled).toBe(false);
});
test('double tap writes once and remote withdrawal failure keeps OFF with a retry of the same choice',async()=>{
 const props:any={db:{},userId:'a'},view=()=>QualityImprovementSection(props),hold=defer();(getQualityConsent as jest.Mock).mockResolvedValue(saved());(setQualityConsent as jest.Mock).mockReturnValueOnce(hold.promise);
 draw(view);await flush();draw(view);find('quality-text-consent').props.onPress();find('quality-text-consent').props.onPress();expect(setQualityConsent).toHaveBeenCalledTimes(1);
 hold.resolve(saved('a',0));await flush();draw(view);expect(find('quality-text-consent').props.accessibilityState.checked).toBe(false);expect(find('quality-consent-status').props.children).toContain('서버 철회·삭제 여부는 아직 미확인');
 (setQualityConsent as jest.Mock).mockResolvedValue(saved('a',0,'confirmed'));find('quality-consent-retry').props.onPress();await flush();draw(view);
 expect((setQualityConsent as jest.Mock).mock.calls.at(-1).slice(1,4)).toEqual(['a',false,false]);expect(find('quality-consent-status').props.children).toContain('서버가 철회 요청을 처리');
});
test('late load from account A cannot overwrite account B choice',async()=>{
 const hold=defer(),a:any={db:{},userId:'a'},b:any={db:{},userId:'b'};(getQualityConsent as jest.Mock).mockReturnValueOnce(hold.promise).mockResolvedValue(saved('b',0,'local_only'));
 draw(()=>QualityImprovementSection(a));draw(()=>QualityImprovementSection(b));await flush();draw(()=>QualityImprovementSection(b));hold.resolve(saved('a',1));await flush();draw(()=>QualityImprovementSection(b));
 expect(find('quality-text-consent').props.accessibilityState.checked).toBe(false);expect(find('quality-consent-status').props.children).toContain('이 계정의 서버 품질 수집은 제공하지');expect(find('quality-consent-retry')).toBeUndefined();expect(find('quality-audio-consent')).toBeUndefined();
});
test('late write from a changed owner is ignored; storage errors keep the existing choice and allow another try',async()=>{
 const hold=defer(),a:any={db:{},userId:'a'},b:any={db:{},userId:'b'};(getQualityConsent as jest.Mock).mockResolvedValueOnce(saved()).mockResolvedValue(saved('b',0,'local_only'));
 (setQualityConsent as jest.Mock).mockReturnValueOnce(hold.promise);draw(()=>QualityImprovementSection(a));await flush();draw(()=>QualityImprovementSection(a));find('quality-text-consent').props.onPress();
 draw(()=>QualityImprovementSection(b));await flush();hold.resolve(saved('a',1,'confirmed'));await flush();draw(()=>QualityImprovementSection(b));expect(find('quality-text-consent').props.accessibilityState.checked).toBe(false);
 (setQualityConsent as jest.Mock).mockRejectedValue(Error('PRIVATE_STORAGE'));find('quality-text-consent').props.onPress();await flush();draw(()=>QualityImprovementSection(b));expect(find('quality-text-consent').props.accessibilityState.checked).toBe(false);expect(find('quality-text-consent').props.disabled).toBe(false);expect(find('quality-consent-error').props.children).not.toContain('PRIVATE_STORAGE');
});
test('read-only disclosure hook provides no confirmation control and never saves acknowledgement',async()=>{
 const read=jest.spyOn(aiDataDisclosure,'readVersion').mockResolvedValue(null),save=jest.spyOn(aiDataDisclosure,'acknowledge').mockResolvedValue();
 jest.spyOn(aiDataDisclosure,'capture').mockReturnValue({readVersion:()=>aiDataDisclosure.readVersion(),acknowledge:()=>aiDataDisclosure.acknowledge()});let handle:any;const view=()=>{handle=useAiDisclosure(true);return handle.notice;};
 draw(view);const action=jest.fn(async()=>{});await handle.run(action);draw(view);expect(tree.props.visible).toBe(true);expect(tree.props.onConfirm).toBeUndefined();tree.props.onCancel();draw(view);expect(tree.props.visible).toBe(false);expect(save).not.toHaveBeenCalled();expect(action).not.toHaveBeenCalled();
});

test('explicit settings grant records the first choice as allowed and does not leave a new prompt pending',async()=>{
 const props:any={db:{},userId:'a'},view=()=>QualityImprovementSection(props);(getQualityConsent as jest.Mock).mockResolvedValue({...saved('a',0,'local_only'),first_prompt_state:'pending'});
 (setQualityConsent as jest.Mock).mockResolvedValue(saved('a',1,'local_only'));draw(view);await flush();draw(view);find('quality-text-consent').props.onPress();await flush();draw(view);
 expect(setQualityConsent).toHaveBeenCalledWith(props.db,'a',true,false,'allowed');expect(find('quality-text-consent').props.accessibilityState.checked).toBe(true);
});
