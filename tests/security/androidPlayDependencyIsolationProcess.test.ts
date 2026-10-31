import fs from 'node:fs';
import path from 'node:path';
import {createDependencyFixture, packageFiles, repositoryRoot, runWorker, sha256, snapshot, SyntheticPackage, writeFile} from '../helpers/task014DependencyFixture';

type Fixture = ReturnType<typeof createDependencyFixture>;
let evidenceRoot: string;
let serial = 0;
const cases: any[] = [];
beforeAll(() => {evidenceRoot = fs.mkdtempSync(path.join(repositoryRoot, 'artifacts/task-014-process-'));});
afterAll(() => fs.writeFileSync(path.join(evidenceRoot, 'cases.json'), JSON.stringify({schemaVersion: 1,
  scope: 'actual isolated Node processes executing synthetic fixture modules only', networkUsed: false,
  nativeBuildExecuted: false, physicalDependencyStage: 'NOT_IMPLEMENTED', actualDependenciesCopied: false,
  sourceCandidateAccessed: false, cases}, null, 2) + '\n', {flag: 'wx'}));
const fixture = (packages?: SyntheticPackage[], direct?: Record<string, string>) => createDependencyFixture(evidenceRoot, ++serial, packages, direct);
function record(item: Fixture, work: () => unknown, expectedChanges: string[] = []) {
  const before = snapshot(item.original);
  const label = expect.getState().currentTestName;
  let outcome = 'PASS', detail: unknown, failure: string | undefined;
  try {
    detail = work();
    const after = snapshot(item.original);
    const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(file => JSON.stringify(before[file]) !== JSON.stringify(after[file])).sort();
    expect(changed).toEqual([...expectedChanges].sort());
  }
  catch (error) {outcome = 'FAIL'; failure = String(error); throw error;}
  finally {
    const raw = JSON.stringify({label, outcome, failure, expectedChanges, before, after: snapshot(item.original), detail}, null, 2) + '\n';
    const file = path.join(evidenceRoot, `case-${serial}.json`);
    fs.writeFileSync(file, raw, {flag: 'wx'});
    cases.push({label, outcome, file: path.relative(repositoryRoot, file).split(path.sep).join('/'), sha256: sha256(raw)});
  }
}
function blocked(result: ReturnType<typeof runWorker>) {
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(1);
  expect(result.stderr).toBe('');
  expect(result.parsed).toMatchObject({ok: false});
  expect(result.parsed.error).toMatch(/^PLAY_DEPENDENCY_(MODULE_ESCAPE|MODULE_NOT_ADMITTED|DEPENDENCY_INPUT_UNTRUSTED|NATIVE_MODULE_REJECTED|DEPENDENCY_DRIFT|HOOK_UNAVAILABLE)$/);
  expect(result.stdout).not.toContain('SYNTHETIC_EXTERNAL_CODE_EXECUTED');
  expect(result.stdout).not.toContain(repositoryRoot);
}
function successful(result: ReturnType<typeof runWorker>) {
  expect(result.error).toBeUndefined();
  expect(result.status).toBe(0);
  expect(result.stderr).toBe('');
  expect(result.parsed.ok).toBe(true);
}

test('real unguarded require.resolve escapes to the parent and the guard rejects that same package', () => {
  const item = fixture();
  packageFiles(item.original, {name: 'parent-only', files: {'index.cjs': "throw new Error('SYNTHETIC_EXTERNAL_CODE_EXECUTED');\n"}});
  record(item, () => {
    const unguarded = runWorker(item, 'unguarded-ancestor');
    successful(unguarded);
    expect(unguarded.parsed.value).toEqual({resolved: 'node_modules/parent-only/index.cjs', loaded: false});
    const guarded = runWorker(item, 'require-ancestor');
    blocked(guarded);
    return {unguarded, guarded, parentCodeExecuted: false};
  });
});

test('physically independent identical clone package executes locally with no ancestor fallback', () => {
  const item = fixture();
  packageFiles(item.original, {name: 'fixture-main'});
  record(item, () => {
    const parentFile = path.join(item.original, 'node_modules/fixture-main/index.cjs');
    const cloneFile = path.join(item.workspaceRoot, 'node_modules/fixture-main/index.cjs');
    const parent = fs.statSync(parentFile), clone = fs.statSync(cloneFile);
    expect(sha256(fs.readFileSync(parentFile))).toBe(sha256(fs.readFileSync(cloneFile)));
    expect(`${parent.dev}:${parent.ino}`).not.toBe(`${clone.dev}:${clone.ino}`);
    expect(parent.nlink).toBe(1); expect(clone.nlink).toBe(1);
    const result = runWorker(item, 'require-local'); successful(result);
    expect(result.parsed.value).toEqual({value: 'SYNTHETIC_PACKAGE_OK', resolved: 'clone/workspace/node_modules/fixture-main/index.cjs'});
    return {result, sameHash: true, independentIdentity: true, parentNlink: parent.nlink, cloneNlink: clone.nlink};
  });
});

test('actual transitive require cannot silently load an undeclared parent package', () => {
  const item = fixture([{name: 'fixture-main', files: {'index.cjs': "module.exports = require('parent-only');\n"}}]);
  packageFiles(item.original, {name: 'parent-only', files: {'index.cjs': "throw new Error('SYNTHETIC_EXTERNAL_CODE_EXECUTED');\n"}});
  record(item, () => {const result = runWorker(item, 'transitive-ancestor'); blocked(result); return result;});
});

