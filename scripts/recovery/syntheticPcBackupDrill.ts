import Database from 'better-sqlite3';
import {createHash, randomBytes, randomUUID} from 'crypto';
import {constants, promises as fs} from 'fs';
import {tmpdir} from 'os';
import {dirname, isAbsolute, join, relative, sep} from 'path';
import {accountRecoveryInventory} from '../../src/server/accounts/accountRecoveryInventory';
import {captureSqliteSnapshots, sqliteCaptureInventorySha256} from './sqliteSnapshotCapture';
import {encryptSnapshot, verifyEncryptedSnapshot} from './encryptedSnapshot';
import {RecoveryKeyDescriptor, RecoveryKeyMaterial, sealRecoveryKeyEnvelope, verifyTransferredRecoveryPackage, withOpenedRecoveryKeys} from './recoveryKeyEnvelope';

export type SyntheticPcBackupFault = 'none' | 'escrow-readback-failure' | 'unknown-source-file' | 'protected-source-directory'
  | 'hold-lost' | 'partial-transfer' | 'ciphertext-tamper' | 'key-envelope-tamper';
type ServiceReceipt = {role: 'account' | 'gateway'; captureSha256: string; snapshotReceiptSha256: string;
  keyEnvelopeSha256: string | null; keyCount: number; copiedFiles: number; copiedBytes: number; rowsVerified: number; keyReproductionVerified: boolean};
const faults: SyntheticPcBackupFault[] = ['none', 'escrow-readback-failure', 'unknown-source-file', 'protected-source-directory',
  'hold-lost', 'partial-transfer', 'ciphertext-tamper', 'key-envelope-tamper'];
const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
const fail = (code: string): never => {throw Error('SYNTHETIC_PC_DRILL_' + code);};

/** SYNTHETIC_ONLY, deliberately not a production backup entrypoint.
 * No caller source path, DB, key, vault, transfer adapter or arbitrary callback
 * is accepted. This function exclusively owns one freshly-created temp root,
 * fixed fake service data and in-memory fake escrow. It does not implement real
 * password-manager custody, external transfer or all-process operator fencing.
 *
 * Production blocker retained: captureSqliteSnapshots requires an exact source
 * set. A real root containing secrets/ or unclassified entries is rejected.
 * The unknown-source-file/protected-source-directory drills prove that refusal;
 * this wrapper adds no ignore rule, filter, override or secret-directory read.
 * See docs/ACCOUNT_RECOVERY_PC_EXECUTION_PLAN.md §§3–4 and
 * docs/ACCOUNT_RECOVERY_PC_BACKUP_PLAN.md §§8–9 for unresolved real scope.
 * Partial output is retained. Nothing automatically resumes or removes files.
 */
