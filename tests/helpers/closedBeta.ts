import { BetaStore } from '../../src/server/betaStore';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS } from '../../src/data/questions';
export function createConsentedToken(store:BetaStore,...args:Parameters<BetaStore['create']>) {
  const issued=store.create(...args);store.participation.accept(issued.record.id,'1',true);return issued;
}
let sequence=0;
export function betaGenerationInput() {
  const variant=ACTIVE_QUESTION_VARIANTS[0], family=ACTIVE_QUESTION_FAMILIES.find(f=>f.id===variant.family_id)!;
  return {requestId:'test_'+(++sequence),submissionId:'learning_test_'+sequence,topicId:family.topic,questionFamilyId:family.id,
    variantId:variant.id,promptEn:variant.prompt_en,taskType:family.task_type,originalStoryText:'I live in a small home.',requestedStyle:'simple' as const};
}
