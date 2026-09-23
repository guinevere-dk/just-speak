// Preload for offline validation/builds: root developer env files are never read.
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const blocked = new Set(['.env','.env.local'].map(name => path.join(root,name).toLowerCase()));
const original = fs.readFileSync;
fs.readFileSync = function(file, options) {
  if (typeof file === 'string' && blocked.has(path.resolve(file).toLowerCase())) {
    return typeof options === 'string' || options?.encoding ? '' : Buffer.alloc(0);
  }
  return original.apply(this, arguments);
};
for (const name of Object.keys(process.env)) {
  if (/API_KEY|OPENAI_LIVE_AUTHORIZED|BETA_.*TOKEN/.test(name)) delete process.env[name];
}
process.env.RUN_ONLINE_PROVIDER_CAPABILITY = '0';
