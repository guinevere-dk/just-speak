import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createFixture, git, repositoryRoot, sha256, snapshot, writeSentinel} from '../helpers/task013WorkspaceFixture';

const isolation = require('../../scripts/androidPlayIsolatedWorkspace.cjs');
const safeWorktreeConfig = '[core]\n\tbare = false\n\tautocrlf = false\n\teol = lf\n';
let evidenceRoot: string;
let serial = 0;
const evidence: any[] = [];
jest.setTimeout(90000);

beforeAll(() => {
  evidenceRoot = fs.mkdtempSync(path.join(repositoryRoot, 'artifacts/task-013-rework-workspace-git-config-'));
});
afterAll(() => fs.writeFileSync(path.join(evidenceRoot, 'git-config-evidence.json'), JSON.stringify({
  schemaVersion: 1, scope: 'fresh synthetic repositories and external synthetic canaries only',
  realGitProcesses: true, atomicFilesystem: true, admissionMocked: false,
  nativeBuildExecuted: false, signingExecuted: false, actualDependenciesCopied: false,
  actualSecretFilesAccessed: false, preservationProof: 'SHA256_AND_SIZE_AND_MTIME_NOT_FILE_READ_AUDIT',
  cases: evidence,
}, null, 2) + '\n', {flag: 'wx'}));

function fixture(config: 'absent' | 'safe' = 'safe') {
  const item = createFixture(evidenceRoot, ++serial);
  git(item.repository, ['config', '--local', 'extensions.worktreeConfig', 'true'], item.environment);
  const configFile = path.join(item.repository, '.git/config.worktree');
  if (config === 'safe') fs.writeFileSync(configFile, safeWorktreeConfig, {flag: 'wx'});
  const canaryRoot = path.join(evidenceRoot, 'synthetic-external-' + serial);
  fs.mkdirSync(canaryRoot);
  // Deliberately malformed external synthetic input. A typed rejection plus
  // unchanged bytes/mtime is not proof that Git never read the included file;
  // bootstrap --no-includes/no-discovery arguments require separate review.
  const includeFile = writeSentinel(canaryRoot, 'included.config', '[SYNTHETIC_NEVER_ECHO invalid\n');
  const commandFile = writeSentinel(canaryRoot, 'never-execute.sh', '#!/bin/sh\nexit 97\n');
  writeSentinel(canaryRoot, 'outside-worktree/sentinel.txt', 'TASK013_SYNTHETIC_EXTERNAL_CANARY');
  writeSentinel(item.repository, '.local-beta/preserved/sentinel.txt');
  return {...item, configFile, canaryRoot, includeFile, commandFile};
}
type Fixture = ReturnType<typeof fixture>;

function state(item: Fixture) {
  return {sourceAndGit: snapshot(item.repository, item.outputRoot), externalCanaries: snapshot(item.canaryRoot)};
}
function expectNoPrivateOutput(item: Fixture, code: string) {
  expect(code).not.toContain(item.repository);
  expect(code).not.toContain(item.canaryRoot);
  expect(code).not.toContain('SYNTHETIC_NEVER_ECHO');
}
function rejectedUnchanged(label: string, item: Fixture, expected: RegExp,
  action = () => isolation.prepareWorkspace(item.options, item.dependencies), rootMustBeAbsent = true) {
  const before = state(item);
  const candidateBefore = fs.existsSync(item.outputRoot) ? snapshot(item.outputRoot) : null;
  let failure: any;
  try {action();} catch (error) {failure = error;}
  const code = failure?.message || 'UNEXPECTED_ACCEPTANCE';
  const after = state(item);
  const candidateAfter = fs.existsSync(item.outputRoot) ? snapshot(item.outputRoot) : null;
  evidence.push({label, rejected: code, report: failure?.report || null,
    intentionalFaultBoundary: 'BEFORE_BASELINE_SNAPSHOT', before, after,
    candidateBefore, candidateAfter, sourceGitAndCanariesUnchanged: JSON.stringify(after) === JSON.stringify(before)});
  expect(code).toMatch(expected);
  expectNoPrivateOutput(item, code);
  expect(after).toEqual(before);
  expect(candidateAfter).toEqual(candidateBefore);
  if (rootMustBeAbsent) expect(fs.existsSync(item.outputRoot)).toBe(false);
}

