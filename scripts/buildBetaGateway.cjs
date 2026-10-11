'use strict';
// Offline compiler/allowlist packager. Never reads .env, runtime DBs or APKs.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
const relative = file => path.relative(root, file).split(path.sep).join('/');
function assertExactCase(file) {
  const rel = path.relative(root, file);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Source escaped repository');
  let current = root;
  for (const part of rel.split(path.sep)) {
    if (!fs.readdirSync(current).includes(part)) throw new Error('Linux case mismatch: ' + rel);
    current = path.join(current, part);
  }
}
function fileNames(directory, prefix = '') {
  return fs.readdirSync(directory, { withFileTypes:true }).flatMap(entry => {
    const name = prefix ? prefix + '/' + entry.name : entry.name;
    return entry.isDirectory() ? fileNames(path.join(directory, entry.name), name) : [name];
  }).sort();
}
function build() {
  const virtualOutput = path.join(root, 'dist', 'beta-gateway-emit');
  const payload = {}, sources = {};
  const program = ts.createProgram(['src/server/runGateway.ts', 'scripts/betaToken.ts', 'scripts/betaInvitation.ts', 'scripts/costMonitor.ts', 'scripts/costLedgerSummary.ts', 'scripts/exportModelEvaluationPool.ts','scripts/exportQualityCases.ts'].map(p => path.join(root, p)), {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10, ignoreDeprecations: '6.0',
    rootDir: root, outDir: virtualOutput, strict: true, esModuleInterop: true,
    skipLibCheck: true, types: ['node'], newLine: ts.NewLineKind.LineFeed,
    noEmitOnError: true, sourceMap: false, declaration: false,
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.length) throw new Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: p => p, getCurrentDirectory: () => root, getNewLine: () => '\n',
  }));
  for (const source of program.getSourceFiles()) {
    if (source.isDeclarationFile) continue;
    assertExactCase(source.fileName);
    const name = relative(source.fileName);
    if (!(name.startsWith('src/server/') && !name.includes('verificationGatewayServer')) &&
        !name.startsWith('src/ai/contracts/') && !name.startsWith('src/data/questions/') &&
        !['src/domain/types.ts','src/domain/questionCatalog.ts','src/config/closedBeta.ts','src/config/qualitySignal.ts','src/config/aiModels.ts','scripts/exportModelEvaluationPool.ts','scripts/exportQualityCases.ts'].includes(name) &&
        !['scripts/betaToken.ts', 'scripts/betaInvitation.ts', 'scripts/costMonitor.ts', 'scripts/costMonitorSynthetic.ts', 'scripts/costMonitorTimelineSynthetic.ts', 'scripts/costLedgerSummary.ts', 'src/config/betaActivation.ts', 'src/ai/adapters/aiProvider.ts', 'src/ai/adapters/fakeAiQualityProvider.ts'].includes(name)) {
      throw new Error('Unexpected server dependency: ' + name);
    }
    sources[name] = sha(fs.readFileSync(source.fileName));
  }
  const emitted = program.emit(undefined, (file, content) => {
    const name = path.relative(virtualOutput, file).split(path.sep).join('/');
    if (name.startsWith('../') || !name.endsWith('.js')) throw new Error('Unexpected compiler output');
    payload['app/' + name] = content;
  });
  if (emitted.emitSkipped) throw new Error('Gateway compilation failed');
  for (const name of ['package.json', '.node-version', '.gitignore', '.env.example', 'render.yaml', 'check.cjs', 'backup.cjs']) {
    const source = 'deploy/gateway/' + name;
    payload[name] = fs.readFileSync(path.join(root, source), 'utf8').replace(/\r\n/g, '\n');
    sources[source] = sha(fs.readFileSync(path.join(root, source)));
  }
  // Exact, integrity-pinned runtime-only lock from the already audited root lock.
  const locked = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  const pkg = JSON.parse(payload['package.json']);
  const packages = { '': { name: pkg.name, version: pkg.version, dependencies: pkg.dependencies, engines: pkg.engines } };
  const pending = Object.keys(pkg.dependencies);
  while (pending.length) {
    const name = pending.shift(), key = 'node_modules/' + name;
    if (packages[key]) continue;
    const entry = locked.packages[key];
    if (!entry || !entry.integrity || entry.optionalDependencies || entry.peerDependencies || entry.hasInstallScript) throw new Error('Review runtime dependency: ' + name);
    const { dev, devOptional, ...runtime } = entry;
    packages[key] = runtime;
    pending.push(...Object.keys(entry.dependencies || {}));
  }
  if (packages['node_modules/better-sqlite3'].version !== pkg.dependencies['better-sqlite3']) throw new Error('Root lock mismatch');
  payload['package-lock.json'] = json({ name: pkg.name, version: pkg.version, lockfileVersion: 3, requires: true, packages });
  sources['package-lock.json'] = sha(fs.readFileSync(path.join(root, 'package-lock.json')));
  sources['scripts/buildBetaGateway.cjs'] = sha(fs.readFileSync(__filename));
  const sort = obj => Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  for (const [name,data] of Object.entries(payload)) {
    if (path.isAbsolute(name) || name.includes('..') || /C:[\\/]|C:\\Users\\|Guiny/i.test(data)) throw new Error('Non-portable deployment content: ' + name);
  }
  const manifest = json({ format: 1,
    sourceRevision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    compiler: ts.version, sources: sort(sources), files: sort(Object.fromEntries(Object.entries(payload).map(([p, data]) => [p, sha(data)]))),
  });
  const artifactId = sha(manifest), output = path.join(root, 'dist', 'beta-gateway', artifactId);
  payload['artifact.json'] = manifest;
  // Content-addressed output: never delete or overwrite an existing artifact.
  if (fs.existsSync(output)) {
    const expected=Object.keys(payload).sort(), actual=fileNames(output);
    if (JSON.stringify(actual)!==JSON.stringify(expected)) throw new Error('Existing artifact contains unexpected files');
    for (const [name, data] of Object.entries(payload)) {
      if (!fs.readFileSync(path.join(output, name)).equals(Buffer.from(data))) throw new Error('Existing artifact modified');
    }
  } else {
    for (const [name, data] of Object.entries(payload)) {
      const target = path.join(output, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data, { flag: 'wx' });
    }
  }
  return { status: 'built', artifactId, directory: relative(output), files: Object.keys(payload).length };
}
module.exports = { build };
if (require.main === module) {
  try { console.log(JSON.stringify(build())); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
