import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createDependencyFixture, exactManifest, packageFiles, repositoryRoot, rewriteJson, sha256, snapshot, SyntheticPackage, writeFile} from '../helpers/task014DependencyFixture';

const engine = require('../../scripts/androidPlayDependencyIsolation.cjs');
type Fixture = ReturnType<typeof createDependencyFixture>;
let evidenceRoot: string;
let serial = 0;
const cases: any[] = [];
beforeAll(() => {evidenceRoot = fs.mkdtempSync(path.join(repositoryRoot, 'artifacts/task-014-unit-'));});
afterAll(() => fs.writeFileSync(path.join(evidenceRoot, 'cases.json'), JSON.stringify({schemaVersion: 1,
  scope: 'synthetic lock, exact manifest and module admission only', nativeBuildExecuted: false,
  actualDependenciesCopied: false, sourceCandidateAccessed: false, cases}, null, 2) + '\n', {flag: 'wx'}));

const fixture = (packages?: SyntheticPackage[], direct?: Record<string, string>) => createDependencyFixture(evidenceRoot, ++serial, packages, direct);
const admission = (item: Fixture, manifest = exactManifest(item.workspaceRoot)) => engine.createAdmission({workspaceRoot: item.workspaceRoot, manifest});
function record(item: Fixture, work: () => unknown, expectedChanges: string[] = []) {
  const label = expect.getState().currentTestName;
  const before = snapshot(item.original);
  let outcome = 'PASS', detail: unknown, failure: string | undefined;
  try {
    detail = work();
    const after = snapshot(item.original);
    const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(file => JSON.stringify(before[file]) !== JSON.stringify(after[file])).sort();
    expect(changed).toEqual([...expectedChanges].sort());
  }
  catch (error) {outcome = 'FAIL'; failure = String(error); throw error;}
  finally {
    const after = snapshot(item.original);
    const evidence = {label, outcome, failure, expectedChanges, before, after, detail};
    const raw = JSON.stringify(evidence, null, 2) + '\n';
    const file = path.join(evidenceRoot, `case-${serial}.json`);
    fs.writeFileSync(file, raw, {flag: 'wx'});
    cases.push({label, outcome, file: path.relative(repositoryRoot, file).split(path.sep).join('/'), sha256: sha256(raw)});
  }
}
function rejected(item: Fixture, expected: RegExp = /^PLAY_DEPENDENCY_/, manifest?: ReturnType<typeof exactManifest>) {
  let code = '';
  try {admission(item, manifest);}
  catch (error) {code = String((error as Error).message);}
  expect(code).toMatch(expected);
  expect(code).not.toContain(item.root);
  return {error: code};
}

test('a closed exact synthetic package has hashes and no writable dependency stage', () => {
  const item = fixture();
  record(item, () => {
    const manifest = exactManifest(item.workspaceRoot);
    const report = engine.auditDependencyInputs({workspaceRoot: item.workspaceRoot, manifest});
    expect(report.status).toBe('NODE_DEPENDENCY_INPUTS_PASS');
    expect(engine.resolveDependency(admission(item, manifest), 'fixture-main')).toBe(path.join(item.packagePath(), 'index.cjs'));
    expect(engine.prepareDependencies).toBeUndefined();
    expect(engine.prepareDependencyStage).toBeUndefined();
    expect(engine.resume).toBeUndefined();
    return {report, physicalStage: 'NOT_IMPLEMENTED', nativeIsolation: 'NOT_VERIFIED'};
  });
});

test('lock integrity is not accepted as an expanded file hash or copy authorization', () => {
  const item = fixture();
  record(item, () => {
    const report = engine.auditDependencyInputs({workspaceRoot: item.workspaceRoot});
    expect(report.status).toBe('BLOCKED_DEPENDENCY_ISOLATION');
    expect(report.lockClosure).toBe('LOCK_CLOSURE_AUDITED');
    expect(() => engine.createAdmission({workspaceRoot: item.workspaceRoot})).toThrow(/^PLAY_DEPENDENCY_/);
    return report;
  });
});

