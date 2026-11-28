[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$ArchiveFile,
    [Parameter(Mandatory)][string]$ReceiptFile,
    [Parameter(Mandatory)][string]$TrustedReceiptFileSha256,
    [ValidateSet('windows-private','synthetic-only')][string]$ExecutionMode = 'windows-private',
    [string]$SyntheticBackupRoot
)
$ErrorActionPreference = 'Stop'
$leases = [Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$archiveStream = $null; $zip = $null; $phase = 'INPUT'
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $TrustedReceiptFileSha256 -cnotmatch '^[a-f0-9]{64}$') {throw 'INPUT'}
    $generation = 'pc-20261116t020530-451a828b'
    $sourceSha = '2c7e5c970cdf95a587178ed988dee1d6b2ada609'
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
    $approvedReceipt = if ($ExecutionMode -ceq 'synthetic-only') {Join-Path $backupRoot 'public-server-receipt.json'} else {[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../artifacts/gateway-intake-ready-20261116/public-server-receipt.json'))}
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
    $archiveChain=[Collections.Generic.List[string]]::new();$at=[IO.Path]::GetDirectoryName($ArchiveFile)
    while($at -cne $backupRoot){$archiveChain.Add($at);$at=[IO.Path]::GetDirectoryName($at)}
    for($i=$archiveChain.Count-1;$i -ge 0;$i--){$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($archiveChain[$i]));Assert-RecoveryPrivateDirectory $archiveChain[$i]}
    $destination = Join-Path $backupRoot $generation
    if (Test-Path -LiteralPath $destination) { $leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($destination)); Assert-RecoveryPrivateDirectory $destination }
    $roleDirectory=Join-Path $destination 'gateway';$snapshotDirectory=Join-Path $roleDirectory 'snapshot';$supplementalDirectory=Join-Path $roleDirectory 'supplemental'
    $requestFile=Join-Path $destination 'gateway-restore-request.json'
    $receiptOutput=Join-Path $destination 'gateway-independent-server-receipt.json'
    foreach($path in @($roleDirectory,$requestFile,$receiptOutput)) {if(Test-Path -LiteralPath $path){throw 'DESTINATION_EXISTS'}}
    $phase = 'INDEPENDENT_RECEIPT'
    $receiptBytes = Read-Bounded $ReceiptFile 8192 $false
    if ((Hash-Bytes $receiptBytes) -cne $TrustedReceiptFileSha256) {throw 'RECEIPT_HASH'}
    $receipt = [Text.UTF8Encoding]::new($false,$true).GetString($receiptBytes) | ConvertFrom-Json -AsHashtable
    Exact-Fields $receipt @('status','generation','sourceSha','metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','supplementalReceiptSha256','databaseCount','dataKeyCount','bytes','rows','supplementalFileCount','supplementalBytes','archiveBytes','archiveSha256')
    if ($receipt.status -cne 'GATEWAY_PACKAGE_ENCRYPTED' -or $receipt.generation -cne $generation -or $receipt.sourceSha -cne $sourceSha -or $receipt.databaseCount -ne 1 -or $receipt.dataKeyCount -ne 0 -or $receipt.supplementalFileCount -ne 4 -or $receipt.supplementalBytes -ne 65880) {throw 'RECEIPT_BINDING'}
    foreach ($name in @('metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','supplementalReceiptSha256','archiveSha256')) {if ($receipt[$name] -cnotmatch '^[a-f0-9]{64}$') {throw 'RECEIPT_DIGEST'}}
    foreach ($name in @('bytes','archiveBytes','rows')) {if ($receipt[$name] -isnot [long] -and $receipt[$name] -isnot [int]) {throw 'RECEIPT_COUNT'}}
    if ($receipt.bytes -lt 1 -or $receipt.bytes -gt 64MB -or $receipt.archiveBytes -lt 1 -or $receipt.archiveBytes -gt 64MB -or $receipt.rows -lt 0 -or $receipt.rows -gt 100000000) {throw 'RECEIPT_LIMIT'}
    $phase = 'ARCHIVE'
    $archiveBytes = Read-Bounded $ArchiveFile 64MB $true
    if ($archiveBytes.Length -ne $receipt.archiveBytes -or (Hash-Bytes $archiveBytes) -cne $receipt.archiveSha256) {throw 'ARCHIVE_HASH'}
    $archiveStream = [IO.MemoryStream]::new($archiveBytes,$false)
    $zip = [IO.Compression.ZipArchive]::new($archiveStream,[IO.Compression.ZipArchiveMode]::Read,$true)
    $expected = @('gateway/metadata.json','gateway/snapshot/complete.json','gateway/snapshot/manifest.enc','gateway/snapshot/0000.enc','gateway/supplemental/complete.json','gateway/supplemental/manifest.enc')
    $expected += @(0..3 | ForEach-Object {'gateway/supplemental/{0:d4}.enc' -f $_})
    if ($zip.Entries.Count -ne 10 -or (($zip.Entries.FullName | Sort-Object) -join '|') -cne (($expected | Sort-Object) -join '|')) {throw 'MEMBER_SET'}
    $members = @{}; $total = 0L
    foreach ($entry in $zip.Entries) {
        $limit = if ($entry.FullName -ceq 'gateway/metadata.json') {131072} elseif ($entry.FullName.EndsWith('/complete.json')) {256} elseif ($entry.FullName.EndsWith('/manifest.enc')) {65536} elseif($entry.FullName.StartsWith('gateway/supplemental/')) {32768+28} else {16MB+28}
        if ($entry.Length -lt 1 -or $entry.Length -gt $limit -or $entry.CompressedLength -ne $entry.Length -or $members.ContainsKey($entry.FullName)) {throw 'MEMBER_LIMIT'}
        $unixType = ($entry.ExternalAttributes -shr 16) -band 0xF000
        if ($unixType -notin @(0,0x8000) -or ($entry.ExternalAttributes -band 0x400)) {throw 'MEMBER_TYPE'}
        $total += $entry.Length; if ($total -gt 64MB) {throw 'TOTAL_LIMIT'}
        $s = $entry.Open()
        try {$b = [byte[]]::new($entry.Length); $s.ReadExactly($b,0,$b.Length); if ($s.ReadByte() -ne -1) {throw 'MEMBER_LENGTH'}; $members[$entry.FullName]=$b} finally {$s.Dispose()}
    }
    if ((Hash-Bytes $members['gateway/metadata.json']) -cne $receipt.metadataSha256 -or (Hash-Bytes $members['gateway/supplemental/complete.json']) -cne $receipt.supplementalReceiptSha256 -or (Hash-Bytes $members['gateway/snapshot/complete.json']) -cne $receipt.snapshotReceiptSha256) {throw 'MEMBER_DIGEST'}
    $phase = 'METADATA'
    $metadata = [Text.UTF8Encoding]::new($false,$true).GetString($members['gateway/metadata.json']) | ConvertFrom-Json -AsHashtable
    $baseline=$metadata.baseline
    foreach($part in @('snapshot','supplemental')) {
        $complete=[Text.UTF8Encoding]::new($false,$true).GetString($members['gateway/'+$part+'/complete.json'])|ConvertFrom-Json -AsHashtable
        Exact-Fields $complete @('version','manifestSha256')
        if($complete.version -isnot [long] -and $complete.version -isnot [int]){throw 'COMPLETE_VERSION'}
        if($complete.version -ne 1 -or $complete.manifestSha256 -cne (Hash-Bytes $members['gateway/'+$part+'/manifest.enc'])){throw 'COMPLETE_BINDING'}
    }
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
 const generation='pc-20261116t020530-451a828b', sourceSha='2c7e5c970cdf95a587178ed988dee1d6b2ada609';
 const dbs=['gateway.sqlite'];
 exact(r,['status','generation','sourceSha','metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','supplementalReceiptSha256','databaseCount','dataKeyCount','bytes','rows','supplementalFileCount','supplementalBytes','archiveBytes','archiveSha256']);
 ok(r.status==='GATEWAY_PACKAGE_ENCRYPTED'&&r.generation===generation&&r.sourceSha===sourceSha&&r.databaseCount===1&&r.dataKeyCount===0&&r.supplementalFileCount===4&&r.supplementalBytes===65880);
 for(const field of ['metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','supplementalReceiptSha256','archiveSha256'])digest(r[field]);
 integer(r.bytes,64*1024*1024);integer(r.archiveBytes,64*1024*1024);integer(r.rows,100000000);ok(r.bytes>0&&r.archiveBytes>0);
 exact(m,['version','role','generation','sourceSha','capture','baseline','trustedBaselineSha256','trustedReceiptSha256','supplemental','limitations']);
 ok(m.version===1&&m.role==='gateway'&&m.generation===generation&&m.sourceSha===sourceSha&&m.trustedBaselineSha256===r.baselineSha256&&m.trustedReceiptSha256===r.snapshotReceiptSha256);
 const b=m.baseline;exact(b,['version','generation','sourceSha','snapshotReceiptSha256','files']);
 ok(b.version===1&&b.generation===generation&&b.sourceSha===sourceSha&&b.snapshotReceiptSha256===r.snapshotReceiptSha256);list(b.files,1);ok(b.files.length===1);
 equal(b.files.map(f=>f.file).sort(),dbs);let bytes=0,rows=0;
 for(const f of b.files){exact(f,['file','bytes','sha256','schemaSha256','tables']);integer(f.bytes,16*1024*1024);ok(f.bytes>=512);digest(f.sha256);digest(f.schemaSha256);list(f.tables,4096);bytes+=f.bytes;
  for(const t of f.tables){exact(t,['table','rows']);ok(typeof t.table==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,127}$/.test(t.table));integer(t.rows);rows+=t.rows;integer(rows,100000000)}
  ok(new Set(f.tables.map(t=>t.table.toLowerCase())).size===f.tables.length);
 }
 ok(bytes===r.bytes&&rows===r.rows);
 const canonical=['snapshot-restore-baseline-v1',generation,sourceSha,b.snapshotReceiptSha256,[...b.files].sort((a,b)=>a.file<b.file?-1:a.file>b.file?1:0).map(f=>[f.file,f.bytes,f.sha256,f.schemaSha256,[...f.tables].sort((a,b)=>a.table<b.table?-1:a.table>b.table?1:0).map(t=>[t.table,t.rows])])];
 ok(sha(JSON.stringify(canonical))===r.baselineSha256);
 const s=m.supplemental;exact(s,['version','classification','trustedReceiptSha256','fileCount','plaintextBytes','files']);
 ok(s.version===1&&s.classification==='OPAQUE_BYTES_PRESERVED_NOT_SEMANTIC_RECOVERY'&&s.trustedReceiptSha256===r.supplementalReceiptSha256&&s.fileCount===4&&s.plaintextBytes===65880);list(s.files,4);ok(s.files.length===4);
 const approved=[['owner09a.enc','owner09a.enc',344,'UNKNOWN'],['backups/p5-03b-mock-20260923.sqlite','historical.sqlite',32768,'HISTORICAL_BACKUP'],['backups/p5-03b-mock-20260923.sqlite-wal','historical.sqlite-wal',0,'HISTORICAL_BACKUP'],['backups/p5-03b-mock-20260923.sqlite-shm','historical.sqlite-shm',32768,'HISTORICAL_BACKUP']];
 for(let i=0;i<4;i++){const f=s.files[i];exact(f,['originalPath','file','bytes','sha256','purpose']);equal([f.originalPath,f.file,f.bytes,f.purpose],approved[i]);digest(f.sha256);if(f.bytes===0)ok(f.sha256===sha(''))}
 const flags=['allWriterFenceProven','twoServiceBarrierProven','authProviderCredentialsBackedUp','restoreActivationAuthorized','supplementalSemanticRecoveryVerified'];
 exact(m.limitations,flags);for(const name of flags)ok(m.limitations[name]===false);
 exact(m.capture,['receipt','receiptSha256']);ok(m.capture.receiptSha256===r.captureReceiptSha256);
 const c=m.capture.receipt;
 exact(c,['version','provenance','mode','role','generation','serviceId','deploymentSha','instanceId','files','observedVersions','sourceDbWalBytesUnchanged','shmBytesUnchanged','protectedContainersExcluded','auxiliaryNotBackedUp','allWriterFenceProven','externalSettlementProven','twoServiceBarrierProven','fullDataAndKeyBackupComplete','restoreActivationAuthorized','productionApproval']);
 ok(sha(JSON.stringify(c))===r.captureReceiptSha256);
 ok(c.version===1&&c.provenance==='OBSERVED_SINGLE_SERVICE_QUIET_WINDOW'&&c.mode===(input.synthetic?'synthetic-only':'linux-private')&&c.role==='gateway'&&c.generation===generation&&c.serviceId==='srv-dapr62s9v7es739l8ejg'&&c.deploymentSha===sourceSha);
 ok(input.synthetic?c.instanceId===null:typeof c.instanceId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(c.instanceId));
 ok(c.sourceDbWalBytesUnchanged===true&&c.shmBytesUnchanged==='NOT_ASSERTED_READER_MARKS_MAY_CHANGE');equal(c.protectedContainersExcluded,[]);
 for(const name of ['allWriterFenceProven','externalSettlementProven','twoServiceBarrierProven','fullDataAndKeyBackupComplete','restoreActivationAuthorized','productionApproval'])ok(c[name]===false);
 list(c.files,1);ok(c.files.length===1);equal(c.files.map(f=>f.file).sort(),dbs);
 for(const f of c.files){exact(f,['file','bytes','sha256','schemaSha256']);const expected=b.files.find(x=>x.file===f.file);ok(expected&&f.bytes===expected.bytes&&f.sha256===expected.sha256&&f.schemaSha256===expected.schemaSha256)}
 list(c.observedVersions,1);ok(c.observedVersions.length===1);equal(c.observedVersions.map(v=>v.file).sort(),dbs);
 for(const v of c.observedVersions){exact(v,['file','before','after','readerProvenance']);integer(v.before);ok(v.before===v.after);ok(['SOURCE_CONNECTION','VERIFIED_PRIVATE_COPY'].includes(v.readerProvenance))}
 list(c.auxiliaryNotBackedUp,2);ok(c.auxiliaryNotBackedUp.length===2);equal(c.auxiliaryNotBackedUp.map(a=>a.name),['backups','owner09a.enc']);
 const directory=c.auxiliaryNotBackedUp[0];exact(directory,['name','kind','immediateChildren','metadataSha256','inPlacePreserved','observation','contentsRead','recursiveScan','recursiveContentsUnchanged','backedUp']);
 ok(directory.kind==='directory'&&directory.immediateChildren===3&&directory.inPlacePreserved===true&&directory.observation==='IMMEDIATE_METADATA_UNCHANGED_ONLY'&&directory.contentsRead===false&&directory.recursiveScan===false&&directory.recursiveContentsUnchanged==='NOT_ASSERTED'&&directory.backedUp===false);digest(directory.metadataSha256);
 const opaque=c.auxiliaryNotBackedUp[1];exact(opaque,['name','kind','bytes','sha256','inPlacePreserved','observation','backedUp']);
 ok(opaque.kind==='file'&&opaque.bytes===344&&opaque.sha256===s.files[0].sha256&&opaque.inPlacePreserved===true&&opaque.observation==='BYTES_AND_METADATA_UNCHANGED'&&opaque.backedUp===false);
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
        $payload=@{metadataBase64=[Convert]::ToBase64String($members['gateway/metadata.json']);receiptBase64=[Convert]::ToBase64String($receiptBytes);synthetic=($ExecutionMode -ceq 'synthetic-only')}
        $process.StandardInput.Write(($payload|ConvertTo-Json -Compress));$process.StandardInput.Close()
        if(-not $process.WaitForExit(10000)){throw 'VALIDATOR_TIMEOUT'}
        if($process.ExitCode -ne 0 -or $stdout.GetAwaiter().GetResult() -cne '{"ok":true}' -or $stderr.GetAwaiter().GetResult() -cne ''){throw 'STRICT_METADATA'}
    } finally {if($started -and -not $process.HasExited){$process.Kill($true);$process.WaitForExit()};$process.Dispose()}
    # SQLite restore authenticates only the current snapshot. Supplemental bytes
    # remain separately encrypted and are not a semantic recovery claim.
    if($members['gateway/snapshot/0000.enc'].Length -ne $baseline.files[0].bytes+28){throw 'SNAPSHOT_LENGTH'}
    for($i=0;$i -lt 4;$i++) {if($members[('gateway/supplemental/{0:d4}.enc' -f $i)].Length -ne $metadata.supplemental.files[$i].bytes+28){throw 'SUPPLEMENTAL_LENGTH'}}
    $request=[ordered]@{generation=$generation;role='gateway';directory=$snapshotDirectory;outputDirectory=(Join-Path (Join-Path $restoreRoot $generation) 'gateway');root=$restoreRoot;keyFile=$keyFile;baseline=$baseline;trustedBaselineSha256=$receipt.baselineSha256;trustedReceiptSha256=$receipt.snapshotReceiptSha256;limits=@{maxFileBytes=16MB;maxTotalBytes=64MB;timeoutMs=300000}}
    $requestBytes=[Text.UTF8Encoding]::new($false).GetBytes(($request|ConvertTo-Json -Depth 32 -Compress))
    if ($requestBytes.Length -gt 131072) {throw 'REQUEST_SIZE'}
    $phase = 'CREATE_NEW'
    if(-not (Test-Path -LiteralPath $destination)){New-RecoveryPrivateDirectory $destination;$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($destination))}
    foreach ($directory in @($roleDirectory,$snapshotDirectory,$supplementalDirectory)) {New-RecoveryPrivateDirectory $directory; $leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($directory))}
    foreach ($name in $expected) {Write-NewPrivate (Join-Path $destination $name.Replace('/','\')) $members[$name]}
    Write-NewPrivate $requestFile $requestBytes
    Write-NewPrivate $receiptOutput $receiptBytes
    foreach ($directory in @($destination,$roleDirectory,$snapshotDirectory,$supplementalDirectory)) {Assert-RecoveryPrivateDirectory $directory}
    [ordered]@{status='GATEWAY_CIPHERTEXT_RECEIVED_HASH_VERIFIED';generation=$generation;databaseCount=1;dataKeyCount=0;supplementalFileCount=4;supplementalBytes=65880;supplementalAuthenticated=$false;supplementalSemanticRecoveryVerified=$false;existingAccountPreserved=$true;archiveSha256=$receipt.archiveSha256;requestFile=$requestFile;requestSha256=(Hash-Bytes $requestBytes);executionMode=$ExecutionMode;restoreExecuted=$false;keysRead=$false;applicationStarted=$false;osIsolation=$false}|ConvertTo-Json -Compress
} catch {
    [ordered]@{status='STOP';code='GATEWAY_INTAKE_FAILED';phase=$phase;partialPreserved=$true;restoreExecuted=$false;keysRead=$false}|ConvertTo-Json -Compress
    exit 1
} finally {
    if ($null -ne $zip) {$zip.Dispose()}; if ($null -ne $archiveStream) {$archiveStream.Dispose()}
    for ($i=$leases.Count-1;$i -ge 0;$i--) {$leases[$i].Dispose()}
}
