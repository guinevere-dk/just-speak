'use strict';

// Public source packager only. No remote execution, key input, install, or file
// emission. The caller must independently pin the returned program SHA before
// execution and supervise the Linux process tree for at most 120 seconds.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const ts = require('typescript');
const MODULE_NAMES = Object.freeze(['quietWindowSqliteCapture', 'encryptedSnapshot', 'recoveryKeyEnvelope', 'accountSnapshotPackage']);
const BUILTINS = Object.freeze(['crypto', 'fs', 'path', 'stream', 'stream/promises']);
const SOURCE_SHA = '4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const fail = code => {throw Error('ACCOUNT_TRANSPORT_BUILD_' + code);};
function compile(name, source) {
  const result = ts.transpileModule(source, {fileName: name + '.ts', reportDiagnostics: true,
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true, newLine: ts.NewLineKind.LineFeed}});
  if ((result.diagnostics || []).some(d => d.category === ts.DiagnosticCategory.Error)) fail('COMPILE');
  const tree = ts.createSourceFile(name + '.js', result.outputText, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS), imports = [];
  const visit = node => {
    if (ts.isCallExpression(node) && (node.expression.getText(tree) === 'require' || node.expression.kind === ts.SyntaxKind.ImportKeyword)) {
      if (node.arguments.length !== 1 || !ts.isStringLiteral(node.arguments[0])) fail('DYNAMIC_IMPORT');
      const spec = node.arguments[0].text;
      if (![...BUILTINS, 'better-sqlite3', ...MODULE_NAMES.map(v => './' + v)].includes(spec)) fail('IMPORT_SCOPE');
      imports.push(spec);
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return {code: result.outputText, imports: [...new Set(imports)].sort()};
}

function serverMain(packed) {
  const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), zlib = require('node:zlib');
  const {createRequire} = require('node:module');
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  const sourceSha = '4e1b54c6ebf53bd7ef6f347be3e65441c829563e', serviceId = 'srv-db9j7ndg1s2s738ts8mg';
  const sourceRoot = '/var/data/verory-account-verification';
  let stage = 'BINDING', finished = false, total = 0, snapshotKey, wrappingKey;
  const chunks = [], fail = code => {throw Error('ACCOUNT_TRANSPORT_' + code);};
  const clear = () => {snapshotKey?.fill(0); wrappingKey?.fill(0); for (const b of chunks) b.fill(0);};
  const stop = error => {
    if (finished) return; finished = true; clear();
    const code = error instanceof Error && /^(ACCOUNT_TRANSPORT|ACCOUNT_PACKAGE|QUIET_CAPTURE|SNAPSHOT|RECOVERY_KEYS)_[A-Z_]{1,80}$/.test(error.message)
      ? error.message : 'ACCOUNT_TRANSPORT_OPERATION_FAILED';
    process.stdout.write(JSON.stringify({status: 'STOP', stage, code, partialPreserved: true, applicationStarted: false}) + '\n');
    process.exitCode = 1;
  };
  const bound = () => process.platform === 'linux' && typeof process.getuid === 'function' && process.env.RENDER === 'true'
    && process.env.RENDER_SERVICE_ID === serviceId && process.env.RENDER_GIT_COMMIT === sourceSha
    && /^[A-Za-z0-9_-]{1,128}$/.test(process.env.RENDER_INSTANCE_ID || '')
    && process.env.BETA_STORE_PATH === sourceRoot + '/gateway.sqlite' && process.env.BETA_PERSISTENT_ROOT === '/var/data';
  let bundle, pinnedInstance;
  try {
    if (!bound()) fail('SERVICE_BINDING');
    pinnedInstance = process.env.RENDER_INSTANCE_ID;
    bundle = JSON.parse(zlib.gunzipSync(Buffer.from(packed, 'base64'), {maxOutputLength: 1024 * 1024}).toString('utf8'));
    if (bundle.version !== 1 || bundle.sourceSha !== sourceSha || bundle.compiler !== '6.0.3'
      || process.versions.node !== bundle.nodeVersion || !/^13\.0\.3$/.test(bundle.sqliteVersion)) fail('RUNTIME_BINDING');
    const expected = ['quietWindowSqliteCapture', 'encryptedSnapshot', 'recoveryKeyEnvelope', 'accountSnapshotPackage'];
    if (!Array.isArray(bundle.modules) || JSON.stringify(bundle.modules.map(m => m.name)) !== JSON.stringify(expected)) fail('MODULE_SET');
    for (const m of bundle.modules) {
      if (!/^[a-f0-9]{64}$/.test(m.sourceSha256) || !/^[a-f0-9]{64}$/.test(m.compiledSha256)
        || typeof m.source !== 'string' || typeof m.code !== 'string' || hash(m.source) !== m.sourceSha256 || hash(m.code) !== m.compiledSha256) fail('MODULE_HASH');
    }
  } catch (error) {stop(error); process.stdin.resume(); return;}
  // The outer caller's process-tree deadline remains mandatory: this JS timer
  // cannot interrupt a synchronous native SQLite operation.
  const timer = setTimeout(() => {stop(Error('ACCOUNT_TRANSPORT_TIME_LIMIT')); process.exit(1);}, 119000); timer.unref();
  stage = 'INPUT';
  process.stdin.on('error', () => {stop(Error('ACCOUNT_TRANSPORT_INPUT')); clearTimeout(timer);});
  process.stdin.on('data', bytes => {
    if (finished) {bytes.fill(0); return;}
    total += bytes.length;
    if (total > 4096) {bytes.fill(0); stop(Error('ACCOUNT_TRANSPORT_INPUT_LIMIT')); process.stdin.destroy(); clearTimeout(timer); return;}
    chunks.push(bytes);
  });
  process.stdin.on('end', async () => {
    let raw;
    try {
      if (finished) return;
      raw = Buffer.concat(chunks); const input = JSON.parse(raw.toString('utf8')); raw.fill(0); for (const b of chunks) b.fill(0);
      if (!input || Object.keys(input).sort().join('|') !== 'generation|snapshotKeyBase64|workingDirectory|wrappingKeyBase64'
        || !/^pc-[a-z0-9-]{1,60}$/.test(input.generation)) fail('INPUT');
      for (const name of ['snapshotKeyBase64', 'wrappingKeyBase64']) if (typeof input[name] !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(input[name])) fail('KEY_FORMAT');
      snapshotKey = Buffer.from(input.snapshotKeyBase64, 'base64'); wrappingKey = Buffer.from(input.wrappingKeyBase64, 'base64');
      if (snapshotKey.length !== 32 || wrappingKey.length !== 32 || snapshotKey.toString('base64') !== input.snapshotKeyBase64
        || wrappingKey.toString('base64') !== input.wrappingKeyBase64 || crypto.timingSafeEqual(snapshotKey, wrappingKey)) fail('KEY_FORMAT');
      input.snapshotKeyBase64 = ''; input.wrappingKeyBase64 = '';
      const work = input.workingDirectory;
      if (typeof work !== 'string' || !path.isAbsolute(work) || path.resolve(work) !== work) fail('WORK_PATH');
      for (let at = work; ; at = path.dirname(at)) {
        const s = fs.lstatSync(at);
        if (!s.isDirectory() || s.isSymbolicLink()) fail('WORK_PATH');
        if (at === work && (s.uid !== process.getuid() || (s.mode & 0o777) !== 0o700 || fs.readdirSync(work).length !== 0)) fail('WORK_PRIVATE_EMPTY');
        if (path.dirname(at) === at) break;
      }
      if (!bound() || pinnedInstance !== process.env.RENDER_INSTANCE_ID) fail('SERVICE_BINDING');
      stage = 'MODULES';
      const runtimeRequire = createRequire('/opt/render/project/src/package.json');
      if (runtimeRequire('better-sqlite3/package.json').version !== bundle.sqliteVersion) fail('SQLITE_VERSION');
      const modules = new Map(), allowed = new Set(['crypto', 'fs', 'path', 'stream', 'stream/promises']);
      const load = name => {
        if (modules.has(name)) return modules.get(name).exports;
        const item = bundle.modules.find(m => m.name === name); if (!item) fail('MODULE_SCOPE');
        const module = {exports: {}}; modules.set(name, module);
        const resolvePublic = spec => {
          if (allowed.has(spec)) return require('node:' + spec);
          if (spec === 'better-sqlite3') return runtimeRequire(spec);
          if (typeof spec === 'string' && spec.startsWith('./') && bundle.modules.some(m => './' + m.name === spec)) return load(spec.slice(2));
          fail('IMPORT_SCOPE');
        };
        Function('require', 'module', 'exports', item.code)(resolvePublic, module, module.exports);
        return module.exports;
      };
      const api = load('accountSnapshotPackage');
      if (!bound() || pinnedInstance !== process.env.RENDER_INSTANCE_ID) fail('SERVICE_BINDING');
      stage = 'PACKAGE';
      const r = await api.createAccountSnapshotPackage({mode: 'linux-private', generation: input.generation, workingDirectory: work, snapshotKey, wrappingKey});
      if (!r || r.status !== 'ACCOUNT_PACKAGE_ENCRYPTED' || r.role !== 'account' || r.generation !== input.generation || r.sourceSha !== sourceSha) fail('RECEIPT');
      const result = {status: r.status, role: r.role, generation: r.generation, sourceSha: r.sourceSha};
      for (const name of ['metadataSha256', 'captureReceiptSha256', 'baselineSha256', 'snapshotReceiptSha256', 'keyEnvelopeSha256']) {
        if (typeof r[name] !== 'string' || !/^[a-f0-9]{64}$/.test(r[name])) fail('RECEIPT'); result[name] = r[name];
      }
      for (const name of ['databaseCount', 'rows', 'bytes', 'dataKeyCount']) {
        if (!Number.isSafeInteger(r[name]) || r[name] < 0) fail('RECEIPT'); result[name] = r[name];
      }
      if (r.sourceMutation !== false || r.allWriterFenceProven !== false || r.auxiliaryHistoryBackedUp !== false) fail('RECEIPT');
      Object.assign(result, {sourceMutation: false, allWriterFenceProven: false, auxiliaryHistoryBackedUp: false,
        applicationStarted: false, osIsolation: false, outerDeadlineRequiredMs: 120000});
      const text = JSON.stringify(result); if (text.length > 4096) fail('RECEIPT_SIZE');
      clear(); finished = true; process.stdout.write(text + '\n');
    } catch (error) {stop(error);} finally {raw?.fill(0); clear(); clearTimeout(timer);}
  });
}

