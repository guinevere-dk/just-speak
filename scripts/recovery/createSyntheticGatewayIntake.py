"""Public-only intake fixtures. Fake ciphertext is never passed to restore."""
import hashlib
import json
import pathlib
import sys
import zipfile

root, case = pathlib.Path(sys.argv[1]), sys.argv[2]
generation = 'pc-20261116t020530-451a828b'
source = '2c7e5c970cdf95a587178ed988dee1d6b2ada609'
sha = lambda b: hashlib.sha256(b).hexdigest()
raw = lambda x: json.dumps(x, separators=(',', ':')).encode()
members = {'gateway/snapshot/manifest.enc': b'X' * 128,
           'gateway/supplemental/manifest.enc': b'Y' * 128,
           'gateway/snapshot/0000.enc': b'D' * (512 + 28)}
for part in ('snapshot', 'supplemental'):
    members[f'gateway/{part}/complete.json'] = raw({'version': 1, 'manifestSha256': sha(members[f'gateway/{part}/manifest.enc'])})
for i, size in enumerate((344, 32768, 0, 32768)):
    members[f'gateway/supplemental/{i:04d}.enc'] = b'C' * (size + 28)
baseline = {'version': 1, 'generation': generation, 'sourceSha': source,
            'snapshotReceiptSha256': sha(members['gateway/snapshot/complete.json']),
            'files': [{'file': 'gateway.sqlite', 'bytes': 512, 'sha256': 'a' * 64,
                       'schemaSha256': 'b' * 64, 'tables': [{'table': 'sample', 'rows': 2}]}]}
if case == 'good-reordered':
    baseline['files'][0]['tables'] = [{'table': 'Zebra', 'rows': 1}, {'table': 'apple', 'rows': 1}]
canonical = ['snapshot-restore-baseline-v1', generation, source, baseline['snapshotReceiptSha256'],
             [[f['file'], f['bytes'], f['sha256'], f['schemaSha256'], [[t['table'], t['rows']] for t in f['tables']]] for f in baseline['files']]]
baseline_sha = sha(raw(canonical))
capture = {'version': 1, 'provenance': 'OBSERVED_SINGLE_SERVICE_QUIET_WINDOW', 'mode': 'synthetic-only',
           'role': 'gateway', 'generation': generation, 'serviceId': 'srv-dapr62s9v7es739l8ejg', 'deploymentSha': source, 'instanceId': None,
           'files': [{k: f[k] for k in ('file', 'bytes', 'sha256', 'schemaSha256')} for f in baseline['files']],
           'observedVersions': [{'file': 'gateway.sqlite', 'before': 1, 'after': 1, 'readerProvenance': 'SOURCE_CONNECTION'}],
           'sourceDbWalBytesUnchanged': True, 'shmBytesUnchanged': 'NOT_ASSERTED_READER_MARKS_MAY_CHANGE', 'protectedContainersExcluded': [],
           'auxiliaryNotBackedUp': [
               {'name': 'backups', 'kind': 'directory', 'immediateChildren': 3, 'metadataSha256': 'd' * 64, 'inPlacePreserved': True,
                'observation': 'IMMEDIATE_METADATA_UNCHANGED_ONLY', 'contentsRead': False, 'recursiveScan': False, 'recursiveContentsUnchanged': 'NOT_ASSERTED', 'backedUp': False},
               {'name': 'owner09a.enc', 'kind': 'file', 'bytes': 344, 'sha256': 'e' * 64, 'inPlacePreserved': True, 'observation': 'BYTES_AND_METADATA_UNCHANGED', 'backedUp': False}],
           **{name: False for name in ('allWriterFenceProven', 'externalSettlementProven', 'twoServiceBarrierProven', 'fullDataAndKeyBackupComplete', 'restoreActivationAuthorized', 'productionApproval')}}
supplemental = {'version': 1, 'classification': 'OPAQUE_BYTES_PRESERVED_NOT_SEMANTIC_RECOVERY',
                'trustedReceiptSha256': sha(members['gateway/supplemental/complete.json']), 'fileCount': 4, 'plaintextBytes': 65880,
                'files': [{'originalPath': 'owner09a.enc', 'file': 'owner09a.enc', 'bytes': 344, 'sha256': 'e' * 64, 'purpose': 'UNKNOWN'}] +
                         [{'originalPath': 'backups/p5-03b-mock-20260923.sqlite' + suffix, 'file': 'historical.sqlite' + suffix,
                           'bytes': size, 'sha256': sha(b'') if size == 0 else 'f' * 64, 'purpose': 'HISTORICAL_BACKUP'}
                          for suffix, size in (('', 32768), ('-wal', 0), ('-shm', 32768))]}
