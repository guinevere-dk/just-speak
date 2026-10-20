import React from 'react';import {AiResultSafety,aiResultExcerpt,answerOriginLabel} from '../../src/features/notes/AiResultSafety';import {AI_REPORT_COPY} from '../../src/config/aiSafety';
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanup:Record<number,()=>void>={},tree:any;
jest.mock('react',()=>({...jest.requireActual('react'),useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=typeof v==='function'?v():v;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},useEffect:(fn:()=>any,deps:any[])=>{const i=mockCursor++,old=mockSlots[i];if(!old||deps.some((d,j)=>!Object.is(d,old[j]))){mockSlots[i]=deps;mockEffects.push(()=>{mockCleanup[i]?.();const clean=fn();if(typeof clean==='function')mockCleanup[i]=clean;});}}}));
jest.mock('react-native',()=>({Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',Modal:'Modal',ScrollView:'ScrollView'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',SafeWindow:'SafeWindow',ui:{}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);const draw=(p:any)=>{mockCursor=0;tree=AiResultSafety(p);mockEffects.splice(0).forEach(f=>f());};const flush=async()=>{for(let i=0;i<15;i++)await Promise.resolve();};const receipt=(r:any)=>({requestId:r.requestId,receiptId:'air_'+ 'a'.repeat(64),status:'received' as const,receivedAtMs:Date.now()});const answer:any={schema_version:'1.0',status:'ready',answer:'SYNTHETIC_AI_RESULT',provider_metadata:{provider:'gateway_live',style:'simple'}};
beforeEach(()=>{mockSlots=[];mockCursor=0;mockEffects=[];mockCleanup={};jest.clearAllMocks();});afterEach(()=>Object.values(mockCleanup).forEach(f=>f()));
test('mount is inert, normal results disclose AI and examples never masquerade as real reports',()=>{
 const submit=jest.fn(),p={contextKey:'a',answer,reporter:{submitAiReport:submit}};draw(p);expect(submit).not.toHaveBeenCalled();expect(find('ai-result-label').props.children).toContain('AI가 만든');expect(nodes(tree).find(n=>n.type==='Modal').props.visible).toBe(false);
 draw({...p,answer:{...answer,provider_metadata:{provider:'gateway_mock'}}});expect(find('ai-result-label').props.children).toBe('예시 AI 결과');expect(find('ai-report-open')).toBeUndefined();
});
test('explicit reason and send posts no result text by default and success requires a correlated receipt',async()=>{
 const submit=jest.fn(async r=>receipt(r)),p={contextKey:'a',answer,reporter:{submitAiReport:submit}};draw(p);find('ai-report-open').props.onPress();draw(p);expect(find('ai-report-send').props.disabled).toBe(true);expect(find('ai-report-include').props.accessibilityState.checked).toBe(false);find('ai-report-reason-harmful').props.onPress();draw(p);expect(submit).not.toHaveBeenCalled();expect(find('ai-report-send').props.disabled).toBe(false);find('ai-report-send').props.onPress();await flush();draw(p);expect(submit).toHaveBeenCalledTimes(1);expect(submit.mock.calls[0][0].excerpt).toBe('');expect(find('ai-report-status').props.children).toBe(AI_REPORT_COPY.received);
});
test('including AI text requires a deliberate toggle and preview, never serializes telemetry or input records',async()=>{
 const submit=jest.fn(async r=>receipt(r)),p={contextKey:'a',answer:{...answer,transcript:'PRIVATE_INPUT',audio:'PRIVATE_AUDIO',telemetry:{secret:'PRIVATE_TOKEN'}},reporter:{submitAiReport:submit}};draw(p);find('ai-report-open').props.onPress();draw(p);find('ai-report-reason-privacy').props.onPress();find('ai-report-include').props.onPress();draw(p);expect(find('ai-report-preview').props.children).toBe('SYNTHETIC_AI_RESULT');find('ai-report-send').props.onPress();await flush();expect(submit.mock.calls[0][0].excerpt).toBe('SYNTHETIC_AI_RESULT');expect(JSON.stringify(submit.mock.calls)).not.toMatch(/PRIVATE_INPUT|PRIVATE_AUDIO|PRIVATE_TOKEN/);
 expect(Array.from(aiResultExcerpt({...answer,answer:'한'.repeat(3000)},null)).length).toBe(2000);
});
test('unconfigured and malformed responses never claim reception or open external email',async()=>{
 let p:any={contextKey:'a',answer};draw(p);find('ai-report-open').props.onPress();draw(p);expect(find('ai-report-send')).toBeUndefined();expect(find('ai-report-reason-other')).toBeUndefined();expect(find('ai-report-unavailable').props.children).toBe(AI_REPORT_COPY.unavailable);expect(find('ai-report-close')).toBeDefined();
 p={...p,reporter:{submitAiReport:jest.fn(async()=>({status:'received'}))}};draw(p);find('ai-report-open').props.onPress();draw(p);find('ai-report-reason-other').props.onPress();draw(p);find('ai-report-send').props.onPress();await flush();draw(p);expect(find('ai-report-status').props.children).toBe(AI_REPORT_COPY.failed);
});
test('closing an uncertain submission retains immutable retry identity and body',async()=>{
 const submit=jest.fn().mockRejectedValueOnce(Error('PRIVATE_ERROR')).mockImplementation(async r=>receipt(r)),p={contextKey:'a',answer,reporter:{submitAiReport:submit}};draw(p);find('ai-report-open').props.onPress();draw(p);find('ai-report-reason-harmful').props.onPress();draw(p);find('ai-report-send').props.onPress();await flush();draw(p);expect(find('ai-report-status').props.children).not.toContain('PRIVATE_ERROR');find('ai-report-close').props.onPress();draw(p);find('ai-report-open').props.onPress();draw(p);expect(find('ai-report-reason-other').props.disabled).toBe(true);find('ai-report-send').props.onPress();await flush();expect(submit.mock.calls[1][0]).toEqual(submit.mock.calls[0][0]);
});
test('a late result after context/account change cannot show success for the new record',async()=>{
 let resolve!:(x:any)=>void;const submit=jest.fn(r=>new Promise<any>(done=>{resolve=()=>done(receipt(r));})),p={contextKey:'a',answer,reporter:{submitAiReport:submit}};draw(p);find('ai-report-open').props.onPress();draw(p);find('ai-report-reason-harmful').props.onPress();draw(p);find('ai-report-send').props.onPress();await flush();draw({...p,contextKey:'b'});resolve(null);await flush();draw({...p,contextKey:'b'});expect(find('ai-report-status')).toBeUndefined();expect(nodes(tree).find(n=>n.type==='Modal').props.visible).toBe(false);
});

test('user-written, real AI and explicit fixture scripts keep distinct provenance, damaged legacy data cannot break reporting UI',()=>{
 expect(answerOriginLabel('user_written','gateway_mock')).toBe('내가 쓴 대본');expect(answerOriginLabel('ai_generated','gateway_live')).toBe('AI가 만든 추천 답변');expect(answerOriginLabel('development_fixture')).toBe('예시 대본');expect(answerOriginLabel('unknown')).toBe('기준 대본');expect(aiResultExcerpt({...answer,feedback_cards:{}},null)).toBe('');
});

test('explicitly disabled reporting has no dead-end choices or send action and always has a close action',()=>{
 const submit=jest.fn(),p={contextKey:'a',answer,reporter:{aiReportsAvailable:()=>false,submitAiReport:submit}};
 draw(p);find('ai-report-open').props.onPress();draw(p);
 expect(find('ai-report-reason-harmful')).toBeUndefined();expect(find('ai-report-include')).toBeUndefined();expect(find('ai-report-send')).toBeUndefined();expect(find('ai-report-unavailable').props.children).toBe(AI_REPORT_COPY.unavailable);
 find('ai-report-close').props.onPress();draw(p);expect(nodes(tree).find(n=>n.type==='Modal').props.visible).toBe(false);expect(submit).not.toHaveBeenCalled();
});
test('confirmed reception remains visible after closing and reopening without reposting',async()=>{
 const submit=jest.fn(async r=>receipt(r)),p={contextKey:'a',answer,reporter:{submitAiReport:submit}};
 draw(p);find('ai-report-open').props.onPress();draw(p);find('ai-report-reason-other').props.onPress();draw(p);find('ai-report-send').props.onPress();await flush();draw(p);
 expect(find('ai-report-status').props.children).toBe(AI_REPORT_COPY.received);expect(find('ai-report-send')).toBeUndefined();expect(find('ai-report-options')).toBeUndefined();
 find('ai-report-close').props.onPress();draw(p);find('ai-report-open').props.onPress();draw(p);
 expect(find('ai-report-status').props.children).toBe(AI_REPORT_COPY.received);expect(find('ai-report-send')).toBeUndefined();expect(submit).toHaveBeenCalledTimes(1);
});
test('a cached send action rechecks reporting availability before any transmission',async()=>{
 let available=true;const submit=jest.fn(),reporter={aiReportsAvailable:()=>available,submitAiReport:submit},p={contextKey:'a',answer,reporter};
 draw(p);find('ai-report-open').props.onPress();draw(p);find('ai-report-reason-harmful').props.onPress();draw(p);const stale=find('ai-report-send').props.onPress;
 available=false;draw(p);stale();await flush();expect(submit).not.toHaveBeenCalled();expect(find('ai-report-reason-harmful')).toBeUndefined();
});