function buildServerProgram({expectedSha256, nodeVersion = '24.22.1', sqliteVersion = '13.0.3'} = {}) {
  if (ts.version !== '6.0.3' || nodeVersion !== '24.22.1' || sqliteVersion !== '13.0.3' || !expectedSha256
    || Object.keys(expectedSha256).sort().join('|') !== [...MODULE_NAMES].sort().join('|')) fail('INPUT');
  const modules = MODULE_NAMES.map(name => {
    const file = path.join(__dirname, name + '.ts'), before = fs.lstatSync(file);
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > 128 * 1024
      || !/^[a-f0-9]{64}$/.test(expectedSha256[name])) fail('SOURCE_BOUNDARY');
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0)); let raw;
    try {
      const opened = fs.fstatSync(fd);
      if (!opened.isFile() || opened.nlink !== 1 || before.dev !== opened.dev || before.ino !== opened.ino || before.size !== opened.size) fail('SOURCE_BOUNDARY');
      raw = fs.readFileSync(fd);
      const after = fs.lstatSync(file), ended = fs.fstatSync(fd);
      if (before.dev !== after.dev || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs
        || before.ctimeMs !== after.ctimeMs || after.isSymbolicLink() || ended.size !== before.size || ended.mtimeMs !== before.mtimeMs
        || raw.length !== before.size || digest(raw) !== expectedSha256[name]) fail('SOURCE_PIN');
    } finally {fs.closeSync(fd);}
    const source = raw.toString('utf8');
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-proj-|sk-admin-|github_pat_)[A-Za-z0-9_-]{16,}|C:[\\/]Users[\\/]/i.test(source)) fail('PRIVATE_SOURCE');
    const {code, imports} = compile(name, source);
    return {name, sourceSha256: digest(raw), compiledSha256: digest(code), sourceBytes: raw.length, compiledBytes: Buffer.byteLength(code),
      source, code, imports};
  });
  const bundle = {version: 1, sourceSha: SOURCE_SHA, compiler: ts.version, nodeVersion, sqliteVersion, modules};
  const packed = zlib.gzipSync(Buffer.from(JSON.stringify(bundle))).toString('base64');
  const program = "'use strict';\n(" + serverMain.toString() + ')(' + JSON.stringify(packed) + ');\n';
  const compressed = zlib.gzipSync(Buffer.from(program));
  return Object.freeze({program, sha256: digest(program), bytes: Buffer.byteLength(program), compressedBase64: compressed.toString('base64'), compressedBytes: compressed.length,
    manifest: {version: 1, kind: 'public-account-backup-program-v1', sourceSha: SOURCE_SHA, compiler: ts.version, nodeVersion, sqliteVersion,
      programSha256: digest(program), programBytes: Buffer.byteLength(program), compressedSha256: digest(compressed), compressedBytes: compressed.length,
      modules: modules.map(({name, sourceSha256, compiledSha256, sourceBytes, compiledBytes, imports}) => ({name, sourceSha256, compiledSha256, sourceBytes, compiledBytes, imports})),
      runtimeRequireRoot: '/opt/render/project/src/package.json', stdinMaximumBytes: 4096, outerDeadlineMs: 120000, applicationImports: 0}});
}
module.exports = {MODULE_NAMES, buildServerProgram};