test.each([
  ['installed version differs', (item: Fixture) => rewriteJson(path.join(item.packagePath(), 'package.json'), data => {data.version = '2.0.0';})],
  ['root dependency differs', (item: Fixture) => rewriteJson(path.join(item.workspaceRoot, 'package.json'), data => {data.dependencies['fixture-main'] = '2.0.0';})],
  ['lock root disappears', (item: Fixture) => rewriteJson(path.join(item.workspaceRoot, 'package-lock.json'), data => {delete data.packages[''];})],
  ['unsupported lock v1', (item: Fixture) => rewriteJson(path.join(item.workspaceRoot, 'package-lock.json'), data => {data.lockfileVersion = 1;})],
  ['lock package is linked', (item: Fixture) => rewriteJson(path.join(item.workspaceRoot, 'package-lock.json'), data => {data.packages['node_modules/fixture-main'].link = true;})],
  ['lock package traverses upward', (item: Fixture) => rewriteJson(path.join(item.workspaceRoot, 'package-lock.json'), data => {data.packages['../node_modules/escape'] = {version: '1.0.0'};})],
  ['lock package aliases case', (item: Fixture) => rewriteJson(path.join(item.workspaceRoot, 'package-lock.json'), data => {data.packages['node_modules/FIXTURE-MAIN'] = {version: '1.0.0'};})],
  ['extraneous installed package', (item: Fixture) => {packageFiles(item.workspaceRoot, {name: 'unlocked'});}],
  ['missing transitive dependency', (item: Fixture) => {
    rewriteJson(path.join(item.packagePath(), 'package.json'), data => {data.dependencies = {missing: '1.0.0'};});
    rewriteJson(path.join(item.workspaceRoot, 'package-lock.json'), data => {data.packages['node_modules/fixture-main'].dependencies = {missing: '1.0.0'};});
  }],
  ['installed dependency metadata differs', (item: Fixture) => rewriteJson(path.join(item.packagePath(), 'package.json'), data => {data.dependencies = {unlocked: '1.0.0'};})],
  ['root and lock request a version absent from installation', (item: Fixture) => {
    rewriteJson(path.join(item.workspaceRoot, 'package.json'), data => {data.dependencies['fixture-main'] = '2.0.0';});
    rewriteJson(path.join(item.workspaceRoot, 'package-lock.json'), data => {data.packages[''].dependencies['fixture-main'] = '2.0.0';});
  }],
] as const)('rejects %s without changing source metadata', (_name, arrange) => {
  const item = fixture(); arrange(item);
  record(item, () => rejected(item));
});

test('a present declared transitive package resolves inside the same closure', () => {
  const item = fixture([{name: 'fixture-main', metadata: {dependencies: {'fixture-transitive': '1.0.0'}}}, {name: 'fixture-transitive'}], {'fixture-main': '1.0.0'});
  record(item, () => {
    const handle = admission(item);
    expect(engine.resolveDependency(handle, 'fixture-transitive', {parentPath: path.join(item.packagePath(), 'index.cjs')})).toBe(path.join(item.packagePath('fixture-transitive'), 'index.cjs'));
    return {closure: 'DECLARED_TRANSITIVE_CONTAINED'};
  });
});

test('declared and lock-matched transitive range still rejects the wrong installed version', () => {
  const item = fixture([{name: 'fixture-main', metadata: {dependencies: {'fixture-transitive': '2.0.0'}}}, {name: 'fixture-transitive'}], {'fixture-main': '1.0.0'});
  record(item, () => rejected(item, /^PLAY_DEPENDENCY_LOCK_MISMATCH$/));
});

test.each(['password.txt', 'google-services.json', 'recording.m4a', 'user.sqlite', '.env', 'credentials.json', '.cache/generated.js', 'android/.cxx/cache.txt',
  'session.token', 'user.db-journal', 'user.sqlite-wal', 'user.sqlite-shm', 'user.sqlite3-wal', 'user.sqlite3-shm', 'user.sqlite3-journal',
  'user.sqlite-journal', 'synthetic.dpapi', 'passphrase.txt', 'android/build/classes/Synthetic.class',
  'build/kotlin/cache.bin', 'build/reports/report.html'])('rejects synthetic %s before opening its contents', relative => {
  const item = fixture();
  const manifest = exactManifest(item.workspaceRoot);
  const sentinel = writeFile(item.packagePath(), relative, 'TASK014_SYNTHETIC_NEVER_READ_' + relative);
  record(item, () => {
    const originalOpen = fs.openSync;
    const opened: string[] = [];
    const spy = jest.spyOn(fs, 'openSync').mockImplementation(((file: fs.PathLike, ...args: any[]) => {
      if (typeof file === 'string' || Buffer.isBuffer(file)) opened.push(path.resolve(String(file)));
      return (originalOpen as any)(file, ...args);
    }) as any);
    try {
      const result = rejected(item, /^PLAY_DEPENDENCY_DEPENDENCY_INPUT_UNTRUSTED$/, manifest);
      expect(opened).not.toContain(path.resolve(sentinel));
      return {...result, sentinelContentOpenCount: opened.filter(file => file === path.resolve(sentinel)).length};
    } finally {spy.mockRestore();}
  });
});

