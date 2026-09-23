'use strict';
// Build/runtime check only: no environment loader, server, file DB or network.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');
function check(root = __dirname) {
  if (Number(process.versions.node.split('.')[0]) !== 24) throw new Error('Node 24 required');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'artifact.json'), 'utf8'));
  for (const [name, expected] of Object.entries(manifest.files)) {
    const target = path.resolve(root, name);
    if (!target.startsWith(path.resolve(root) + path.sep)) throw new Error('Invalid artifact path');
    const actual = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex');
    if (actual !== expected) throw new Error('Artifact hash mismatch');
  }
  if (require('better-sqlite3/package.json').version !== '13.0.3') throw new Error('Dependency mismatch');
  const db = new Database(':memory:');
  try { db.exec('CREATE TABLE probe(value INTEGER); INSERT INTO probe VALUES (1)'); }
  finally { db.close(); }
  return { status: 'artifact_runtime_ok', node: process.versions.node, sourceRevision: manifest.sourceRevision };
}
module.exports = { check };
if (require.main === module) {
  try { console.log(JSON.stringify(check())); }
  catch { console.error('Gateway artifact/runtime check failed'); process.exitCode = 1; }
}
