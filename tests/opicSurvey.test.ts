import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { migrateDatabase } from '../src/data/migrations';
import { getOrCreateLocalProfile } from '../src/data/repository';
import { loadSurvey, mutateSurvey, offerSurveyAfterFeedback, writeSurvey } from '../src/data/opicSurvey';
import { assertSurveyAnswers, assertSurveyState, emptySurveyAnswers, emptySurveyState, SurveyAnswers, surveyErrors, surveyFamilyIds, surveyPreferences } from '../src/domain/opicSurvey';
import { BACKGROUND_GROUPS, SURVEY_GROUPS } from '../src/data/opicSurveyOptions';
import { PRACTICE_CATALOG } from '../src/data/practiceCatalog';
import { SURVEY_QUESTION_CATALOG } from '../src/data/surveyQuestions';
import { QUESTION_CATALOG } from '../src/data/questions';
import { getAnswerFlowHint } from '../src/data/answerFlowHints';
import { buildDiscoveryPool } from '../src/domain/questionDiscovery';
import { getEligibleQuestionCatalog } from '../src/domain/topicPreferences';
import { loadTopicPreferences } from '../src/data/topicPreferences';
import { resolveSpeakingEntry } from '../src/features/home/resolveSpeakingEntry';
import { vaultFixture, accountA, accountB } from './accounts/fixture';
import { createVaultDatabase } from '../src/accounts/learningAccess';
import { captureLearningTransfer, restoreLearningTransfer, validateTransferShape } from '../src/accounts/learningTransfer';
import { completeFeedbackReveal } from '../src/services/feedbackRevealService';
import { historySnapshot } from './helpers/recallFixture';

const valid = (): SurveyAnswers => ({ ...emptySurveyAnswers(), work: 'none', student: 'no', course: 'long_ago', home: 'alone',
  leisure: ['movies','performances','shopping','concerts','parks'], hobbies: ['music'], exercise: ['jogging','walking','no_exercise'],
  vacation: ['domestic_travel','overseas_travel','staycation'] });

