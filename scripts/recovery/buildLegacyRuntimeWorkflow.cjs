'use strict';
const NODE_SHA = '472655581fb851559730c48763e0c9d3bc25975c59d518003fc0849d3e4ba0f6';
const TS_SRI = 'y2TvuxSZPDyQakkFRPZHKFm+KKVqIisdg9/CZwm9ftvKXLP8NRWj38/ODjNbr43SsoXqNuAisEf1GdCxqWcdBw==';
function buildLegacyRuntimeWorkflow({candidateSha, runNumber=1}) {
  if (!/^[a-f0-9]{40}$/.test(candidateSha)) throw Error('RUNTIME_WORKFLOW_SHA');
  if(![1,2].includes(runNumber))throw Error('RUNTIME_WORKFLOW_RUN_NUMBER');
  const run = `set -euo pipefail
test "$GITHUB_EVENT_NAME" = workflow_dispatch
test "$GITHUB_RUN_NUMBER" = ${runNumber}
test "$GITHUB_RUN_ATTEMPT" = 1
test "$GITHUB_REF" = refs/heads/p1-ai-quality-spike
test "$(git rev-parse HEAD)" = ${candidateSha}
test "$(uname -m)" = x86_64
bash -n scripts/recovery/runLegacyRuntimeLinux.sh
umask 077
work=$(mktemp -d "$RUNNER_TEMP/recovery-runtime-XXXXXX")
mkdir "$work/home" "$work/npm-cache" "$work/compiler"
# Official fixed Node distribution; no source build or package install script.
curl --fail --silent --show-error --proto '=https' --tlsv1.2 --max-time 120 --max-filesize 40000000 https://nodejs.org/download/release/v24.15.0/node-v24.15.0-linux-x64.tar.xz -o "$work/node.tar.xz"
echo '${NODE_SHA}  '"$work/node.tar.xz" | sha256sum --check --status
tar -xJf "$work/node.tar.xz" -C "$work"
nodehome="$work/node-v24.15.0-linux-x64"
nodebin="$nodehome/bin/node"
test "$("$nodebin" --version)" = v24.15.0
curl --fail --silent --show-error --proto '=https' --tlsv1.2 --max-time 90 --max-filesize 10000000 https://registry.npmjs.org/typescript/-/typescript-6.0.3.tgz -o "$work/typescript.tgz"
"$nodebin" -e 'const fs=require("fs"),c=require("crypto");if(c.createHash("sha512").update(fs.readFileSync(process.argv[1])).digest("base64")!=="${TS_SRI}")throw Error("COMPILER_SRI");' "$work/typescript.tgz"
mkdir "$work/compiler/typescript"
tar -xzf "$work/typescript.tgz" --strip-components=1 -C "$work/compiler/typescript"
env -i PATH="$nodehome/bin:/usr/bin:/bin" HOME="$work/home" NODE_PATH="$work/compiler" "$nodebin" scripts/recovery/prepareLegacyRuntimeCi.cjs --repo "$PWD" --revision ${candidateSha} --output "$work/prepared"
mkdir "$work/install"
cp "$work/prepared/package.json" "$work/prepared/package-lock.json" "$work/install/"
touch "$work/empty-user-npmrc" "$work/empty-global-npmrc"
lock_before=$(sha256sum "$work/install/package-lock.json" | cut -d' ' -f1)
env -i PATH="$nodehome/bin:/usr/bin:/bin" HOME="$work/home" npm_config_userconfig="$work/empty-user-npmrc" npm_config_globalconfig="$work/empty-global-npmrc" \\
  "$nodebin" "$nodehome/lib/node_modules/npm/bin/npm-cli.js" ci --prefix "$work/install" --cache "$work/npm-cache" --ignore-scripts --omit=dev --no-audit --no-fund --fetch-retries=0 --registry=https://registry.npmjs.org --loglevel=error
test "$(sha256sum "$work/install/package-lock.json" | cut -d' ' -f1)" = "$lock_before"
env -i PATH="$nodehome/bin:/usr/bin:/bin" HOME="$work/home" "$nodebin" scripts/recovery/verifyLegacyNativeArchive.cjs "$work/install/package-lock.json" "$work/install" "$work/npm-cache" "$nodehome/lib/node_modules/npm"
test "$(du -sb "$work" | cut -f1)" -lt 1073741824
# No credentials, repository or host home enters the runtime chroot.
# Namespace is disposable; no host firewall/ACL or existing /var/data changes.
set +e
timeout --signal=TERM --kill-after=5s 180s sudo -n unshare --mount --net --pid --fork --kill-child=KILL \\
  env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin LANG=C.UTF-8 /bin/bash "$PWD/scripts/recovery/runLegacyRuntimeLinux.sh" "$work" "$nodehome" "$(id -u)" "$(id -g)"
status=$?
set -e
"$nodebin" - "$work" "$status" <<'EVIDENCE'
const fs=require('fs'),p=require('path'),c=require('crypto');
const work=process.argv[2];
if(fs.existsSync(p.join(work,'runtime-result.json'))){
 const b=fs.readFileSync(p.join(work,'runtime-result.json'));
 if(b.length>524288||/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-proj-|sk-admin-|github_pat_|C:[\\\\/]Users/i.test(b.toString()))throw Error('OUTPUT_REDACTION');
 const parsed=JSON.parse(b);console.log('RUNTIME_RECEIPT='+JSON.stringify(parsed));
 console.log('RUNTIME_RECEIPT_SHA256='+c.createHash('sha256').update(b).digest('hex'));
}
console.log('EXECUTION_EXIT='+process.argv[3]);
console.log('NODE_ARCHIVE_BYTES='+fs.statSync(p.join(work,'node.tar.xz')).size);
console.log('COMPILER_ARCHIVE_BYTES='+fs.statSync(p.join(work,'typescript.tgz')).size);
EVIDENCE
du -sb "$work/install" "$work/npm-cache" "$work/prepared"
exit "$status"`;
  if(run.length>21000)throw Error('RUNTIME_WORKFLOW_LENGTH');
  return `name: Account recovery Node24 runtime smoke
run-name: Node24 legacy server synthetic runtime validation
on:
  workflow_dispatch:
    inputs:
      costs_zero_confirmed:
        description: Included allowance and zero paid budget checked for this run
        required: true
        type: boolean
        default: false
permissions:
  contents: read
concurrency:
  group: account-recovery-node24-once
  cancel-in-progress: false
jobs:
  runtime:
    if: github.event_name == 'workflow_dispatch' && inputs.costs_zero_confirmed == true && github.run_number == ${runNumber} && github.run_attempt == 1
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    permissions:
      contents: read
    steps:
      - name: Prepare trusted source checkout only
        uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683
        with:
          ref: ${candidateSha}
          fetch-depth: 0
          persist-credentials: false
      - name: Verify public inputs then run disconnected synthetic servers
        shell: bash
        run: |
${run.split('\n').map(line=>'          '+line).join('\n')}
`;
}
module.exports={buildLegacyRuntimeWorkflow,NODE_SHA,TS_SRI};
