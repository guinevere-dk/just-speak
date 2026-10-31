import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {deflateSync, inflateSync} from 'node:zlib';
import {createFixture, git, repositoryRoot, sha256, snapshot, writeSentinel} from '../helpers/task013WorkspaceFixture';

const isolation = require('../../scripts/androidPlayIsolatedWorkspace.cjs');
let evidenceRoot: string;
let serial = 0;
const evidence: any[] = [];
beforeAll(() => {evidenceRoot = fs.mkdtempSync(path.join(repositoryRoot, 'artifacts/task-013-rework-workspace-unit-'));});
afterAll(() => fs.writeFileSync(path.join(evidenceRoot, 'unit-evidence.json'), JSON.stringify({
  schemaVersion: 1, scope: 'fresh synthetic repositories only', actualNativeBuild: false,
  actualDependenciesCopied: false, actualSecretFilesAccessed: false, cases: evidence,
}, null, 2) + '\n', {flag: 'wx'}));
const fixture = () => createFixture(evidenceRoot, ++serial);

function rejectUnchanged(label: string, item: ReturnType<typeof fixture>, action = () => isolation.prepareWorkspace(item.options, item.dependencies)) {
  const before = snapshot(item.repository);
  let code = '';
  try {action();} catch (error) {code = (error as Error).message;}
  expect(code).toMatch(/^(PLAY_ISOLATION|PLAY_PREFLIGHT)_[A-Z_]+$/);
  expect(code).not.toContain(item.repository);
  const after = snapshot(item.repository);
  expect(after).toEqual(before);
  evidence.push({label, rejected: code, unchanged: true, before, after});
}

test('fixed Git objects are copied as independent bytes while original source and Git metadata remain unchanged', () => {
  const item = fixture();
  const preserved = ['.env.synthetic', '.local-beta/preserved/app.aab', 'android/app/build/outputs/old.aab',
    'android/build/generated/autolinking/old.json', 'node_modules/synthetic-only/build/old.bin', 'private.sqlite', 'just_speak_recordings/private.wav'];
  for (const name of preserved) writeSentinel(item.repository, name);
  const before = snapshot(item.repository);
  const result = isolation.prepareWorkspace(item.options, item.dependencies);
  expect(result.report).toMatchObject({buildAllowed: false, SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false});
  const after = snapshot(item.repository, item.outputRoot);
  expect(after).toEqual(before);
  const copied = path.join(item.outputRoot, 'workspace');
  for (const file of ['App.tsx', 'src/task013Synthetic.ts', 'android/gradlew']) {
    expect(fs.readFileSync(path.join(copied, file))).toEqual(fs.readFileSync(path.join(item.repository, file)));
    const original = fs.statSync(path.join(item.repository, file));
    const clone = fs.lstatSync(path.join(copied, file));
    expect(clone.isSymbolicLink()).toBe(false);
    expect(clone.nlink).toBe(1);
    expect(original.dev !== clone.dev || original.ino !== clone.ino).toBe(true);
  }
  for (const name of ['.git', ...preserved]) expect(fs.existsSync(path.join(copied, name))).toBe(false);
  const verified = isolation.verifyWorkspace(result.handle);
  expect(verified).toMatchObject({status: 'BLOCKED_DEPENDENCY_ISOLATION', sourceCopy: 'COMPLETE',
    reservation: 'CLAIMED', workspacePrepared: false, completeMarker: false, sourceCompleteMarker: true,
    debugNative: 'NOT_EXECUTED', releaseArm64Signing: 'NOT_EXECUTED'});
  const map = JSON.parse(fs.readFileSync(path.join(item.outputRoot, 'evidence/source-map.json'), 'utf8'));
  expect(map.sourceSha).toBe(item.sourceSha);
  expect(map.sourceTreeSha).toBe(git(item.repository, ['rev-parse', 'HEAD^{tree}'], item.environment));
  expect(sha256(fs.readFileSync(path.join(item.outputRoot, 'evidence/events.json')))).toBe(result.report.eventLogSha256);
  expect(map.files.find((file: any) => file.path === 'android/gradlew').mode).toBe('100755');
  for (const file of map.files) {
    expect(file.gitBlobSha1).toBe(git(item.repository, ['rev-parse', 'HEAD:' + file.path], item.environment));
    expect(file.sha256).toBe(sha256(fs.readFileSync(path.join(copied, file.path))));
  }
  evidence.push({label: 'physical-source-copy', report: result.report, verified, originalUnchanged: true,
    before, after, copySnapshot: snapshot(copied)});
});