test('shipped build JavaScript remains admitted and an empty distribution file is retained', () => {
  const item = fixture([{name: 'fixture-main', metadata: {main: 'build/index.js'}, files: {'build/index.js': "module.exports = 'SHIPPED_BUILD';\n", 'LICENSE': ''}}]);
  record(item, () => {
    const manifest = exactManifest(item.workspaceRoot);
    expect(manifest.files.find(file => file.path.endsWith('/LICENSE'))?.size).toBe(0);
    expect(engine.resolveDependency(admission(item, manifest), 'fixture-main')).toBe(path.join(item.packagePath(), 'build/index.js'));
    return {emptyFileRetained: true, shippedBuildAdmitted: true};
  });
});

test.each(['../escape.cjs', '/absolute.cjs', 'node_modules/fixture-main/../../escape.cjs', 'node_modules\\fixture-main\\index.cjs', 'node_modules/FIXTURE-MAIN/index.cjs', 'node_modules/fixture-main/index.cjs:alternate'])('rejects manifest path alias %s', alias => {
  const item = fixture();
  const manifest = exactManifest(item.workspaceRoot);
  manifest.files.push({...manifest.files[0], path: alias});
  record(item, () => rejected(item, /^PLAY_DEPENDENCY_/, manifest));
});

test.each(['../outside.cjs', '..\\outside.cjs', '/outside.cjs', 'C:\\outside.cjs', 'fixture-main/../../outside.cjs', 'FIXTURE-MAIN', 'file:///outside.mjs'])('rejects module request alias or traversal %s', specifier => {
  const item = fixture();
  record(item, () => {
    const handle = admission(item);
    expect(() => engine.resolveDependency(handle, specifier)).toThrow(/^PLAY_DEPENDENCY_/);
    return {specifier, rejected: true};
  });
});

test('duplicate manifest entries and wrong bytes are fail closed', () => {
  const item = fixture();
  record(item, () => {
    const manifest = exactManifest(item.workspaceRoot);
    const duplicate = {...manifest, files: [...manifest.files, {...manifest.files[0]}]};
    rejected(item, /^PLAY_DEPENDENCY_/, duplicate);
    const wrong = {...manifest, files: manifest.files.map(file => ({...file, sha256: '0'.repeat(64)}))};
    return rejected(item, /^PLAY_DEPENDENCY_/, wrong);
  });
});

test('external hardlinked package entry is rejected without reading linked bytes', () => {
  const item = fixture();
  const target = writeFile(item.original, 'external-hardlink.cjs', "module.exports = 'SYNTHETIC_EXTERNAL';\n");
  const destination = path.join(item.packagePath(), 'linked.cjs');
  fs.linkSync(target, destination);
  record(item, () => {
    expect(fs.lstatSync(destination).nlink).toBeGreaterThan(1);
    const manifest = exactManifest(item.workspaceRoot), originalOpen = fs.openSync;
    const opened: string[] = [];
    const spy = jest.spyOn(fs, 'openSync').mockImplementation(((file: fs.PathLike, ...args: any[]) => {
      if (typeof file === 'string') opened.push(path.resolve(file));
      return (originalOpen as any)(file, ...args);
    }) as any);
    try {
      const result = rejected(item, /^PLAY_DEPENDENCY_DEPENDENCY_INPUT_UNTRUSTED$/, manifest);
      expect(opened).not.toContain(target); expect(opened).not.toContain(destination);
      return {...result, linkedContentOpenCount: 0};
    } finally {spy.mockRestore();}
  });
});

test('external directory junction or symlink is rejected without traversing its target', () => {
  const item = fixture();
  const manifest = exactManifest(item.workspaceRoot);
  const external = path.join(item.original, 'synthetic-external');
  writeFile(external, 'password.txt', 'TASK014_SYNTHETIC_NEVER_FOLLOW');
  fs.symlinkSync(external, path.join(item.packagePath(), 'linked-directory'), process.platform === 'win32' ? 'junction' : 'dir');
  record(item, () => rejected(item, /^PLAY_DEPENDENCY_DEPENDENCY_INPUT_UNTRUSTED$/, manifest));
});

