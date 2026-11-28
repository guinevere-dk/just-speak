import * as fs from 'fs';
import {join} from 'path';
import {tmpdir} from 'os';
import {createHash} from 'crypto';
const yaml = require('js-yaml');
const {buildLinuxHoldWorkflow} = require('../../scripts/recovery/buildLinuxHoldWorkflow.cjs');
const root = fs.mkdtempSync(join(tmpdir(), 'just-speak-workflow-contract-'));
const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const candidateSha = 'c63bee9c939fc23dddfec6bc6c09def443073023';
let sequence = 0;
function bundle(overrides: Record<string, string> = {}) {
  const dir = join(root, String(sequence++)); fs.mkdirSync(dir);
  const files = {'runLinuxHoldProbe.cjs': '// synthetic probe', 'legacyHoldStore.cjs': '// synthetic store',
    'legacyMaintenanceGate.cjs': '// synthetic gate', 'public-probe-manifest.json': '{"synthetic":true}', ...overrides};
  for (const [name, value] of Object.entries(files)) fs.writeFileSync(join(dir, name), value);
  return {bundleDirectory: dir, manifestName: 'public-probe-manifest.json', candidateSha,
    manifestSha: hash(files['public-probe-manifest.json'])};
}
test('workflow only manually starts one bounded job without checkout, tokens or dependency installation', () => {
  const text = buildLinuxHoldWorkflow(bundle()), data = yaml.load(text);
  expect(Object.keys(data.on)).toEqual(['workflow_dispatch']);
  expect(data.permissions).toEqual({});
  const job = data.jobs['native-hold'];
  expect(job['runs-on']).toBe('ubuntu-24.04'); expect(job['timeout-minutes']).toBe(5);
  expect(job.permissions).toEqual({}); expect(job.steps).toHaveLength(1);
  expect(job.steps[0].uses).toBeUndefined();
  expect(job.if).toContain('github.run_number == 1'); expect(job.if).toContain('github.run_attempt == 1');
  expect(text).not.toMatch(/secrets\.|github\.token|checkout@|npm (?:ci|install)|curl |wget |upload-artifact/);
  expect(job.steps[0].run).toContain('unshare --net');
  expect(job.steps[0].run).toContain('setpriv --reuid=');
  expect(job.steps[0].run).toContain('--no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all');
  expect(job.steps[0].run).toContain('env -i PATH=/usr/bin:/bin');
  expect(job.steps[0].run).toContain('maxOutputLength:512*1024');
  expect(job.steps[0].run.length).toBeLessThanOrEqual(21000);
  expect(job.steps[0].run).toContain('ip -6 route show table all');
  expect(job.steps[0].run).toContain('90s sudo');
});
test.each(['bad', 'A'.repeat(40), 'a;echo BAD'])('rejects unsafe candidate binding %s', candidate => {
  expect(() => buildLinuxHoldWorkflow({...bundle(), candidateSha: candidate})).toThrow('BINDING_INVALID');
});
test('rejects a changed manifest and extra unrelated file', () => {
  expect(() => buildLinuxHoldWorkflow({...bundle(), manifestSha:'0'.repeat(64)})).toThrow('MANIFEST_HASH');
  expect(() => buildLinuxHoldWorkflow(bundle({'unexpected.json':'{}'}))).toThrow('PACKAGE_FILES');
});
test('rejects sensitive input without including it in the exception', () => {
  const b = bundle({'legacyHoldStore.cjs':'// C:' + '\\Users\\synthetic\\private'});
  expect(() => buildLinuxHoldWorkflow(b)).toThrow('PRIVATE_INPUT');
});
test('rejects oversized input', () => {
  expect(() => buildLinuxHoldWorkflow(bundle({'legacyHoldStore.cjs':'x'.repeat(160*1024+1)}))).toThrow('FILE_BOUNDARY');
});
test('requires exact explicit manifest basename', () => {
  expect(() => buildLinuxHoldWorkflow({...bundle(), manifestName:'../manifest.json'})).toThrow('BINDING_INVALID');
});
test('real prepared public package fits GitHub run limit and decompresses to original verified inputs', () => {
  const {prepareProbe} = require('../../scripts/recovery/runLinuxHoldProbe.cjs');
  const directory = fs.mkdtempSync(join(require('path').resolve('artifacts'), 'linux-workflow-payload-'));
  const out = join(directory, 'public');
  const receipt = prepareProbe({sourceDirectory:require('path').resolve('.'),outputDirectory:out});
  const text = buildLinuxHoldWorkflow({bundleDirectory:out,manifestName:'public-probe-manifest.json',candidateSha,
    manifestSha:receipt.expectedManifestSha256});
  const run = yaml.load(text).jobs['native-hold'].steps[0].run;
  expect(run.length).toBeLessThanOrEqual(21000);
  const compressed = run.match(/const compressed=Buffer.from\('([A-Za-z0-9+/=]+)'/)[1];
  const files = JSON.parse(require('zlib').gunzipSync(Buffer.from(compressed,'base64')));
  expect(files).toHaveLength(4);
  for(const file of files) expect(Buffer.from(file.text,'utf8')).toEqual(fs.readFileSync(join(out,file.name)));
});
