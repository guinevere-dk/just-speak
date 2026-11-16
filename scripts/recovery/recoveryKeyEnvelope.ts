import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'crypto';
import {constants, promises as fs, Stats} from 'fs';
import {dirname, isAbsolute, resolve} from 'path';
import {verifyEncryptedSnapshot, WindowsRestoreBoundary} from './encryptedSnapshot';
import type {RecoveryCaptureMode} from './sqliteSnapshotCapture';

export type RecoveryKeyDescriptor = Readonly<{family: 'billing' | 'results' | 'reports' | 'legal'; generation: string}>;
export type RecoveryKeyMaterial = RecoveryKeyDescriptor & {key: Buffer};
export type RecoveryKeyEnvelopeBinding = Readonly<{generation: string; sourceSha: string; inventorySha256: string}>;
type EnvelopeLocation = {file: string; wrappingKey: Buffer; binding: RecoveryKeyEnvelopeBinding; mode: RecoveryCaptureMode};
type ReadMode = RecoveryCaptureMode | 'windows-private';
export type OpenRecoveryKeyEnvelopeInput = Omit<EnvelopeLocation, 'mode'> & {
  mode: ReadMode; expectedKeys: readonly RecoveryKeyDescriptor[]; trustedSha256: string;
  /** Trusted native ACL port, supplied by the reviewed wrapper, never JSON. */
  windowsBoundary?: WindowsRestoreBoundary;
};
const MAX_BYTES = 16 * 1024;
const fail = (code: string): never => {throw Error('RECOVERY_KEYS_' + code);};
const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
const id = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
function exact(value: object, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype
    || Object.keys(value).sort().join('|') !== [...keys].sort().join('|')
    || Object.values(Object.getOwnPropertyDescriptors(value)).some(d => !('value' in d))) fail('METADATA_INVALID');
}
function bindingCopy(value: RecoveryKeyEnvelopeBinding) {
  exact(value, ['generation', 'sourceSha', 'inventorySha256']);
  if (!id(value.generation) || !/^[a-f0-9]{40}$/.test(value.sourceSha) || !/^[a-f0-9]{64}$/.test(value.inventorySha256)) fail('BINDING_INVALID');
  return Object.freeze({...value});
}
function descriptorCopy(values: readonly RecoveryKeyDescriptor[]) {
  if (!Array.isArray(values) || !values.length || values.length > 32) fail('KEY_SET_INVALID');
  const result = values.map(value => {
    exact(value, ['family', 'generation']);
    if (!['billing', 'results', 'reports', 'legal'].includes(value.family) || !id(value.generation)) fail('KEY_SET_INVALID');
    return Object.freeze({family: value.family, generation: value.generation});
  }).sort((a, b) => (a.family + ':' + a.generation).localeCompare(b.family + ':' + b.generation));
  if (new Set(result.map(value => value.family + ':' + value.generation)).size !== result.length) fail('KEY_SET_INVALID');
  return Object.freeze(result);
}
function keyCopy(value: Buffer) {if (!Buffer.isBuffer(value) || value.length !== 32) fail('KEY_INVALID'); return Buffer.from(value);}
function modeCheck(mode: ReadMode, boundary?: WindowsRestoreBoundary) {
  if (!['linux-private', 'synthetic-only', 'windows-private'].includes(mode) || mode === 'linux-private' && (process.platform !== 'linux' || !process.getuid)) fail('MODE_INVALID');
  if (mode === 'windows-private' && (process.platform !== 'win32' || boundary?.kind !== 'windows-private-boundary-v1'
    || typeof boundary.assertPath !== 'function')) fail('WINDOWS_ACL_ADAPTER_REQUIRED');
}
async function safePath(file: string, directory: boolean, mode: ReadMode, boundary?: WindowsRestoreBoundary) {
  modeCheck(mode, boundary);
  if (!isAbsolute(file) || resolve(file) !== file) fail('PATH_INVALID');
  let leaf!: Stats;
  for (let at = file; ; at = dirname(at)) {
    const stat = await fs.lstat(at);
    if (stat.isSymbolicLink() || (at === file ? (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) : !stat.isDirectory())) fail('PATH_BOUNDARY');
    if (at === file) {
      leaf = stat;
      if (mode === 'linux-private' && (stat.uid !== process.getuid!() || (stat.mode & 0o777) !== (directory ? 0o700 : 0o600))) fail('PRIVATE_BOUNDARY');
    }
    if (dirname(at) === at) break;
  }
  if (await fs.realpath(file) !== file) fail('PATH_BOUNDARY');
  if (mode === 'windows-private') {
    if (!directory) await boundary!.assertPath(dirname(file), true);
    await boundary!.assertPath(file, directory);
  }
  return leaf;
}
const identity = (a: Stats, b: Stats) => a.dev === b.dev && a.ino === b.ino;
const same = (a: Stats, b: Stats) => identity(a, b) && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;
function aad(binding: RecoveryKeyEnvelopeBinding, keys: readonly RecoveryKeyDescriptor[]) {
  return Buffer.from(JSON.stringify({purpose: 'just-speak-recovery-key-envelope-v1', binding, keys}));
}
function safeFailure(error: unknown): never {
  if (error instanceof Error && /^RECOVERY_KEYS_[A-Z_]+$/.test(error.message)) throw error;
  throw Error('RECOVERY_KEYS_IO_OR_AUTHENTICATION_FAILED');
}
async function readCiphertext(file: string, mode: ReadMode, boundary?: WindowsRestoreBoundary) {
  const before = await safePath(file, false, mode, boundary);
  if (before.size < 28 || before.size > MAX_BYTES) fail('ENVELOPE_SIZE');
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    if (!same(before, await handle.stat())) fail('FILE_CHANGED');
    const bytes = Buffer.alloc(before.size + 1), read = await handle.read(bytes, 0, bytes.length, 0);
    if (read.bytesRead !== before.size || !same(before, await handle.stat()) || !same(before, await safePath(file, false, mode, boundary))) fail('FILE_CHANGED');
    return bytes.subarray(0, before.size);
  } finally {await handle.close();}
}

