import * as fs from 'fs';
import {createHash} from 'crypto';
import {dirname, isAbsolute, join, posix, relative, resolve, sep} from 'path';
import {createRequire, isBuiltin} from 'module';
import type {LegacyOperatorIdentity} from './legacyOperatorControl';
import type {LegacyMaintenanceGate} from './legacyMaintenanceGate';
import type {adaptUnlistenedLegacyServer, createLegacyMaintenanceBootstrap} from './legacyMaintenanceBootstrap';

// This builtin-only verifier must itself come from trusted tooling. Never first
// require an unverified package's copy of this file to establish trust in itself.
const nativeRequire = createRequire(__filename), BASE = 'app/src/server/';
const pins = {
  account: {service: 'srv-db9j7ndg1s2s738ts8mg', source: '6065f6f70f7ed2fc2fa522e65d90dfdcb5315044', baseline: '4e1b54c6ebf53bd7ef6f347be3e65441c829563e'},
  gateway: {service: 'srv-dapr62s9v7es739l8ejg', source: '2c7e5c970cdf95a587178ed988dee1d6b2ada609', baseline: '2c7e5c970cdf95a587178ed988dee1d6b2ada609'},
} as const;
const hash = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex');
const fail = (code: string): never => {throw Error('LEGACY_LAUNCHER_' + code);};
const check = (value: unknown, code: string) => {if (!value) fail(code);};
const hex = (value: unknown, size: number) => typeof value === 'string' && new RegExp('^[a-f0-9]{' + size + '}$').test(value);
const label = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(value);
const plain = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value))
  && Object.values(Object.getOwnPropertyDescriptors(value)).every(d => 'value' in d);
const identityOf = (stat: fs.Stats) => `${stat.dev}:${stat.ino}`;
const privateState = new WeakMap<object, PackageState>();
export type VerifiedLegacyPackage = Readonly<{
  artifactId: string; role: 'account' | 'gateway'; serviceId: string; productSourceSha: string;
  deployedBaselineSha: string; recoveryRevision: string; sourceFiles: number; gitBound: boolean;
}>;
type PackageState = {directory: string; payload: Readonly<Record<string, string>>; manifest: any; fingerprint: string};