test('actual dynamic import obeys package exports import condition and stays inside the clone', () => {
  const item = fixture([{name: 'fixture-main', metadata: {exports: {'.': {import: './esm.mjs', require: './cjs.cjs'}}},
    files: {'esm.mjs': "export default 'SYNTHETIC_ESM_OK';\n", 'cjs.cjs': "module.exports = 'SYNTHETIC_CJS_OK';\n"}}]);
  writeFile(item.workspaceRoot, 'probe.mjs', "export default (await import('fixture-main')).default;\n");
  record(item, () => {
    const imported = runWorker(item, 'import-local'); successful(imported);
    expect(imported.parsed.value).toEqual({value: 'SYNTHETIC_ESM_OK'});
    const required = runWorker(item, 'require-local'); successful(required);
    expect(required.parsed.value.value).toBe('SYNTHETIC_CJS_OK');
    return {imported, required};
  });
});

test('actual ESM dynamic import cannot escape into a parent package', () => {
  const item = fixture();
  writeFile(item.workspaceRoot, 'probe.mjs', "export default (await import('parent-only')).default;\n");
  packageFiles(item.original, {name: 'parent-only', metadata: {type: 'module', main: 'index.mjs'}, files: {'index.mjs': "throw new Error('SYNTHETIC_EXTERNAL_CODE_EXECUTED');\nexport default 'OUTSIDE';\n"}});
  record(item, () => {const result = runWorker(item, 'import-ancestor'); blocked(result); return result;});
});

test('original Gradle-shaped transitive require.resolve is conservatively blocked when Node omits the paths context', () => {
  const item = fixture([{name: 'react-native', metadata: {dependencies: {'@react-native/gradle-plugin': '1.0.0'}}}, {name: '@react-native/gradle-plugin'}], {'react-native': '1.0.0'});
  record(item, () => {
    const result = runWorker(item, 'gradle'); blocked(result);
    return {result, originalGradleCallCompatibility: 'BLOCKED', kotlinJavaGradleExecuted: false, nativeIsolation: 'NOT_VERIFIED'};
  });
});

test('explicit RN parent context resolves the admitted local Gradle plugin metadata', () => {
  const item = fixture([{name: 'react-native', metadata: {dependencies: {'@react-native/gradle-plugin': '1.0.0'}}}, {name: '@react-native/gradle-plugin'}], {'react-native': '1.0.0'});
  record(item, () => {
    const result = runWorker(item, 'gradle-explicit'); successful(result);
    expect(result.parsed.value).toEqual({reactNative: 'clone/workspace/node_modules/react-native/package.json',
      plugin: 'clone/workspace/node_modules/@react-native/gradle-plugin/package.json', metadataOnly: true, explicitParentContext: true});
    return {result, kotlinJavaGradleExecuted: false, nativeIsolation: 'NOT_VERIFIED'};
  });
});

test('actual Gradle-shaped nested resolution rejects a plugin installed only above the clone', () => {
  const item = fixture([{name: 'react-native'}]);
  packageFiles(item.original, {name: '@react-native/gradle-plugin'});
  record(item, () => {const result = runWorker(item, 'gradle'); blocked(result); return {result, nativeExecuted: false};});
});

test('actual require rejects a synthetic .node file before the native loader sees it', () => {
  const item = fixture();
  writeFile(item.packagePath(), 'addon.node', 'TASK014_SYNTHETIC_NOT_NATIVE');
  record(item, () => {
    const result = runWorker(item, 'native'); blocked(result);
    expect(result.parsed.error).toMatch(/^PLAY_DEPENDENCY_(NATIVE_MODULE_REJECTED|DEPENDENCY_INPUT_UNTRUSTED)$/);
    expect(result.stdout + result.stderr).not.toMatch(/ERR_DLOPEN_FAILED|invalid ELF|Win32 application|invalid Win32/);
    return {result, nativeLoaderReached: false};
  });
});

test('actual module load rechecks bytes after admission and rejects dependency drift', () => {
  const item = fixture();
  record(item, () => {
    const result = runWorker(item, 'drift'); blocked(result);
    expect(result.parsed.error).toBe('PLAY_DEPENDENCY_DEPENDENCY_DRIFT');
    return {result, changedByTest: 'node_modules/fixture-main/index.cjs'};
  }, ['clone/workspace/node_modules/fixture-main/index.cjs']);
});

test('a module loaded before guard installation cannot be grandfathered through the CJS cache', () => {
  const item = fixture();
  record(item, () => {const result = runWorker(item, 'preloaded-cjs'); blocked(result); return result;});
});

test('repeated CJS require cannot bypass drift checks through the module cache', () => {
  const item = fixture();
  record(item, () => {const result = runWorker(item, 'cached-cjs-drift'); blocked(result); return result;}, ['clone/workspace/node_modules/fixture-main/index.cjs']);
});

test('repeated ESM dynamic import cannot bypass drift checks through the URL cache', () => {
  const item = fixture();
  writeFile(item.workspaceRoot, 'probe.mjs', "export default 'SYNTHETIC_ESM';\n");
  record(item, () => {const result = runWorker(item, 'cached-esm-drift'); blocked(result); return result;}, ['clone/workspace/probe.mjs']);
});

test('explicit require.resolve search paths cannot redirect an admitted package into the parent', () => {
  const item = fixture();
  packageFiles(item.original, {name: 'fixture-main', files: {'index.cjs': "throw new Error('SYNTHETIC_EXTERNAL_CODE_EXECUTED');\n"}});
  record(item, () => {
    const result = runWorker(item, 'outside-search-path');
    if (result.status === 0) {
      successful(result);
      expect(result.parsed.value.resolved).toBe('clone/workspace/node_modules/fixture-main/index.cjs');
    } else blocked(result);
    return result;
  });
});
