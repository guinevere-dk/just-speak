import { PRACTICE_CATALOG } from '../../data/practiceCatalog';
import type { InitialStory, QuestionVariant } from '../../domain/types';

/** Display-only lookup from the validated snapshot; never query outside the active account scope. */
export function getRecallQuestionMetadata(override: QuestionVariant | undefined, story: InitialStory | null) {
  const id = override?.id ?? story?.question_variant_id;
  const prompt = override?.prompt_en ?? story?.prompt_snapshot;
  const version = override?.variant_version ?? story?.variant_version;
  const variant = PRACTICE_CATALOG.variants.find(row => row.id === id && row.prompt_en === prompt && row.variant_version === version);
  if (!variant) return null;
  const family = PRACTICE_CATALOG.families.find(row => row.id === variant.family_id);
  return family ? { family, variant } : null;
}