function directoryIdentity(directory: string): string {
  check(isAbsolute(directory) && resolve(directory) === directory && dirname(directory) !== directory, 'DIRECTORY_INVALID');
  const entries = [];
  for (let at = directory; ; at = dirname(at)) {
    const stat = fs.lstatSync(at); check(stat.isDirectory() && !stat.isSymbolicLink(), 'DIRECTORY_LINK');
    entries.push(identityOf(stat)); if (dirname(at) === at) break;
  }
  check(fs.realpathSync(directory) === directory, 'DIRECTORY_REALPATH'); return entries.join('/');
}
function readRegular(file: string): {text: string; identity: string} {
  const before = fs.lstatSync(file); check(before.isFile() && !before.isSymbolicLink() && before.nlink === 1 && before.size <= 1024 * 1024, 'FILE_BOUNDARY');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
  try {
    const first = fs.fstatSync(fd); check(identityOf(first) === identityOf(before) && first.size === before.size, 'FILE_REPLACED');
    const bytes = Buffer.alloc(first.size); let offset = 0;
    while (offset < bytes.length) {const read = fs.readSync(fd, bytes, offset, bytes.length - offset, offset); check(read > 0, 'FILE_TRUNCATED'); offset += read;}
    check(fs.readSync(fd, Buffer.alloc(1), 0, 1, offset) === 0, 'FILE_GREW');
    const after = fs.fstatSync(fd), current = fs.lstatSync(file);
    check(after.size === first.size && after.mtimeMs === first.mtimeMs && after.ctimeMs === first.ctimeMs
      && identityOf(current) === identityOf(first) && current.nlink === 1 && !current.isSymbolicLink(), 'FILE_CHANGED');
    const text = bytes.toString('utf8'); check(Buffer.from(text).equals(bytes), 'FILE_ENCODING');
    return {text, identity: identityOf(first)};
  } finally {fs.closeSync(fd);}
}
function readPackage(directory: string, expectedArtifactId: string): PackageState {
  check(hex(expectedArtifactId, 64), 'TRUSTED_ARTIFACT_REQUIRED'); const rootIdentity = directoryIdentity(directory);
  const artifact = readRegular(join(directory, 'artifact.json')); check(hash(artifact.text) === expectedArtifactId, 'ARTIFACT_HASH');
  let manifest: any; try {manifest = JSON.parse(artifact.text);} catch {return fail('MANIFEST_INVALID');}
  check(plain(manifest) && artifact.text === JSON.stringify(manifest, null, 2) + '\n'
    && manifest.format === 'legacy-maintenance-package-v1' && Object.hasOwn(pins, manifest.role), 'MANIFEST_INVALID');
  const pin = pins[manifest.role as keyof typeof pins];
  check(manifest.productSourceSha === pin.source && manifest.deployedBaselineSha === pin.baseline && hex(manifest.recoveryRevision, 40)
    && manifest.originalEntrypointsExcluded === true && manifest.operatorControl?.protocol === 1
    && manifest.operatorControl.transport === 'linux-private-unix' && manifest.operatorControl.externalTrustedLauncherRequired === true, 'MANIFEST_BINDING');
  check(plain(manifest.files) && Array.isArray(manifest.helperSources) && manifest.helperSources.length === 5, 'MANIFEST_FILES');
  const names = Object.keys(manifest.files); check(names.length > 5 && names.length <= 256, 'FILE_COUNT');
  const directories = new Set<string>(), expected = new Set([...names, 'artifact.json']);
  for (const name of names) {
    check((/^app\/src\/[A-Za-z0-9_./-]+\.js$/.test(name) || ['package.json', 'package-lock.json'].includes(name))
      && name.length <= 240 && name.split('/').length <= 16 && name.split('/').every(part => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part))
      && hex(manifest.files[name], 64), 'FILE_NAME');
    for (let at = posix.dirname(name); at !== '.'; at = posix.dirname(at)) directories.add(at);
  }
  for (const helper of ['legacyMaintenanceGate', 'legacyMaintenanceBootstrap', 'legacyHoldStore', 'legacyOperatorControl', 'legacyMaintenanceLauncher', 'recoveryLoader']) check(expected.has(BASE + helper + '.js'), 'HELPER_MISSING');
  const payload: Record<string, string> = {'artifact.json': artifact.text}, identities: string[] = ['artifact.json:' + artifact.identity]; let bytes = Buffer.byteLength(artifact.text);
  const visit = (relativeDirectory: string) => {
    const at = relativeDirectory ? join(directory, ...relativeDirectory.split('/')) : directory;
    for (const entry of fs.readdirSync(at, {withFileTypes: true})) {
      const name = relativeDirectory ? relativeDirectory + '/' + entry.name : entry.name, absolute = join(directory, ...name.split('/'));
      const stat = fs.lstatSync(absolute); check(!stat.isSymbolicLink(), 'ENTRY_LINK');
      if (stat.isDirectory()) {check(directories.has(name), 'EXTRA_DIRECTORY'); visit(name); continue;}
      check(stat.isFile() && expected.has(name), 'EXTRA_FILE'); if (name === 'artifact.json') continue;
      const file = readRegular(absolute); check(hash(file.text) === manifest.files[name], 'FILE_HASH');
      payload[name] = file.text; identities.push(name + ':' + file.identity); bytes += Buffer.byteLength(file.text); check(bytes <= 32 * 1024 * 1024, 'PACKAGE_SIZE');
    }
  };
  visit(''); check(Object.keys(payload).length === expected.size && [...expected].every(name => Object.hasOwn(payload, name)), 'MISSING_FILE');
  check(directoryIdentity(directory) === rootIdentity && readRegular(join(directory, 'artifact.json')).text === artifact.text, 'PACKAGE_CHANGED');
  const packageJson = JSON.parse(payload['package.json']); check(!packageJson.scripts, 'AUTOSTART_SCRIPT');
  return {directory, manifest, payload: Object.freeze(payload), fingerprint: hash(rootIdentity + '\n' + identities.sort().join('\n'))};
}
/** Read-only verification, including every payload byte and unexpected entry.
 * No package JavaScript, dependency, runtime environment or DB is loaded. */
