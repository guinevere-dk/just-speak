import * as fs from 'fs';
import {dirname, isAbsolute, join, resolve} from 'path';
import {createHash, randomUUID} from 'crypto';
import {createServer, createConnection, type Socket} from 'net';
import type {createLegacyMaintenanceBootstrap} from './legacyMaintenanceBootstrap';
import type {LegacyDrainReceipt} from './legacyMaintenanceGate';

/** Local control candidate only. The caller must verify its deployed package
 * and actual instance identity. Same OS uid is the authority, not a human name,
 * an environment ACTIVE flag, or a remote operator authentication assertion. */
export type LegacyOperatorIdentity = Readonly<{
  serviceId: string; instanceId: string; sourceSha: string; artifactSha256: string; bootId: string;
}>;
type Target = Pick<ReturnType<typeof createLegacyMaintenanceBootstrap>, 'snapshot' | 'activate' | 'drain' | 'isReceiptCurrent' | 'close'>;
type Options = {
  identity: LegacyOperatorIdentity; owner: object; target: Target;
  readActualIdentity: () => Promise<LegacyOperatorIdentity>;
  commandTimeoutMs?: number;
};
export type LegacyOperatorRequest = {
  version: 1; command: 'status' | 'activate' | 'drain' | 'resume'; identity: LegacyOperatorIdentity;
  sequence?: number; timeoutMs?: number; receiptId?: string;
};
const error = (code: string) => new Error('LEGACY_OPERATOR_' + code);
const fail = (code: string): never => {throw error(code);};
const check = (value: unknown, code: string): void => {if (!value) fail(code);};
const fields = (value: object) => Object.keys(value).sort().join(',');
const identityFields = 'artifactSha256,bootId,instanceId,serviceId,sourceSha';
const label = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,96}$/.test(value);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value))
  && Object.values(Object.getOwnPropertyDescriptors(value)).every(descriptor => 'value' in descriptor);
function validIdentity(value: unknown): value is LegacyOperatorIdentity {
  return record(value) && fields(value) === identityFields && label(value.serviceId) && label(value.instanceId) && label(value.bootId)
    && typeof value.sourceSha === 'string' && /^[a-f0-9]{40}$/.test(value.sourceSha)
    && typeof value.artifactSha256 === 'string' && /^[a-f0-9]{64}$/.test(value.artifactSha256);
}
function sameIdentity(value: unknown, expected: LegacyOperatorIdentity): boolean {
  return validIdentity(value) && Object.keys(expected).every(key => value[key as keyof LegacyOperatorIdentity] === expected[key as keyof LegacyOperatorIdentity]);
}
function bounded<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([promise, new Promise<never>((_, reject) => {timer = setTimeout(() => reject(error('TIMEOUT')), milliseconds);})])
    .finally(() => clearTimeout(timer));
}

/** Testable protocol core. Production callers must use openLegacyOperatorControl
 * so assertBoundary is backed by real Linux uid/mode/inode checks. */
