"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.runQualityExportCommand = runQualityExportCommand;
const fs_1 = require("fs");
const path_1 = require("path");
const betaStore_1 = require("../src/server/betaStore");
function csv(value) { const text = value == null ? '' : String(value); return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; }
function runQualityExportCommand(argv, clock = () => new Date()) {
    const value = (name) => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
    const storePath = (0, path_1.resolve)(value('--store') || process.env.BETA_STORE_PATH || '.local-beta/gateway.sqlite');
    const outputDir = (0, path_1.resolve)(value('--output') || '.local-beta/quality-export');
    const allowedRoot = (0, path_1.resolve)('.local-beta'), within = (0, path_1.relative)(allowedRoot, outputDir);
    if (!within || within.startsWith('..') || (0, path_1.isAbsolute)(within))
        throw new Error('Quality export must stay under .local-beta');
    if (!(0, fs_1.existsSync)(storePath))
        throw new Error('Quality store not found');
    const store = new betaStore_1.BetaStore(storePath, clock, Number(process.env.BETA_EVAL_RETENTION_DAYS || 180));
    try {
        const cases = store.quality.export();
        (0, fs_1.mkdirSync)(outputDir, { recursive: true, mode: 0o700 });
        const jsonl = cases.map(item => JSON.stringify(item)).join('\n') + (cases.length ? '\n' : '');
        const columns = ['case_id', 'quality_subject_id', 'submitted_answer_id', 'topic_id', 'family_id', 'variant_id', 'helpful', 'feedback_reason', 'reading_count', 'speaking_count', 'practice_attempt_count', 'created_at'];
        const rows = cases.map((item) => ({ case_id: item.case_id, quality_subject_id: item.quality_subject_id, submitted_answer_id: item.submitted_answer_id,
            topic_id: item.question?.topic_id, family_id: item.question?.family_id, variant_id: item.question?.variant_id, helpful: item.helpful,
            feedback_reason: item.feedback_reason, reading_count: item.reading_count, speaking_count: item.speaking_count,
            practice_attempt_count: item.practice_attempt_count, created_at: item.created_at }));
        const csvText = [columns.join(','), ...rows.map(row => columns.map(key => csv(row[key])).join(','))].join('\n') + '\n';
        (0, fs_1.writeFileSync)((0, path_1.resolve)(outputDir, 'cases.jsonl'), jsonl, { encoding: 'utf8', mode: 0o600 });
        (0, fs_1.writeFileSync)((0, path_1.resolve)(outputDir, 'summary.csv'), csvText, { encoding: 'utf8', mode: 0o600 });
        (0, fs_1.writeFileSync)((0, path_1.resolve)(outputDir, 'manifest.json'), JSON.stringify({ dataset_version: '1.0', exported_at: clock().toISOString(), case_count: cases.length,
            consent_filter: 'quality_improvement_consent=true', raw_audio_included: false, review_metadata_fields: ['selected_for_review', 'reviewer_status', 'review_notes'] }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
        return { outputDir, count: cases.length };
    }
    finally {
        store.close();
    }
}
if (require.main === module) {
    const result = runQualityExportCommand(process.argv.slice(2));
    console.log(`Exported ${result.count} consented quality cases to ${result.outputDir}`);
}