export async function runSyntheticPcBackupDrill(input: {mode: 'SYNTHETIC_ONLY'; fault?: SyntheticPcBackupFault}) {
  if (!input || input.mode !== 'SYNTHETIC_ONLY' || Object.keys(input).some(key => !['mode', 'fault'].includes(key))
    || !faults.includes(input.fault ?? 'none')) fail('MODE_OR_INPUT_INVALID');
  const fault = input.fault ?? 'none';
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'just-speak-synthetic-pc-drill-')));
  await fs.chmod(root, 0o700);
  const rootIdentity = await fs.lstat(root), generation = 'synthetic-' + randomUUID();
  const keysToClear: Buffer[] = [], receipts: ServiceReceipt[] = [];
  let phase = 'fake-key-custody', failureCode: string | null = null, passed = false;
  const bound = (path: string) => {
    const rel = relative(root, path);
    if (!isAbsolute(path) || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) fail('FIXTURE_BOUNDARY');
    return path;
  };
  const checkRoot = async () => {
    const stat = await fs.lstat(root);
    if (!stat.isDirectory() || stat.isSymbolicLink() || stat.dev !== rootIdentity.dev || stat.ino !== rootIdentity.ino || await fs.realpath(root) !== root) fail('FIXTURE_BOUNDARY');
  };
  const directory = async (path: string) => {bound(path); await checkRoot(); await fs.mkdir(path, {mode: 0o700});};
  const read = async (path: string, maximum = 2 * 1024 * 1024) => {
    bound(path); await checkRoot(); const before = await fs.lstat(path);
    if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1 || before.size > maximum) fail('FIXTURE_FILE_BOUNDARY');
    const opened = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {const current = await opened.stat(); if (current.ino !== before.ino || current.dev !== before.dev || current.size !== before.size) fail('FIXTURE_FILE_CHANGED'); return await opened.readFile();}
    finally {await opened.close();}
  };
  const write = async (path: string, bytes: Buffer | string) => {
    bound(path); await checkRoot();
    const opened = await fs.open(path, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0), 0o600);
    try {await opened.writeFile(bytes); await opened.sync();} finally {await opened.close();}
  };
  const tamper = async (path: string) => {
    const bytes = await read(path); if (bytes.length < 16) fail('FAULT_TARGET_INVALID');
    const opened = await fs.open(bound(path), constants.O_RDWR | (constants.O_NOFOLLOW ?? 0));
    try {await opened.write(Buffer.from([bytes[15] ^ 1]), 0, 1, 15); await opened.sync();} finally {await opened.close();}
  };
  const ownKey = (key: Buffer) => {keysToClear.push(key); return key;};
  try {
    const wrappingKey = ownKey(randomBytes(32));
    // Fake escrow and readback live in this process. Their equality demonstrates
    // the port order only; it is explicitly not independent custody evidence.
    const fakeEscrow = ownKey(Buffer.from(wrappingKey)), recoveredWrappingKey = ownKey(Buffer.from(fakeEscrow));
    if (fault === 'escrow-readback-failure') recoveredWrappingKey.fill(0);
    if (!recoveredWrappingKey.equals(wrappingKey)) fail('FAKE_ESCROW_READBACK_FAILED');
    const accountKey = ownKey(randomBytes(32));
    for (const name of ['sources', 'snapshots', 'encrypted', 'pc']) await directory(join(root, name));
    const fixtures = [
      {role: 'account' as const, sourceSha: 'a'.repeat(40), inventory: accountRecoveryInventory({phase: 'billing-only', creditPacks: false, subscriptionSales: false, reports: false, operations: false, managedBudget: false}),
        keyMaterials: [{family: 'billing', generation: 'synthetic-k1', key: accountKey}] as RecoveryKeyMaterial[]},
      {role: 'gateway' as const, sourceSha: 'b'.repeat(40), inventory: accountRecoveryInventory({phase: 'bootstrap', creditPacks: false, subscriptionSales: false, reports: false, operations: false, managedBudget: false}),
        keyMaterials: [] as RecoveryKeyMaterial[]},
    ];
    for (const fixture of fixtures) {
      const {role, sourceSha, inventory} = fixture;
      phase = role + '-prepare';
      const source = join(root, 'sources', role), capture = join(root, 'snapshots', role);
      const encrypted = join(root, 'encrypted', role), receiver = join(root, 'pc', role);
      await directory(source); await directory(encrypted); await directory(receiver);
      for (const item of inventory) {
        const file = bound(join(source, item.file)); await write(file, Buffer.alloc(0));
        const db = new Database(file, {fileMustExist: true});
        try {db.exec('CREATE TABLE fixture_records(id INTEGER PRIMARY KEY, marker TEXT NOT NULL)');
          db.prepare('INSERT INTO fixture_records VALUES(1,?)').run('SYNTHETIC_ONLY_' + role + '_' + item.scope);
        } finally {db.close();}
      }
      // Only named inventory DBs are read; unknown/protected entries below are
      // deliberately absent from approval and never inspected or filtered out.
      const approvedFiles = [];
      for (const item of inventory) {const bytes = await read(join(source, item.file)); approvedFiles.push({file: item.file, bytes: bytes.length, sha256: hash(bytes)});}
      if (role === 'account' && fault === 'unknown-source-file') await write(join(source, 'unclassified.bin'), 'SYNTHETIC_UNKNOWN');
      if (role === 'account' && fault === 'protected-source-directory') await directory(join(source, 'secrets'));
      const inventorySha256 = sqliteCaptureInventorySha256(inventory), binding = {generation, sourceSha, inventorySha256};
      const hold = {scope: 'ALL_WRITERS' as const, receiptSha256: hash('SYNTHETIC_HOLD:' + role + ':' + generation),
        sourceSha, generation, inventorySha256, pendingWriters: 0 as const};
      phase = role + '-capture';
      const captured = await captureSqliteSnapshots({sourceDirectory: source, outputDirectory: capture, generation, sourceSha, inventory,
        approvedFiles, mode: 'synthetic-only', shmPolicy: 'strict-byte-identical',
        limits: {maxFileBytes: 1024 * 1024, maxTotalBytes: 4 * 1024 * 1024, timeoutMs: 10000}},
      {hold, assertHeld: async receipt => {
        await checkRoot(); if (receipt.receiptSha256 !== hold.receiptSha256 || fault === 'hold-lost' && role === 'gateway') fail('SYNTHETIC_HOLD_LOST');
      }});
      let rowsVerified = 0;
      for (const item of inventory) {
        const copy = new Database(bound(join(capture, item.file)), {readonly: true, fileMustExist: true});
        try {const rows = copy.prepare('SELECT id,marker FROM fixture_records').all();
          if (JSON.stringify(rows) !== JSON.stringify([{id: 1, marker: 'SYNTHETIC_ONLY_' + role + '_' + item.scope}])) fail('SYNTHETIC_ROWS_CHANGED'); rowsVerified++;
        } finally {copy.close();}
      }
      phase = role + '-encrypt';
      const ciphertextDirectory = join(encrypted, 'snapshot'), receivedSnapshot = join(receiver, 'snapshot');
      const snapshot = await encryptSnapshot({sourceDirectory: capture, outputDirectory: ciphertextDirectory, key: wrappingKey,
        generation, sourceSha, files: captured.files});
      let envelope: Awaited<ReturnType<typeof sealRecoveryKeyEnvelope>> | undefined;
      const expectedKeys: RecoveryKeyDescriptor[] = fixture.keyMaterials.map(({family, generation: keyGeneration}) => ({family, generation: keyGeneration}));
      if (expectedKeys.length) envelope = await sealRecoveryKeyEnvelope({file: join(encrypted, 'keys.enc'), wrappingKey, binding,
        keys: fixture.keyMaterials, mode: 'synthetic-only'});
      phase = role + '-transfer'; await directory(receivedSnapshot);
      let copiedFiles = 0, copiedBytes = 0;
      const transfer = async (from: string, to: string) => {
        // Only generated ciphertext roots reach this internal copy function.
        const sourceRel = relative(encrypted, from), targetRel = relative(receiver, to);
        if (sourceRel.startsWith('..') || targetRel.startsWith('..') || isAbsolute(sourceRel) || isAbsolute(targetRel)) fail('CIPHERTEXT_COPY_BOUNDARY');
        const bytes = await read(from); await write(to, bytes); copiedFiles++; copiedBytes += bytes.length;
        if (hash(await read(to)) !== hash(bytes)) fail('COPY_MISMATCH');
        if (fault === 'partial-transfer' && role === 'account') fail('SYNTHETIC_PARTIAL_TRANSFER');
      };
      for (const name of (await fs.readdir(ciphertextDirectory)).sort()) await transfer(join(ciphertextDirectory, name), join(receivedSnapshot, name));
      if (envelope) await transfer(join(encrypted, 'keys.enc'), join(receiver, 'keys.enc'));
      if (role === 'account' && fault === 'ciphertext-tamper') await tamper(join(receivedSnapshot, '0000.enc'));
      if (role === 'account' && fault === 'key-envelope-tamper') await tamper(join(receiver, 'keys.enc'));
      phase = role + '-verify'; let keyReproductionVerified = false;
      if (envelope) {
        const keyEnvelope = {file: join(receiver, 'keys.enc'), wrappingKey: recoveredWrappingKey, binding, expectedKeys,
          trustedSha256: envelope.sha256, mode: 'synthetic-only' as const};
        await verifyTransferredRecoveryPackage({snapshotDirectory: receivedSnapshot, snapshotKey: recoveredWrappingKey,
          trustedSnapshotReceiptSha256: snapshot.receiptSha256, keyEnvelope});
        await withOpenedRecoveryKeys(keyEnvelope, async opened => {
          for (const key of opened) {
            // Track the actual temporary decrypted buffers to verify library
            // zeroing after the callback, without exporting their contents.
            keysToClear.push(key.key);
            if (!key.key.equals(fixture.keyMaterials.find(expected => expected.family === key.family && expected.generation === key.generation)!.key)) fail('KEY_REPRODUCTION');
          }
        });
        if (keysToClear.at(-1)!.some(byte => byte !== 0)) fail('KEY_CALLBACK_NOT_CLEARED');
        keyReproductionVerified = true;
      } else {
        const verified = await verifyEncryptedSnapshot({directory: receivedSnapshot, key: recoveredWrappingKey, trustedReceiptSha256: snapshot.receiptSha256});
        if (verified.generation !== generation || verified.sourceSha !== sourceSha) fail('TRANSFER_BINDING');
      }
      receipts.push({role, captureSha256: captured.receiptSha256, snapshotReceiptSha256: snapshot.receiptSha256,
        keyEnvelopeSha256: envelope?.sha256 ?? null, keyCount: expectedKeys.length, copiedFiles, copiedBytes, rowsVerified, keyReproductionVerified});
    }
    phase = 'complete'; passed = receipts.length === 2;
  } catch (error) {
    failureCode = error instanceof Error && /^(?:SYNTHETIC_PC_DRILL|SQLITE_CAPTURE|SNAPSHOT|RECOVERY_KEYS)_[A-Z_]+$/.test(error.message)
      ? error.message : 'SYNTHETIC_PC_DRILL_SAFE_STOP';
  } finally {for (const key of keysToClear) key.fill(0);}
  const report = Object.freeze({mode: 'SYNTHETIC_ONLY' as const, status: passed ? 'SYNTHETIC_DRILL_PASS' as const : 'SYNTHETIC_DRILL_FAILED' as const,
    generation, phase, failureCode, services: Object.freeze(receipts.map(receipt => Object.freeze(receipt))),
    keyBuffersCleared: keysToClear.length > 0 && keysToClear.every(key => key.every(byte => byte === 0)), keyBufferCount: keysToClear.length,
    fakeEscrow: 'IN_MEMORY_TEST_ONLY' as const, independentKeyCustodyVerified: false as const, productionWriterFenceVerified: false as const,
    realVaultConnectorImplemented: false as const, externalTransferConnectorImplemented: false as const,
    productionApproval: false as const, restoreExecuted: false as const, automaticResume: false as const, filesDeleted: 0 as const});
  // fixtureRoot is local test evidence only. Public reporting uses report and
  // its digest, neither of which contains a local absolute path or key bytes.
  return Object.freeze({report, reportSha256: hash(JSON.stringify(report)), fixtureRoot: root});
}
