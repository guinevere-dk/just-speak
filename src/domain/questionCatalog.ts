import { QuestionFamily, QuestionVariant, TASK_TYPES } from './types';

export type CatalogSelectionStatus = 'active' | 'retired';

export interface CatalogFamily extends QuestionFamily {
  /** Available only through an explicitly applied survey. */
  survey_only?: boolean;
  /** One reusable answer intent; topic alone never establishes compatibility. */
  answer_intent: string;
  selection_status: CatalogSelectionStatus;
}

export interface CatalogVariant extends QuestionVariant {
  /** Reviewable description of the content this prompt asks for. */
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
  const activePrompts = new Set<string>();
  const activeFamilyIds = new Set<string>();
  for (const family of families) {
    if (!family.id.trim() || familyById.has(family.id)) errors.push(`Duplicate or empty Family ID: ${family.id}`);
    familyById.set(family.id, family);
    if (!family.topic.trim() || !family.title_ko.trim() || !family.answer_intent.trim()) errors.push(`Missing Family intent/topic/title: ${family.id}`);
    if (!TASK_TYPES.includes(family.task_type)) errors.push(`Invalid internal task type: ${family.id}`);
    if (!Number.isInteger(family.version) || family.version < 1) errors.push(`Invalid Family version: ${family.id}`);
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
    if (!['original_development_fixture', 'original_app_authored'].includes(variant.source_type)) errors.push(`Invalid source provenance: ${variant.id}`);
    if (!['development_only', 'pilot_reviewed'].includes(variant.review_status)) errors.push(`Invalid review status: ${variant.id}`);
    if (![0, 1].includes(variant.production_eligible) || (variant.production_eligible === 1 &&
      (variant.review_status !== 'pilot_reviewed' || variant.selection_status !== 'active'))) errors.push(`Invalid release eligibility: ${variant.id}`);
    if (variant.selection_status === 'active' && family?.selection_status !== 'active') errors.push(`Active Variant requires active Family: ${variant.id}`);
    if (variant.selection_status === 'active') {
      const normalizedPrompt = variant.prompt_en.trim().replace(/\s+/g, ' ').toLowerCase();
      if (activePrompts.has(normalizedPrompt)) errors.push(`Duplicate active prompt: ${variant.id}`);
      activePrompts.add(normalizedPrompt);
      activeFamilyIds.add(variant.family_id);
    }
  }
  for (const variant of variants) {
    if (variant.replaces_variant_id && variantById.get(variant.replaces_variant_id)?.selection_status !== 'retired') {
      errors.push(`Replacement requires a retained retired Variant: ${variant.id}`);
    }
  }
  for (const family of families) {
    if (family.selection_status === 'active' && !activeFamilyIds.has(family.id)) errors.push(`Active Family has no active Variant: ${family.id}`);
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
