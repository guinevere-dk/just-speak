import React from 'react';
import {useAiDisclosure,AiDataDisclosureNotice} from '../../src/features/settings/AiDataDisclosure';
let mockSlots:any[]=[],mockCursor=0,mockVersion:number|null=null;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useMemo:(fn:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]=fn());},useEffect:jest.fn()}));
jest.mock('react-native',()=>({Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',Modal:'Modal',StyleSheet:{create:(v:any)=>v},AppState:{addEventListener:()=>({remove:jest.fn()})}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',PageScroll:'PageScroll',SafeWindow:'SafeWindow',Screen:'Screen'}));
// This suite supplies an in-memory acknowledgement store. Do not inherit the
// production capture() method, which would select the native per-owner store.
jest.mock('../../src/services/aiDataDisclosure',()=>({...jest.requireActual('../../src/services/aiDataDisclosure'),aiDataDisclosure:{capture:undefined,readVersion:jest.fn(async()=>mockVersion),acknowledge:jest.fn(async()=>{mockVersion=jest.requireActual('../../src/config/aiDataDisclosure').AI_DATA_DISCLOSURE_VERSION;})}}));
const nodes=(x:any):any[]=>!x||typeof x!=='object'?[]:Array.isArray(x)?x.flatMap(nodes):[x,...nodes(x.props?.children)];
const draw=()=>{mockCursor=0;return useAiDisclosure(false,true);};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockVersion=null;jest.clearAllMocks();});
test('footer link is read-only and feedback proceeds directly without an automatic notice screen',async()=>{
 const store=require('../../src/services/aiDataDisclosure').aiDataDisclosure,action=jest.fn(async()=>{});let view=draw();
 expect(store.acknowledge).not.toHaveBeenCalled();expect(view.notice.props.testID).toBe('ai-processing-footer');
 const text=JSON.stringify(view.notice);expect(text).toContain('녹음·질문');expect(text).toContain('OpenAI');expect(text).toContain('피드백용');expect(text).not.toContain('동의해요');
 nodes(view.notice).find(n=>n.props?.testID==='ai-processing-details').props.onPress();view=draw();
 const details=nodes(view.notice).find(n=>n.type===AiDataDisclosureNotice);expect(details.props.reviewOnly).toBe(true);expect(details.props.visible).toBe(true);expect(details.props.onConfirm).toBeUndefined();expect(store.acknowledge).not.toHaveBeenCalled();
 details.props.onCancel();await view.run(action);expect(store.acknowledge).toHaveBeenCalledTimes(1);expect(action).toHaveBeenCalledTimes(1);expect(nodes(draw().notice).find(n=>n.type===AiDataDisclosureNotice).props.visible).toBe(false);
 expect(nodes(draw().notice).some(n=>n.props?.testID==='ai-disclosure-confirm')).toBe(false);
});