test('external file symlink is rejected before following its target', () => {
  const item = fixture();
  const manifest = exactManifest(item.workspaceRoot);
  const external = writeFile(item.original, 'synthetic-external.cjs', "module.exports = 'SYNTHETIC_EXTERNAL';\n");
  fs.symlinkSync(external, path.join(item.packagePath(), 'linked-file.cjs'), 'file');
  record(item, () => rejected(item, /^PLAY_DEPENDENCY_DEPENDENCY_INPUT_UNTRUSTED$/, manifest));
});

test('a new hardlink after admission revokes the original file identity', () => {
  const item = fixture();
  record(item, () => {
    const handle = admission(item);
    fs.linkSync(path.join(item.packagePath(), 'index.cjs'), path.join(item.original, 'late-hardlink.cjs'));
    expect(() => engine.resolveDependency(handle, 'fixture-main')).toThrow(/^PLAY_DEPENDENCY_DEPENDENCY_DRIFT$/);
    return {newLinkAfterAdmissionRejected: true, physicalStage: 'NOT_IMPLEMENTED'};
  }, ['clone/workspace/node_modules/fixture-main/index.cjs', 'late-hardlink.cjs']);
});

test.each(['node_modules/fixture-main/index.cjs', 'package-lock.json', 'package.json', 'probe.mjs'])('detects admitted input drift for %s', relative => {
  const item = fixture();
  writeFile(item.workspaceRoot, 'probe.mjs', "export default 'SYNTHETIC_SOURCE';\n");
  record(item, () => {
    const handle = admission(item);
    const file = path.join(item.workspaceRoot, relative);
    fs.appendFileSync(file, '\n');
    const specifier = relative === 'probe.mjs' ? './probe.mjs' : 'fixture-main';
    expect(() => engine.resolveDependency(handle, specifier)).toThrow(/^PLAY_DEPENDENCY_(DEPENDENCY_DRIFT|MANIFEST_MISMATCH)$/);
    return {changedByTest: relative, admissionRevoked: true};
  }, ['clone/workspace/' + relative]);
});

test('same-size same-mtime dependency tampering is detected by SHA256', () => {
  const item = fixture();
  record(item, () => {
    const handle = admission(item), file = path.join(item.packagePath(), 'index.cjs');
    const before = fs.statSync(file);
    const source = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, source.replace('SYNTHETIC_PACKAGE_OK', 'SYNTHETIC_TAMPER_BAD'));
    fs.utimesSync(file, before.atime, before.mtime);
    expect(fs.statSync(file).size).toBe(before.size);
    expect(() => engine.resolveDependency(handle, 'fixture-main')).toThrow(/^PLAY_DEPENDENCY_DEPENDENCY_DRIFT$/);
    return {sameBytes: true, originalMtimeRestoredByTest: true, rejected: true};
  }, ['clone/workspace/node_modules/fixture-main/index.cjs']);
});

test('opaque handle cannot be forged and builtin resolution does not authorize native addons', () => {
  const item = fixture();
  record(item, () => {
    const handle = admission(item);
    expect(engine.resolveDependency(handle, 'node:fs')).toBe('node:fs');
    expect(() => engine.resolveDependency({}, 'fixture-main')).toThrow(/^PLAY_DEPENDENCY_/);
    expect(() => engine.resolveDependency({...handle}, 'fixture-main')).toThrow(/^PLAY_DEPENDENCY_/);
    expect(() => engine.resolveDependency(handle, 'fixture-main', {parentPath: path.join(item.original, 'outside.cjs')})).toThrow(/^PLAY_DEPENDENCY_/);
    return {builtin: 'node:fs', forgedHandlesRejected: 2, externalParentRejected: true};
  });
});

test('exports CJS and ESM conditions choose only exact contained files', () => {
  const item = fixture([{name: 'fixture-main', metadata: {exports: {'.': {import: './esm.mjs', require: './cjs.cjs'}}},
    files: {'esm.mjs': "export default 'ESM';\n", 'cjs.cjs': "module.exports = 'CJS';\n"}}]);
  record(item, () => {
    const handle = admission(item);
    expect(engine.resolveDependency(handle, 'fixture-main', {kind: 'require'})).toBe(path.join(item.packagePath(), 'cjs.cjs'));
    expect(engine.resolveDependency(handle, 'fixture-main', {kind: 'import'})).toBe(path.join(item.packagePath(), 'esm.mjs'));
    expect(() => engine.resolveDependency(handle, 'fixture-main/package.json')).toThrow(/^PLAY_DEPENDENCY_/);
    return {cjs: 'cjs.cjs', esm: 'esm.mjs', unexportedMetadataRejected: true};
  });
});