/** Uses the existing snapshot AES-256-GCM construction (12-byte random IV,
 * ciphertext, 16-byte authentication tag) with distinct bound purpose/AAD.
 * Keys are binary memory only: no plaintext staging, argv/env or logging.
 * The caller retains the returned digest independently and separately escrows
 * the wrapping key. This module never stores that wrapping key. */
export async function sealRecoveryKeyEnvelope(input: EnvelopeLocation & {keys: readonly RecoveryKeyMaterial[]}) {
  let wrappingKey: Buffer | undefined, plaintext: Buffer | undefined;
  const materials: RecoveryKeyMaterial[] = [];
  try {
    modeCheck(input.mode); const binding = bindingCopy(input.binding), {file, mode} = input;
    wrappingKey = keyCopy(input.wrappingKey);
    if (!Array.isArray(input.keys) || !input.keys.length || input.keys.length > 32) fail('KEY_SET_INVALID');
    for (const value of input.keys) {
      exact(value, ['family', 'generation', 'key']);
      materials.push({family: value.family, generation: value.generation, key: keyCopy(value.key)});
    }
    const keys = descriptorCopy(materials.map(({family, generation}) => ({family, generation})));
    materials.sort((a, b) => (a.family + ':' + a.generation).localeCompare(b.family + ':' + b.generation));
    const header = Buffer.from(JSON.stringify({version: 1, binding, keys})), length = Buffer.alloc(4);
    length.writeUInt32BE(header.length); plaintext = Buffer.concat([length, header, ...materials.map(value => value.key)]);
    if (plaintext.length + 28 > MAX_BYTES) fail('ENVELOPE_SIZE');
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', wrappingKey, iv);
    cipher.setAAD(aad(binding, keys));
    const ciphertext = Buffer.concat([iv, cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
    const directory = await safePath(dirname(file), true, mode);
    const output = await fs.open(file, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0), 0o600);
    let created!: Stats;
    try {created = await output.stat(); await output.writeFile(ciphertext); await output.sync();}
    finally {await output.close();}
    if (!identity(directory, await safePath(dirname(file), true, mode)) || !identity(created, await safePath(file, false, mode))) fail('FILE_CHANGED');
    if (process.platform !== 'win32') {const opened = await fs.open(dirname(file), constants.O_RDONLY | (constants.O_DIRECTORY ?? 0)); try {await opened.sync();} finally {await opened.close();}}
    const trustedSha256 = hash(ciphertext);
    // Authenticate the persisted result before returning a completion receipt.
    await verifyRecoveryKeyEnvelope({file, mode, wrappingKey, binding, expectedKeys: keys, trustedSha256});
    return Object.freeze({status: 'KEY_ENVELOPE_SEALED' as const, sha256: trustedSha256, bytes: ciphertext.length, keyCount: keys.length,
      generation: binding.generation, sourceSha: binding.sourceSha, inventorySha256: binding.inventorySha256,
      plaintextFilesCreated: 0 as const, wrappingKeyStored: false as const, productionApproval: false as const});
  } catch (error) {return safeFailure(error);}
  finally {plaintext?.fill(0); wrappingKey?.fill(0); for (const value of materials) value.key.fill(0);}
}

/** The reviewed callback may consume decrypted buffers in memory. All buffers
 * provided to it are zeroed on success and failure. The caller must not retain
 * independent copies or serialize/log them. No file restoration occurs here. */
export async function withOpenedRecoveryKeys<T>(input: OpenRecoveryKeyEnvelopeInput, use: (keys: readonly RecoveryKeyMaterial[]) => Promise<T>): Promise<T> {
  let wrappingKey: Buffer | undefined, plaintext: Buffer | undefined;
  const materials: RecoveryKeyMaterial[] = [];
  try {
    modeCheck(input.mode, input.windowsBoundary); const binding = bindingCopy(input.binding), keys = descriptorCopy(input.expectedKeys);
    const {file, mode, trustedSha256} = input;
    if (!/^[a-f0-9]{64}$/.test(trustedSha256) || typeof use !== 'function') fail('TRUSTED_RECEIPT_REQUIRED');
    wrappingKey = keyCopy(input.wrappingKey);
    const ciphertext = await readCiphertext(file, mode, input.windowsBoundary);
    if (hash(ciphertext) !== trustedSha256) fail('CIPHERTEXT_MISMATCH');
    const decipher = createDecipheriv('aes-256-gcm', wrappingKey, ciphertext.subarray(0, 12));
    decipher.setAAD(aad(binding, keys)); decipher.setAuthTag(ciphertext.subarray(-16));
    const partial = decipher.update(ciphertext.subarray(12, -16));
    try {plaintext = Buffer.concat([partial, decipher.final()]);} finally {partial.fill(0);}
    if (plaintext.length < 4) fail('ENVELOPE_CONTENT');
    const headerBytes = plaintext.readUInt32BE(0), expectedHeader = Buffer.from(JSON.stringify({version: 1, binding, keys}));
    if (headerBytes !== expectedHeader.length || plaintext.length !== 4 + headerBytes + keys.length * 32
      || !plaintext.subarray(4, 4 + headerBytes).equals(expectedHeader)) fail('ENVELOPE_CONTENT');
    keys.forEach((key, index) => materials.push(Object.freeze({...key, key: Buffer.from(plaintext!.subarray(4 + headerBytes + index * 32, 4 + headerBytes + (index + 1) * 32))})));
    const result = await use(Object.freeze(materials));
    if (hash(await readCiphertext(file, mode, input.windowsBoundary)) !== trustedSha256) fail('FILE_CHANGED');
    return result;
  } catch (error) {return safeFailure(error);}
  finally {plaintext?.fill(0); wrappingKey?.fill(0); for (const value of materials) value.key.fill(0);}
}

export async function verifyRecoveryKeyEnvelope(input: OpenRecoveryKeyEnvelopeInput) {
  const binding = bindingCopy(input.binding);
  return withOpenedRecoveryKeys(input, async keys => Object.freeze({status: 'KEY_ENVELOPE_AUTHENTICATED' as const,
    keyCount: keys.length, generation: binding.generation, sourceSha: binding.sourceSha,
    inventorySha256: binding.inventorySha256, plaintextFilesCreated: 0 as const, productionApproval: false as const}));
}

/** Receiver-side read-only port. It verifies transferred ciphertext against
 * independently retained receipts; it performs no transport, ACL mutation,
 * key escrow, live restore, latest-head proof or production authorization. */
export async function verifyTransferredRecoveryPackage(input: {
  snapshotDirectory: string; snapshotKey: Buffer; trustedSnapshotReceiptSha256: string;
  keyEnvelope: OpenRecoveryKeyEnvelopeInput;
}) {
  let snapshotKey: Buffer | undefined, envelopeKey: Buffer | undefined;
  try {
    modeCheck(input.keyEnvelope.mode, input.keyEnvelope.windowsBoundary); const binding = bindingCopy(input.keyEnvelope.binding);
    snapshotKey = keyCopy(input.snapshotKey);
    envelopeKey = keyCopy(input.keyEnvelope.wrappingKey);
    const envelope = {...input.keyEnvelope, binding, wrappingKey: envelopeKey, expectedKeys: descriptorCopy(input.keyEnvelope.expectedKeys)};
    const {snapshotDirectory, trustedSnapshotReceiptSha256} = input;
    await safePath(snapshotDirectory, true, envelope.mode, envelope.windowsBoundary);
    const directory = await fs.opendir(snapshotDirectory);
    try {let count = 0; for (let item; (item = await directory.read()); ) {if (++count > 66) fail('SNAPSHOT_SET_INVALID'); await safePath(resolve(snapshotDirectory, item.name), false, envelope.mode, envelope.windowsBoundary);}}
    finally {await directory.close();}
    const snapshot = await verifyEncryptedSnapshot({directory: snapshotDirectory, key: snapshotKey, trustedReceiptSha256: trustedSnapshotReceiptSha256});
    if (snapshot.generation !== binding.generation || snapshot.sourceSha !== binding.sourceSha) fail('TRANSFER_BINDING_MISMATCH');
    const keys = await verifyRecoveryKeyEnvelope(envelope);
    // Keep the snapshot side of the pair current after envelope authentication.
    await verifyEncryptedSnapshot({directory: snapshotDirectory, key: snapshotKey, trustedReceiptSha256: trustedSnapshotReceiptSha256});
    return Object.freeze({status: 'TRANSFER_BYTES_VERIFIED_NOT_RESTORE' as const, generation: binding.generation, sourceSha: binding.sourceSha,
      inventorySha256: binding.inventorySha256, snapshotFiles: snapshot.fileCount, keyCount: keys.keyCount,
      productionApproval: false as const, restoreExecuted: false as const, independentFreshnessVerified: false as const});
  } catch (error) {return safeFailure(error);} finally {snapshotKey?.fill(0); envelopeKey?.fill(0);}
}