export function createLegacyOperatorController(options: Options & {assertBoundary: () => void}) {
  check(validIdentity(options.identity) && options.owner && typeof options.owner === 'object'
    && typeof options.readActualIdentity === 'function' && typeof options.assertBoundary === 'function', 'OPTIONS_INVALID');
  const identity = Object.freeze({...options.identity}), target = options.target, timeoutMs = options.commandTimeoutMs ?? 10_000;
  check(Number.isSafeInteger(timeoutMs) && timeoutMs >= 1 && timeoutMs <= 60_000, 'TIMEOUT_INVALID');
  const initial = target.snapshot();
  check(initial.state === 'HOLD' && initial.inFlight === 0 && initial.bootId === identity.bootId
    && initial.serviceId === identity.serviceId && initial.instanceId === identity.instanceId && initial.sourceSha === identity.sourceSha, 'TARGET_BINDING');
  const approval = Object.freeze({serviceId: identity.serviceId, instanceId: identity.instanceId, sourceSha: identity.sourceSha, bootId: identity.bootId, owner: options.owner});
  let nextSequence = 1, busy = false, closed = false, cleanupDeferred = false, cleanupFailed = false;
  let receipt: LegacyDrainReceipt | undefined, receiptId: string | undefined;
  const projection = () => {
    const state = target.snapshot();
    return {identity, state: state.state, inFlight: state.inFlight, nextSequence, busy, closed, cleanupDeferred, cleanupFailed,
      scope: 'SAME_OS_UID_LOCAL_PROCESS_ONLY' as const, productionApproval: false as const};
  };
  const close = async () => {
    closed = true; receipt = undefined; receiptId = undefined;
    // close() invalidates admission synchronously, while the existing bootstrap
    // refuses to close stores under real pending work. No forced quiescence.
    cleanupDeferred = target.snapshot().inFlight > 0;
    try {await target.close(); cleanupDeferred = false; cleanupFailed = false;}
    catch {cleanupDeferred = target.snapshot().inFlight > 0; cleanupFailed = !cleanupDeferred;}
    return projection();
  };
  const actual = async () => {
    options.assertBoundary();
    check(sameIdentity(await options.readActualIdentity(), identity), 'ACTUAL_IDENTITY_CHANGED');
    options.assertBoundary();
    const now = target.snapshot();
    check(now.bootId === identity.bootId && now.serviceId === identity.serviceId && now.instanceId === identity.instanceId
      && now.sourceSha === identity.sourceSha, 'TARGET_CHANGED');
  };
  const rejected = (code: string) => ({ok: false as const, code, ...projection()});
  return Object.freeze({snapshot: projection, close,
    async dispatch(raw: unknown) {
      // Invalid/replayed local input cannot invoke a runtime operation or close
      // an otherwise healthy service. Integrity/identity failures do fail closed.
      if (!record(raw) || raw.version !== 1 || !['status', 'activate', 'drain', 'resume'].includes(String(raw.command))) return rejected('INVALID_REQUEST');
      const request = raw as unknown as LegacyOperatorRequest, command = request.command;
      const allowed = command === 'status' ? 'command,identity,version' : command === 'drain' ? 'command,identity,sequence,timeoutMs,version'
        : command === 'resume' ? 'command,identity,receiptId,sequence,version' : 'command,identity,sequence,version';
      if (fields(raw) !== allowed || !sameIdentity(request.identity, identity)) return rejected('BINDING_OR_FIELDS_INVALID');
      if (closed) return rejected('CLOSED');
      if (command !== 'status') {
        if (!Number.isSafeInteger(request.sequence) || request.sequence !== nextSequence) return rejected('REPLAY_OR_SEQUENCE');
        if (busy) return rejected('BUSY');
        if (command === 'drain' && (!Number.isSafeInteger(request.timeoutMs) || request.timeoutMs! < 1 || request.timeoutMs! > Math.min(timeoutMs, 60_000))) return rejected('DRAIN_TIMEOUT_INVALID');
        if (command === 'resume' && (request.receiptId !== receiptId || !receipt || !target.isReceiptCurrent(receipt))) return rejected('RECEIPT_INVALID');
        const state = target.snapshot().state;
        if (command === 'activate' && state !== 'HOLD' || command === 'drain' && state !== 'ACTIVE' || command === 'resume' && state !== 'DRAINED') return rejected('STATE_INVALID');
        busy = true; ++nextSequence;
      }
      const operation = (async () => {
        await actual(); check(!closed, 'CLOSED');
        if (command === 'activate') await target.activate(approval);
        else if (command === 'drain') {
          const drained = await target.drain(approval, {timeoutMs: request.timeoutMs!});
          check(!closed && target.isReceiptCurrent(drained), 'DRAIN_RECEIPT_INVALID');
          receipt = drained; receiptId = randomUUID();
        } else if (command === 'resume') {
          const current = receipt; receipt = undefined; receiptId = undefined;
          await target.activate(approval, current);
        }
        await actual(); check(!closed, 'CLOSED');
        return {ok: true as const, ...projection(), ...(command === 'drain' ? {receiptId} : {})};
      })();
      // A timeout does not release the mutation lane or erase pending work.
      // Keep it locked until the actual underlying operation finally settles.
      if (command !== 'status') void operation.then(() => {busy = false;}, () => {busy = false;});
      try {const result = await bounded(operation, timeoutMs); return {...result, ...projection()};}
      catch (cause) {
        void close();
        return rejected(cause instanceof Error && cause.message === 'LEGACY_OPERATOR_TIMEOUT' ? 'TIMEOUT_HELD' : 'CONTROL_FAILED_HELD');
      }
    },
  });
}