export function verifyLegacyPackageDirectory(input: {directory: string; expectedArtifactId: string}): VerifiedLegacyPackage {
  const state = readPackage(input.directory, input.expectedArtifactId), m = state.manifest, pin = pins[m.role as keyof typeof pins];
  const verified = Object.freeze({artifactId: input.expectedArtifactId, role: m.role as 'account' | 'gateway', serviceId: pin.service,
    productSourceSha: m.productSourceSha, deployedBaselineSha: m.deployedBaselineSha, recoveryRevision: m.recoveryRevision,
    sourceFiles: Object.keys(m.files).length, gitBound: m.helperSources.every((s: any) => s.workingSourceOverride === false && hex(s.revision, 40))});
  privateState.set(verified, state); return verified;
}

export type ApprovedLegacyInstance = Readonly<{serviceId: string; instanceId: string; deploymentSha: string}>;
export type LegacyEnvironmentContract = Readonly<{serviceIdKey: string; instanceIdKey: string; deploymentShaKey: string}>;
export type LegacyActivationApproval = Readonly<{approved: true; purpose: 'synthetic-only' | 'operator-approved-runtime'; identity: LegacyOperatorIdentity;
  deploymentSha: string; processId: number; dependencyEvidenceSha256: string; expiresAtMs: number}>;
type ActivationContext = Readonly<{identity: LegacyOperatorIdentity; approvedDeploymentSha: string; deployedBaselineSha: string; processId: number;
  runtime: Readonly<{nodeVersion: string; nodeAbi: string; platform: string; arch: string}>}>;
type LaunchOptions = {
  mode: 'linux-private' | 'synthetic'; verifiedPackage: VerifiedLegacyPackage; approvedInstance: ApprovedLegacyInstance;
  environmentContract: LegacyEnvironmentContract; holdDirectory: string; operatorDirectory: string;
  front: {host: '127.0.0.1' | '0.0.0.0'; port: number};
  authorizeActivation: (context: ActivationContext) => Promise<LegacyActivationApproval>;
  loadPublicDependency: (name: string) => unknown;
  readRuntimeEnvironment: () => Readonly<Record<string, string | undefined>>;
  synthetic?: {readIdentityEnvironment: () => Record<string, string | undefined>;
    loadRuntime: (input: {gate: LegacyMaintenanceGate; adaptServer: typeof adaptUnlistenedLegacyServer}) => Promise<unknown>};
};
function verifiedModules(state: PackageState, loadPublicDependency: LaunchOptions['loadPublicDependency']) {
  const cache = new Map<string, {exports: any}>(), loaded: string[] = [], allowed = new Set<string>(state.manifest.externalImports);
  const load = (name: string): any => {
    if (cache.has(name)) return cache.get(name)!.exports;
    check(Object.hasOwn(state.payload, name) && name.endsWith('.js'), 'MODULE_BOUNDARY');
    const module = {exports: {}}; cache.set(name, module); loaded.push(name);
    const requireModule = (request: string) => {
      if (request.startsWith('.')) {
        const at = posix.normalize(posix.join(posix.dirname(name), request)), candidates = [at, at + '.js', at + '/index.js'].filter(file => Object.hasOwn(state.payload, file));
        check(candidates.length === 1, 'MODULE_RESOLUTION'); return load(candidates[0]);
      }
      check(allowed.has(request), 'EXTERNAL_MODULE'); return isBuiltin(request) ? nativeRequire(request) : loadPublicDependency(request);
    };
    // Compile only independently hash-verified public bytes. This is a loader,
    // not a security sandbox for arbitrary JavaScript or native dependencies.
    const filename = join(state.directory, ...name.split('/'));
    // The current trusted-tool realm also preserves the helpers' strict plain
    // object/capability checks when the host runs under an isolated test realm.
    const wrapper = new Function('require', 'module', 'exports', '__filename', '__dirname', state.payload[name]);
    wrapper(requireModule, module, module.exports, filename, dirname(filename));
    return module.exports;
  };
  return {load, loaded};
}
/** No automatic startup/CLI, signal handlers, ACTIVE environment switch or
 * remote identity discovery. Exact review ports and a local operator action are
 * both required. The supplied native dependency loader remains separately
 * approved/verified; prior smoke results do not approve this new package. */
