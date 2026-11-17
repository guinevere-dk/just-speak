import hashlib, json, pathlib, re, sys, zipfile

root, case = pathlib.Path(sys.argv[1]), sys.argv[2]
generation = sys.argv[3] if len(sys.argv) == 4 else 'pc-20261116t020530-451a828b'
if len(sys.argv) not in (3, 4) or not re.fullmatch(r'pc-[a-z0-9-]{1,60}', generation):
    raise ValueError('SYNTHETIC_GENERATION_INVALID')
source = '4e1b54c6ebf53bd7ef6f347be3e65441c829563e'
sha = lambda b: hashlib.sha256(b).hexdigest()
raw = lambda x: json.dumps(x, separators=(',', ':')).encode()
dbs = ['account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions']
members = {'account/keys.enc': b'fake-ciphertext-envelope', 'account/snapshot/complete.json': b'{"version":1}', 'account/snapshot/manifest.enc': b'fake-encrypted-manifest'}
for i in range(11): members['account/snapshot/%04d.enc' % i] = b'fake-encrypted-sqlite'
baseline = {'version':1, 'generation':generation, 'sourceSha':source, 'snapshotReceiptSha256':sha(members['account/snapshot/complete.json']), 'files':[{'file': n+'.sqlite','bytes':512,'sha256':'a'*64,'schemaSha256':'b'*64,'tables':[{'table':'sample','rows':0}]} for n in dbs]}
if case == 'good-reordered':
    for f in baseline['files']: f['tables']=[{'table':'Zebra','rows':0},{'table':'apple','rows':0}]
canonical = ['snapshot-restore-baseline-v1', generation, source, baseline['snapshotReceiptSha256'], [[f['file'],f['bytes'],f['sha256'],f['schemaSha256'],[[t['table'],t['rows']] for t in f['tables']]] for f in baseline['files']]]
baseline_sha = sha(raw(canonical))
capture = {'version':1,'provenance':'OBSERVED_SINGLE_SERVICE_QUIET_WINDOW','mode':'synthetic-only','role':'account','generation':generation,'serviceId':'srv-db9j7ndg1s2s738ts8mg','deploymentSha':source,'instanceId':None,
           'files':[{k:f[k] for k in ['file','bytes','sha256','schemaSha256']} for f in baseline['files']],
           'observedVersions':[{'file':n+'.sqlite','before':1,'after':1,'readerProvenance':'SOURCE_CONNECTION'} for n in dbs],
           'sourceDbWalBytesUnchanged':True,'shmBytesUnchanged':'NOT_ASSERTED_READER_MARKS_MAY_CHANGE','protectedContainersExcluded':['secrets'],
           'auxiliaryNotBackedUp':[{'name':n,'kind':'file','bytes':0,'sha256':sha(b''),'inPlacePreserved':True,'observation':'BYTES_AND_METADATA_UNCHANGED','backedUp':False} for n in ['closed-beta-rollback-20261019.json','closed-beta-verification-20261019.json']] + [{'name':'credit-pack-backup-20261025-1792914986633','kind':'directory','immediateChildren':0,'metadataSha256':'d'*64,'inPlacePreserved':True,'observation':'IMMEDIATE_METADATA_UNCHANGED_ONLY','contentsRead':False,'recursiveScan':False,'recursiveContentsUnchanged':'NOT_ASSERTED','backedUp':False}],
           **{n:False for n in ['allWriterFenceProven','externalSettlementProven','twoServiceBarrierProven','fullDataAndKeyBackupComplete','restoreActivationAuthorized','productionApproval']}}
capture_sha=sha(raw(capture))
inventory_sha=sha(raw({'role':'account','sourceSha':source,'files':[n+'.sqlite' for n in dbs]}))
metadata = {'version':1,'role':'account','generation':generation,'sourceSha':source,'capture':{'receipt':capture,'receiptSha256':capture_sha},'baseline':baseline,'trustedBaselineSha256':baseline_sha,'trustedReceiptSha256':baseline['snapshotReceiptSha256'],'keyEnvelope':{'binding':{'generation':generation,'sourceSha':source,'inventorySha256':inventory_sha},'expectedKeys':[{'family':family,'generation':family+'-current'} for family in ['billing','reports','results']],'trustedSha256':sha(members['account/keys.enc'])},'limitations':{n:False for n in ['allWriterFenceProven','twoServiceBarrierProven','auxiliaryHistoryBackedUp','authPublisherCredentialsBackedUp','restoreActivationAuthorized']}}
if case == 'good-reordered':
    baseline['files'].reverse()
    for f in baseline['files']: f['tables'].reverse()