metadata = {'version': 1, 'role': 'gateway', 'generation': generation, 'sourceSha': source,
            'capture': {'receipt': capture, 'receiptSha256': sha(raw(capture))}, 'baseline': baseline,
            'trustedBaselineSha256': baseline_sha, 'trustedReceiptSha256': baseline['snapshotReceiptSha256'], 'supplemental': supplemental,
            'limitations': {name: False for name in ('allWriterFenceProven', 'twoServiceBarrierProven', 'authProviderCredentialsBackedUp', 'restoreActivationAuthorized', 'supplementalSemanticRecoveryVerified')}}
if case == 'good-reordered': baseline['files'][0]['tables'].reverse()
if case == 'good-private-copy': capture['observedVersions'][0]['readerProvenance'] = 'VERIFIED_PRIVATE_COPY'
if case == 'baseline-extra': baseline['unexpected'] = True
if case == 'baseline-version': baseline['version'] = '1'
if case == 'baseline-hash': baseline['files'][0]['sha256'] = '0' * 64
if case == 'file-extra': baseline['files'][0]['unexpected'] = True
if case == 'schema-sha': baseline['files'][0]['schemaSha256'] = 'invalid'
if case == 'table-duplicate': baseline['files'][0]['tables'].append({'table': 'SAMPLE', 'rows': 0})
if case == 'row-number': baseline['files'][0]['tables'][0]['rows'] = '2'
if case == 'capture-extra': capture['unexpected'] = True
if case == 'capture-flag': capture['productionApproval'] = True
if case == 'capture-version': capture['observedVersions'][0]['after'] = 2
if case == 'reader-provenance': capture['observedVersions'][0]['readerProvenance'] = 'UNKNOWN'
if case == 'source': metadata['sourceSha'] = '0' * 40
if case == 'supplemental-extra': supplemental['unexpected'] = True
if case == 'supplemental-path': supplemental['files'][1]['originalPath'] = 'backups/other.sqlite'
if case == 'supplemental-purpose': supplemental['files'][0]['purpose'] = 'KNOWN'
if case == 'supplemental-count': supplemental['fileCount'] = 3
if case == 'supplemental-bytes': supplemental['files'][0]['bytes'] = 345
if case == 'supplemental-empty-hash': supplemental['files'][2]['sha256'] = 'f' * 64
if case == 'supplemental-sha': supplemental['trustedReceiptSha256'] = 'f' * 64
if case == 'supplemental-order': supplemental['files'].reverse()
if case == 'limitations': metadata['limitations']['supplementalSemanticRecoveryVerified'] = True
metadata['capture']['receiptSha256'] = sha(raw(capture))
members['gateway/metadata.json'] = raw(metadata)
receipt = {'status': 'GATEWAY_PACKAGE_ENCRYPTED', 'generation': generation, 'sourceSha': source,
           'metadataSha256': sha(members['gateway/metadata.json']), 'captureReceiptSha256': metadata['capture']['receiptSha256'],
           'baselineSha256': baseline_sha, 'snapshotReceiptSha256': baseline['snapshotReceiptSha256'],
           'supplementalReceiptSha256': sha(members['gateway/supplemental/complete.json']),
           'databaseCount': 1, 'dataKeyCount': 0, 'bytes': 512, 'rows': 2, 'supplementalFileCount': 4, 'supplementalBytes': 65880}
if case == 'metadata': members['gateway/metadata.json'] += b' '
if case == 'manifest': members['gateway/supplemental/manifest.enc'] += b' '
if case == 'snapshot-length': members['gateway/snapshot/0000.enc'] = b'D' * 539
if case == 'supplemental-length': members['gateway/supplemental/0002.enc'] = b'C' * 27
if case == 'traversal': members['gateway/../outside.txt'] = members.pop('gateway/snapshot/0000.enc')
if case == 'account-member': members['account/keys.enc'] = members.pop('gateway/snapshot/0000.enc')
if case == 'receipt-count-type': receipt['databaseCount'] = '1'
archive = root / 'gateway-backup.zip'
with zipfile.ZipFile(archive, 'x', compression=zipfile.ZIP_DEFLATED if case == 'compressed' else zipfile.ZIP_STORED) as z:
    for name, data in members.items(): z.writestr(name, data)
    if case == 'duplicate': z.writestr('gateway/metadata.json', b'duplicate')
archive_bytes = archive.read_bytes()
receipt.update(archiveBytes=len(archive_bytes), archiveSha256=sha(archive_bytes))
receipt_bytes = raw(receipt)
with (root.parent / 'public-server-receipt.json').open('xb') as out: out.write(receipt_bytes)
print(sha(receipt_bytes))
