'use strict';
// Metadata-only inventory. No deletion, hashing, build, or link traversal.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
if (process.argv.length !== 3) throw new Error('Usage: node scripts/storageAudit.cjs <new-report.json>');
const output = path.resolve(process.argv[2]);
if (!output.startsWith(root + path.sep) || !output.endsWith('.json')) throw new Error('New JSON report must be inside canonical workspace');
if (fs.existsSync(output)) throw new Error('Report already exists');
if (!fs.realpathSync(path.dirname(output)).startsWith(fs.realpathSync(root) + path.sep)) throw new Error('Report parent escapes workspace');
const roots = [root, 'C:\\opbuild'];
const dirs = [], skipped = [], errors = [], artifacts = [], copies = [];
const categories = {};
const startedAt = new Date().toISOString();
function category(parts) {
  if (parts.some(p => p === '.git' || p === '.workspace-archive' || p === 'backups')) return 'git-recovery';
  if (parts.includes('node_modules')) return 'dependencies';
  if (parts.some(p => ['.gradle', 'gradle-home', 'metro-cache', 'npm-cache', '.cache', '.cxx', '.expo'].includes(p))) return 'cache';
  if (parts.includes('outputs')) return 'build-outputs';
  if (parts.includes('build')) return 'build-other';
  if (parts.some(p => ['temp', 'tmp', 'scratch'].includes(p))) return 'temporary-named';
  return 'other';
}
function walk(dir, base, parts = []) {
  const result = {path: dir, bytes: 0, files: 0, root: base, depth: parts.length};
  let entries;
  try {
    const st = fs.lstatSync(dir);
    if (st.isSymbolicLink()) { skipped.push({path: dir, reason: 'link-root'}); return result; }
    entries = fs.readdirSync(dir, {withFileTypes: true});
  } catch (e) { errors.push({path: dir, code: e.code}); return result; }
  const names = new Set(entries.map(e => e.name));
  if (!parts.includes('node_modules') && names.has('package.json') && names.has('App.tsx')) copies.push(dir);
  for (const entry of entries) {
    const file = path.join(dir, entry.name);
    try {
      if (entry.isSymbolicLink()) { skipped.push({path: file, reason: 'link'}); continue; }
      if (entry.isDirectory()) {
        const child = walk(file, base, [...parts, entry.name.toLowerCase()]);
        result.bytes += child.bytes; result.files += child.files;
      } else if (entry.isFile()) {
        const st = fs.lstatSync(file);
        if (!st.isFile() || st.isSymbolicLink()) { skipped.push({path: file, reason: 'changed-type'}); continue; }
        result.bytes += st.size; result.files++;
        const kind = category(parts);
        const key = base + '|' + kind;
        const bucket = categories[key] ||= {root: base, kind, bytes: 0, files: 0};
        bucket.bytes += st.size; bucket.files++;
        if (/\.(apk|aab)$/i.test(entry.name)) artifacts.push({path: file, bytes: st.size, mtime: st.mtime.toISOString()});
        if (st.nlink > 1) skipped.push({path: file, reason: 'hardlink-counted-logically', nlink: st.nlink});
      } else skipped.push({path: file, reason: 'special-entry'});
    } catch (e) { errors.push({path: file, code: e.code}); }
  }
  dirs.push(result);
  return result;
}
const totals = roots.map(base => walk(base, base));
const report = {schemaVersion: 1, mode: 'READ_ONLY_NO_DELETE', startedAt, finishedAt: new Date().toISOString(),
  metric: 'Logical file bytes; excludes directory allocation and skipped links. Live, non-atomic metadata snapshot.',
  roots: totals, totalBytes: totals.reduce((n, r) => n + r.bytes, 0),
  top20: dirs.filter(d => d.depth > 0).sort((a,b) => b.bytes-a.bytes).slice(0,20),
  breakdown: dirs.filter(d => d.depth <= (d.root === root ? 2 : 3)),
  categories: Object.values(categories), projectCopies: copies, artifacts, skipped, errors};
// Exclusive creation preserves previous audit evidence.
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify({output, roots: totals, totalBytes: report.totalBytes, skipped: skipped.length, errors: errors.length}));
process.exitCode = errors.length ? 2 : 0;