test('tracked forbidden materials are excluded by name while ignored inputs are never imported', () => {
  const item = fixture();
  const forbidden = ['.env.synthetic', 'src/synthetic.key', 'src/synthetic.sqlite',
    'android/app/build/old.txt', 'just_speak_recordings/private.wav', 'docs/unrelated.md'];
  for (const name of forbidden) writeSentinel(item.repository, name, 'SYNTHETIC_NOT_REAL_SECRET_OR_DATA');
  git(item.repository, ['add', '-f', '--', ...forbidden], item.environment);
  git(item.repository, ['commit', '-m', 'Synthetic forbidden-name source fixture'], item.environment);
  item.options.sourceSha = git(item.repository, ['rev-parse', 'HEAD'], item.environment);
  const before = snapshot(item.repository);
  const result = isolation.prepareWorkspace(item.options, item.dependencies);
  expect(result.report.excludedCounts.FORBIDDEN_INPUT).toBeGreaterThanOrEqual(5);
  expect(result.report.excludedCounts.OUTSIDE_WHITELIST).toBeGreaterThanOrEqual(1);
  for (const name of forbidden) expect(fs.existsSync(path.join(item.outputRoot, 'workspace', name))).toBe(false);
  expect(snapshot(item.repository, item.outputRoot)).toEqual(before);
  evidence.push({label: 'forbidden-tracked-and-ignored-inputs-excluded', report: result.report,
    unchanged: true, before, after: snapshot(item.repository, item.outputRoot)});
});

test.each(['ENOSPC', 'EACCES'])('synthetic %s during copying leaves no completion marker and never cleans partial files', code => {
  const item = fixture();
  const before = snapshot(item.repository);
  const worker = isolation.createTestHarness({phase(event: any) {
    if (event.phase === 'BEFORE_COPY_FILE' && event.index === 1) throw Object.assign(new Error('SYNTHETIC_PRIVATE_ERROR'), {code});
  }});
  let failure: any;
  try {worker.prepareWorkspace(item.options, item.dependencies);} catch (error) {failure = error;}
  expect(failure.message).toBe(code === 'ENOSPC' ? 'PLAY_ISOLATION_CAPACITY_BLOCKED' : 'PLAY_ISOLATION_IO_BLOCKED');
  expect(failure.report).toMatchObject({sourceCopy: 'INCOMPLETE', sourceCompleteMarker: false,
    workspacePrepared: false, reservation: 'CLAIMED', copiedFileCount: 1, buildAllowed: false});
  expect(fs.existsSync(path.join(item.outputRoot, 'evidence/source-complete.json'))).toBe(false);
  expect(snapshot(item.repository, item.outputRoot)).toEqual(before);
  const partial = snapshot(item.outputRoot);
  expect(() => isolation.prepareWorkspace(item.options, item.dependencies)).toThrow(/^PLAY_ISOLATION_[A-Z_]+$/);
  expect(snapshot(item.outputRoot)).toEqual(partial);
  evidence.push({label: 'mid-copy-' + code, rejected: failure.message, report: failure.report,
    originalUnchanged: true, partialPreserved: true, partial, before, after: snapshot(item.repository, item.outputRoot)});
});

test('insufficient declared disk headroom refuses before root creation', () => {
  const item = fixture();
  const spy = jest.spyOn(fs, 'statfsSync').mockImplementation(() => ({bavail: 0n, bsize: 4096n} as any));
  try {rejectUnchanged('capacity-before-claim', item);} finally {spy.mockRestore();}
  expect(fs.existsSync(item.outputRoot)).toBe(false);
});

test('copied source drift is detected without repairing or overwriting the changed output', () => {
  const item = fixture();
  const {handle} = isolation.prepareWorkspace(item.options, item.dependencies);
  const copied = path.join(item.outputRoot, 'workspace/App.tsx');
  fs.appendFileSync(copied, '// synthetic changed clone\n');
  rejectUnchanged('prepared-source-drift', item, () => isolation.verifyWorkspace(handle));
});

