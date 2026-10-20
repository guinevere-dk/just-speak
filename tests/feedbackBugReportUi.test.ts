import React from 'react';
import {FeedbackBugReport,bugReportBody} from '../src/features/story/FeedbackBugReport';
import {GatewayError} from '../src/ai/contracts/gatewayError';
import {feedbackFailure} from '../src/features/story/feedbackFailure';
let mockSlots:any[]=[],mockCursor=0,mockDeps:any[][]=[],mockEffectCursor=0,mockEffects:(()=>void)[]=[],mockCleanup:((()=>void)|undefined)[]=[];
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(v:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=v;return [mockSlots[i],(n:any)=>mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n];},
 useRef:(v:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:v});},
 useEffect:(fn:()=>any,deps:any[])=>{const i=mockEffectCursor++,old=mockDeps[i];if(!old||deps.some((v,j)=>!Object.is(v,old[j]))){mockDeps[i]=deps;mockEffects.push(()=>{mockCleanup[i]?.();mockCleanup[i]=fn();});}}
}));
jest.mock('react-native',()=>({View:'View',Text:'Text',StyleSheet:{create:(s:any)=>s},Linking:{openURL:jest.fn(async()=>{})}}));
jest.mock('../src/ui/primitives',()=>({ActionButton:'ActionButton',ui:{muted:{}}}));
jest.mock('../src/config/appVersion',()=>({getAppBuildInfo:()=>({version:'synthetic-version',buildNumber:43})}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
let tree:any;const draw=(p:any)=>{mockCursor=0;mockEffectCursor=0;tree=FeedbackBugReport(p);mockEffects.splice(0).forEach(fn=>fn());};
const settle=async(p:any)=>{for(let i=0;i<12;i++){await Promise.resolve();draw(p);}};
const id=(v:string)=>nodes(tree).find(n=>n.props?.testID===v);
const props=()=>({screen:'recording-feedback',code:'UPSTREAM_ERROR',contextKey:'synthetic-context',reporter:{aiReportsAvailable:()=>true,submitAiReport:jest.fn(async(r:any)=>({requestId:r.requestId,receiptId:'air_'+'a'.repeat(64),status:'received',receivedAtMs:Date.now()}))}});
beforeEach(()=>{mockSlots=[];mockCursor=0;mockDeps=[];mockEffects=[];mockCleanup=[];jest.clearAllMocks();});
afterEach(()=>mockCleanup.forEach(fn=>fn?.()));
test('mount is inert and double press sends only public metadata once, with a confirmed receipt',async()=>{
 const p=props();draw(p);expect(p.reporter.submitAiReport).not.toHaveBeenCalled();
 id('feedback-bug-report-send').props.onPress();id('feedback-bug-report-send').props.onPress();await settle(p);
 expect(p.reporter.submitAiReport).toHaveBeenCalledTimes(1);const request=p.reporter.submitAiReport.mock.calls[0][0];
 expect(Object.keys(request).sort()).toEqual(['excerpt','kind','reason','requestId']);expect(request.excerpt).toBe(bugReportBody('recording-feedback','UPSTREAM_ERROR'));
 expect(request.excerpt).not.toContain(p.contextKey);expect(id('feedback-bug-report-status').props.children).toBe('버그 신고를 접수했어요.');
 id('feedback-bug-report-send').props.onPress();await settle(p);expect(p.reporter.submitAiReport).toHaveBeenCalledTimes(1);
});
test('an unconfirmed receipt is never success and an explicit report retry reuses the same identity',async()=>{
 const p=props();p.reporter.submitAiReport.mockRejectedValueOnce(Error('uncertain'));draw(p);id('feedback-bug-report-send').props.onPress();await settle(p);
 expect(id('feedback-bug-report-status').props.children).toContain('접수를 확인하지 못');id('feedback-bug-report-send').props.onPress();await settle(p);
 expect(p.reporter.submitAiReport.mock.calls[0][0]).toEqual(p.reporter.submitAiReport.mock.calls[1][0]);expect(id('feedback-bug-report-send').props.disabled).toBe(true);
});
test('a stale context cannot display a late receipt',async()=>{
 const p=props();let finish!:(v:any)=>void;p.reporter.submitAiReport.mockImplementationOnce(()=>new Promise(r=>finish=r));draw(p);id('feedback-bug-report-send').props.onPress();await settle(p);
 const next={...p,contextKey:'other-context'};draw(next);const request=p.reporter.submitAiReport.mock.calls[0][0];finish({requestId:request.requestId,receiptId:'air_'+'a'.repeat(64),status:'received',receivedAtMs:Date.now()});await settle(next);
 expect(id('feedback-bug-report-status')).toBeUndefined();expect(id('feedback-bug-report-send').props.disabled).toBe(false);
});
test('unavailable reporting opens a user-sent mail draft and never claims receipt',async()=>{
 const p={...props(),reporter:undefined};draw(p);expect(require('react-native').Linking.openURL).not.toHaveBeenCalled();id('feedback-bug-report-send').props.onPress();await settle(p);
 const url=require('react-native').Linking.openURL.mock.calls[0][0];expect(url).toMatch(/^mailto:support.dksoft@gmail.com\?/);expect(decodeURIComponent(url)).toContain('녹음·문장·계정정보는 첨부하지 않았습니다.');expect(id('feedback-bug-report-status').props.children).toContain('직접 전송');
});
test('raw exception text, identifiers and malformed error codes are not disclosed',()=>{
 const secret='private transcript user@example.invalid file:///private.m4a';
 expect(bugReportBody('saved-feedback',secret)).not.toContain(secret);expect(bugReportBody('saved-feedback',secret)).toContain('FEEDBACK_UNAVAILABLE');
 expect(feedbackFailure(Error(secret)).message).not.toContain(secret);
 expect(feedbackFailure(new GatewayError('AUTH_EXPIRED')).action).toBe('account');
 expect(feedbackFailure(new GatewayError('ACCOUNT_RESULT_PENDING')).action).toBe('recover');
 expect(feedbackFailure(new GatewayError('INVALID_UPSTREAM_OUTPUT')).action).toBe('keep');
});
