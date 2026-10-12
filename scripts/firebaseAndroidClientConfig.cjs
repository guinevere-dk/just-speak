const fs = require('fs');
const path = require('path');
const { randomBytes } = require('crypto');

const EXPECTED = Object.freeze({ projectId: 'verory', projectNumber: '14422954741',
  packageName: 'com.justspeak.app', appId: '1:14422954741:android:22bd27e05c1055b2076bbc' });
const invalid = () => { throw new Error('FIREBASE_CLIENT_CONFIG_INVALID'); };
const within = (root, file) => {
  const relative = path.relative(root, file);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
};
function validateClientConfig(config, packageName) {
  const rejectServerSecrets = value => {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (/^(private_key|private_key_id|client_secret|refresh_token|access_token|password)$/i.test(key) ||
        (key === 'type' && child === 'service_account')) invalid();
      rejectServerSecrets(child);
    }
  };
  rejectServerSecrets(config);
  if (packageName !== EXPECTED.packageName || config?.configuration_version !== '1' ||
    config?.project_info?.project_id !== EXPECTED.projectId ||
    String(config?.project_info?.project_number) !== EXPECTED.projectNumber || !Array.isArray(config?.client)) invalid();
  const clients = config.client.filter(client => client?.client_info?.android_client_info?.package_name === packageName);
  if (clients.length !== 1 || clients[0].client_info.mobilesdk_app_id !== EXPECTED.appId) invalid();
  const keys = clients[0].api_key;
  if (!Array.isArray(keys) || keys.length !== 1 || !/^AIza[0-9A-Za-z_-]{35}$/.test(keys[0]?.current_key ?? '')) invalid();
  if (clients[0].oauth_client !== undefined && !Array.isArray(clients[0].oauth_client)) invalid();
  const webClients = (clients[0].oauth_client ?? []).filter(client => client?.client_type === 3);
  if (webClients.length > 1 || (webClients.length === 1 &&
    !/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(webClients[0].client_id))) invalid();
  return { google_app_id: EXPECTED.appId, google_api_key: keys[0].current_key,
    project_id: EXPECTED.projectId, gcm_defaultSenderId: EXPECTED.projectNumber,
    verory_auth_project_id: EXPECTED.projectId,
    ...(webClients.length ? { default_web_client_id: webClients[0].client_id } : {}) };
}
function writeClientResources({ repositoryRoot, configFile, packageName = EXPECTED.packageName, outputDirectory,
  developmentAuth = false, internalPlayCanary = false, buildType = 'release' }) {
  const root = fs.realpathSync(repositoryRoot);
  if (packageName !== EXPECTED.packageName || typeof developmentAuth !== 'boolean' ||
    typeof internalPlayCanary !== 'boolean' || !['debug', 'release', 'internalPlayRelease'].includes(buildType) ||
    developmentAuth && (buildType !== 'debug' || configFile === undefined) ||
    internalPlayCanary && (buildType !== 'internalPlayRelease' || developmentAuth || configFile === undefined)) invalid();
  let strings = {};
  if (configFile !== undefined) {
    if (typeof configFile !== 'string' || !path.isAbsolute(configFile)) invalid();
    const stat = fs.lstatSync(configFile);
    const canonical = fs.realpathSync(configFile);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 65536 || within(root, canonical)) invalid();
    strings = validateClientConfig(JSON.parse(fs.readFileSync(canonical, 'utf8').replace(/^\uFEFF/, '')), packageName);
  }
  if(internalPlayCanary&&!strings.default_web_client_id)invalid();
  const activationEnabled=developmentAuth||internalPlayCanary;
  const escape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const xml = '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' +
    // Explicit native Debug/internal-Play opt-in; a client config alone never activates auth.
    `  <bool name="verory_auth_enabled">${activationEnabled}</bool>\n` +
    `  <bool name="verory_account_vault_enabled">${activationEnabled}</bool>\n` +
    `  <bool name="verory_google_auth_enabled">${activationEnabled && !!strings.default_web_client_id}</bool>\n` +
    Object.entries(strings).map(([name, value]) => `  <string name="${name}" translatable="false">${escape(value)}</string>\n`).join('') + '</resources>\n';
  const generatedRoot = outputDirectory ?? path.join(root, 'android/app/build/generated/res/veroryFirebaseClient');
  if (typeof generatedRoot !== 'string' || !path.isAbsolute(generatedRoot) ||
    !within(path.join(root, 'android'), generatedRoot) ||
    !path.relative(path.join(root, 'android'), generatedRoot).split(path.sep).includes('build') ||
    path.normalize(generatedRoot).split(path.sep).slice(-3).join('/') !== 'generated/res/veroryFirebaseClient') invalid();
  const directory = path.join(generatedRoot, 'values');
  let ancestor = root;
  for (const component of path.relative(root, directory).split(path.sep)) {
    ancestor = path.join(ancestor, component);
    if (fs.existsSync(ancestor)) {
      const stat = fs.lstatSync(ancestor);
      if (!stat.isDirectory() || stat.isSymbolicLink()) invalid();
    }
  }
  fs.mkdirSync(directory, { recursive: true });
  if (!within(root, fs.realpathSync(directory))) invalid();
  const output = path.join(directory, 'values.xml');
  if (fs.existsSync(output)) {
    const stat = fs.lstatSync(output);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) invalid();
  }
  // Replacing with the disabled-only XML also removes previously injected identifiers when input is omitted.
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== xml) {
    const pending = output + '.' + randomBytes(8).toString('hex') + '.pending';
    try { fs.writeFileSync(pending, xml, { flag: 'wx', mode: 0o600 }); fs.renameSync(pending, output); }
    finally { if (fs.existsSync(pending)) fs.unlinkSync(pending); }
  }
  return { configured: configFile !== undefined, activationEnabled };
}
if (require.main === module) {
  try {
    const args = process.argv.slice(2);
    const options = { repositoryRoot: path.resolve(__dirname, '..') };
    for (let i = 0; i < args.length; i += 2) {
      if (args[i] === '--input') options.configFile = args[i + 1];
      else if (args[i] === '--package') options.packageName = args[i + 1];
      else if (args[i] === '--output-directory') options.outputDirectory = args[i + 1];
      else if (args[i] === '--development-auth') {
        if (!['true', 'false'].includes(args[i + 1])) invalid();
        options.developmentAuth = args[i + 1] === 'true';
      }
      else if (args[i] === '--build-type') options.buildType = args[i + 1];
      else if (args[i] === '--internal-play-canary') {
        if (!['true', 'false'].includes(args[i + 1])) invalid();
        options.internalPlayCanary = args[i + 1] === 'true';
      }
      else invalid();
      if (!args[i + 1]) invalid();
    }
    writeClientResources(options);
    // Never print the client configuration or values, including on errors.
  } catch { console.error('FIREBASE_CLIENT_CONFIG_INVALID'); process.exitCode = 1; }
}
module.exports = { EXPECTED, validateClientConfig, writeClientResources };