test('original source drift after preparation invalidates later verification', () => {
  const item = fixture();
  const {handle} = isolation.prepareWorkspace(item.options, item.dependencies);
  fs.appendFileSync(path.join(item.repository, 'App.tsx'), '// synthetic changed original\n');
  rejectUnchanged('original-source-drift', item, () => isolation.verifyWorkspace(handle));
});

test('lease replacement and unregistered handles cannot resume or validate a candidate', () => {
  const item = fixture();
  const {handle} = isolation.prepareWorkspace(item.options, item.dependencies);
  expect(() => isolation.verifyWorkspace({})).toThrow('PLAY_ISOLATION_HANDLE_REJECTED');
  expect(() => isolation.verifyWorkspace(JSON.parse(JSON.stringify(handle)))).toThrow('PLAY_ISOLATION_HANDLE_REJECTED');
  const lease = path.join(item.outputRoot, 'lease.json');
  fs.chmodSync(lease, 0o600);
  fs.writeFileSync(lease, '{"ownerNonce":"SYNTHETIC_STALE_LEASE"}\n');
  rejectUnchanged('stale-lease', item, () => isolation.verifyWorkspace(handle));
});

test.each(['file-alias', 'directory-junction', 'root-replaced'])('generated output %s cannot escape or validate a stale path', kind => {
  const item = fixture();
  const {handle} = isolation.prepareWorkspace(item.options, item.dependencies);
  if (kind === 'file-alias') {
    fs.linkSync(path.join(item.outputRoot, 'workspace/App.tsx'), path.join(item.outputRoot, 'workspace/aliased.tsx'));
  } else if (kind === 'directory-junction') {
    const folder = path.join(item.outputRoot, 'workspace/src');
    fs.renameSync(folder, path.join(item.outputRoot, 'workspace/preserved-src'));
    fs.symlinkSync(path.join(item.outputRoot, 'workspace/preserved-src'), folder, 'junction');
  } else {
    const preserved = item.outputRoot + '-preserved';
    fs.renameSync(item.outputRoot, preserved);
    fs.mkdirSync(item.outputRoot);
    fs.writeFileSync(path.join(item.outputRoot, 'sentinel'), 'SYNTHETIC_REPLACED_ROOT');
  }
  rejectUnchanged('generated-' + kind, item, () => isolation.verifyWorkspace(handle));
});

test('phase callback cannot redirect options to a different root after admission', () => {
  const item = fixture();
  const admitted = item.outputRoot;
  const attempted = path.join(item.repository, '.local-beta', 'outside-candidate-synthetic');
  const worker = isolation.createTestHarness({phase(event: any) {
    if (event.phase === 'PREFLIGHT_PASSED') item.options.outputRoot = attempted;
  }});
  const before = snapshot(item.repository);
  const result = worker.prepareWorkspace(item.options, item.dependencies);
  expect(result.report.candidateId).toBe(path.basename(admitted));
  expect(fs.existsSync(attempted)).toBe(false);
  expect(snapshot(item.repository, admitted)).toEqual(before);
  evidence.push({label: 'option-path-drift-cannot-redirect', report: result.report, unchanged: true,
    before, after: snapshot(item.repository, admitted)});
});

test('source tree symlink mode is rejected without following its target', () => {
  const item = fixture();
  const target = path.join(item.repository, '.local-beta', 'synthetic-link-target');
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.writeFileSync(target, 'SYNTHETIC_NOT_EXECUTED');
  fs.symlinkSync(target, path.join(item.repository, 'src/linked.ts'), 'file');
  git(item.repository, ['add', '--', 'src/linked.ts'], item.environment);
  git(item.repository, ['commit', '-m', 'Synthetic tracked symlink rejection'], item.environment);
  item.options.sourceSha = git(item.repository, ['rev-parse', 'HEAD'], item.environment);
  rejectUnchanged('tracked-source-symlink-mode', item);
});

