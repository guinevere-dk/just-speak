import React from 'react';
import {submissionStatus} from '../src/features/story/submissionStatus';
import {StoredSubmissionList} from '../src/features/notes/StoredSubmissionList';
import type {SubmissionSummary} from '../src/services/submissionJournal';
jest.mock('react-native',()=>({View:'View',Text:'Text',TouchableOpacity:'TouchableOpacity',StyleSheet:{create:(s:any)=>s}}));
jest.mock('../src/ui/primitives',()=>({Icon:'Icon',ui:{heading:{},card:{},body:{},muted:{}}}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):[v,...nodes(v.props?.children)];
const item=(stage:SubmissionSummary['stage'],readyToSave=false,archived=false):SubmissionSummary=>({jobId:'learning_synthetic',question:'Synthetic question?',topic:'합성 주제',createdAt:'synthetic',stage,readyToSave,archived});
test.each(['asr_pending','answer_pending','answer_prepared'] as const)('an uncertain %s dispatch never promises unused credits or a new free generation',stage=>{
 const facts=submissionStatus(item(stage));expect(facts).toContain('처리·차감 상태 확인 필요');expect(facts.join(' ')).not.toMatch(/미사용|차감 없음|재요청 가능/);
});
test('a never-dispatched prepared job is distinguished from an already-generated cached result',()=>{
 expect(submissionStatus(item('prepared'))).toEqual(['녹음은 안전하게 보관됐어요','대본·코칭 없음','코칭 횟수는 차감되지 않았어요']);
 expect(submissionStatus(item('save_pending',true))).toEqual(['녹음은 안전하게 보관됐어요','대본·코칭 생성 완료','추가 차감 없이 저장할 수 있어요']);
});
test('pending and archived audio are discoverable from Notes without pretending to be generated scripts',()=>{
 const pending=item('answer_pending'),archived={...item('save_pending',true,true),jobId:'learning_archived'},items=[pending,archived],before=JSON.stringify(items),open=jest.fn();
 const tree=StoredSubmissionList({items,onOpen:open}),all=nodes(tree);expect(open).not.toHaveBeenCalled();
 expect(all.some(n=>n.props?.children==='코칭 확인 필요')).toBe(true);expect(all.some(n=>n.props?.children==='결과 저장 대기')).toBe(true);
 const row=all.find(n=>n.props?.testID==='notes-stored-learning_archived');row.props.onPress();expect(open).toHaveBeenCalledWith('learning_archived');expect(JSON.stringify(items)).toBe(before);
});
test('no stored recordings leaves the regular Notes screen unchanged',()=>{expect(StoredSubmissionList({items:[],onOpen:jest.fn()})).toBeNull();});