test.each(['absent', 'safe'] as const)('extension true with %s config.worktree completes a real immutable source copy', config => {
  const item = fixture(config);
  const before = state(item);
  const result = isolation.prepareWorkspace(item.options, item.dependencies);
  const verified = isolation.verifyWorkspace(result.handle);
  const after = state(item);
  const map = JSON.parse(fs.readFileSync(path.join(item.outputRoot, 'evidence/source-map.json'), 'utf8'));
  const marker = JSON.parse(fs.readFileSync(path.join(item.outputRoot, 'evidence/source-complete.json'), 'utf8'));
  const copy = path.join(item.outputRoot, 'workspace');
  evidence.push({label: 'extension-true-' + config, report: result.report, verified, marker,
    sourceMapSha256: sha256(fs.readFileSync(path.join(item.outputRoot, 'evidence/source-map.json'))),
    before, after, sourceGitAndCanariesUnchanged: JSON.stringify(before) === JSON.stringify(after),
    copiedSource: snapshot(copy)});
  expect(result.report).toMatchObject({sourceCopy: 'COMPLETE', reservation: 'CLAIMED',
    sourceCompleteMarker: true, sourceMarkerStatus: 'CREATED_AND_REVALIDATED',
    workspacePrepared: false, buildAllowed: false, completeMarker: false,
    status: 'BLOCKED_DEPENDENCY_ISOLATION', debugNative: 'NOT_EXECUTED', releaseArm64Signing: 'NOT_EXECUTED'});
  expect(verified.sourceCopy).toBe('COMPLETE');
  expect(marker).toMatchObject({kind: 'SOURCE_COPY_COMPLETE_ONLY', sourceSha: item.sourceSha,
    workspacePrepared: false, buildAllowed: false, fileCount: map.files.length});
  expect(map.sourceTreeSha).toBe(git(item.repository, ['rev-parse', 'HEAD^{tree}'], item.environment));
  expect(map.files.find((entry: any) => entry.path === 'android/gradlew').mode).toBe('100755');
  expect(map.files.length).toBe(result.report.fileCount);
  for (const entry of map.files) {
    const file = path.join(copy, entry.path);
    const bytes = fs.readFileSync(file);
    const original = fs.lstatSync(path.join(item.repository, entry.path));
    const copied = fs.lstatSync(file);
    const blob = createHash('sha1').update(Buffer.from('blob ' + bytes.length + '\0')).update(bytes).digest('hex');
    expect(blob).toBe(entry.gitBlobSha1);
    expect(sha256(bytes)).toBe(entry.sha256);
    expect(copied.isSymbolicLink()).toBe(false);
    expect(copied.nlink).toBe(1);
    expect(original.dev !== copied.dev || original.ino !== copied.ino).toBe(true);
  }
  expect(fs.existsSync(path.join(copy, '.git'))).toBe(false);
  expect(after).toEqual(before);
});

