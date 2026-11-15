'use strict';

// Generates an inert, manual-only Linux diagnostic. No checkout, network client,
// npm install, user secrets or artifact upload is included in the job.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const fail = code => { throw Error('LINUX_WORKFLOW_' + code); };

function buildLinuxHoldWorkflow({bundleDirectory, manifestName, candidateSha, manifestSha}) {
  if (!/^[a-f0-9]{40}$/.test(candidateSha) || !/^[a-f0-9]{64}$/.test(manifestSha)
      || !/^[A-Za-z0-9-]+\.json$/.test(manifestName)) fail('BINDING_INVALID');
  const dir = path.resolve(bundleDirectory), stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail('DIRECTORY_INVALID');
  const names = fs.readdirSync(dir).sort();
  if (names.length !== 4 || !names.includes(manifestName) || !names.includes('runLinuxHoldProbe.cjs')
      || names.some(n => !/^[A-Za-z0-9.-]+\.(?:cjs|js|json)$/.test(n))) fail('PACKAGE_FILES');
  const files = names.map(name => {
    const p = path.join(dir, name), s = fs.lstatSync(p);
    if (!s.isFile() || s.isSymbolicLink() || s.nlink !== 1 || s.size > 160 * 1024) fail('FILE_BOUNDARY');
    const b = fs.readFileSync(p);
    if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-proj-|sk-admin-|ghp_|github_pat_)[A-Za-z0-9_-]{16,}|C:[\\/]Users[\\/]/i.test(b.toString('utf8'))) fail('PRIVATE_INPUT');
    if (!Buffer.from(b.toString('utf8'),'utf8').equals(b)) fail('UTF8_REQUIRED');
    return {name, sha256: hash(b), text: b.toString('utf8')};
  });
  if (files.find(f => f.name === manifestName).sha256 !== manifestSha) fail('MANIFEST_HASH');
  const payload = Buffer.from(JSON.stringify(files));
  if (payload.length > 512 * 1024) fail('PAYLOAD_LIMIT');
  const compressed = zlib.gzipSync(payload, {level: 9});
  const body = [
    'set -euo pipefail',
    'test "$GITHUB_EVENT_NAME" = workflow_dispatch',
    'test "$GITHUB_RUN_NUMBER" = 1',
    'test "$GITHUB_RUN_ATTEMPT" = 1',
    'test "$GITHUB_REF" = refs/heads/p1-ai-quality-spike',
    'test "$RUNNER_OS" = Linux',
    'test "$RUNNER_ARCH" = X64',
    'command -v node >/dev/null',
    'command -v unshare >/dev/null',
    'command -v setpriv >/dev/null',
    'command -v ip >/dev/null',
    'umask 077',
    'work=$(mktemp -d "$RUNNER_TEMP/account-recovery-linux-XXXXXX")',
    'mkdir "$work/package" "$work/home"',
    'node - "$work/package" <<\'PUBLIC_INPUTS\'',
    "const fs=require('node:fs'), crypto=require('node:crypto'), path=require('node:path'), zlib=require('node:zlib');",
    "const compressed=Buffer.from('" + compressed.toString('base64') + "','base64');",
    "if(crypto.createHash('sha256').update(compressed).digest('hex')!=='" + hash(compressed) + "')throw Error('COMPRESSED_HASH');",
    "const payload=zlib.gunzipSync(compressed,{maxOutputLength:512*1024});",
    "if(crypto.createHash('sha256').update(payload).digest('hex')!=='" + hash(payload) + "')throw Error('PAYLOAD_HASH');",
    "const files=JSON.parse(payload.toString('utf8'));",
    "for(const f of files){const b=Buffer.from(f.text,'utf8');if(crypto.createHash('sha256').update(b).digest('hex')!==f.sha256)throw Error('PUBLIC_INPUT_HASH');fs.writeFileSync(path.join(process.argv[2],f.name),b,{flag:'wx',mode:0o600});}",
    'PUBLIC_INPUTS',
    'uid=$(id -u)',
    'gid=$(id -g)',
    'test "$uid" -ne 0',
    'nodebin=$(command -v node)',
    'out="/tmp/just-speak-hold-probe-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"',
    'test ! -e "$out"',
    '# New network namespace only; host firewall/routes and production services are untouched.',
    'timeout --signal=TERM --kill-after=5s 90s sudo -n unshare --net -- setpriv --reuid="$uid" --regid="$gid" --clear-groups --no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all env -i PATH=/usr/bin:/bin HOME="$work/home" LANG=C.UTF-8 /bin/bash -c \'',
    '  set -euo pipefail',
    '  test "$(id -u)" -ne 0',
    '  test "$(ip -o link show | wc -l)" -eq 1',
    '  ip -o link show lo >/dev/null',
    '  test -z "$(ip route show table all)"',
    '  test -z "$(ip -6 route show table all)"',
    '  ulimit -t 60',
    '  ulimit -f 2048',
    '  cd "$1"',
    '  exec "$2" --max-old-space-size=128 runLinuxHoldProbe.cjs run "$3" "$4"',
    '\' recovery-probe "$work/package" "$nodebin" "$out" ' + manifestSha,
  ];
  if (body.join('\n').length > 21000) fail('GITHUB_RUN_LENGTH');
  return [
    'name: Account recovery Linux HOLD probe',
    'run-name: Account recovery native Linux synthetic validation',
    '# Candidate ' + candidateSha,
    '# Public manifest SHA-256 ' + manifestSha,
    'on:',
    '  workflow_dispatch:',
    '    inputs:',
    '      costs_zero_confirmed:',
    '        description: Free allowance and zero paid budget checked immediately before this one run',
    '        required: true',
    '        type: boolean',
    '        default: false',
    'permissions: {}',
    'concurrency:',
    '  group: account-recovery-linux-hold-once',
    '  cancel-in-progress: false',
    'jobs:',
    '  native-hold:',
    "    if: github.event_name == 'workflow_dispatch' && inputs.costs_zero_confirmed == true && github.run_number == 1 && github.run_attempt == 1",
    '    runs-on: ubuntu-24.04',
    '    timeout-minutes: 5',
    '    permissions: {}',
    '    steps:',
    '      - name: Verify fixed public inputs and run isolated synthetic filesystem checks',
    '        shell: bash',
    '        run: |',
    ...body.map(line => '          ' + line),
    '',
  ].join('\n');
}
module.exports = {buildLinuxHoldWorkflow};
