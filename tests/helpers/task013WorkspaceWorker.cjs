'use strict';
// Synthetic test worker only. Never starts Gradle, a signer or copied code.
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../../scripts/androidPlayIsolatedWorkspace.cjs');
const input = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const pause = new Int32Array(new SharedArrayBuffer(4));
const control = name => path.join(input.controlDirectory, name);
function waitForRelease() {
  const deadline = Date.now() + 30000;
  while (!fs.existsSync(control('release'))) {
    if (Date.now() > deadline) throw new Error('SYNTHETIC_CONTROL_TIMEOUT');
    Atomics.wait(pause, 0, 0, 10);
  }
}
const worker = engine.createTestHarness({phase(event) {
  if (input.mode === 'race' && event.phase === 'PREFLIGHT_PASSED') {
    fs.writeFileSync(control(input.id + '.ready'), 'PREFLIGHT_PASSED', {flag: 'wx'});
    waitForRelease();
  }
  if (input.mode === 'kill' && event.phase === 'AFTER_COPY_FILE' && event.index === 0) {
    fs.writeFileSync(control(input.id + '.ready'), 'AFTER_FIRST_PHYSICAL_COPY', {flag: 'wx'});
    waitForRelease();
  }
}});
try {
  const {report} = worker.prepareWorkspace(input.options, {repository: input.repository, environment: process.env});
  process.stdout.write(JSON.stringify({ok: true, report}) + '\n');
  process.exitCode = report.exitCode;
} catch (error) {
  process.stdout.write(JSON.stringify({ok: false, error: engine.safeError(error), report: error.report || null}) + '\n');
  process.exitCode = 1;
}