export async function launchLegacyMaintenance(options: LaunchOptions) {
  const state = privateState.get(options.verifiedPackage); check(state, 'VERIFIED_HANDLE_REQUIRED');
  check(['linux-private', 'synthetic'].includes(options.mode) && typeof options.authorizeActivation === 'function'
    && typeof options.loadPublicDependency === 'function' && typeof options.readRuntimeEnvironment === 'function', 'APPROVAL_PORT_REQUIRED');
  if (options.mode === 'linux-private') check(process.platform === 'linux' && !options.synthetic && options.verifiedPackage.gitBound, 'PRODUCTION_BOUNDARY');
  else check(options.synthetic && typeof options.synthetic.readIdentityEnvironment === 'function' && typeof options.synthetic.loadRuntime === 'function'
    && options.front.host === '127.0.0.1', 'SYNTHETIC_BOUNDARY');
  check(plain(options.approvedInstance) && plain(options.environmentContract), 'INSTANCE_CONTRACT');
  const pkg = options.verifiedPackage, instance = Object.freeze({...options.approvedInstance}), contract = Object.freeze({...options.environmentContract});
  check(Object.keys(instance).sort().join(',') === 'deploymentSha,instanceId,serviceId'
    && instance.serviceId === pkg.serviceId && label(instance.instanceId) && hex(instance.deploymentSha, 40), 'APPROVED_INSTANCE');
  check(Object.keys(contract).sort().join(',') === 'deploymentShaKey,instanceIdKey,serviceIdKey'
    && Object.values(contract).every(key => /^[A-Z][A-Z0-9_]{1,63}$/.test(key)) && new Set(Object.values(contract)).size === 3, 'ENVIRONMENT_CONTRACT');
  // Production reads exactly these public platform identity fields. Missing or
  // different values stop; no hostname, PID or old deploy is guessed instead.
  if (options.mode === 'linux-private') check(contract.serviceIdKey === 'RENDER_SERVICE_ID' && contract.instanceIdKey === 'RENDER_INSTANCE_ID'
    && contract.deploymentShaKey === 'RENDER_GIT_COMMIT', 'ENVIRONMENT_CONTRACT');
  const processId = process.pid;
  const inside = (parent: string, child: string) => {const value = relative(parent, child); return value === '' || value !== '..' && !value.startsWith('..' + sep) && !isAbsolute(value);};
  for (const directory of [options.holdDirectory, options.operatorDirectory]) {
    check(isAbsolute(directory) && resolve(directory) === directory && !inside(state!.directory, directory) && !inside(directory, state!.directory), 'STATE_DIRECTORY_OVERLAP');
  }
  check(!inside(options.holdDirectory, options.operatorDirectory) && !inside(options.operatorDirectory, options.holdDirectory), 'STATE_DIRECTORY_OVERLAP');
  const assertCurrent = () => {
    const current = readPackage(state!.directory, pkg.artifactId); check(current.fingerprint === state!.fingerprint, 'PACKAGE_REPLACED');
    const environment = options.mode === 'synthetic' ? options.synthetic!.readIdentityEnvironment() : process.env;
    // Never enumerate the production environment or inspect unrelated secrets.
    if (options.mode === 'synthetic') check(plain(environment), 'IDENTITY_ENVIRONMENT');
    check(environment[contract.serviceIdKey] === instance.serviceId && environment[contract.instanceIdKey] === instance.instanceId
      && environment[contract.deploymentShaKey] === instance.deploymentSha && process.pid === processId, 'ACTUAL_INSTANCE_CHANGED');
  };
  assertCurrent();
  const modules = verifiedModules(state!, options.loadPublicDependency), owner = Object.freeze({}), binding = Object.freeze({serviceId: pkg.serviceId, instanceId: instance.instanceId, sourceSha: pkg.productSourceSha});
  const holdModule = modules.load(BASE + 'legacyHoldStore.js'), bootstrapModule = modules.load(BASE + 'legacyMaintenanceBootstrap.js'), operatorModule = modules.load(BASE + 'legacyOperatorControl.js');
  const hold = await holdModule.openLegacyHoldStore({directory: options.holdDirectory, binding, mode: options.mode});
  const identity: LegacyOperatorIdentity = Object.freeze({...binding, artifactSha256: pkg.artifactId, bootId: hold.bootId});
  let app: ReturnType<typeof createLegacyMaintenanceBootstrap> | undefined, control: any;
  const actualIdentity = async () => {assertCurrent(); hold.assertCurrent(); return identity;};
  const approvalContext: ActivationContext = Object.freeze({identity, approvedDeploymentSha: instance.deploymentSha, deployedBaselineSha: pkg.deployedBaselineSha, processId,
    runtime: Object.freeze({nodeVersion: process.version, nodeAbi: process.versions.modules, platform: process.platform, arch: process.arch})});
  const approve = async () => {
    await actualIdentity(); const approval = await options.authorizeActivation(approvalContext);
    check(plain(approval) && approval.approved === true && approval.purpose === (options.mode === 'synthetic' ? 'synthetic-only' : 'operator-approved-runtime')
      && plain(approval.identity) && Object.keys(identity).every(key => approval.identity[key as keyof LegacyOperatorIdentity] === identity[key as keyof LegacyOperatorIdentity])
      && Object.keys(approval.identity).length === 5 && approval.deploymentSha === instance.deploymentSha && approval.processId === processId
      && hex(approval.dependencyEvidenceSha256, 64) && Number.isSafeInteger(approval.expiresAtMs) && approval.expiresAtMs > Date.now()
      && approval.expiresAtMs <= Date.now() + 60_000, 'ACTIVATION_NOT_APPROVED');
    await actualIdentity();
    // Full input/instance verification can outlive a short approval. Check its
    // deadline again after that await, immediately before calling activate.
    check(approval.expiresAtMs > Date.now(), 'ACTIVATION_NOT_APPROVED');
  };
  try {
    const runtime = options.mode === 'synthetic' ? options.synthetic!.loadRuntime
      : modules.load(BASE + 'recoveryLoader.js').createLegacyRuntimeLoader({binding, readEnvironment: options.readRuntimeEnvironment});
    app = bootstrapModule.createLegacyMaintenanceBootstrap({binding, owner, hold, readIdentity: async () => {await actualIdentity(); return binding;},
      loadRuntime: async (input: any) => options.mode === 'synthetic' ? runtime({gate: input.gate, adaptServer: bootstrapModule.adaptUnlistenedLegacyServer}) : runtime(input)});
    const frontAddress = await app!.listen(options.front);
    // Keep gate ownership private; approve both initial activation and resume.
    const target = {...app!, activate: async (...args: Parameters<NonNullable<typeof app>['activate']>) => {await approve(); return app!.activate(...args);}};
    control = options.mode === 'synthetic'
      ? operatorModule.createLegacyOperatorController({identity, owner, target, readActualIdentity: actualIdentity, assertBoundary: assertCurrent})
      : await operatorModule.openLegacyOperatorControl({directory: options.operatorDirectory, identity, owner, target, readActualIdentity: actualIdentity});
    return Object.freeze({identity, frontAddress, deployedBaselineSha: pkg.deployedBaselineSha, approvedDeploymentSha: instance.deploymentSha, processId,
      descriptorPath: control.descriptorPath as string | undefined, syntheticControl: options.mode === 'synthetic' ? control : undefined,
      snapshot: () => ({...app!.snapshot(), artifactId: pkg.artifactId, mode: options.mode, dependencyVerification: 'EXTERNAL_APPROVAL_PORT_ONLY', productionApproval: false}),
      loadedModules: () => [...modules.loaded],
      async close() {
        await control.close(); await app!.close();
        const now = app!.snapshot(); check(now.inFlight === 0 && ['NOT_LOADED', 'CLOSED'].includes(now.runtimeCleanup), 'PENDING_RUNTIME_PRESERVED'); hold.close();
      },
    });
  } catch {
    await app?.close().catch(() => {});
    if (!app || app.snapshot().inFlight === 0 && ['NOT_LOADED', 'CLOSED'].includes(app.snapshot().runtimeCleanup)) hold.close();
    throw Error('LEGACY_LAUNCHER_STARTUP_FAILED_HELD');
  }
}
