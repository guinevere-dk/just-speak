'use strict';
// Only synthetic package code is executed here. No native build, network or stage.
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const {pathToFileURL} = require('node:url');
const {createHash} = require('node:crypto');
const engine = require('../../scripts/androidPlayDependencyIsolation.cjs');
const input = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const requireFromClone = createRequire(path.join(input.workspaceRoot, 'package.json'));
const display = value => typeof value === 'string' && path.isAbsolute(value)
  ? path.relative(path.dirname(path.dirname(input.workspaceRoot)), value).split(path.sep).join('/') : value;
const makeManifest = () => {
  const files = [];
  function walk(folder) {
    for (const name of fs.readdirSync(folder).sort()) {
      const file = path.join(folder, name), stat = fs.lstatSync(file);
      if (stat.isDirectory()) walk(file);
      else if (stat.isFile() && !stat.isSymbolicLink()) files.push({path: path.relative(input.workspaceRoot, file).split(path.sep).join('/'), size: stat.size,
        sha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex')});
      else throw new Error('SYNTHETIC_MANIFEST_UNSUPPORTED_FILE');
    }
  }
  walk(input.workspaceRoot);
  return {schemaVersion: 1, files};
};
async function run() {
  if (input.mode === 'unguarded-ancestor') return {resolved: display(requireFromClone.resolve('parent-only')), loaded: false};
  if (input.mode === 'preloaded-cjs') requireFromClone('fixture-main');
  const handle = engine.createAdmission({workspaceRoot: input.workspaceRoot, manifest: makeManifest()});
  const guard = engine.installModuleGuard(handle);
  try {
    if (input.mode === 'require-local') return {value: requireFromClone('fixture-main'), resolved: display(requireFromClone.resolve('fixture-main'))};
    if (input.mode === 'preloaded-cjs') return {value: requireFromClone('fixture-main'), preloadedCacheAccepted: true};
    if (input.mode === 'cached-cjs-drift') {
      const first = requireFromClone('fixture-main');
      fs.appendFileSync(path.join(input.workspaceRoot, 'node_modules/fixture-main/index.cjs'), '\n');
      return {first, second: requireFromClone('fixture-main'), staleCacheAccepted: true};
    }
    if (input.mode === 'cached-esm-drift') {
      const url = pathToFileURL(path.join(input.workspaceRoot, 'probe.mjs')).href;
      const first = (await import(url)).default;
      fs.appendFileSync(path.join(input.workspaceRoot, 'probe.mjs'), '\n');
      return {first, second: (await import(url)).default, staleCacheAccepted: true};
    }
    if (input.mode === 'outside-search-path') {
      return {resolved: display(requireFromClone.resolve('fixture-main', {paths: [path.dirname(path.dirname(input.workspaceRoot))]}))};
    }
    if (input.mode === 'require-ancestor') return {value: requireFromClone('parent-only')};
    if (input.mode === 'transitive-ancestor') return {value: requireFromClone('fixture-main')};
    if (input.mode === 'import-local' || input.mode === 'import-ancestor') {
      const imported = await import(pathToFileURL(path.join(input.workspaceRoot, 'probe.mjs')).href);
      return {value: imported.default};
    }
    if (input.mode === 'native') return {value: requireFromClone('fixture-main/addon.node')};
    if (input.mode === 'gradle') {
      // Same nested require.resolve shape used by android/settings.gradle.
      const reactNative = requireFromClone.resolve('react-native/package.json');
      const plugin = requireFromClone.resolve('@react-native/gradle-plugin/package.json', {paths: [reactNative]});
      return {reactNative: display(reactNative), plugin: display(plugin), metadataOnly: true};
    }
    if (input.mode === 'gradle-explicit') {
      const reactNative = engine.resolveDependency(handle, 'react-native/package.json');
      const plugin = engine.resolveDependency(handle, '@react-native/gradle-plugin/package.json', {parentPath: reactNative});
      return {reactNative: display(reactNative), plugin: display(plugin), metadataOnly: true, explicitParentContext: true};
    }
    if (input.mode === 'drift') {
      fs.writeFileSync(path.join(input.workspaceRoot, 'node_modules/fixture-main/index.cjs'), "module.exports = 'SYNTHETIC_TAMPERED';\n");
      return {value: requireFromClone('fixture-main')};
    }
    throw new Error('SYNTHETIC_UNKNOWN_MODE');
  } finally { guard.deregister(); }
}
run().then(value => {process.stdout.write(JSON.stringify({ok: true, value}) + '\n');}, error => {
  process.stdout.write(JSON.stringify({ok: false, error: engine.safeError(error)}) + '\n');
  process.exitCode = 1;
});
