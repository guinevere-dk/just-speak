import type { TaskType } from '../domain/types';
import { PRACTICE_CATALOG } from './practiceCatalog';
import { TOPIC_DISPLAY } from './topics';

export interface GuideSampleQuestion {
  readonly familyId: string;
  readonly variantId: string;
  readonly topicId: string;
  readonly topicLabelKo: string;
  readonly titleKo: string;
  readonly promptEn: string;
  readonly meaningKo: string;
}

export interface GuideQuestionTopicGroup {
  readonly topicId: string;
  readonly topicLabelKo: string;
  readonly questions: readonly GuideSampleQuestion[];
}

const TOPIC_ORDER = new Map<string, number>(TOPIC_DISPLAY.map((t, index) => [t.id, index]));
const TOPIC_LABEL = new Map<string, string>(TOPIC_DISPLAY.map(t => [t.id, t.labelKo]));
const CACHE = new Map<TaskType, readonly GuideQuestionTopicGroup[]>();

/** Returns deduplicated representative active questions grouped by topic for a Cram Boost task type. */
export function getGuideQuestionTopics(taskType: TaskType): readonly GuideQuestionTopicGroup[] {
  const cached = CACHE.get(taskType);
  if (cached) return cached;

  const grouped = new Map<string, { questions: GuideSampleQuestion[]; seenPrompts: Set<string> }>();
  for (const family of PRACTICE_CATALOG.families) {
    if (family.task_type !== taskType || family.selection_status !== 'active') continue;
    const activeVariants = PRACTICE_CATALOG.variants.filter(
      v => v.family_id === family.id && v.selection_status === 'active',
    );
    const variant = activeVariants.find(v => v.production_eligible === 1) ?? activeVariants[0];
    if (!variant) continue;

    const normalizedPrompt = variant.prompt_en.trim().toLowerCase();
    let bucket = grouped.get(family.topic);
    if (!bucket) {
      bucket = { questions: [], seenPrompts: new Set<string>() };
      grouped.set(family.topic, bucket);
    }
    if (bucket.seenPrompts.has(normalizedPrompt)) continue;
    bucket.seenPrompts.add(normalizedPrompt);

    bucket.questions.push({
      familyId: family.id,
      variantId: variant.id,
      topicId: family.topic,
      topicLabelKo: TOPIC_LABEL.get(family.topic) ?? '추가 주제',
      titleKo: family.title_ko,
      promptEn: variant.prompt_en,
      meaningKo: variant.meaning_ko,
    });
  }

  const orderedTopicIds = [...grouped.keys()].sort((a, b) => {
    const orderA = TOPIC_ORDER.get(a);
    const orderB = TOPIC_ORDER.get(b);
    if (orderA !== undefined && orderB !== undefined) return orderA - orderB;
    if (orderA !== undefined) return -1;
    if (orderB !== undefined) return 1;
    return a.localeCompare(b);
  });

  const result: GuideQuestionTopicGroup[] = orderedTopicIds.map(topicId => ({
    topicId,
    topicLabelKo: TOPIC_LABEL.get(topicId) ?? '추가 주제',
    questions: grouped.get(topicId)!.questions,
  }));
  CACHE.set(taskType, result);
  return result;
}