const DESCRIPTOR = 'operator.json', SOCKET = 'control.sock', MAX_FRAME = 2048;
export function decodeLegacyOperatorFrame(bytes: Buffer): unknown {
  check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_FRAME, 'FRAME_INVALID');
  const text = bytes.toString('utf8'); check(Buffer.from(text, 'utf8').equals(bytes), 'FRAME_INVALID');
  let value: unknown; try {value = JSON.parse(text);} catch {return fail('FRAME_INVALID');}
  // One canonical frame excludes duplicate JSON keys and appended commands.
  check(text === JSON.stringify(value) + '\n', 'FRAME_INVALID'); return value;
}
const inode = (stat: fs.Stats) => `${stat.dev}:${stat.ino}`;
function linuxDirectory(directory: string): {uid: number; identity: string} {
  check(process.platform === 'linux' && typeof process.getuid === 'function', 'LINUX_REQUIRED');
  check(isAbsolute(directory) && resolve(directory) === directory && dirname(directory) !== directory, 'DIRECTORY_INVALID');
  const uid = process.getuid!(), identities: string[] = [];
  for (let at = directory; ; at = dirname(at)) {
    const stat = fs.lstatSync(at);
    check(stat.isDirectory() && !stat.isSymbolicLink(), 'DIRECTORY_LINK');
    if (at === directory) check(stat.uid === uid && (stat.mode & 0o777) === 0o700, 'PRIVATE_DIRECTORY');
    else check([0, uid].includes(stat.uid) && ((stat.mode & 0o022) === 0 || stat.uid === 0 && (stat.mode & 0o1000) !== 0), 'ANCESTOR_WRITABLE');
    identities.push(inode(stat)); if (dirname(at) === at) break;
  }
  check(fs.realpathSync(directory) === directory, 'DIRECTORY_REALPATH');
  return {uid, identity: identities.join('/')};
}
/** Creates one new private Unix socket. Existing paths are never removed,
 * chmodded or reused. The descriptor remains as evidence after normal close;
 * Node removes only its own live socket on server.close(). */
