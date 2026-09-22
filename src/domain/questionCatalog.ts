import { QuestionFamily, QuestionVariant } from './types';

export type CatalogSelectionStatus = 'active' | 'retired';

export interface CatalogFamily extends QuestionFamily {
  /** One reusable answer intent; topic alone never establishes compatibility. */
  answer_intent: string;
  selection_status: CatalogSelectionStatus;
}

export interface CatalogVariant extends QuestionVariant {
  /** Human-reviewed description of the content this prompt asks for. */
  answer_task: string;
  selection_status: CatalogSelectionStatus;
  /** Audit trail only. Never remap a historical ID through this field. */
  replaces_variant_id?: string;
}

export interface QuestionCatalog {
  families: readonly CatalogFamily[];
  variants: readonly CatalogVariant[];
}

/** Structural validation only. Semantic equivalence still requires content review. */
export function validateQuestionCatalog({ families, variants }: QuestionCatalog): string[] {
  const errors: string[] = [];
  const familyById = new Map<string, CatalogFamily>();
  const variantById = new Map<string, CatalogVariant>();
  for (const family of families) {
    if (!family.id.trim() || familyById.has(family.id)) errors.push(`Duplicate or empty Family ID: ${family.id}`);
    familyById.set(family.id, family);
    if (!family.topic.trim() || !family.title_ko.trim() || !family.answer_intent.trim()) errors.push(`Missing Family intent/topic/title: ${family.id}`);
    if (!['active', 'retired'].includes(family.selection_status)) errors.push(`Invalid Family status: ${family.id}`);
  }
  for (const variant of variants) {
    if (!variant.id.trim() || variantById.has(variant.id)) errors.push(`Duplicate or empty Variant ID: ${variant.id}`);
    variantById.set(variant.id, variant);
    const family = familyById.get(variant.family_id);
    if (!family) errors.push(`Missing Family for Variant: ${variant.id}`);
    if (!variant.prompt_en.trim() || !variant.meaning_ko.trim() || !variant.answer_task.trim()) errors.push(`Missing prompt/meaning/answer task: ${variant.id}`);
    if (!Number.isInteger(variant.variant_version) || variant.variant_version < 1) errors.push(`Invalid Variant version: ${variant.id}`);
    if (!['active', 'retired'].includes(variant.selection_status)) errors.push(`Invalid Variant status: ${variant.id}`);
    if (variant.selection_status === 'active' && family?.selection_status !== 'active') errors.push(`Active Variant requires active Family: ${variant.id}`);
  }
  for (const variant of variants) {
    if (variant.replaces_variant_id && variantById.get(variant.replaces_variant_id)?.selection_status !== 'retired') {
      errors.push(`Replacement requires a retained retired Variant: ${variant.id}`);
    }
  }
  return errors;
}

export function assertQuestionCatalog(catalog: QuestionCatalog): void {
  const errors = validateQuestionCatalog(catalog);
  if (errors.length) throw new Error(errors.join('\n'));
}

export function assertVariantFamily(familyId: string, variant: QuestionVariant): void {
  if (variant.family_id !== familyId) throw new Error('Question Variant and answer Family do not match.');
}

export function getActiveCatalogQuestion(catalog: QuestionCatalog, variantId: string) {
  const variant = catalog.variants.find(item => item.id === variantId && item.selection_status === 'active');
  const family = catalog.families.find(item => item.id === variant?.family_id && item.selection_status === 'active');
  if (!variant || !family) throw new Error('이 질문은 새 연습 목록에서 사용할 수 없습니다.');
  return { family, variant };
}
