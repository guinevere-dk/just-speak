"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.costLedgerAggregate = costLedgerAggregate;
const better_sqlite3_1 = __importDefault(require("better-sqlite3"));
function costLedgerAggregate(db, from, until, checkedAt) {
    const a = Date.parse(from), b = Date.parse(until);
    if (!/^\d{4}-\d\d-\d\dT/.test(from) || !/^\d{4}-\d\d-\d\dT/.test(until) || !Number.isFinite(a) || !Number.isFinite(b) || a >= b)
        throw new Error('Invalid ledger window');
    const start = new Date(a).toISOString(), end = new Date(b).toISOString();
    const row = db.prepare('SELECT COUNT(*) AS count FROM beta_feedback_receipts WHERE completed_at >= ? AND completed_at < ?').get(start, end);
    return { event: 'cost_monitor_ledger', count: row.count, from: start, until: end, checkedAt, modeScope: 'mixed_or_unknown' };
}
/** Run only in the existing private gateway shell. No identity/content rows, backups or schema changes. */
function main() {
    const args = process.argv.slice(2);
    if (args.length !== 4 || args[0] !== '--from' || args[2] !== '--until')
        throw new Error('Invalid ledger window');
    // Existing Render disk only. Never run locally against user databases.
    const db = new better_sqlite3_1.default('/var/data/just-speak/gateway.sqlite', { readonly: true, fileMustExist: true });
    try {
        db.pragma('query_only = ON');
        // The existing table has no mode provenance. Never label the result live or use it as a live cost denominator.
        process.stdout.write(JSON.stringify(costLedgerAggregate(db, args[1], args[3], new Date().toISOString())) + '\n');
    }
    finally {
        db.close();
    }
}
if (require.main === module) {
    try {
        main();
    }
    catch {
        process.stderr.write('COST_LEDGER_SUMMARY_FAILED: private gateway read-only source unavailable.\n');
        process.exitCode = 1;
    }
}
