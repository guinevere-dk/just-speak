import { QuestionFamily, QuestionVariant } from '../../domain/types';

export function getSelectedQuestion(selectedId: string, families: readonly QuestionFamily[], variants: readonly QuestionVariant[]): { family: QuestionFamily; variant: QuestionVariant } {
  const variant = variants.find((item) => item.id === selectedId) || variants[0];
  if (!variant) throw new Error('No active questions available');
  const family = families.find((item) => item.id === variant.family_id);
  if (!family) throw new Error(`Question family missing for ${variant.id}`);
  return { family, variant };
}

/** Visit every prompt once, spreading topics and separating a Family's alternate wordings.
 * This is a practice rotation, not a simulated official exam combo or adaptive difficulty.
 */
export function getQuestionRotation(variants: readonly QuestionVariant[], families: readonly QuestionFamily[]): QuestionVariant[] {
  const familyById = new Map(families.map(family => [family.id, family]));
  const topics = new Map<string, Map<string, QuestionVariant[]>>();
  for (const variant of variants) {
    const topic = familyById.get(variant.family_id)?.topic ?? variant.family_id;
    if (!topics.has(topic)) topics.set(topic, new Map());
    const bucket = topics.get(topic)!;
    if (!bucket.has(variant.family_id)) bucket.set(variant.family_id, []);
    bucket.get(variant.family_id)!.push(variant);
  }
  const interleave = (groups: readonly QuestionVariant[][]) => {
    const result: QuestionVariant[] = [];
    const longest = Math.max(0, ...groups.map(group => group.length));
    for (let index = 0; index < longest; index++) for (const group of groups) if (group[index]) result.push(group[index]);
    return result;
  };
  return interleave([...topics.values()].map(bucket => interleave([...bucket.values()])));
}

export function getNextQuestionId(currentId: string, variants: readonly QuestionVariant[], families?: readonly QuestionFamily[]): string {
  if (variants.length === 0) throw new Error('No questions available');
  const rotation = families ? getQuestionRotation(variants, families) : variants;
  const currentIndex = rotation.findIndex((item) => item.id === currentId);
  return rotation[(currentIndex + 1) % rotation.length].id;
}
