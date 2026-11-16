'use strict';

// Candidate only. Directory metadata, never DB/key contents or environment dumps.
// No network, SQLite imports, hashes, writes, recursive scans, or process control.
const fs = require('node:fs');
const path = require('node:path');
const STORES = Object.freeze([
  'gateway', 'accounts', 'account-deletions', 'account-service', 'allowances',
  'subscriptions', 'credit-packs', 'subscription-sales', 'account-ai', 'ai-reports',
  'operations', 'managed-ai-budget', 'legal-records',
]);
const TARGETS = Object.freeze({
  account: {serviceId: 'srv-db9j7ndg1s2s738ts8mg', root: '/var/data/verory-account-verification'},
  gateway: {serviceId: 'srv-dapr62s9v7es739l8ejg', root: '/var/data/just-speak'},
});
const DEPLOYS = Object.freeze({account: '4e1b54c6ebf53bd7ef6f347be3e65441c829563e',
  gateway: '2c7e5c970cdf95a587178ed988dee1d6b2ada609'});
const PUBLIC_SOURCE = Object.freeze({
  account: {sourceSha: '6065f6f70f7ed2fc2fa522e65d90dfdcb5315044',
    sourceFile: 'src/server/accounts/accountVerificationSecrets.ts'},
  gateway: {sourceSha: DEPLOYS.gateway, sourceFile: 'src/server/runGateway.ts'},
});
// Exact public source literals, never a glob or a heuristic based on extension.
// A misplaced protected file is still unsafe; this does not authorize opening it.
const ACCOUNT_PROTECTED_NAMES = Object.freeze([
  'verory-auth-verifier.json', 'verory-publisher.json', 'verory-subscription.hex',
  'verory-ai-reports.hex', 'verory-ai-results.hex',
]);
const BASE = {kind: 'backup-metadata-only-v1', productionApproval: false,
  backupExecuted: false, contentsRead: false, writerState: 'UNKNOWN',
  fileSetCompleteness: 'UNKNOWN', recoverability: 'UNKNOWN'};
const failure = code => ({...BASE, status: 'BLOCKED', code});
function directoryIdentity(root) {
  const identity = [];
  for (let current = root; ; current = path.dirname(current)) {
    const stat = fs.lstatSync(current);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return null;
    identity.push([stat.dev, stat.ino]);
    if (current === path.parse(current).root) return JSON.stringify(identity);
  }
}

