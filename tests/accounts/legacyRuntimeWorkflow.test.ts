import fs from 'fs';
import path from 'path';
const yaml=require('js-yaml');
const {buildLegacyRuntimeWorkflow,NODE_SHA,TS_SRI}=require('../../scripts/recovery/buildLegacyRuntimeWorkflow.cjs');
const candidateSha='a'.repeat(40);
const source=()=>buildLegacyRuntimeWorkflow({candidateSha});
const document=()=>yaml.load(source());

test('runtime diagnostic can only be manually dispatched once with a free-cost check',()=>{
  const d=document();expect(Object.keys(d.on)).toEqual(['workflow_dispatch']);
  expect(d.on.workflow_dispatch.inputs.costs_zero_confirmed.default).toBe(false);
  expect(d.jobs.runtime.if).toContain('github.run_number == 1');
  expect(d.jobs.runtime.if).toContain('github.run_attempt == 1');
  expect(d.jobs.runtime['timeout-minutes']).toBe(10);
  expect(d.permissions).toEqual({contents:'read'});
});
test('trusted checkout is fixed and cannot leave persistent credentials',()=>{
  const step=document().jobs.runtime.steps[0];
  expect(step.uses).toBe('actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683');
  expect(step.with.ref).toBe(candidateSha);expect(step.with['persist-credentials']).toBe(false);
  expect(source()).not.toMatch(/secrets\.|id-token|write-all|pull_request|schedule:|upload-artifact/);
});
test('public compiler and Node pins precede execution and npm has no scripts or retries',()=>{
  const run=document().jobs.runtime.steps[1].run;
  expect(run.indexOf(NODE_SHA)).toBeLessThan(run.indexOf('prepareLegacyRuntimeCi.cjs'));
  expect(run).toContain(TS_SRI);expect(run).toContain('--ignore-scripts --omit=dev --no-audit --no-fund --fetch-retries=0');
  expect(run).toContain('lock_before');expect(run).not.toMatch(/npm install|npm rebuild|--force|--legacy-peer-deps/);
  expect(run.length).toBeLessThan(21000);
});
test.each(['main','a'.repeat(39),'A'.repeat(40),'a'.repeat(40)+';echo unsafe'])('unbound revision rejected: %s',sha=>{
  expect(()=>buildLegacyRuntimeWorkflow({candidateSha:sha})).toThrow('RUNTIME_WORKFLOW_SHA');
});
test('a diagnosed correction uses exactly run 2 and never an automated attempt',()=>{
 const d=yaml.load(buildLegacyRuntimeWorkflow({candidateSha,runNumber:2}));
 expect(d.jobs.runtime.if).toContain('github.run_number == 2');
 expect(d.jobs.runtime.if).toContain('github.run_attempt == 1');
 expect(d.jobs.runtime.steps[1].run).toContain('test "$GITHUB_RUN_NUMBER" = 2');
 for(const runNumber of [0,3,'2',1.5])expect(()=>buildLegacyRuntimeWorkflow({candidateSha,runNumber})).toThrow('RUN_NUMBER');
});
test('Linux launcher only accepts a fresh hosted fixture and unshares network/mount/PID',()=>{
  const shell=fs.readFileSync(path.join(__dirname,'../../scripts/recovery/runLegacyRuntimeLinux.sh'),'utf8');
  expect(shell).toContain('test ! -e "$root"');
  expect(shell).toContain('size=256m,nosuid,nodev');
  expect(shell).toContain('mount --make-rprivate /');
  expect(shell).toContain('test "$(ip -o link show | wc -l)" -eq 1');
  expect(shell).toContain('test -z "$(ip -6 route show table all)"');
  expect(shell).toContain('--no-new-privs --bounding-set=-all');
  expect(shell).toContain('/usr/sbin/chroot "$root"');
  expect(shell).toContain('test ! -e "$root/input/.git"');
  expect(shell).toContain('account=ddf3ed8ce417de12a4f5ec50a6fa506ff1fb842d15d19b663f69a16d331372f4');
  expect(shell).toContain('fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW');
  expect(shell).toContain('mount --bind /dev/null');
  expect(shell).toContain('chmod 755 "$root"');
  expect(source()).toContain('unshare --mount --net --pid --fork --kill-child=KILL');
  expect(shell).not.toMatch(/rm -|iptables|ufw|curl|wget|npm /);
});