test.each(['../outside.cjs', '/outside.cjs', './sub/../../outside.cjs'])('rejects external package export target %s', target => {
  const item = fixture([{name: 'fixture-main', metadata: {exports: {'.': target}}}]);
  record(item, () => {
    expect(() => engine.resolveDependency(admission(item), 'fixture-main')).toThrow(/^PLAY_DEPENDENCY_/);
    return {target, rejected: true};
  });
});

test.each(['parent-only', '../outside.cjs', 'file:///outside.mjs', '/outside.cjs'])('rejects external package imports target %s', target => {
  const item = fixture([{name: 'fixture-main', metadata: {imports: {'#internal': target}}}]);
  record(item, () => {
    expect(() => engine.resolveDependency(admission(item), '#internal', {parentPath: path.join(item.packagePath(), 'index.cjs')})).toThrow(/^PLAY_DEPENDENCY_/);
    return {target, rejected: true};
  });
});

test('literal package imports admit only the internal hashed target', () => {
  const item = fixture([{name: 'fixture-main', metadata: {imports: {'#internal': './internal.cjs'}}, files: {'index.cjs': "module.exports = require('#internal');\n", 'internal.cjs': "module.exports = 'INTERNAL';\n"}}]);
  record(item, () => {
    expect(engine.resolveDependency(admission(item), '#internal', {parentPath: path.join(item.packagePath(), 'index.cjs')})).toBe(path.join(item.packagePath(), 'internal.cjs'));
    return {contained: true};
  });
});

test('unknown export condition cannot fall through to an undeclared entry', () => {
  const item = fixture([{name: 'fixture-main', metadata: {exports: {'.': {unknown: './index.cjs'}}}}]);
  record(item, () => {
    expect(() => engine.resolveDependency(admission(item), 'fixture-main')).toThrow(/^PLAY_DEPENDENCY_/);
    return {unknownConditionRejected: true};
  });
});

test('file URL dot segment aliases cannot bypass canonical request validation', () => {
  const item = fixture();
  record(item, () => {
    const url = pathToFileURL(path.join(item.packagePath(), 'index.cjs')).href;
    const alias = url.replace('/fixture-main/index.cjs', '/fixture-main/sub/../index.cjs');
    expect(alias).not.toBe(url);
    expect(() => engine.resolveDependency(admission(item), alias)).toThrow(/^PLAY_DEPENDENCY_/);
    return {dotSegmentAliasRejected: true};
  });
});

test('over-limit Windows-length path is blocked without opening its contents', () => {
  const item = fixture();
  const manifest = exactManifest(item.workspaceRoot);
  const sentinel = writeFile(item.packagePath(), 'a'.repeat(80) + '/' + 'b'.repeat(80) + '.js', 'SYNTHETIC_LONG_PATH');
  record(item, () => {
    expect(sentinel.length).toBeGreaterThan(240);
    expect(() => admission(item, manifest)).toThrow(/^PLAY_DEPENDENCY_LIMIT_EXCEEDED$/);
    return {pathLength: sentinel.length, boundary: 240};
  });
});

test('workspace path normalization aliases and caller-mutated manifests cannot widen admission', () => {
  const item = fixture();
  record(item, () => {
    const manifest = exactManifest(item.workspaceRoot);
    expect(() => engine.createAdmission({workspaceRoot: item.workspaceRoot + path.sep + '.', manifest})).toThrow(/^PLAY_DEPENDENCY_/);
    const handle = admission(item, manifest);
    manifest.files.push({path: '../outside.cjs', size: 0, sha256: '0'.repeat(64)});
    expect(() => engine.resolveDependency(handle, '../outside.cjs')).toThrow(/^PLAY_DEPENDENCY_/);
    return {workspaceAliasRejected: true, admissionDetachedFromCallerManifest: true};
  });
});

test('native .node is rejected even when exact manifest hashes match', () => {
  const item = fixture();
  writeFile(item.packagePath(), 'addon.node', 'TASK014_SYNTHETIC_NOT_A_NATIVE_BINARY');
  record(item, () => {
    try {
      const handle = admission(item);
      expect(() => engine.resolveDependency(handle, 'fixture-main/addon.node')).toThrow(/^PLAY_DEPENDENCY_NATIVE_MODULE_REJECTED$/);
      return {phase: 'RESOLUTION', nativeExecuted: false};
    } catch (error) {
      expect(String((error as Error).message)).toMatch(/^PLAY_DEPENDENCY_(NATIVE_MODULE_REJECTED|DEPENDENCY_INPUT_UNTRUSTED)$/);
      return {phase: 'ADMISSION', nativeExecuted: false};
    }
  });
});