/** Export for synthetic tests. No successful result authorizes a backup. */
function inspectDirectoryMetadata(root, classificationService, detailedUnknown = false) {
  try {
    if (typeof detailedUnknown !== 'boolean' || detailedUnknown && classificationService === undefined) return failure('CLASSIFICATION_INVALID');
    if (classificationService !== undefined && !Object.hasOwn(TARGETS, classificationService)) return failure('CLASSIFICATION_INVALID');
    if (typeof root !== 'string' || !path.isAbsolute(root) || path.resolve(root) === path.parse(root).root) {
      return failure('ROOT_INVALID');
    }
    const identity = directoryIdentity(root);
    if (!identity) return failure('UNSAFE_DIRECTORY');
    const entries = [];
    // Bound iteration without following subdirectories or materializing an unbounded listing.
    const directory = fs.opendirSync(root);
    try {
      for (let entry; (entry = directory.readSync()); ) {
        if (entries.length >= 128) return failure('ENTRY_LIMIT');
        entries.push(entry.name);
      }
    } finally { directory.closeSync(); }
    const files = [], unexpected = {files: 0, directories: 0, unsafe: 0};
    const protectedDirectories = [];
    const unknownMetadata = [], observed = [];
    const rootStat = fs.lstatSync(root);
    const processUid = process.getuid?.();
    const rolePrefix = classificationService === 'account' ? 'Account' : 'Gateway';
    const roleCounts = {UF: 0, UD: 0, UX: 0};
    const identityOf = stat => [stat.dev, stat.ino, stat.mode, stat.uid, stat.gid,
      stat.nlink, stat.size, stat.mtimeMs, stat.ctimeMs].join('|');
    const describe = (name, stat, kind) => {
      if (!detailedUnknown) return;
      if (![stat.size, stat.uid, stat.gid, stat.mode, stat.nlink].every(n => Number.isSafeInteger(n) && n >= 0)
        || !Number.isFinite(stat.mtimeMs)) throw Error('METADATA_INVALID');
      const group = kind === 'regular-file' ? 'UF' : kind === 'directory' ? 'UD' : 'UX';
      unknownMetadata.push({roleId: rolePrefix + '-' + group + (++roleCounts[group]), kind,
        bytes: stat.isFile() ? stat.size : 'UNKNOWN', metadataBytes: stat.size,
        mode: (stat.mode & 0o7777).toString(8).padStart(4, '0'), nlink: stat.nlink,
        ownerMatchesRoot: stat.uid === rootStat.uid, groupMatchesRoot: stat.gid === rootStat.gid,
        ownerMatchesProcess: processUid === undefined ? 'UNKNOWN' : stat.uid === processUid,
        modifiedMs: stat.mtimeMs,
        publicNameClassification: classificationService === 'account' && ACCOUNT_PROTECTED_NAMES.includes(name)
          ? 'PROTECTED_NAME_OUTSIDE_EXPECTED_CONTAINER' : 'UNKNOWN',
        preserve: true, contentsInspected: false, childrenInspected: false});
    };
    let unexpectedFileBytes = 0n;
    const known = new Set(STORES.flatMap(s => ['', '-wal', '-shm', '-journal'].map(t => s + '.sqlite' + t)));
    // IDs are local to this scan's hidden lexical order, not durable file identity.
    for (const name of entries.sort()) {
      const stat = fs.lstatSync(path.join(root, name));
      if (detailedUnknown) observed.push([name, identityOf(stat)]);
      if (stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || stat.nlink !== 1))) {
        unexpected.unsafe++;
        describe(name, stat, stat.isSymbolicLink() ? 'link' : stat.isFile() ? 'hardlinked-file' : 'special');
      } else if (stat.isDirectory()) {
        // Only this literal is evidenced by the pinned Account secret module.
        // Classifying the container NEVER authorizes entering it or reading keys.
        if (classificationService === 'account' && name === 'secrets') {
          protectedDirectories.push({name: 'secrets', category: 'PROTECTED_SECRET_CONTAINER',
            preserve: true, contentsInspected: false, contentsBytes: 'UNKNOWN'});
        } else {unexpected.directories++; describe(name, stat, 'directory');}
      } else if (!known.has(name)) {
        if (!Number.isSafeInteger(stat.size) || stat.size < 0) return failure('SIZE_INVALID');
        unexpected.files++;
        unexpectedFileBytes += BigInt(stat.size);
        describe(name, stat, 'regular-file');
      } else {
        if (!Number.isSafeInteger(stat.size) || stat.size < 0) return failure('SIZE_INVALID');
        files.push({name, bytes: stat.size, modifiedMs: stat.mtimeMs});
      }
    }
    const volume = fs.statfsSync(root, {bigint: true});
    // Discard observations if the root or an ancestor was replaced during the scan.
    // This is detection, not an OS-enforced race-free file access boundary.
    if (identity !== directoryIdentity(root)) return failure('PATH_CHANGED');
    if (detailedUnknown) {
      // Recheck only metadata. A changed listing or inode invalidates the detail
      // mapping; never open a raced entry, follow a link, or retry automatically.
      const again = [], directory = fs.opendirSync(root);
      try {for (let entry; (entry = directory.readSync()); ) {
        if (again.length >= 128) return failure('ENTRY_LIMIT'); again.push(entry.name);
      }} finally {directory.closeSync();}
      if (JSON.stringify(again.sort()) !== JSON.stringify(entries)) return failure('ENTRY_SET_CHANGED');
      for (const [name, prior] of observed) {
        if (identityOf(fs.lstatSync(path.join(root, name))) !== prior) return failure('ENTRY_METADATA_CHANGED');
      }
      if (identity !== directoryIdentity(root)) return failure('PATH_CHANGED');
    }
    const totals = files.reduce((sum, file) => sum + BigInt(file.bytes), 0n);
    const filesByName = new Set(files.map(f => f.name));
    const orphanSidecars = files.filter(f => /-(wal|shm|journal)$/.test(f.name)
      && !filesByName.has(f.name.replace(/-(wal|shm|journal)$/, ''))).length;
    const blocked = Object.values(unexpected).some(n => n > 0) || orphanSidecars > 0 || files.length === 0 || protectedDirectories.length > 0;
    return {...BASE, status: blocked ? 'BLOCKED' : 'OBSERVED_NOT_APPROVED',
      code: blocked ? 'INVENTORY_REVIEW_REQUIRED' : 'WRITER_AND_COMPLETENESS_UNVERIFIED',
      files: files.sort((a, b) => a.name.localeCompare(b.name)), fileCount: files.length,
      logicalBytes: totals.toString(), volumeAvailableBytes: (volume.bavail * volume.bsize).toString(),
      unexpected, orphanSidecars, recursiveScan: false, sourceChangedDuringScan: 'NOT_ASSESSED',
      ...(classificationService === undefined ? {} : {classification: {
        basis: 'PINNED_PUBLIC_SOURCE_NAMES_ONLY', protectedDirectories,
        unexpectedRegularFileBytes: unexpectedFileBytes.toString(), unknownNamesExposed: false,
        preserveAllUnexpected: true, classifiedContentsComplete: false,
        ...(detailedUnknown ? {publicSource: PUBLIC_SOURCE[classificationService], unknownMetadata,
          roleIdScope: 'THIS_SCAN_ONLY_NOT_DURABLE_IDENTITY', metadataRechecked: true,
          fileContentsStable: 'NOT_ASSESSED', writerQuiescenceProven: false} : {})}})};
  } catch { return failure('METADATA_UNAVAILABLE'); }
}

