import { QUESTION_CATALOG, ACTIVE_QUESTION_VARIANTS } from '../src/data/questions';
import { PRACTICE_CATALOG } from '../src/data/practiceCatalog';
import { REPORTED_QUESTIONS } from '../src/data/questions/reported';
import { emptySurveyAnswers, surveyFamilyIds } from '../src/domain/opicSurvey';
import { buildDiscoveryPool } from '../src/domain/questionDiscovery';
import { getRecallQuestionMetadata } from '../src/features/practice/recallQuestionMetadata';
import { parseBetaRequest } from '../src/server/betaRequest';

test('the release includes every collected question and the gateway accepts every reported identity', () => {
  expect(ACTIVE_QUESTION_VARIANTS).toHaveLength(503);
  expect(REPORTED_QUESTIONS).toHaveLength(303);
  const pool = buildDiscoveryPool(PRACTICE_CATALOG, {mode:'ALL_TOPICS',selectedTopicIds:[]}, []);
  for (const entry of REPORTED_QUESTIONS) {
    const familyId = `fam_${entry.key}`, variantId = `var_${entry.key}_1`;
    expect(pool.some(row => row.family.id === familyId)).toBe(true);
    const value = {requestId:'synthetic', submissionId:'synthetic-release', variantId, questionFamilyId:familyId,
      promptEn:entry.prompt, promptKo:entry.meaning, taskType:entry.type, topicId:entry.topic,
      originalStoryText:'Synthetic offline test story.', requestedStyle:'simple'};
    expect(parseBetaRequest('answer_generation',Buffer.from(JSON.stringify(value)),'application/json',{} as any)).toEqual(value);
    expect(() => parseBetaRequest('answer_generation',Buffer.from(JSON.stringify({...value,promptEn:'Forged prompt'})),'application/json',{} as any)).toThrow();
  }
});

test('survey reaches the new question bank without leaking unselected sports or overseas tasks', () => {
  const answers = {...emptySurveyAnswers(),work:'none',student:'no',course:'long_ago',home:'alone',
    leisure:['movies','parks'],hobbies:['music'],exercise:['no_exercise'],vacation:['domestic_travel']};
  const before = JSON.stringify(answers);
  const ids = surveyFamilyIds(answers);
  expect(ids).toContain('fam_movies_favorite_genre_reason');
  expect(ids).toContain('fam_park_two_places_comparison');
  expect(ids).toContain('fam_environment_children_recycling_education');
  expect(ids).toContain('fam_banking_branch_description');
  for (const id of ['fam_cycling_bicycle_description','fam_football_recent_game','fam_instruments_played_description',
    'fam_travel_overseas_trips_change','fam_technology_overseas_phone_questions','fam_work_memorable_mentor',
    'fam_home_guest_invitation_family_questions']) expect(ids).not.toContain(id);
  const withCycling = surveyFamilyIds({...answers,exercise:['cycling']});
  expect(withCycling).toContain('fam_cycling_bicycle_description');
  expect(withCycling).not.toContain('fam_football_recent_game');
  expect(surveyFamilyIds({...answers,hobbies:['instruments']})).toContain('fam_instruments_played_description');
  expect(surveyFamilyIds({...answers,vacation:['overseas_travel']})).toContain('fam_travel_overseas_trips_change');
  expect(JSON.stringify(answers)).toBe(before);
  expect(buildDiscoveryPool(PRACTICE_CATALOG,{mode:'ALL_TOPICS',selectedTopicIds:[],surveyFamilyIds:[]},[])).toEqual([]);
});

test('recall metadata accepts exact stored snapshots and cannot attribute a changed prompt or version', () => {
  const variant = QUESTION_CATALOG.variants.find(row => row.id === 'var_banking_branch_description_1')!;
  expect(getRecallQuestionMetadata(variant,null)?.family.id).toBe(variant.family_id);
  expect(getRecallQuestionMetadata({...variant,prompt_en:'Different saved wording'},null)).toBeNull();
  expect(getRecallQuestionMetadata({...variant,variant_version:2},null)).toBeNull();
  expect(getRecallQuestionMetadata(undefined,null)).toBeNull();
});
