'use strict';
// Read-only local preflight. Does not open .env, credentials or runtime databases.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = fs.realpathSync(path.resolve(__dirname, '..'));
const canonical = 'C:/Users/Guiny/Documents/ChatGPT/just-speak';
const normalized = p => p.replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();
try {
  if (process.platform === 'win32' && normalized(root) !== normalized(canonical))
    throw Error('Open the canonical workspace: ' + canonical);
  for (const name of ['AppMain.tsx', 'src/server/accounts', 'src/server/billing', 'src/server/admin'])
    if (!fs.existsSync(path.join(root, name))) throw Error('Incomplete release source: ' + name);
  const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
  git(['merge-base', '--is-ancestor', '9ffb7109bd5d50e702fc337ae5aded1dd5c47947', 'HEAD']);
  const expo = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  const version = fs.readFileSync(path.join(root, 'src/config/appVersion.ts'), 'utf8');
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  if (version.match(/APP_VERSION = '([^']+)'/)?.[1] !== expo.version ||
      Number(version.match(/ANDROID_VERSION_CODE = (\d+)/)?.[1]) !== expo.android.versionCode ||
      gradle.match(/versionName\s+"([^"]+)"/)?.[1] !== expo.version ||
      Number(gradle.match(/versionCode\s+(\d+)/)?.[1]) !== expo.android.versionCode)
    throw Error('App, native and Expo version metadata disagree');
  console.log(JSON.stringify({ root, branch: git(['branch', '--show-current']), head: git(['rev-parse', 'HEAD']),
    version: expo.version, versionCode: expo.android.versionCode, release82Ancestor: true }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
