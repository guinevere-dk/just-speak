[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$ArchiveFile,
    [Parameter(Mandatory)][string]$ReceiptFile,
    [Parameter(Mandatory)][string]$TrustedReceiptFileSha256,
    [string]$Generation = 'pc-20261116t020530-451a828b',
    [ValidateSet('windows-private','synthetic-only')][string]$ExecutionMode = 'windows-private',
    [string]$SyntheticBackupRoot
)
$ErrorActionPreference = 'Stop'
$leases = [Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$archiveStream = $null; $zip = $null; $phase = 'INPUT'
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $TrustedReceiptFileSha256 -cnotmatch '^[a-f0-9]{64}$' -or $Generation -cnotmatch '^pc-[a-z0-9-]{1,60}$') {throw 'INPUT'}
    $sourceSha = '4e1b54c6ebf53bd7ef6f347be3e65441c829563e'
    $backupRoot = 'C:\MyOPIcBackups\server'; $restoreRoot = 'C:\MyOPIcRestoreChecks'
    $keyFile = 'C:\MyOPIcRecoveryKeys\' + $generation + '\recovery-keys.json'
    if ($ExecutionMode -ceq 'synthetic-only') {
        $fixtureRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../artifacts')) + '\'
        if (-not $SyntheticBackupRoot -or $SyntheticBackupRoot -cne [IO.Path]::GetFullPath($SyntheticBackupRoot) -or -not $SyntheticBackupRoot.StartsWith($fixtureRoot,[StringComparison]::OrdinalIgnoreCase)) {throw 'SYNTHETIC_SCOPE'}
        $backupRoot = $SyntheticBackupRoot; $restoreRoot = Join-Path $backupRoot 'unused-restore-root'; $keyFile = Join-Path $backupRoot 'unused-key-file.json'
    } elseif ($SyntheticBackupRoot) {throw 'INPUT'}
    function Assert-CanonicalFilePath([string]$Value) {
        if ($Value -cnotmatch '^[A-Z]:\\' -or $Value -cne [IO.Path]::GetFullPath($Value) -or $Value.Substring(3).Contains(':') -or
            $Value.Contains('/') -or @($Value.Substring(3).Split('\') | Where-Object {$_ -eq '' -or $_ -match '[. ]$'}).Count) {throw 'PATH_ALIAS'}
    }
    function Hash-Bytes([byte[]]$Value) {[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($Value)).ToLowerInvariant()}
    function Exact-Fields($Value,[string[]]$Fields) {
        if ($Value -isnot [Collections.IDictionary] -or (($Value.Keys | Sort-Object) -join '|') -cne (($Fields | Sort-Object) -join '|')) {throw 'FIELDS'}
    }
    function Read-Bounded([string]$File,[long]$Maximum,[bool]$Private) {
        Assert-CanonicalFilePath $File
        Assert-RecoveryDirectoryChain ([IO.Path]::GetDirectoryName($File))
        $h = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($File); $s = [IO.FileStream]::new($h,[IO.FileAccess]::Read,4096,$false)
        try {
            if ($Private) {Assert-PcRecoveryKeyFileAcl $s}
            if ($s.Length -lt 1 -or $s.Length -gt $Maximum) {throw 'SIZE'}
            $b = [byte[]]::new($s.Length); $s.ReadExactly($b,0,$b.Length); return ,$b
        } finally {$s.Dispose()}
    }
    function Write-NewPrivate([string]$File,[byte[]]$Value) {
        $s = [IO.FileStream]::new($File,[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
        try {Assert-PcRecoveryKeyFileAcl $s; $s.Write($Value); $s.Flush($true)} finally {$s.Dispose()}
        $again = Read-Bounded $File ([Math]::Max(1,$Value.Length)) $true
        if ((Hash-Bytes $again) -cne (Hash-Bytes $Value)) {throw 'WRITE_HASH'}
    }
    # One public evidence file only, never an arbitrary path supplied for hashing.
    # Synthetic fixtures have their own exact allowlisted file outside incoming.
    $phase = 'RECEIPT_SCOPE'
    $receiptFolder = if ($generation -ceq 'pc-20261116t020530-451a828b') {'account-intake-ready-20261116'} else {'account-intake-ready-'+$generation}
    $approvedReceipt = if ($ExecutionMode -ceq 'synthetic-only') {Join-Path $backupRoot 'public-server-receipt.json'} else {[IO.Path]::GetFullPath((Join-Path $PSScriptRoot ('../../artifacts/'+$receiptFolder+'/public-server-receipt.json')))}
    Assert-CanonicalFilePath $ReceiptFile
    if ($ReceiptFile -cne $approvedReceipt) {throw 'RECEIPT_SCOPE'}
    $receiptChain=[Collections.Generic.List[string]]::new(); $at=[IO.Path]::GetDirectoryName($ReceiptFile)
    while ($null -ne $at) {$receiptChain.Add($at); $at=[IO.Path]::GetDirectoryName($at)}
    for ($i=$receiptChain.Count-1;$i -ge 0;$i--) {$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($receiptChain[$i]))}
    # Lock existing ancestors so names cannot be swapped during validation or creation.
    $chain = [Collections.Generic.List[string]]::new(); $at = $backupRoot
    while ($null -ne $at) {$chain.Add($at); $at = [IO.Path]::GetDirectoryName($at)}
    for ($i=$chain.Count-1;$i -ge 0;$i--) {$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($chain[$i]))}
    Assert-RecoveryPrivateDirectory $backupRoot
    Assert-CanonicalFilePath $ArchiveFile
    if (-not $ArchiveFile.StartsWith($backupRoot+'\',[StringComparison]::OrdinalIgnoreCase)) {throw 'ARCHIVE_SCOPE'}
    $at = [IO.Path]::GetDirectoryName($ArchiveFile)
    while ($at -cne $backupRoot) {Assert-RecoveryPrivateDirectory $at; $leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($at)); $at = [IO.Path]::GetDirectoryName($at)}
    $destination = Join-Path $backupRoot $generation
    if (Test-Path -LiteralPath $destination) {throw 'DESTINATION_EXISTS'}
    $phase = 'INDEPENDENT_RECEIPT'
    $receiptBytes = Read-Bounded $ReceiptFile 8192 $false
    if ((Hash-Bytes $receiptBytes) -cne $TrustedReceiptFileSha256) {throw 'RECEIPT_HASH'}
    $receipt = [Text.UTF8Encoding]::new($false,$true).GetString($receiptBytes) | ConvertFrom-Json -AsHashtable
    Exact-Fields $receipt @('status','generation','sourceSha','metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','keyEnvelopeSha256','databaseCount','dataKeyCount','bytes','rows','archiveBytes','archiveSha256')
    if ($receipt.status -cne 'ACCOUNT_PACKAGE_ENCRYPTED' -or $receipt.generation -cne $generation -or $receipt.sourceSha -cne $sourceSha -or $receipt.databaseCount -ne 11 -or $receipt.dataKeyCount -ne 3) {throw 'RECEIPT_BINDING'}
    foreach ($name in @('metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','keyEnvelopeSha256','archiveSha256')) {if ($receipt[$name] -cnotmatch '^[a-f0-9]{64}$') {throw 'RECEIPT_DIGEST'}}
    foreach ($name in @('bytes','archiveBytes','rows')) {if ($receipt[$name] -isnot [long] -and $receipt[$name] -isnot [int]) {throw 'RECEIPT_COUNT'}}
    if ($receipt.bytes -lt 1 -or $receipt.bytes -gt 64MB -or $receipt.archiveBytes -lt 1 -or $receipt.archiveBytes -gt 64MB -or $receipt.rows -lt 0 -or $receipt.rows -gt 100000000) {throw 'RECEIPT_LIMIT'}
    $phase = 'ARCHIVE'
    $archiveBytes = Read-Bounded $ArchiveFile 64MB $true
    if ($archiveBytes.Length -ne $receipt.archiveBytes -or (Hash-Bytes $archiveBytes) -cne $receipt.archiveSha256) {throw 'ARCHIVE_HASH'}
    $archiveStream = [IO.MemoryStream]::new($archiveBytes,$false)
    $zip = [IO.Compression.ZipArchive]::new($archiveStream,[IO.Compression.ZipArchiveMode]::Read,$true)
    $expected = @('account/keys.enc','account/metadata.json','account/snapshot/complete.json','account/snapshot/manifest.enc')
    $expected += @(0..10 | ForEach-Object {'account/snapshot/{0:d4}.enc' -f $_})
    if ($zip.Entries.Count -ne 15 -or (($zip.Entries.FullName | Sort-Object) -join '|') -cne (($expected | Sort-Object) -join '|')) {throw 'MEMBER_SET'}
    $members = @{}; $total = 0L
    foreach ($entry in $zip.Entries) {
        $limit = if ($entry.FullName -ceq 'account/metadata.json') {131072} elseif ($entry.FullName -ceq 'account/keys.enc') {16384} elseif ($entry.FullName -ceq 'account/snapshot/complete.json') {256} elseif ($entry.FullName -ceq 'account/snapshot/manifest.enc') {65536} else {16MB+28}
        if ($entry.Length -lt 1 -or $entry.Length -gt $limit -or $entry.CompressedLength -ne $entry.Length -or $members.ContainsKey($entry.FullName)) {throw 'MEMBER_LIMIT'}
        $unixType = ($entry.ExternalAttributes -shr 16) -band 0xF000
        if ($unixType -notin @(0,0x8000) -or ($entry.ExternalAttributes -band 0x400)) {throw 'MEMBER_TYPE'}
        $total += $entry.Length; if ($total -gt 64MB) {throw 'TOTAL_LIMIT'}
        $s = $entry.Open()
        try {$b = [byte[]]::new($entry.Length); $s.ReadExactly($b,0,$b.Length); if ($s.ReadByte() -ne -1) {throw 'MEMBER_LENGTH'}; $members[$entry.FullName]=$b} finally {$s.Dispose()}
    }
    if ((Hash-Bytes $members['account/metadata.json']) -cne $receipt.metadataSha256 -or (Hash-Bytes $members['account/keys.enc']) -cne $receipt.keyEnvelopeSha256 -or (Hash-Bytes $members['account/snapshot/complete.json']) -cne $receipt.snapshotReceiptSha256) {throw 'MEMBER_DIGEST'}
    $phase = 'METADATA'
    $metadata = [Text.UTF8Encoding]::new($false,$true).GetString($members['account/metadata.json']) | ConvertFrom-Json -AsHashtable
    Exact-Fields $metadata @('version','role','generation','sourceSha','capture','baseline','trustedBaselineSha256','trustedReceiptSha256','keyEnvelope','limitations')
    if ($metadata.version -ne 1 -or $metadata.role -cne 'account' -or $metadata.generation -cne $generation -or $metadata.sourceSha -cne $sourceSha -or $metadata.trustedBaselineSha256 -cne $receipt.baselineSha256 -or $metadata.trustedReceiptSha256 -cne $receipt.snapshotReceiptSha256 -or $metadata.capture.receiptSha256 -cne $receipt.captureReceiptSha256) {throw 'METADATA_BINDING'}
    $dbs = @('account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions') | ForEach-Object {$_+'.sqlite'}
    $baseline=$metadata.baseline
    if ($baseline.generation -cne $generation -or $baseline.sourceSha -cne $sourceSha -or $baseline.snapshotReceiptSha256 -cne $receipt.snapshotReceiptSha256 -or $baseline.files.Count -ne 11 -or (($baseline.files.file|Sort-Object)-join '|') -cne (($dbs|Sort-Object)-join '|') -or ($baseline.files.bytes|Measure-Object -Sum).Sum -ne $receipt.bytes -or ($baseline.files.tables.rows|Measure-Object -Sum).Sum -ne $receipt.rows) {throw 'BASELINE_BINDING'}
    foreach ($file in $baseline.files) {if ($file.bytes -lt 512 -or $file.bytes -gt 16MB) {throw 'BASELINE_LIMIT'}}
    $envelope=$metadata.keyEnvelope
    Exact-Fields $envelope @('binding','expectedKeys','trustedSha256')
    if ($envelope.binding.generation -cne $generation -or $envelope.binding.sourceSha -cne $sourceSha -or $envelope.trustedSha256 -cne $receipt.keyEnvelopeSha256 -or $envelope.expectedKeys.Count -ne 3 -or (($envelope.expectedKeys | ForEach-Object {$_.family+':'+$_.generation} | Sort-Object)-join '|') -cne 'billing:billing-current|reports:reports-current|results:results-current') {throw 'ENVELOPE_BINDING'}
    # Pure public-data validation. Match the producer's complete metadata schema,
    # use JSON.stringify canonicalization like the committed TS implementation,
    # and finish BEFORE creating output or allowing the restore to read keys.
    $phase = 'STRICT_METADATA'
    $validator = @'
'use strict';
const {createHash}=require('node:crypto');
const sha=value=>createHash('sha256').update(value).digest('hex');
const ok=value=>{if(!value)throw Error('INVALID')};
const exact=(o,keys)=>ok(o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).sort().join('|')===[...keys].sort().join('|'));
const digest=value=>ok(typeof value==='string'&&/^[a-f0-9]{64}$/.test(value));
const integer=(v,max=Number.MAX_SAFE_INTEGER)=>ok(Number.isSafeInteger(v)&&v>=0&&v<=max);
const equal=(a,b)=>ok(JSON.stringify(a)===JSON.stringify(b));
const list=(v,max)=>ok(Array.isArray(v)&&v.length<=max);
const chunks=[];let count=0;
process.stdin.on('data',b=>{count+=b.length;if(count>262144){process.exit(1)}chunks.push(b)});
process.stdin.on('end',()=>{try{
 const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 const m=JSON.parse(Buffer.from(input.metadataBase64,'base64').toString('utf8'));
 const r=JSON.parse(Buffer.from(input.receiptBase64,'base64').toString('utf8'));
 const generation=input.generation, sourceSha='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
 ok(typeof generation==='string'&&/^pc-[a-z0-9-]{1,60}$/.test(generation));
 const dbs=['account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions'].map(x=>x+'.sqlite');
 exact(r,['status','generation','sourceSha','metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','keyEnvelopeSha256','databaseCount','dataKeyCount','bytes','rows','archiveBytes','archiveSha256']);
 ok(r.status==='ACCOUNT_PACKAGE_ENCRYPTED'&&r.generation===generation&&r.sourceSha===sourceSha&&r.databaseCount===11&&r.dataKeyCount===3);
 for(const field of ['metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','keyEnvelopeSha256','archiveSha256'])digest(r[field]);
 integer(r.bytes,64*1024*1024);integer(r.archiveBytes,64*1024*1024);integer(r.rows,100000000);ok(r.bytes>0&&r.archiveBytes>0);
 exact(m,['version','role','generation','sourceSha','capture','baseline','trustedBaselineSha256','trustedReceiptSha256','keyEnvelope','limitations']);
 ok(m.version===1&&m.role==='account'&&m.generation===generation&&m.sourceSha===sourceSha&&m.trustedBaselineSha256===r.baselineSha256&&m.trustedReceiptSha256===r.snapshotReceiptSha256);
 const b=m.baseline;exact(b,['version','generation','sourceSha','snapshotReceiptSha256','files']);
 ok(b.version===1&&b.generation===generation&&b.sourceSha===sourceSha&&b.snapshotReceiptSha256===r.snapshotReceiptSha256);list(b.files,11);ok(b.files.length===11);
 equal(b.files.map(f=>f.file).sort(),dbs);let bytes=0,rows=0;
 for(const f of b.files){exact(f,['file','bytes','sha256','schemaSha256','tables']);integer(f.bytes,16*1024*1024);ok(f.bytes>=512);digest(f.sha256);digest(f.schemaSha256);list(f.tables,4096);bytes+=f.bytes;
  for(const t of f.tables){exact(t,['table','rows']);ok(typeof t.table==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(t.table));integer(t.rows);rows+=t.rows;integer(rows,100000000)}
  ok(new Set(f.tables.map(t=>t.table.toLowerCase())).size===f.tables.length);
 }
 ok(bytes===r.bytes&&rows===r.rows);
 const canonical=['snapshot-restore-baseline-v1',generation,sourceSha,b.snapshotReceiptSha256,[...b.files].sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0).map(f=>[f.file,f.bytes,f.sha256,f.schemaSha256,[...f.tables].sort((a,b)=>a.table<b.table?-1:a.table>b.table?1:0).map(t=>[t.table,t.rows])])];
 ok(sha(JSON.stringify(canonical))===r.baselineSha256);
 const e=m.keyEnvelope;exact(e,['binding','expectedKeys','trustedSha256']);exact(e.binding,['generation','sourceSha','inventorySha256']);
 ok(e.binding.generation===generation&&e.binding.sourceSha===sourceSha&&e.trustedSha256===r.keyEnvelopeSha256);
 ok(e.binding.inventorySha256===sha(JSON.stringify({role:'account',sourceSha,files:dbs})));
 list(e.expectedKeys,3);ok(e.expectedKeys.length===3);
 for(const k of e.expectedKeys){exact(k,['family','generation']);ok(typeof k.family==='string'&&k.generation===k.family+'-current')}
 equal(e.expectedKeys.map(k=>k.family).sort(),['billing','reports','results']);
 const flags=['allWriterFenceProven','twoServiceBarrierProven','auxiliaryHistoryBackedUp','authPublisherCredentialsBackedUp','restoreActivationAuthorized'];
 exact(m.limitations,flags);for(const name of flags)ok(m.limitations[name]===false);
 exact(m.capture,['receipt','receiptSha256']);ok(m.capture.receiptSha256===r.captureReceiptSha256);
 const c=m.capture.receipt;
 exact(c,['version','provenance','mode','role','generation','serviceId','deploymentSha','instanceId','files','observedVersions','sourceDbWalBytesUnchanged','shmBytesUnchanged','protectedContainersExcluded','auxiliaryNotBackedUp','allWriterFenceProven','externalSettlementProven','twoServiceBarrierProven','fullDataAndKeyBackupComplete','restoreActivationAuthorized','productionApproval']);
 ok(sha(JSON.stringify(c))===r.captureReceiptSha256);
 ok(c.version===1&&c.provenance==='OBSERVED_SINGLE_SERVICE_QUIET_WINDOW'&&c.mode===(input.synthetic?'synthetic-only':'linux-private')&&c.role==='account'&&c.generation===generation&&c.serviceId==='srv-db9j7ndg1s2s738ts8mg'&&c.deploymentSha===sourceSha);
 ok(input.synthetic?c.instanceId===null:typeof c.instanceId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(c.instanceId));
 ok(c.sourceDbWalBytesUnchanged===true&&c.shmBytesUnchanged==='NOT_ASSERTED_READER_MARKS_MAY_CHANGE');equal(c.protectedContainersExcluded,['secrets']);
 for(const name of ['allWriterFenceProven','externalSettlementProven','twoServiceBarrierProven','fullDataAndKeyBackupComplete','restoreActivationAuthorized','productionApproval'])ok(c[name]===false);
 list(c.files,11);ok(c.files.length===11);equal(c.files.map(f=>f.file).sort(),dbs);
 for(const f of c.files){exact(f,['file','bytes','sha256','schemaSha256']);const expected=b.files.find(x=>x.file===f.file);ok(expected&&f.bytes===expected.bytes&&f.sha256===expected.sha256&&f.schemaSha256===expected.schemaSha256)}
 list(c.observedVersions,11);ok(c.observedVersions.length===11);equal(c.observedVersions.map(v=>v.file).sort(),dbs);
 for(const v of c.observedVersions){exact(v,['file','before','after','readerProvenance']);integer(v.before);ok(v.before===v.after);ok(['SOURCE_CONNECTION','VERIFIED_PRIVATE_COPY'].includes(v.readerProvenance))}
 list(c.auxiliaryNotBackedUp,3);ok(c.auxiliaryNotBackedUp.length===3);
 equal(c.auxiliaryNotBackedUp.map(a=>a.name).sort(),['closed-beta-rollback-20261019.json','closed-beta-verification-20261019.json','credit-pack-backup-20261025-1792914986633']);
 for(const a of c.auxiliaryNotBackedUp){ok(a.inPlacePreserved===true&&a.backedUp===false);if(a.name==='credit-pack-backup-20261025-1792914986633'){
  exact(a,['name','kind','immediateChildren','metadataSha256','inPlacePreserved','observation','contentsRead','recursiveScan','recursiveContentsUnchanged','backedUp']);ok(a.kind==='directory'&&a.observation==='IMMEDIATE_METADATA_UNCHANGED_ONLY'&&a.contentsRead===false&&a.recursiveScan===false&&a.recursiveContentsUnchanged==='NOT_ASSERTED');integer(a.immediateChildren,64);digest(a.metadataSha256);
 }else{exact(a,['name','kind','bytes','sha256','inPlacePreserved','observation','backedUp']);ok(a.kind==='file'&&a.observation==='BYTES_AND_METADATA_UNCHANGED');integer(a.bytes,16*1024*1024);digest(a.sha256)}}
 process.stdout.write('{"ok":true}');
 }catch{process.stdout.write('{"ok":false}');process.exitCode=1}});
'@
    $node=(Get-Command node -CommandType Application|Select-Object -First 1).Source
    $start=[Diagnostics.ProcessStartInfo]::new($node);$start.UseShellExecute=$false;$start.CreateNoWindow=$true
    $start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
    $start.ArgumentList.Add('--max-old-space-size=64');$start.ArgumentList.Add('-e');$start.ArgumentList.Add($validator)
    $start.Environment.Clear();$start.Environment['SystemRoot']=[Environment]::GetFolderPath('Windows');$start.Environment['WINDIR']=$start.Environment['SystemRoot'];$start.Environment['PATH']=Join-Path $start.Environment['SystemRoot'] 'System32'
    $process=[Diagnostics.Process]::new();$process.StartInfo=$start;$started=$false
    try {
        $started=$process.Start();if(-not $started){throw 'VALIDATOR_START'}
        $stdout=$process.StandardOutput.ReadToEndAsync();$stderr=$process.StandardError.ReadToEndAsync()
        $payload=@{metadataBase64=[Convert]::ToBase64String($members['account/metadata.json']);receiptBase64=[Convert]::ToBase64String($receiptBytes);generation=$generation;synthetic=($ExecutionMode -ceq 'synthetic-only')}
        $process.StandardInput.Write(($payload|ConvertTo-Json -Compress));$process.StandardInput.Close()
        if(-not $process.WaitForExit(10000)){throw 'VALIDATOR_TIMEOUT'}
        if($process.ExitCode -ne 0 -or $stdout.GetAwaiter().GetResult() -cne '{"ok":true}' -or $stderr.GetAwaiter().GetResult() -cne ''){throw 'STRICT_METADATA'}
    } finally {if($started -and -not $process.HasExited){$process.Kill($true);$process.WaitForExit()};$process.Dispose()}
    # The committed restore wrapper authenticates the key envelope and complete
    # encrypted snapshot separately. This intake never reads keys or plaintext.
    $roleDirectory=Join-Path $destination 'account'; $snapshotDirectory=Join-Path $roleDirectory 'snapshot'
    $request=[ordered]@{generation=$generation;role='account';directory=$snapshotDirectory;outputDirectory=(Join-Path (Join-Path $restoreRoot $generation) 'account');root=$restoreRoot;keyFile=$keyFile;baseline=$baseline;trustedBaselineSha256=$receipt.baselineSha256;trustedReceiptSha256=$receipt.snapshotReceiptSha256;limits=@{maxFileBytes=16MB;maxTotalBytes=64MB;timeoutMs=300000};keyEnvelope=@{file=(Join-Path $roleDirectory 'keys.enc');binding=$envelope.binding;expectedKeys=$envelope.expectedKeys;trustedSha256=$receipt.keyEnvelopeSha256}}
    $requestBytes=[Text.UTF8Encoding]::new($false).GetBytes(($request|ConvertTo-Json -Depth 32 -Compress))
    if ($requestBytes.Length -gt 131072) {throw 'REQUEST_SIZE'}
    $phase = 'CREATE_NEW'
    foreach ($directory in @($destination,$roleDirectory,$snapshotDirectory)) {New-RecoveryPrivateDirectory $directory; $leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($directory))}
    foreach ($name in $expected) {Write-NewPrivate (Join-Path $destination $name.Replace('/','\')) $members[$name]}
    $requestFile=Join-Path $destination 'account-restore-request.json'
    Write-NewPrivate $requestFile $requestBytes
    Write-NewPrivate (Join-Path $destination 'independent-server-receipt.json') $receiptBytes
    foreach ($directory in @($destination,$roleDirectory,$snapshotDirectory)) {Assert-RecoveryPrivateDirectory $directory}
    [ordered]@{status='ACCOUNT_CIPHERTEXT_RECEIVED_HASH_VERIFIED';generation=$generation;databaseCount=11;dataKeyCount=3;archiveSha256=$receipt.archiveSha256;requestFile=$requestFile;requestSha256=(Hash-Bytes $requestBytes);executionMode=$ExecutionMode;restoreExecuted=$false;keysRead=$false;applicationStarted=$false;osIsolation=$false}|ConvertTo-Json -Compress
} catch {
    [ordered]@{status='STOP';code='ACCOUNT_INTAKE_FAILED';phase=$phase;partialPreserved=$true;restoreExecuted=$false;keysRead=$false}|ConvertTo-Json -Compress
    exit 1
} finally {
    if ($null -ne $zip) {$zip.Dispose()}; if ($null -ne $archiveStream) {$archiveStream.Dispose()}
    for ($i=$leases.Count-1;$i -ge 0;$i--) {$leases[$i].Dispose()}
}