const dangerousConfig: Array<[string, (item: Fixture) => string]> = [
  ['include', item => '[include]\n path = ' + item.includeFile.replace(/\\/g, '/') + '\n'],
  ['includeIf', item => '[includeIf "gitdir:**"]\n path = ' + item.includeFile.replace(/\\/g, '/') + '\n'],
  ['filter', item => '[filter "synthetic"]\n clean = ' + item.commandFile.replace(/\\/g, '/') + '\n'],
  ['external-worktree', item => '[core]\n worktree = ' + path.join(item.canaryRoot, 'outside-worktree').replace(/\\/g, '/') + '\n'],
  ['bare-true', () => '[core]\n bare = true\n'],
  ['sparse-checkout', () => '[core]\n sparseCheckout = true\n'],
  ['sparse-checkout-cone', () => '[core]\n sparseCheckoutCone = true\n'],
  ['sparse-index', () => '[index]\n sparse = true\n'],
  ['fsmonitor', item => '[core]\n fsmonitor = ' + item.commandFile.replace(/\\/g, '/') + '\n'],
  ['hooks-path', item => '[core]\n hooksPath = ' + item.canaryRoot.replace(/\\/g, '/') + '\n'],
  ['credential-helper', item => '[credential]\n helper = !' + item.commandFile.replace(/\\/g, '/') + '\n'],
  ['credential-url-helper', item => '[credential "https://synthetic.invalid"]\n helper = !' + item.commandFile.replace(/\\/g, '/') + '\n'],
  ['remote-promisor', () => '[remote "synthetic"]\n promisor = true\n'],
  ['remote-partial-clone-filter', () => '[remote "synthetic"]\n partialCloneFilter = blob:none\n'],
  ['extension-partial-clone', () => '[extensions]\n partialClone = synthetic\n'],
  ['unknown-key', () => '[synthetic]\n unreviewed = SYNTHETIC_NEVER_ECHO\n'],
  ['unsafe-bool-value', () => '[core]\n bare = SYNTHETIC_NEVER_ECHO\n'],
  ['conflicting-bare-values', () => '[core]\n bare = false\n bare = true\n'],
  ['conflicting-safe-values', () => '[core]\n autocrlf = false\n autocrlf = true\n'],
  ['duplicate-safe-values', () => '[core]\n autocrlf = false\n autocrlf = false\n'],
];
test.each(dangerousConfig)('config.worktree %s is rejected before source claim without touching source, Git or canaries', (label, content) => {
  const item = fixture();
  fs.writeFileSync(item.configFile, content(item));
  rejectedUnchanged('unsafe-worktree-config-' + label, item, /^PLAY_ISOLATION_GIT_CONFIG_REJECTED$/);
});

test.each(['absent', 'false'] as const)('dormant config.worktree with %s extension is explicitly rejected', extension => {
  const item = fixture();
  git(item.repository, ['config', '--local', ...(extension === 'absent' ? ['--unset', 'extensions.worktreeConfig'] :
    ['extensions.worktreeConfig', 'false'])], item.environment);
  rejectedUnchanged('dormant-worktree-config-' + extension, item, /^PLAY_ISOLATION_GIT_CONFIG_REJECTED$/);
});

test.each(['symlink', 'hardlink', 'directory'] as const)('config.worktree %s cannot redirect config reads', kind => {
  const item = fixture(kind === 'hardlink' ? 'safe' : 'absent');
  if (kind === 'hardlink') {
    // Create the link outside .git, matching the existing metadata-hardlink
    // regression. Both names are synthetic and nlink must become two.
    fs.linkSync(item.configFile, path.join(item.canaryRoot, 'hardlinked.config'));
    expect(fs.lstatSync(item.configFile).nlink).toBe(2);
  } else {
    const target = writeSentinel(item.canaryRoot, 'safe-target.config', safeWorktreeConfig);
    if (kind === 'symlink') fs.symlinkSync(target, item.configFile, 'file');
    else fs.mkdirSync(item.configFile);
  }
  rejectedUnchanged('worktree-config-' + kind, item, /^PLAY_ISOLATION_(SOURCE_UNSAFE|GIT_CONFIG_REJECTED)$/);
});

test('linked-worktree .git pointer is rejected before following its external synthetic metadata', () => {
  const item = fixture();
  const metadata = path.join(item.repository, '.git');
  const preserved = path.join(item.canaryRoot, 'preserved-metadata');
  fs.renameSync(metadata, preserved);
  fs.writeFileSync(metadata, 'gitdir: ' + preserved.replace(/\\/g, '/') + '\n', {flag: 'wx'});
  rejectedUnchanged('linked-worktree-pointer', item, /^PLAY_ISOLATION_SOURCE_UNSAFE$/);
});