test('a corrupted synthetic Git blob cannot produce a falsely complete source copy', () => {
  const item = fixture();
  const relative = 'src/task013Synthetic.ts';
  const oid = git(item.repository, ['rev-parse', 'HEAD:' + relative], item.environment);
  const object = path.join(item.repository, '.git/objects', oid.slice(0, 2), oid.slice(2));
  const originalBytes = fs.readFileSync(path.join(item.repository, relative));
  let afterInjectedFault: any;
  const worker = isolation.createTestHarness({phase(event: any) {
    if (event.phase === 'BEFORE_COPY_FILE' && event.relative === relative) {
      const altered = Buffer.alloc(originalBytes.length, 0x78);
      const objectBytes = Buffer.concat([Buffer.from('blob ' + altered.length + '\0'), altered]);
      fs.chmodSync(object, 0o600);
      fs.writeFileSync(object, deflateSync(objectBytes));
      afterInjectedFault = snapshot(item.repository, item.outputRoot);
    }
  }});
  let failure: any;
  try {worker.prepareWorkspace(item.options, item.dependencies);} catch (error) {failure = error;}
  expect(failure.message).toMatch(/^PLAY_ISOLATION_(SOURCE_HASH_MISMATCH|GIT_REJECTED)$/);
  expect(failure.report).toMatchObject({sourceCopy: 'INCOMPLETE', completeMarker: false, sourceCompleteMarker: false});
  expect(fs.existsSync(path.join(item.outputRoot, 'evidence/source-complete.json'))).toBe(false);
  expect(snapshot(item.repository, item.outputRoot)).toEqual(afterInjectedFault);
  evidence.push({label: 'synthetic-corrupt-git-object', rejected: failure.message, report: failure.report,
    intentionalFixtureCorruption: true, unchangedAfterInjectedFault: true,
    before: afterInjectedFault, after: snapshot(item.repository, item.outputRoot)});
});

test.each(['commit', 'root-tree', 'subtree'])('raw %s identity is independently verified even when file contents still agree', kind => {
  const item = fixture();
  const reference = kind === 'commit' ? 'HEAD' : kind === 'root-tree' ? 'HEAD^{tree}' : 'HEAD:src';
  const oid = git(item.repository, ['rev-parse', reference], item.environment);
  const object = path.join(item.repository, '.git/objects', oid.slice(0, 2), oid.slice(2));
  let afterInjectedFault: any;
  const worker = isolation.createTestHarness({phase(event: any) {
    if (event.phase === 'BEFORE_SOURCE_COMPLETE') {
      const original = inflateSync(fs.readFileSync(object));
      const split = original.indexOf(0);
      const type = original.subarray(0, split).toString('ascii').split(' ')[0];
      const body = Buffer.from(original.subarray(split + 1));
      if (kind === 'commit') {
        // Commit message bytes do not alter tree/file status, but do alter SHA1.
        const message = body.indexOf('\n\n');
        expect(message).toBeGreaterThan(0);
        body[message + 2] = body[message + 2] === 0x58 ? 0x59 : 0x58;
      } else {
        // Git normalizes non-executable regular modes for worktree status.
        // The exact raw tree bytes must still be bound to the claimed tree SHA.
        const mode = body.indexOf(Buffer.from('100644 '));
        expect(mode).toBeGreaterThanOrEqual(0);
        body[mode + 4] = 0x36; // 100644 -> 100664, no executable-bit change.
      }
      fs.chmodSync(object, 0o600);
      fs.writeFileSync(object, deflateSync(Buffer.concat([Buffer.from(type + ' ' + body.length + '\0'), body])));
      // Installed Git rejects a corrupt root tree during status itself. For
      // commit/subtree corruption status still succeeds, exercising our own
      // exact object hash guard beyond ordinary Git's clean-worktree check.
      if (kind !== 'root-tree') expect(git(item.repository, ['status', '--porcelain=v1', '--untracked-files=all'], item.environment)).toBe('');
      afterInjectedFault = snapshot(item.repository, item.outputRoot);
    }
  }});
  let failure: any;
  try {worker.prepareWorkspace(item.options, item.dependencies);} catch (error) {failure = error;}
  expect(failure.message).toBe(kind === 'root-tree' ? 'PLAY_ISOLATION_GIT_REJECTED' : 'PLAY_ISOLATION_SOURCE_HASH_MISMATCH');
  expect(failure.report).toMatchObject({sourceCopy: 'INCOMPLETE', sourceCompleteMarker: false, completeMarker: false});
  expect(fs.existsSync(path.join(item.outputRoot, 'evidence/source-complete.json'))).toBe(false);
  expect(snapshot(item.repository, item.outputRoot)).toEqual(afterInjectedFault);
  evidence.push({label: 'synthetic-corrupt-' + kind, rejected: failure.message, report: failure.report,
    intentionalFixtureCorruption: true, gitWorktreeStatusStillClean: kind !== 'root-tree',
    unchangedAfterInjectedFault: true, before: afterInjectedFault, after: snapshot(item.repository, item.outputRoot)});
});

