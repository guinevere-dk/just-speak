import {parseBetaRequest} from '../../src/server/betaRequest';
import {PRACTICE_CATALOG} from '../../src/data/practiceCatalog';
import {SURVEY_QUESTION_CATALOG} from '../../src/data/surveyQuestions';
import {QUESTION_CATALOG} from '../../src/data/questions';

function request(variantId:string){
 const variant=PRACTICE_CATALOG.variants.find(v=>v.id===variantId)!;
 const family=PRACTICE_CATALOG.families.find(f=>f.id===variant.family_id)!;
 return {requestId:'synthetic-request',submissionId:'synthetic-submission',variantId:variant.id,questionFamilyId:family.id,
  promptEn:variant.prompt_en,promptKo:variant.meaning_ko,taskType:family.task_type,topicId:family.topic,
  originalStoryText:'Synthetic local test story.',requestedStyle:'simple'};
}
function parse(value:unknown){return parseBetaRequest('answer_generation',Buffer.from(JSON.stringify(value)),'application/json',{} as any);}
test('all catalogued survey prompts pass the gateway boundary without any provider call',()=>{
 expect(SURVEY_QUESTION_CATALOG.variants.length).toBeGreaterThan(0);
 for(const variant of SURVEY_QUESTION_CATALOG.variants){const value=request(variant.id);expect(parse(value)).toEqual(value);}
});
test('existing general prompts remain accepted and forged survey identity or prompt is rejected',()=>{
 expect(parse(request(QUESTION_CATALOG.variants[0].id))).toBeDefined();
 const value=request(SURVEY_QUESTION_CATALOG.variants[0].id);
 for(const override of [{promptEn:'Unreviewed prompt'},{variantId:'unknown-variant'},{questionFamilyId:'unknown-family'},{topicId:'unknown-topic'}]){
  expect(()=>parse({...value,...override})).toThrow();
 }
});
