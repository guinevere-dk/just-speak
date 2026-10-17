"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defineReviewedPack = defineReviewedPack;
/** Call only for original prompts whose meaning and English/Korean wording were reviewed.
 * IDs are explicit authoring data, never derived from titles or array positions.
 * The pilot review is documented in P4_QUESTION_CATALOG_SCALE_PILOT.md.
 */
function defineReviewedPack(topic, entries) {
    return {
        families: entries.map(({ variants, ...family }) => ({ ...family, topic, version: 1, selection_status: 'active' })),
        variants: entries.flatMap(family => family.variants.map(variant => ({
            ...variant, family_id: family.id, variant_version: 1, selection_status: 'active',
            source_type: 'original_app_authored', review_status: 'pilot_reviewed', production_eligible: 1,
        }))),
    };
}
