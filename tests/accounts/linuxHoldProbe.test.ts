import * as fs from 'fs';
import {join, resolve} from 'path';
import {execFileSync} from 'child_process';
import {createHash} from 'crypto';
const {prepareProbe, verifyPreparedPackage, runProbe, SOURCE_SHA, SOURCE_PINS} = require('../../scripts/recovery/runLinuxHoldProbe.cjs');

const root = resolve('.'), fixtures = fs.mkdtempSync(join(root, 'artifacts', 'linux-hold-contract-'));
let counter = 0;
function prepare() {const directory = join(fixtures, 'package-' + ++counter); return {directory, receipt: prepareProbe({sourceDirectory: root, outputDirectory: directory})};}
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

test('local prepare emits only pinned public modules, runner and manifest without Linux execution', () => {
  const {directory, receipt} = prepare();
  expect(receipt).toMatchObject({status: 'PREPARED_NOT_EXECUTED', sourceSha: SOURCE_SHA, files: 4, linuxExecuted: false, productionApproval: false});
  expect(fs.readdirSync(directory).sort()).toEqual(['legacyHoldStore.cjs', 'legacyMaintenanceGate.cjs', 'public-probe-manifest.json', 'runLinuxHoldProbe.cjs']);
  const manifest = verifyPreparedPackage(directory, receipt.expectedManifestSha256);
  expect(manifest.externalRuntimeDependencies).toEqual([]);
  expect(manifest.compiler).toMatchObject({name: 'typescript', module: 'CommonJS', target: 'ES2022'});
  for (const source of manifest.sources) expect(source.sha256).toBe(SOURCE_PINS[source.name]);
  expect(fs.readFileSync(join(directory, 'legacyHoldStore.cjs'), 'utf8')).toContain('fs.fsyncSync');
  expect(fs.readFileSync(join(directory, 'legacyHoldStore.cjs'), 'utf8')).not.toContain("require('./legacyMaintenanceGate')");
});

test('prepared package imports only builtins at runtime and contains no original repository checkout', () => {
  const {directory} = prepare();
  for (const file of ['legacyHoldStore.cjs', 'legacyMaintenanceGate.cjs']) {
    const text = fs.readFileSync(join(directory, file), 'utf8');
    const imports = [...text.matchAll(/require\("([^"]+)"\)/g)].map(m => m[1]);
    expect(imports.every(name => ['fs', 'crypto', 'path', 'async_hooks'].includes(name))).toBe(true);
    execFileSync(process.execPath, ['--check', join(directory, file)], {stdio: 'pipe'});
  }
  expect(fs.existsSync(join(directory, '.git'))).toBe(false); expect(fs.existsSync(join(directory, 'node_modules'))).toBe(false);
});

test('prepare cannot overwrite existing package or escape artifacts', () => {
  const {directory, receipt} = prepare(), before = fs.readFileSync(join(directory, 'public-probe-manifest.json'));
  expect(() => prepareProbe({sourceDirectory: root, outputDirectory: directory})).toThrow('OUTPUT_EXISTS');
  expect(() => prepareProbe({sourceDirectory: root, outputDirectory: join(root, 'unapproved-probe-output')})).toThrow('OUTPUT_SCOPE');
  expect(hash(fs.readFileSync(join(directory, 'public-probe-manifest.json')))).toBe(receipt.expectedManifestSha256);
  expect(fs.readFileSync(join(directory, 'public-probe-manifest.json'))).toEqual(before);
});

test('a changed source is refused before output creation', () => {
  const source = join(fixtures, 'changed-source'); fs.mkdirSync(join(source, 'scripts', 'recovery'), {recursive: true}); fs.mkdirSync(join(source, 'artifacts'));
  for (const name of Object.keys(SOURCE_PINS)) fs.writeFileSync(join(source, 'scripts', 'recovery', name), fs.readFileSync(join(root, 'scripts', 'recovery', name)));
  fs.appendFileSync(join(source, 'scripts', 'recovery', 'legacyHoldStore.ts'), '\n// synthetic changed source\n');
  const output = join(source, 'artifacts', 'package');
  expect(() => prepareProbe({sourceDirectory: source, outputDirectory: output})).toThrow('SOURCE_PIN'); expect(fs.existsSync(output)).toBe(false);
});

test.each(['legacyHoldStore.cjs', 'legacyMaintenanceGate.cjs', 'runLinuxHoldProbe.cjs'])('modified %s fails trusted package verification', file => {
  const {directory, receipt} = prepare(); fs.appendFileSync(join(directory, file), '\n// synthetic tamper\n');
  expect(() => verifyPreparedPackage(directory, receipt.expectedManifestSha256)).toThrow('MODULE_HASH');
});

test('a rewritten manifest cannot promote altered modules using the original trusted hash', () => {
  const {directory, receipt} = prepare(), manifestPath = join(directory, 'public-probe-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); manifest.files[0].sha256 = '0'.repeat(64); fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  expect(() => verifyPreparedPackage(directory, receipt.expectedManifestSha256)).toThrow('MANIFEST_HASH');
});

test.each(['', 'wrong', '0'.repeat(64)])('package needs exact external manifest trust (%s)', trust => {
  const {directory} = prepare(); expect(() => verifyPreparedPackage(directory, trust)).toThrow(/^LINUX_HOLD_PROBE_MANIFEST_/);
});

test('unexpected package files are refused without reading their contents', () => {
  const {directory, receipt} = prepare(); fs.writeFileSync(join(directory, 'synthetic-private.env'), 'DO_NOT_READ');
  expect(() => verifyPreparedPackage(directory, receipt.expectedManifestSha256)).toThrow('PACKAGE_FILE_SET');
});

test('Windows contract does not pretend native Linux ran and creates no runtime fixture', async () => {
  const {directory, receipt} = prepare(), output = join(fixtures, 'must-not-exist');
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    await expect(runProbe({packageDirectory: directory, artifactDirectory: output, expectedManifestSha256: receipt.expectedManifestSha256})).rejects.toThrow('LINUX_X64_REQUIRED');
    expect(fs.existsSync(output)).toBe(false);
  } else {
    await expect(runProbe({packageDirectory: directory, artifactDirectory: output, expectedManifestSha256: receipt.expectedManifestSha256})).rejects.toThrow('ARTIFACT_SCOPE');
  }
});

test('standalone CLI rejects unsupported commands with a fixed public error', () => {
  const {directory} = prepare(); let output = '';
  try {execFileSync(process.execPath, [join(directory, 'runLinuxHoldProbe.cjs'), 'unknown'], {encoding: 'utf8'});}
  catch (error: any) {output = error.stdout;}
  expect(JSON.parse(output)).toEqual({status: 'BLOCKED', code: 'LINUX_HOLD_PROBE_ARGUMENTS', productionApproval: false});
});
