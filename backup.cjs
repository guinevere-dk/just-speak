'use strict';
// Local admin only. SQLite online backup API includes committed WAL data.
// Never restores/overwrites the operational store. No dotenv or provider imports.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const tables = ['beta_tokens', 'upstream_attempts', 'usage_windows'];
const activationTables = ['beta_activations', 'beta_install_sessions', 'play_integrity_challenges', 'beta_play_install_sessions', ...tables].sort();
const evaluationTables = [...activationTables,'beta_schema_migrations','beta_participation','beta_feedback_receipts','beta_prepared_feedback','beta_evaluation_items'].sort();
const qualityTables = [...evaluationTables,'quality_consents','quality_cases','quality_signals','quality_practice_summaries'].sort();
function verifyStore(file) {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    if (db.pragma('application_id', { simple: true }) !== 0x4a4d4247) throw new Error('Wrong store');
    const actual = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(row => row.name);
    if (![tables, activationTables, evaluationTables,qualityTables].some(expected => JSON.stringify(actual) === JSON.stringify(expected))) throw new Error('Wrong schema');
    if (db.pragma('integrity_check', { simple: true }) !== 'ok' || db.pragma('foreign_key_check').length) throw new Error('Store integrity failed');
    return { status: 'verified' };
  } finally { db.close(); }
}
async function backupStore(source, destination) {
  const input = path.resolve(source), output = path.resolve(destination);
  if (input === output || !output.endsWith('.sqlite')) throw new Error('Invalid output');
  verifyStore(input); // Reject missing/corrupt/unrelated DB; never create it.
  // Exclusive file creation refuses existing files and symlinks. Parent must exist.
  fs.closeSync(fs.openSync(output, 'wx', 0o600));
  let db;
  try {
    db = new Database(input, { readonly: true, fileMustExist: true });
    await db.backup(output);
    // Operational backups retain access/quota receipts, never evaluation text copies.
    const snapshot = new Database(output);
    try {
      snapshot.pragma('secure_delete = ON');
      if (snapshot.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='beta_evaluation_items'").get()) {
        snapshot.exec("DELETE FROM beta_evaluation_items; UPDATE beta_prepared_feedback SET payload='{}'");
      }
      if(snapshot.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='quality_cases'").get())snapshot.exec('DELETE FROM quality_cases');
      snapshot.pragma('wal_checkpoint(TRUNCATE)');
    } finally { snapshot.close(); }
    verifyStore(output);
    return { status: 'backed_up', sha256: crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex') };
  } catch (error) {
    // Only the exclusively created output belongs to this invocation.
    fs.unlinkSync(output);
    throw error;
  } finally { db?.close(); }
}
module.exports = { backupStore, verifyStore };
if (require.main === module) {
  const [command, source, output, ...extra] = process.argv.slice(2);
  Promise.resolve().then(() => {
    if (extra.length || !source) throw new Error('Arguments required');
    if (command === 'verify' && !output) return verifyStore(source);
    if (command === 'create' && output) return backupStore(source, output);
    throw new Error('Use create SOURCE OUTPUT.sqlite or verify SOURCE');
  }).then(result => console.log(JSON.stringify(result))).catch(() => {
    console.error('Beta backup command failed; check arguments, permissions and store integrity. Existing stores were not replaced.');
    process.exitCode = 1;
  });
}