function inspectServiceMetadata(service, env, platform = process.platform) {
  if (!Object.hasOwn(TARGETS, service)) return failure('SERVICE_INVALID');
  const target = TARGETS[service];
  if (platform !== 'linux' || env.RENDER !== 'true' || env.RENDER_SERVICE_ID !== target.serviceId
    || env.BETA_PERSISTENT_ROOT !== '/var/data' || env.BETA_STORE_PATH !== target.root + '/gateway.sqlite') {
    return failure('SERVICE_BINDING_MISMATCH');
  }
  return {...inspectDirectoryMetadata(target.root), service};
}
function inspectClassifiedServiceMetadata(service, env, platform = process.platform) {
  if (!Object.hasOwn(TARGETS, service)) return failure('SERVICE_INVALID');
  const target = TARGETS[service];
  if (platform !== 'linux' || env.RENDER !== 'true' || env.RENDER_SERVICE_ID !== target.serviceId
    || env.RENDER_GIT_COMMIT !== DEPLOYS[service] || env.BETA_PERSISTENT_ROOT !== '/var/data'
    || env.BETA_STORE_PATH !== target.root + '/gateway.sqlite') return failure('SERVICE_BINDING_MISMATCH');
  return {...inspectDirectoryMetadata(target.root, service), service, deployedSha: DEPLOYS[service]};
}
function inspectDetailedServiceMetadata(service, env, platform = process.platform) {
  if (!Object.hasOwn(TARGETS, service)) return failure('SERVICE_INVALID');
  const target = TARGETS[service];
  if (platform !== 'linux' || env.RENDER !== 'true' || env.RENDER_SERVICE_ID !== target.serviceId
    || env.RENDER_GIT_COMMIT !== DEPLOYS[service] || env.BETA_PERSISTENT_ROOT !== '/var/data'
    || env.BETA_STORE_PATH !== target.root + '/gateway.sqlite') return failure('SERVICE_BINDING_MISMATCH');
  return {...inspectDirectoryMetadata(target.root, service, true), service, deployedSha: DEPLOYS[service]};
}
module.exports = {inspectDirectoryMetadata, inspectServiceMetadata, inspectClassifiedServiceMetadata, inspectDetailedServiceMetadata, STORES};
if (require.main === module) {
  const detail = process.argv.length === 4 && process.argv[3] === '--classified-details';
  const result = detail ? inspectDetailedServiceMetadata(process.argv[2], process.env)
    : process.argv.length === 3 ? inspectServiceMetadata(process.argv[2], process.env) : failure('ARGUMENTS_INVALID');
  process.stdout.write(JSON.stringify(result) + '\n');
  // This is metadata collection, not a GO result. Callers must inspect all UNKNOWN fields.
  process.exitCode = result.status === 'BLOCKED' ? 1 : 0;
}