const driftCases = [
  ['appear-after-admission', 'absent', 'PREFLIGHT_PASSED'],
  ['disappear-after-admission', 'safe', 'PREFLIGHT_PASSED'],
  ['same-bytes-replaced-after-admission', 'safe', 'PREFLIGHT_PASSED'],
  ['safe-value-changed-after-admission', 'safe', 'PREFLIGHT_PASSED'],
  ['unsafe-key-before-blob', 'safe', 'BEFORE_COPY_FILE'],
  ['unsafe-key-before-marker', 'safe', 'BEFORE_SOURCE_COMPLETE'],
  ['main-config-changed-before-marker', 'safe', 'BEFORE_SOURCE_COMPLETE'],
] as const;
test.each(driftCases)('observed configuration drift %s blocks completion and preserves the intentional fault boundary', (label, initial, phase) => {
  const item = fixture(initial);
  const beforeFault = state(item);
  let afterFault: ReturnType<typeof state> | undefined;
  const worker = isolation.createTestHarness({phase(event: any) {
    if (event.phase !== phase || afterFault) return;
    if (label === 'appear-after-admission') fs.writeFileSync(item.configFile, safeWorktreeConfig, {flag: 'wx'});
    else if (label === 'disappear-after-admission') fs.renameSync(item.configFile, path.join(item.canaryRoot, 'preserved.config'));
    else if (label === 'same-bytes-replaced-after-admission') {
      const saved = fs.statSync(item.configFile);
      fs.renameSync(item.configFile, path.join(item.canaryRoot, 'preserved.config'));
      fs.writeFileSync(item.configFile, safeWorktreeConfig, {flag: 'wx'});
      fs.utimesSync(item.configFile, saved.atime, saved.mtime);
    } else if (label === 'safe-value-changed-after-admission') fs.writeFileSync(item.configFile, safeWorktreeConfig.replace('eol = lf', 'eol = crlf'));
    else if (label === 'main-config-changed-before-marker') fs.appendFileSync(path.join(item.repository, '.git/config'), '\n[core]\n bare = false\n');
    else fs.appendFileSync(item.configFile, '[include]\n path = ' + item.includeFile.replace(/\\/g, '/') + '\n');
    afterFault = state(item);
  }});
  let failure: any;
  try {worker.prepareWorkspace(item.options, item.dependencies);} catch (error) {failure = error;}
  const after = state(item);
  evidence.push({label: 'config-drift-' + label, rejected: failure?.message || 'UNEXPECTED_ACCEPTANCE',
    report: failure?.report || null, intentionalFaultBoundary: phase, beforeFault, afterFault, after,
    unchangedAfterIntentionalFault: JSON.stringify(after) === JSON.stringify(afterFault)});
  expect(afterFault).toBeDefined();
  expect(failure?.message).toBe('PLAY_ISOLATION_GIT_CONFIG_DRIFT');
  expectNoPrivateOutput(item, failure.message);
  expect(failure.report).toMatchObject({sourceCopy: 'INCOMPLETE', sourceCompleteMarker: false,
    workspacePrepared: false, buildAllowed: false, completeMarker: false});
  expect(after).toEqual(afterFault);
  expect(fs.existsSync(path.join(item.outputRoot, 'evidence/source-complete.json'))).toBe(false);
});

test('config drift after source completion invalidates the opaque handle without modifying the clone', () => {
  const item = fixture();
  const {handle} = isolation.prepareWorkspace(item.options, item.dependencies);
  fs.appendFileSync(item.configFile, '\n[core]\n filemode = false\n');
  rejectedUnchanged('config-drift-after-completion', item, /^PLAY_ISOLATION_GIT_CONFIG_DRIFT$/,
    () => isolation.verifyWorkspace(handle), false);
});