test('failure after source-only marker never reports a complete native workspace', () => {
  const item = fixture();
  const before = snapshot(item.repository);
  const worker = isolation.createTestHarness({phase(event: any) {
    if (event.phase === 'SOURCE_COMPLETE') throw Object.assign(new Error('SYNTHETIC_POST_MARKER_IO'), {code: 'EIO'});
  }});
  let failure: any;
  try {worker.prepareWorkspace(item.options, item.dependencies);} catch (error) {failure = error;}
  expect(failure.report).toMatchObject({status: 'BLOCKED', sourceCopy: 'COMPLETE_AT_MARKER_ONLY',
    sourceCompleteMarker: true, sourceMarkerStatus: 'CREATED_REVALIDATION_FAILED',
    completeMarker: false, workspacePrepared: false, buildAllowed: false});
  expect(fs.existsSync(path.join(item.outputRoot, 'evidence/source-complete.json'))).toBe(true);
  expect(fs.existsSync(path.join(item.outputRoot, 'evidence/result.json'))).toBe(false);
  expect(snapshot(item.repository, item.outputRoot)).toEqual(before);
  evidence.push({label: 'post-source-marker-failure', report: failure.report,
    originalUnchanged: true, before, after: snapshot(item.repository, item.outputRoot)});
});

test('option accessors are rejected without evaluating hidden input capabilities', () => {
  const item = fixture();
  let reads = 0;
  Object.defineProperty(item.options, 'outputRoot', {enumerable: true, get() {
    reads += 1; throw new Error('SYNTHETIC_GETTER_MUST_NOT_RUN');
  }});
  rejectUnchanged('input-accessor-rejected', item);
  expect(reads).toBe(0);
});

test('absent shared parent is rejected rather than created by an unclaimed contender', () => {
  const item = fixture();
  const parent = path.dirname(item.outputRoot);
  fs.renameSync(parent, parent + '-preserved');
  rejectUnchanged('parent-container-missing', item);
  expect(fs.existsSync(parent)).toBe(false);
});

test('candidate ancestor junction is rejected without following or writing its target', () => {
  const item = fixture();
  const parent = path.dirname(item.outputRoot);
  const preserved = parent + '-preserved';
  fs.renameSync(parent, preserved);
  fs.symlinkSync(preserved, parent, 'junction');
  rejectUnchanged('candidate-ancestor-junction', item);
});

test.each(['config-hardlink', 'HEAD-symlink', 'objects-junction', 'worktree-pointer'])
('Git metadata %s cannot redirect source reads outside real owned metadata', kind => {
  const item = fixture();
  if (kind === 'config-hardlink') {
    fs.linkSync(path.join(item.repository, '.git/config'), path.join(item.repository, '.local-beta/config-copy'));
  } else if (kind === 'HEAD-symlink') {
    const head = path.join(item.repository, '.git/HEAD');
    fs.renameSync(head, head + '-preserved');
    fs.symlinkSync(head + '-preserved', head, 'file');
  } else if (kind === 'objects-junction') {
    const objects = path.join(item.repository, '.git/objects');
    const preserved = path.join(item.repository, '.local-beta/preserved-objects');
    fs.renameSync(objects, preserved);
    fs.symlinkSync(preserved, objects, 'junction');
  } else {
    const metadata = path.join(item.repository, '.git');
    fs.renameSync(metadata, path.join(item.repository, '.local-beta/preserved-metadata'));
    fs.writeFileSync(metadata, 'gitdir: .local-beta/preserved-metadata\n', {flag: 'wx'});
  }
  rejectUnchanged('git-' + kind, item);
});