export async function openLegacyOperatorControl(options: Options & {directory: string}) {
  const directory = options.directory, before = linuxDirectory(directory), socketPath = join(directory, SOCKET), descriptorPath = join(directory, DESCRIPTOR);
  check(Buffer.byteLength(socketPath) <= 100 && fs.readdirSync(directory).length === 0, 'DIRECTORY_NOT_EMPTY_OR_SOCKET_LONG');
  check(validIdentity(options.identity), 'IDENTITY_INVALID');
  const content = JSON.stringify({version: 1, socket: SOCKET, identity: options.identity, uid: before.uid, pid: process.pid}) + '\n';
  const descriptorFd = fs.openSync(descriptorPath, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | fs.constants.O_NOFOLLOW, 0o600);
  try {fs.writeFileSync(descriptorFd, content); fs.fsyncSync(descriptorFd);} finally {fs.closeSync(descriptorFd);}
  const descriptorInode = inode(fs.lstatSync(descriptorPath)), digest = createHash('sha256').update(content).digest('hex');
  const directoryFd = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
  try {fs.fsyncSync(directoryFd);} finally {fs.closeSync(directoryFd);}
  let socketInode: string | undefined, ready = false, stopping = false;
  let controller: ReturnType<typeof createLegacyOperatorController> | undefined;
  const clients = new Set<Socket>();
  const assertBoundary = () => {
    check(linuxDirectory(directory).identity === before.identity, 'DIRECTORY_CHANGED');
    const descriptor = fs.lstatSync(descriptorPath);
    check(descriptor.isFile() && !descriptor.isSymbolicLink() && descriptor.nlink === 1 && descriptor.uid === before.uid
      && (descriptor.mode & 0o777) === 0o600 && inode(descriptor) === descriptorInode && descriptor.size <= 1024, 'DESCRIPTOR_CHANGED');
    check(createHash('sha256').update(fs.readFileSync(descriptorPath)).digest('hex') === digest, 'DESCRIPTOR_CONTENT_CHANGED');
    if (socketInode) {
      const socket = fs.lstatSync(socketPath);
      check(socket.isSocket() && socket.nlink === 1 && socket.uid === before.uid && (socket.mode & 0o777) === 0o600
        && inode(socket) === socketInode, 'SOCKET_CHANGED');
    }
  };
  const server = createServer({allowHalfOpen: true}, socket => {
    if (!ready || stopping || clients.size >= 4) {socket.destroy(); return;}
    clients.add(socket); let bytes = Buffer.alloc(0), ended = false, invalid = false;
    socket.setTimeout(1000, () => socket.destroy());
    socket.on('error', () => {}); socket.on('close', () => clients.delete(socket));
    socket.on('data', chunk => {const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      if (ended || bytes.length + data.length > MAX_FRAME) {invalid = true; socket.destroy(); return;} bytes = Buffer.concat([bytes, data]);});
    socket.on('end', () => {
      if (invalid) return;
      ended = true; socket.setTimeout(0);
      void (async () => {
        try {
          const value = decodeLegacyOperatorFrame(bytes);
          const result = await controller!.dispatch(value); socket.end(JSON.stringify(result) + '\n');
        } catch {socket.end('{"ok":false,"code":"INVALID_FRAME"}\n');}
      })();
    });
  });
  server.on('error', () => {ready = false; void controller?.close();});
  try {
    assertBoundary();
    await new Promise<void>((resolveListen, reject) => {
      const failed = () => reject(error('LISTEN_FAILED')); server.once('error', failed);
      server.listen({path: socketPath, readableAll: false, writableAll: false}, () => {server.off('error', failed); resolveListen();});
    });
    // The owner-only parent prevents cross-uid access during socket creation.
    fs.chmodSync(socketPath, 0o600); socketInode = inode(fs.lstatSync(socketPath)); assertBoundary();
    controller = createLegacyOperatorController({...options, assertBoundary}); ready = true;
  } catch {
    ready = false; await options.target.close().catch(() => {});
    if (server.listening) await new Promise<void>(resolveClose => server.close(() => resolveClose()));
    throw error('STARTUP_FAILED_HELD');
  }
  return Object.freeze({descriptorPath, identity: Object.freeze({...options.identity}), snapshot: controller.snapshot,
    async close() {
      stopping = true; ready = false;
      const state = await controller!.close(); for (const client of clients) client.destroy();
      if (server.listening) await new Promise<void>(resolveClose => server.close(() => resolveClose()));
      return state;
    },
  });
}

/** Explicit local client; no discovered server, environment defaults or HTTP.
 * The owner supplies the exact identity printed by its reviewed launcher. */
export async function sendLegacyOperatorCommand(directory: string, request: LegacyOperatorRequest): Promise<Record<string, unknown>> {
  const state = linuxDirectory(directory), socketPath = join(directory, SOCKET), socket = fs.lstatSync(socketPath);
  check(socket.isSocket() && socket.uid === state.uid && (socket.mode & 0o777) === 0o600 && socket.nlink === 1, 'CLIENT_SOCKET');
  const text = JSON.stringify(request) + '\n'; check(Buffer.byteLength(text) <= MAX_FRAME, 'FRAME_TOO_LARGE');
  return new Promise((resolveReply, reject) => {
    const connection = createConnection(socketPath); let output = '';
    connection.setTimeout(65_000, () => connection.destroy(error('CLIENT_TIMEOUT')));
    connection.on('connect', () => connection.end(text)); connection.on('error', () => reject(error('CLIENT_CONNECTION')));
    connection.on('data', chunk => {output += chunk.toString('utf8'); if (Buffer.byteLength(output) > 4096) connection.destroy(error('CLIENT_RESPONSE_SIZE'));});
    connection.on('end', () => {try {const result: unknown = JSON.parse(output); check(record(result), 'CLIENT_RESPONSE'); resolveReply(result as Record<string, unknown>);} catch {reject(error('CLIENT_RESPONSE'));}});
  });
}
