'use strict';
// Builds only a fresh, offline devLocal APK. Never installs or opens a device.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const closedFlags = [
  'veroryDevelopmentAccountAuth', 'veroryDevelopmentAccountCanary',
  'veroryInternalPlayAccountCanary', 'veroryInternalPlayAccountBilling',
  'veroryInternalPlayAccountAiVerification', 'veroryInternalPlayAccountVerificationClient',
  'veroryLocalLearningTransferPreview', 'veroryInternalPlayTransferWorkspace',
  'veroryLocalLearningMetadataPreview', 'veroryInternalPlayUnsignedPreview',
];
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
function safeEnvironment(source) {
  const allowed = /^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|JAVA_HOME|ANDROID_HOME|ANDROID_SDK_ROOT|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i;
  return {...Object.fromEntries(Object.entries(source).filter(([key]) => allowed.test(key))),
    EXPO_NO_DOTENV: '1', EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1'};
}
function checkAutolinkingCache(repository) {
  const folder = path.join(repository, 'android/build/generated/autolinking');
  // RN settings writes this fixed path before project buildDirectory overrides.
  // Refuse stale/missing cache instead of updating any existing build metadata.
  for (const name of ['yarn.lock', 'package-lock.json', 'package.json', 'react-native.config.js']) {
    const file = path.join(repository, name);
    if (fs.existsSync(file) && (!fs.existsSync(path.join(folder, name + '.sha')) ||
      fs.readFileSync(path.join(folder, name + '.sha'), 'utf8') !== sha(fs.readFileSync(file)))) {
      throw Error('QA_AUTOLINKING_CACHE_NOT_CURRENT');
    }
  }
  const file = path.join(folder, 'autolinking.json');
  if (!fs.existsSync(file) || !JSON.parse(fs.readFileSync(file, 'utf8')).project?.android?.packageName) {
    throw Error('QA_AUTOLINKING_CACHE_NOT_CURRENT');
  }
  return sha(fs.readFileSync(file));
}
function main(args) {
  if (args.length > 1 || args.some(a => !['--resources', '--build'].includes(a))) throw Error('QA_ARGUMENT_REJECTED');
  const mode = args[0] || '--resources';
  const cacheSha = checkAutolinkingCache(root);
  const output = fs.mkdtempSync(path.join(root, 'android/build/task-007-'));
  const nativeOutput = fs.mkdtempSync(path.join(os.tmpdir(), 'q7-'));
  const task = mode === '--build' ? ':app:assembleDevLocal' : ':app:generateDevLocalResources';
  const argv = ['-p', path.join(root, 'android'), task, '--offline', '--no-daemon',
    '--no-configuration-cache', '--no-problems-report', '--console=plain', '--max-workers=2',
    '--project-cache-dir', path.join(output, 'cache'), '-I', path.join(__dirname, 'androidIsolatedQa.init.gradle'),
    '-Dverory.qa.output=' + output, '-Dverory.qa.root=' + root,
    '-Dverory.qa.native=' + nativeOutput,
    '-Pkotlin.project.persistent.dir=' + path.join(output, 'kotlin'),
    '-PreactNativeArchitectures=x86_64', '-PreactNativeDevServerPort=8097',
    ...closedFlags.map(flag => '-P' + flag + '=false')];
  const log = fs.openSync(path.join(output, 'gradle.log'), 'wx');
  const quote = value => "'" + value.replaceAll("'", "''") + "'";
  let result;
  try {
    result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '& ' + [path.join(root, 'android/gradlew.bat'), ...argv].map(quote).join(' ') + '; exit $LASTEXITCODE'],
    {cwd: root, env: safeEnvironment(process.env), windowsHide: true, stdio: ['ignore', log, log]});
  } finally { fs.closeSync(log); }
  const evidence = {task, output: path.relative(root, output).replaceAll('\\', '/'),
    nativeOutputName: path.basename(nativeOutput),
    exit: result.status, spawnError: result.error?.code, offline: true, authFlags: false,
    autolinkingUnchanged: checkAutolinkingCache(root) === cacheSha,
    logSha256: sha(fs.readFileSync(path.join(output, 'gradle.log'))),
    installed: false, playCandidate: false};
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(evidence, null, 2) + '\n', {flag:'wx'});
  console.log(JSON.stringify(evidence));
  process.exitCode = result.status === 0 && evidence.autolinkingUnchanged ? 0 : 1;
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(/^QA_/.test(error.message) ? error.message : 'QA_PREFLIGHT_FAILED'); process.exitCode = 1; }
}
module.exports = {safeEnvironment, checkAutolinkingCache, closedFlags};