if case == 'baseline-extra': baseline['unexpected'] = True
if case == 'baseline-version': baseline['version'] = '1'
if case == 'baseline-hash': baseline['files'][0]['sha256'] = 'f'*64
if case == 'file-extra': baseline['files'][0]['unexpected'] = True
if case == 'file-sha': baseline['files'][0]['sha256'] = 'invalid'
if case == 'schema-sha': baseline['files'][0]['schemaSha256'] = 'invalid'
if case == 'table-extra': baseline['files'][0]['tables'][0]['unexpected'] = True
if case == 'table-duplicate': baseline['files'][0]['tables'].append({'table':'SAMPLE','rows':0})
if case == 'row-number': baseline['files'][0]['tables'][0]['rows'] = '0'
if case == 'inventory': metadata['keyEnvelope']['binding']['inventorySha256'] = 'd'*64
if case == 'binding-extra': metadata['keyEnvelope']['binding']['unexpected'] = True
if case == 'key-extra': metadata['keyEnvelope']['expectedKeys'][0]['unexpected'] = True
if case == 'capture-extra': capture['unexpected'] = True
if case == 'capture-hash': capture['observedVersions'][0]['before'] = 9
if case == 'capture-flag': capture['productionApproval'] = True
if case == 'good-mixed-provenance':
    next(v for v in capture['observedVersions'] if v['file']=='subscription-sales.sqlite')['readerProvenance']='VERIFIED_PRIVATE_COPY'
if case == 'reader-provenance-missing': del capture['observedVersions'][0]['readerProvenance']
if case == 'reader-provenance-unknown': capture['observedVersions'][0]['readerProvenance']='SOURCE_CONNECTION_FORGED'
if case == 'reader-provenance-type': capture['observedVersions'][0]['readerProvenance']=['SOURCE_CONNECTION']
if case in ['capture-extra','capture-flag','good-mixed-provenance','reader-provenance-missing','reader-provenance-unknown','reader-provenance-type']:
    capture_sha=sha(raw(capture))
    metadata['capture']['receiptSha256']=capture_sha
if case == 'limitations': metadata['limitations']['restoreActivationAuthorized'] = True
members['account/metadata.json']=raw(metadata)
receipt={'status':'ACCOUNT_PACKAGE_ENCRYPTED','generation':generation,'sourceSha':source,'metadataSha256':sha(members['account/metadata.json']),'captureReceiptSha256':capture_sha,'baselineSha256':baseline_sha,'snapshotReceiptSha256':baseline['snapshotReceiptSha256'],'keyEnvelopeSha256':sha(members['account/keys.enc']),'databaseCount':11,'dataKeyCount':3,'bytes':11*512,'rows':0}
if case == 'traversal': members['account/../outside.txt'] = members.pop('account/snapshot/0010.enc')
if case == 'metadata': members['account/metadata.json'] += b' '
if case == 'compressed': compression=zipfile.ZIP_DEFLATED
else: compression=zipfile.ZIP_STORED
archive=root/'account-backup.zip'
with zipfile.ZipFile(archive,'x',compression=compression) as z:
    for name, data in members.items(): z.writestr(name,data)
    if case=='duplicate': z.writestr('account/keys.enc',b'duplicate')
archive_bytes=archive.read_bytes()
receipt.update(archiveBytes=len(archive_bytes),archiveSha256=sha(archive_bytes))
receipt_bytes=raw(receipt)
receipt_path=root.parent/('receipt-source.json' if case=='receipt-hardlink' else 'public-server-receipt.json')
with receipt_path.open('xb') as out: out.write(receipt_bytes)
print(sha(receipt_bytes))