test.each(['--build', '--approved', '--force', '--resume', '--reuse', '--delete', '--cleanup',
  '--sign', '--keystore-path', '--firebase-config-file', '--gradle-task'])
('CLI refuses %s before it can create or invoke anything', (arg: string) => {
  expect(() => isolation.parseArgs([arg, 'SYNTHETIC_NO_LOCATION'])).toThrow(/^[A-Z_]+$/);
});

test.each(['', ' ', '.', '..', '../outside', 'C:relative', 'D:\\other-drive\\candidate',
  '\\\\server\\share\\candidate', 'relative/candidate'])('invalid output %s is rejected without mutations', candidate => {
  const item = fixture();
  item.options.outputRoot = candidate;
  rejectUnchanged('invalid-output-' + candidate, item);
});

test.each(['file', 'directory', 'symlink', 'junction', 'hardlink'])('existing %s cannot be claimed or overwritten', kind => {
  const item = fixture();
  fs.mkdirSync(path.dirname(item.outputRoot), {recursive: true});
  if (kind === 'file') fs.writeFileSync(item.outputRoot, 'SYNTHETIC_OCCUPIED');
  else if (kind === 'directory') fs.mkdirSync(item.outputRoot);
  else {
    const target = path.join(item.repository, '.local-beta', 'preserved-target');
    if (kind === 'junction') fs.mkdirSync(target);
    else fs.writeFileSync(target, 'SYNTHETIC_LINK_TARGET');
    if (kind === 'hardlink') fs.linkSync(target, item.outputRoot);
    else fs.symlinkSync(target, item.outputRoot, kind === 'junction' ? 'junction' : 'file');
  }
  rejectUnchanged('occupied-' + kind, item);
});

test('case aliases and traversal cannot claim a second spelling of a candidate root', () => {
  const item = fixture();
  const original = item.options.outputRoot;
  for (const bad of [original.replace('.local-beta', '.LOCAL-BETA'), original + path.sep,
    path.join(item.repository, '.local-beta') + path.sep + '..' + path.sep + path.basename(original)]) {
    item.options.outputRoot = bad;
    rejectUnchanged('alias-or-traversal', item);
  }
});

test('wrong SHA or newly dirty tracked source prevents any root claim', () => {
  const item = fixture();
  item.options.sourceSha = 'f'.repeat(40);
  rejectUnchanged('wrong-source-sha', item);
  item.options.sourceSha = item.sourceSha;
  fs.appendFileSync(path.join(item.repository, 'App.tsx'), '// uncommitted synthetic change\n');
  rejectUnchanged('dirty-source', item);
});

test('wrong branch does not authorize an otherwise valid immutable tree', () => {
  const item = fixture();
  git(item.repository, ['branch', '-m', 'synthetic-other-branch'], item.environment);
  rejectUnchanged('wrong-source-branch', item);
});

test('copying into nested clone cwd alone does not isolate bare module resolution', () => {
  const sandbox = fs.mkdtempSync(path.join(evidenceRoot, 'module-escape-'));
  const name = 'task013-synthetic-' + randomBytes(8).toString('hex');
  const sentinel = path.join(sandbox, 'node_modules', name, 'index.js');
  fs.mkdirSync(path.dirname(sentinel), {recursive: true});
  fs.writeFileSync(sentinel, "throw new Error('THIS_SYNTHETIC_MODULE_MUST_NOT_EXECUTE');\n", {flag: 'wx'});
  const clone = path.join(sandbox, 'candidate/workspace');
  fs.mkdirSync(clone, {recursive: true});
  const entry = path.join(clone, 'package.json');
  fs.writeFileSync(entry, '{}', {flag: 'wx'});
  const before = snapshot(sandbox);
  // resolve only, never require/execute the sentinel or any actual dependency.
  const resolved = createRequire(entry).resolve(name);
  expect(resolved).toBe(sentinel);
  expect(resolved.startsWith(clone + path.sep)).toBe(false);
  expect(snapshot(sandbox)).toEqual(before);
  evidence.push({label: 'nested-node-module-escape', escapedClone: true, moduleExecuted: false,
    sentinelHash: sha256(fs.readFileSync(sentinel)), unchanged: true, before, after: snapshot(sandbox)});
});