test('inventory has stable unique identifiers, all 69 interest choices and complete minimum rules', () => {
  expect(SURVEY_GROUPS.map(g => g.options.length)).toEqual([26,14,24,5]);
  for (const g of [...SURVEY_GROUPS, ...BACKGROUND_GROUPS]) expect(new Set(g.options.map(o => o.id)).size).toBe(g.options.length);
  expect(surveyErrors(valid())).toEqual([]);
  expect(surveyErrors(emptySurveyAnswers())).toHaveLength(9);
  const selected=valid();selected.leisure=['movies'];expect(surveyErrors(selected)).toContain('여가 활동에서 2개 이상 선택해 주세요.');
  expect(()=>assertSurveyAnswers({...valid(),exercise:['unknown']})).toThrow('SURVEY_INVALID');
  expect(()=>assertSurveyAnswers({...valid(),hobbies:['music','music']})).toThrow('SURVEY_INVALID');
  expect(()=>assertSurveyAnswers({...valid(),extra:1})).toThrow('SURVEY_INVALID');
  expect(()=>assertSurveyState({...emptySurveyState(),applied:emptySurveyAnswers()})).toThrow('SURVEY_INVALID');
});
test('every selectable interest and applicable background has dedicated reviewed questions and precise hints', () => {
  const full=valid();for(const group of SURVEY_GROUPS)full[group.id]=group.options.map(o=>o.id);
  for(const key of surveyFamilyIds(full))expect(PRACTICE_CATALOG.families.some(f=>f.id===key)).toBe(true);
  for(const variant of SURVEY_QUESTION_CATALOG.variants){
    expect(getAnswerFlowHint(variant.family_id,variant)?.steps).toHaveLength(3);
    expect(getAnswerFlowHint(variant.family_id,{...variant,prompt_en:variant.prompt_en+' changed'})).toBeNull();
    expect(getAnswerFlowHint(variant.family_id,{...variant,variant_version:2})).toBeNull();
  }
  const active=PRACTICE_CATALOG.variants.filter(v=>v.selection_status==='active');
  expect(new Set(active.map(v=>v.prompt_en)).size).toBe(active.length);
});
test('unconfigured discovery stays identical; survey restricts exact activities and never widens an empty selection', () => {
  expect(buildDiscoveryPool(PRACTICE_CATALOG,{mode:'ALL_TOPICS',selectedTopicIds:[]},[])).toEqual(buildDiscoveryPool(QUESTION_CATALOG,{mode:'ALL_TOPICS',selectedTopicIds:[]},[]));
  const selected=valid();selected.vacation=['domestic_travel','staycation'];selected.leisure.push('cafes');
  const preference=surveyPreferences(selected), pool=buildDiscoveryPool(PRACTICE_CATALOG,preference,[]);
  expect(pool.map(p=>p.family.id).sort()).toEqual(surveyFamilyIds(selected).sort());
  expect(pool.some(p=>p.family.id.includes('overseas'))).toBe(false);
  expect(pool.some(p=>p.family.id.includes('home_family'))).toBe(false);
  expect(pool.some(p=>p.family.id.includes('work_'))).toBe(false);
  expect(pool.some(p=>p.family.id.includes('instruments'))).toBe(false);
  expect(buildDiscoveryPool(PRACTICE_CATALOG,{mode:'ALL_TOPICS',selectedTopicIds:[],surveyFamilyIds:[]},[])).toEqual([]);
  expect(()=>getEligibleQuestionCatalog(PRACTICE_CATALOG,{mode:'ALL_TOPICS',selectedTopicIds:[],surveyFamilyIds:['unknown']})).toThrow('No active questions');
});
test('draft persists over close/reopen; application is explicit and duplicate/stale writes cannot overwrite it', async () => {
  const root=mkdtempSync(join(tmpdir(),'opic-survey-')),file=join(root,'test.db');
  let db=new NodeDatabaseAdapter(new Database(file));
  await db.execAsync('PRAGMA foreign_keys=ON');await migrateDatabase(db);
  try{
    const user=await getOrCreateLocalProfile(db);
    expect(await loadSurvey(db,user.id)).toEqual(emptySurveyState());
    const draft=await mutateSurvey(db,user.id,0,{kind:'draft',answers:valid(),step:3});
    expect(await loadTopicPreferences(db,user.id)).toEqual({mode:'ALL_TOPICS',selectedTopicIds:[]});
    db.db.close();db=new NodeDatabaseAdapter(new Database(file));
    expect(await loadSurvey(db,user.id)).toEqual(draft);
    const applied=await mutateSurvey(db,user.id,draft.revision,{kind:'apply',answers:valid()});
    expect((await loadTopicPreferences(db,user.id)).surveyFamilyIds).toEqual(surveyFamilyIds(valid()));
    await expect(mutateSurvey(db,user.id,draft.revision,{kind:'apply',answers:valid()})).rejects.toThrow('SURVEY_CONFLICT');
    await mutateSurvey(db,user.id,applied.revision,{kind:'draft',answers:emptySurveyAnswers(),step:0});
    expect((await loadTopicPreferences(db,user.id)).surveyFamilyIds).toEqual(surveyFamilyIds(valid()));
    const latest=await loadSurvey(db,user.id);
    await expect(mutateSurvey(db,user.id,latest.revision,{kind:'apply',answers:emptySurveyAnswers()})).rejects.toThrow('SURVEY_INCOMPLETE');
    expect((await loadSurvey(db,user.id)).applied).toEqual(valid());
    await mutateSurvey(db,user.id,latest.revision,{kind:'deactivate'});
    expect(await loadTopicPreferences(db,user.id)).toEqual({mode:'ALL_TOPICS',selectedTopicIds:[]});
    expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({user_version:8});
  }finally{db.db.close();rmSync(root,{recursive:true,force:true});}
});
test('survey and new question entry use real account scopes and reject stale/foreign capabilities', async () => {
  const f=await vaultFixture();
  try{
    const a=await f.claim(),port=createVaultDatabase(a),owner=a.snapshot.profileId;
    await mutateSurvey(port,owner,0,{kind:'apply',answers:valid()});
    const family=SURVEY_QUESTION_CATALOG.families[0],variant=SURVEY_QUESTION_CATALOG.variants.find(v=>v.family_id===family.id)!;
    expect((await resolveSpeakingEntry(port,owner,family,variant)).kind).toBe('new_answer');
    await expect(loadSurvey(port,'foreign')).rejects.toThrow('VAULT_ACCESS_DENIED');
    await f.coordinator.logout();const b=await f.claim(accountB,'separate');
    expect(await b.learning.loadSurvey()).toEqual(emptySurveyState());
    await expect(loadSurvey(port,owner)).rejects.toThrow('VAULT_SESSION_STALE');
    const reopened=await f.reopen(),restored=await reopened.login(accountA);
    expect((await restored.learning.loadSurvey()).applied).toEqual(valid());
  }finally{f.close();}
});
test('backup adds survey only when present, restores draft/applied choices and accepts older backups',async()=>{
  const source=await createNodeTestDatabase() as NodeDatabaseAdapter,target=await createNodeTestDatabase() as NodeDatabaseAdapter;
  try{
    const a=await getOrCreateLocalProfile(source),b=await getOrCreateLocalProfile(target),owner='test-owner';
    const old=(await captureLearningTransfer(source,a.id,owner)).data;expect(old.survey).toBeUndefined();validateTransferShape(old);
    const applied=await mutateSurvey(source,a.id,0,{kind:'apply',answers:valid()});
    await mutateSurvey(source,a.id,applied.revision,{kind:'draft',answers:{...valid(),home:'family'},step:0});
    const {data}=await captureLearningTransfer(source,a.id,owner);
    expect(data.survey?.promptRecordId).toBeNull();expect(data.survey?.prompt).toBe('dismissed');
    let id=0;await target.withExclusiveTransactionAsync(txn=>restoreLearningTransfer(txn,b.id,data,'a'.repeat(64),[],()=>String(++id),owner));
    expect((await loadSurvey(target,b.id)).applied?.home).toBe('alone');
    expect((await loadSurvey(target,b.id)).draft?.home).toBe('family');
    expect((await loadTopicPreferences(target,b.id)).surveyFamilyIds).toEqual(surveyFamilyIds(valid()));
    const damaged=JSON.parse(JSON.stringify(data));damaged.survey.applied.home='unknown';expect(()=>validateTransferShape(damaged)).toThrow();
  }finally{source.db.close();target.db.close();}
});
test('feedback invitation is scoped, requires actual completed feedback and stays dismissed across reopen',async()=>{
  const db=await createNodeTestDatabase() as NodeDatabaseAdapter;
  try{
    const user=await getOrCreateLocalProfile(db);
    expect(await offerSurveyAfterFeedback(db,user.id,'missing')).toEqual(emptySurveyState());
    const state=await writeSurvey(db,user.id,{...emptySurveyState(),revision:1,prompt:'available',promptRecordId:'first-feedback'});
    await mutateSurvey(db,user.id,state.revision,{kind:'dismiss'});
    expect((await offerSurveyAfterFeedback(db,user.id,'missing')).prompt).toBe('dismissed');
  }finally{db.db.close();}
});
test('only the first completed feedback offers an invitation; partial feedback and existing users do not',async()=>{
  const first=await vaultFixture(),existing=await vaultFixture();
  try{
    const a=await first.claim(),port=createVaultDatabase(a),owner=a.snapshot.profileId;
    expect((await offerSurveyAfterFeedback(port,owner,'baseline')).prompt).toBe('unseen');
    await completeFeedbackReveal(port,'baseline',3);
    const offered=await offerSurveyAfterFeedback(port,owner,'baseline');expect(offered.prompt).toBe('available');
    expect(offered.promptRecordId).toBe('baseline');
    expect(await offerSurveyAfterFeedback(port,owner,'baseline')).toEqual(offered);
    await expect(offerSurveyAfterFeedback(port,owner,'foreign-record')).rejects.toThrow('VAULT_ACCESS_DENIED');
    const history=await historySnapshot(first.db),hash=first.hash();
    const dismissed=await mutateSurvey(port,owner,offered.revision,{kind:'dismiss'});
    await mutateSurvey(port,owner,dismissed.revision,{kind:'apply',answers:valid()});
    expect(await historySnapshot(first.db)).toEqual(history);expect(first.hash()).toBe(hash);
    const reopened=await first.reopen(),restored=await reopened.login(accountA);
    expect((await restored.learning.offerSurveyAfterFeedback('baseline')).prompt).toBe('dismissed');
    const b=await existing.claim();
    await existing.db.runAsync(`INSERT INTO question_learning_records SELECT 'second-feedback',note_id,question_variant_id,audio_asset_id,
      answer_version_id,practice_session_id,practice_attempt_id,transcript_raw,answer_generation_json,practice_analysis_json,created_at,completed_at
      FROM question_learning_records WHERE id='baseline'`);
    await existing.db.runAsync("INSERT INTO feedback_reveal_state VALUES('second-feedback',3,'now','now','now','now')");
    await completeFeedbackReveal(createVaultDatabase(b),'baseline',3);
    expect((await b.learning.offerSurveyAfterFeedback('baseline')).prompt).toBe('dismissed');
  }finally{first.close();existing.close();}
});
