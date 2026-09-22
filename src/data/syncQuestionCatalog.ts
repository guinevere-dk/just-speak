import { IDatabase } from './databaseInterface';
import { QuestionFamily, QuestionVariant } from '../domain/types';
import { QuestionCatalog, assertQuestionCatalog } from '../domain/questionCatalog';

/** Add catalog rows on startup. Identity/source are immutable; only review eligibility can change. */
export async function syncQuestionCatalog(db: IDatabase, catalog: QuestionCatalog): Promise<void> {
  assertQuestionCatalog(catalog);
  await db.withExclusiveTransactionAsync(async txn => {
    for (const family of catalog.families) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO question_families (id, title_ko, topic, task_type, version) VALUES (?, ?, ?, ?, ?);`,
        [family.id, family.title_ko, family.topic, family.task_type, family.version]
      );
      const stored = await txn.getFirstAsync<QuestionFamily>('SELECT * FROM question_families WHERE id = ?;', [family.id]);
      if (!stored || stored.title_ko !== family.title_ko || stored.topic !== family.topic || stored.task_type !== family.task_type || stored.version !== family.version) {
        throw new Error(`Historical Family identity conflict: ${family.id}`);
      }
    }
    for (const variant of catalog.variants) {
      await txn.runAsync(
        `INSERT OR IGNORE INTO question_variants (id, family_id, prompt_en, meaning_ko, variant_version, source_type, review_status, production_eligible)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [variant.id, variant.family_id, variant.prompt_en, variant.meaning_ko, variant.variant_version, variant.source_type, variant.review_status, variant.production_eligible]
      );
      const stored = await txn.getFirstAsync<QuestionVariant>('SELECT * FROM question_variants WHERE id = ?;', [variant.id]);
      if (!stored || stored.family_id !== variant.family_id || stored.prompt_en !== variant.prompt_en || stored.meaning_ko !== variant.meaning_ko || stored.variant_version !== variant.variant_version || stored.source_type !== variant.source_type) {
        throw new Error(`Historical Variant identity conflict: ${variant.id}`);
      }
      if (stored.review_status !== variant.review_status || stored.production_eligible !== variant.production_eligible) {
        await txn.runAsync('UPDATE question_variants SET review_status = ?, production_eligible = ? WHERE id = ?;',
          [variant.review_status, variant.production_eligible, variant.id]);
      }
    }
  });
}
