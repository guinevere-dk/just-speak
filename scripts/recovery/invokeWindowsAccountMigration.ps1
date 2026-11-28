[CmdletBinding()]
param(
    [ValidateSet('windows-private','synthetic-only')][string]$ExecutionMode='windows-private',
    [Parameter(Mandatory)][string]$AttemptId,
    [Parameter(Mandatory)][long]$NowMs,
    [string]$SyntheticArea,
    [string]$SyntheticChildFile,
    [string]$SyntheticChildSha256,
    [int]$SyntheticDeadlineMs=360000
)
$ErrorActionPreference='Stop';$phase='INPUT';$process=$null;$started=$false
$keyBytes=$null;$snapshot=$null;$wrapping=$null;$frame=$null
$leases=[Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$locked=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
$streams=[Collections.Generic.List[IO.FileStream]]::new()
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if(-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $AttemptId -cnotmatch '^[a-f0-9]{32}$' -or
        $NowMs -lt 1793491200000 -or $NowMs -ge 1796050800000){throw 'INPUT'}
    $generation='pc-20261116t020530-451a828b';$oldSource='4e1b54c6ebf53bd7ef6f347be3e65441c829563e'
    $workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $restoreRoot='C:\MyOPIcRestoreChecks';$cipherRoot='C:\MyOPIcBackups\server';$keyRoot='C:\MyOPIcRecoveryKeys'
    $receiptFile=Join-Path $workspace 'artifacts/account-intake-ready-20261116/public-server-receipt.json'
    $receiptPin='bc6aebdb9715f560bb3f2366891b90607bbe87ceee7e449beb47957cc09e63d7'
    $metadataPin='0b93653d086d631613a635c5a568c15867ef466f1c4d5a5e691a0b685852704f'
    $restorePin='7f2ba0cdacdaf11283855edbc73c4d3aaf11c6f5a19a6f9ab8973dc144d7afed'
    $childFile=Join-Path $PSScriptRoot 'rehearseRestoredAccountMigration.cjs'
    # Reviewed copy-only child; never substitute an unpinned actual-mode program.
    $childPin='7fab845d6087304041137fa23304896b992b4ed5c8653564d27766a8e7d093a2'
    $deadlineMs=360000
    function Hash([byte[]]$bytes){[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()}
    function Canonical([string]$value){
        if($value -cnotmatch '^[A-Z]:\\' -or $value.Substring(2).Contains(':') -or $value -cne [IO.Path]::GetFullPath($value) -or
            @($value.Substring(3).Split('\')|Where-Object {$_ -match '[. ]$' -or $_ -ceq '.' -or $_ -ceq '..'}).Count){throw 'PATH'}
    }
    function Lock-Chain([string]$directory){
        Canonical $directory;$chain=[Collections.Generic.List[string]]::new()
        for($at=$directory;$null -ne $at;$at=[IO.Path]::GetDirectoryName($at)){$chain.Add($at)}
        for($i=$chain.Count-1;$i -ge 0;$i--){if($locked.Add($chain[$i])){$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($chain[$i]))}}
    }
    function Open-Held([string]$file,[long]$maximum,[bool]$private){
        Canonical $file;$handle=[MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($file)
        $stream=[IO.FileStream]::new($handle,[IO.FileAccess]::Read,65536,$false);$streams.Add($stream)
        if($private){Assert-PcRecoveryKeyFileAcl $stream}
        if($stream.Length -lt 1 -or $stream.Length -gt $maximum){throw 'SIZE'}
        [pscustomobject]@{stream=$stream;identity=[MyOPIc.RecoveryKeyFileV1]::Identity($handle,$false);length=$stream.Length}
    }
    function Read-Held($held){$held.stream.Position=0;$bytes=[byte[]]::new($held.length);$held.stream.ReadExactly($bytes,0,$bytes.Length);return ,$bytes}
    function Hash-Held($held){
        if($held.stream.Length -ne $held.length -or [MyOPIc.RecoveryKeyFileV1]::Identity($held.stream.SafeFileHandle,$false) -cne $held.identity){throw 'FILE_CHANGED'}
        $held.stream.Position=0;[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($held.stream)).ToLowerInvariant()
    }
    if($ExecutionMode -ceq 'synthetic-only'){
        Canonical $SyntheticArea
        if([IO.Path]::GetDirectoryName($SyntheticArea) -cne (Join-Path $workspace 'artifacts') -or [IO.Path]::GetFileName($SyntheticArea) -cnotmatch '^account-migration-test-[a-f0-9]{32}$' -or $SyntheticDeadlineMs -lt 50 -or $SyntheticDeadlineMs -gt 360000){throw 'SYNTHETIC_SCOPE'}
        Lock-Chain $SyntheticArea;Assert-RecoveryPrivateDirectory $SyntheticArea
        $restoreRoot=Join-Path $SyntheticArea 'restore';$cipherRoot=Join-Path $SyntheticArea 'server';$keyRoot=Join-Path $SyntheticArea 'keys'
        $receiptFile=Join-Path $SyntheticArea 'public-server-receipt.json';$deadlineMs=$SyntheticDeadlineMs
        $pins=([Text.UTF8Encoding]::new($false,$true).GetString((Read-Held (Open-Held (Join-Path $SyntheticArea 'fixture-pins.json') 4096 $true)))|ConvertFrom-Json -AsHashtable)
        if(($pins.Keys|Sort-Object)-join '|' -cne 'metadataSha256|receiptSha256|restoreSha256'){throw 'FIXTURE_PINS'}
        $receiptPin=$pins.receiptSha256;$metadataPin=$pins.metadataSha256;$restorePin=$pins.restoreSha256
        if($SyntheticChildFile){
            if($SyntheticChildFile -cne (Join-Path $SyntheticArea 'child.cjs') -or $SyntheticChildSha256 -cnotmatch '^[a-f0-9]{64}$'){throw 'SYNTHETIC_CHILD'}
            $childFile=$SyntheticChildFile;$childPin=$SyntheticChildSha256
        }elseif($SyntheticChildSha256){throw 'SYNTHETIC_CHILD'}
    }elseif($SyntheticArea -or $SyntheticChildFile -or $SyntheticChildSha256 -or $SyntheticDeadlineMs -ne 360000){throw 'PRODUCTION_SCOPE'}
    foreach($pin in @($receiptPin,$metadataPin,$restorePin,$childPin)){if($pin -cnotmatch '^[a-f0-9]{64}$'){throw 'SOURCE_PIN'}}
    $sourceRole=Join-Path (Join-Path $restoreRoot $generation) 'account';$sourceDirectory=Join-Path $sourceRole 'data'
    $cipherRole=Join-Path (Join-Path $cipherRoot $generation) 'account'
    $attempt=Join-Path $restoreRoot ('account-migration-e070fde-'+$AttemptId)
    $keyDirectory=Join-Path $keyRoot $generation
    $phase='PUBLIC_BINDING'
    Lock-Chain ([IO.Path]::GetDirectoryName($receiptFile));Lock-Chain $cipherRole;Lock-Chain $sourceDirectory;Lock-Chain ([IO.Path]::GetDirectoryName($childFile))
    foreach($directory in @($restoreRoot,(Join-Path $restoreRoot $generation),$sourceRole,$sourceDirectory,$cipherRoot,(Join-Path $cipherRoot $generation),$cipherRole)){Assert-RecoveryPrivateDirectory $directory}
    if(Test-Path -LiteralPath $attempt){throw 'OUTPUT_EXISTS'}
    $receiptBytes=Read-Held (Open-Held $receiptFile 16384 $false)
    $metadataBytes=Read-Held (Open-Held (Join-Path $cipherRole 'metadata.json') 131072 $true)
    $restoreBytes=Read-Held (Open-Held (Join-Path $sourceRole 'restore-complete.json') 32768 $true)
    $childBytes=Read-Held (Open-Held $childFile 262144 $false)
    if((Hash $receiptBytes) -cne $receiptPin -or (Hash $metadataBytes) -cne $metadataPin -or (Hash $restoreBytes) -cne $restorePin -or (Hash $childBytes) -cne $childPin){throw 'PUBLIC_HASH'}
    $metadata=[Text.UTF8Encoding]::new($false,$true).GetString($metadataBytes)|ConvertFrom-Json -AsHashtable
    $names=@('account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions')|ForEach-Object {$_+'.sqlite'}
    $baseline=$metadata.baseline
    if($metadata.role -cne 'account' -or $metadata.generation -cne $generation -or $metadata.sourceSha -cne $oldSource -or
        $baseline.version -ne 1 -or $baseline.generation -cne $generation -or $baseline.sourceSha -cne $oldSource -or
        @($baseline.files).Count -ne 11 -or (($baseline.files.file|Sort-Object)-join '|') -cne (($names|Sort-Object)-join '|')){throw 'BASELINE'}
    $sum=0L
    foreach($file in $baseline.files){if($file.bytes -isnot [long] -and $file.bytes -isnot [int]){throw 'BASELINE_SIZE'};if($file.bytes -lt 1 -or $file.bytes -gt 16777216 -or $file.sha256 -cnotmatch '^[a-f0-9]{64}$'){throw 'BASELINE_SIZE'};$sum+=$file.bytes}
    if($sum -gt 67108864 -or ($ExecutionMode -ceq 'windows-private' -and $sum -ne 626688)){throw 'BASELINE_TOTAL'}
    function Check-SourceListing {if(((Get-ChildItem -LiteralPath $sourceDirectory -Force).Name|Sort-Object)-join '|' -cne (($names|Sort-Object)-join '|')){throw 'SOURCE_LISTING'}}
    $phase='SOURCE_LOCKS';Check-SourceListing
    $sources=@{}
    foreach($file in $baseline.files){$held=Open-Held (Join-Path $sourceDirectory $file.file) $file.bytes $true
        if($held.length -ne $file.bytes -or (Hash-Held $held) -cne $file.sha256){throw 'SOURCE_HASH'};$sources[$file.file]=$held}
    Check-SourceListing
    $phase='PUBLIC_HELPER';Lock-Chain $PSScriptRoot
    $helper=Join-Path $PSScriptRoot 'windowsRestoreBoundary.ps1';$helperHeld=Open-Held $helper 32768 $false
    try{$helperBytes=Read-Held $helperHeld}finally{$helperHeld.stream.Dispose();[void]$streams.Remove($helperHeld.stream)}
    # Exact LF Git blob at source 6c3a100f5460327df8eea21f5003dc516e63fe90.
    # The child independently compares its raw hash and committed public blob.
    $normalizedHelper=[Text.UTF8Encoding]::new($false,$true).GetString($helperBytes).Replace("`r`n","`n")
    if((Hash ([Text.UTF8Encoding]::new($false).GetBytes($normalizedHelper))) -cne 'cf02d8954f40aeccc18a94fa21600339d81399f400a6a9288a0256fb4c53544c'){throw 'HELPER_SOURCE_PIN'}
    $helperSha=Hash $helperBytes
    $phase='KEY_VALIDATION';Lock-Chain $keyDirectory;Assert-RecoveryPrivateDirectory $keyRoot;Assert-RecoveryPrivateDirectory $keyDirectory
    $keyBytes=Read-Held (Open-Held (Join-Path $keyDirectory 'recovery-keys.json') 2048 $true)
    $keyDocument=[Text.UTF8Encoding]::new($false,$true).GetString($keyBytes)|ConvertFrom-Json -AsHashtable
    $snapshot=[Convert]::FromBase64String($keyDocument.snapshotKeyBase64);$wrapping=[Convert]::FromBase64String($keyDocument.wrappingKeyBase64)
    $keyMode=if($ExecutionMode -ceq 'windows-private'){'production-preparation'}else{'synthetic-only'}
    Assert-PcRecoveryKeyPayload $keyBytes $generation $keyMode $snapshot $wrapping
    $phase='COPY';New-RecoveryPrivateDirectory $attempt;Lock-Chain $attempt
    foreach($copy in @('reference','candidate')){
        $directory=Join-Path $attempt $copy;New-RecoveryPrivateDirectory $directory;Lock-Chain $directory
        foreach($file in $baseline.files){$held=$sources[$file.file];$held.stream.Position=0
            $output=[IO.FileStream]::new((Join-Path $directory $file.file),[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
            try{Assert-PcRecoveryKeyFileAcl $output;$held.stream.CopyTo($output,65536);$output.Flush($true);$output.Position=0
                if($output.Length -ne $file.bytes -or [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($output)).ToLowerInvariant() -cne $file.sha256){throw 'COPY_HASH'}
            }finally{$output.Dispose()}
        }
    }
    $node=(Get-Command node -CommandType Application|Select-Object -First 1).Source
    $git=(Get-Command git -CommandType Application|Select-Object -First 1).Source;$pwsh=(Get-Process -Id $PID).Path
    $payload=@{version=1;mode=$ExecutionMode;sourceGeneration=$generation;attemptDirectory=$attempt;metadataBase64=[Convert]::ToBase64String($metadataBytes);publicReceiptBase64=[Convert]::ToBase64String($receiptBytes);restoreCompleteBase64=[Convert]::ToBase64String($restoreBytes);nowMs=$NowMs;cutoverAtMs=1796050800000;keyDocumentBase64=[Convert]::ToBase64String($keyBytes);powershell=$pwsh;helperSha256=$helperSha;gitExecutable=$git;syntheticRoot=$(if($ExecutionMode -ceq 'synthetic-only'){$SyntheticArea}else{''})}
    $frame=[Text.UTF8Encoding]::new($false).GetBytes(($payload|ConvertTo-Json -Depth 6 -Compress));if($frame.Length -gt 262144){throw 'FRAME_SIZE'}
    # Public source is passed by value, while its no-share handle stays held.
    # Private keys appear only in stdin, never argv, environment, or output.
    $compressed=[IO.MemoryStream]::new();$gzip=[IO.Compression.GZipStream]::new($compressed,[IO.Compression.CompressionLevel]::Optimal,$true)
    try{$gzip.Write($childBytes,0,$childBytes.Length)}finally{$gzip.Dispose()}
    $publicCode=[Convert]::ToBase64String($compressed.ToArray());$compressed.Dispose()
    $program='const M=require("module"),p='+($childFile|ConvertTo-Json -Compress)+',b=require("zlib").gunzipSync(Buffer.from("'+$publicCode+'","base64"),{maxOutputLength:262144});if(require("crypto").createHash("sha256").update(b).digest("hex")!=="'+$childPin+'")throw Error("SOURCE_PIN");const m=new M(p,module);m.filename=p;m.paths=M._nodeModulePaths(require("path").dirname(p));m._compile(b.toString("utf8"),p);m.exports.run();'
    if($program.Length -gt 28000){throw 'PUBLIC_PROGRAM_LIMIT'}
    if(-not ('MyOPIc.AccountMigrationReadV1' -as [type])){Add-Type -TypeDefinition @'
using System;using System.IO;using System.Text;using System.Threading.Tasks;
namespace MyOPIc { public static class AccountMigrationReadV1 {
 public static async Task<string> Read(StreamReader r,int max){var b=new StringBuilder();var c=new char[256];int n;while((n=await r.ReadAsync(c,0,c.Length))!=0){if(b.Length+n>max)throw new InvalidOperationException("OUTPUT_LIMIT");b.Append(c,0,n);}return b.ToString();}
}}
'@}
    $start=[Diagnostics.ProcessStartInfo]::new($node);$start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.WorkingDirectory=$workspace
    $start.ArgumentList.Add('--max-old-space-size=256');$start.ArgumentList.Add('-e');$start.ArgumentList.Add($program)
    $start.Environment.Clear();$start.Environment['SystemRoot']=[Environment]::GetFolderPath('Windows');$start.Environment['WINDIR']=$start.Environment['SystemRoot'];$start.Environment['PATH']=Join-Path $start.Environment['SystemRoot'] 'System32'
    $process=[Diagnostics.Process]::new();$process.StartInfo=$start;$timer=[Diagnostics.Stopwatch]::StartNew();$phase='CHILD'
    $started=$process.Start();if(-not $started){throw 'CHILD_START'}
    $stdout=[MyOPIc.AccountMigrationReadV1]::Read($process.StandardOutput,32768);$stderr=[MyOPIc.AccountMigrationReadV1]::Read($process.StandardError,1024)
    $write=$process.StandardInput.BaseStream.WriteAsync($frame,0,$frame.Length)
    while(-not $write.IsCompleted){if($stdout.IsFaulted -or $stderr.IsFaulted -or $process.HasExited -or $timer.ElapsedMilliseconds -ge $deadlineMs){throw 'WRITE_DEADLINE'};Start-Sleep -Milliseconds 25}
    [void]$write.GetAwaiter().GetResult();$process.StandardInput.Close();[Array]::Clear($frame)
    while(-not $process.WaitForExit(25)){if($stdout.IsFaulted -or $stderr.IsFaulted -or $timer.ElapsedMilliseconds -ge $deadlineMs){throw 'CHILD_DEADLINE'}}
    $remaining=[Math]::Max(0,$deadlineMs-[int]$timer.ElapsedMilliseconds)
    if(-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout,$stderr),$remaining)){throw 'DRAIN_DEADLINE'}
    if($process.ExitCode -ne 0 -or $stderr.GetAwaiter().GetResult() -cne ''){throw 'CHILD_FAILED'}
    $result=$stdout.GetAwaiter().GetResult()|ConvertFrom-Json -AsHashtable
    if($result -isnot [Collections.IDictionary]){throw 'CHILD_RECEIPT'}
    $resultFields=@('status','sourceCommit','targetCommit','targetSourceCommit','targetArtifactSha256','generation','sourceFiles','candidateFiles','keyCount','nowMs','cutoverAtMs','versionsBefore','versionsAfter','originalTablesMatchOldAtSameTime','creditAndPurchaseRowsPreserved','ttlComparedWithOld','pendingAndReceiptsPreserved','nonMigratingFilesUnchanged','restartVerified','oldRollbackRejected','newManagedBudgetCreated','migrationOnly','networkRequests','applicationStarted','osIsolation','networkOsEnforced','productionApproval')
    if((($result.Keys|Sort-Object)-join '|') -cne (($resultFields|Sort-Object)-join '|') -or $result.sourceCommit -cne $oldSource -or
        $result.targetCommit -cne 'e070fde59ba363937a70cf569260d6bdb8c0f016' -or $result.targetSourceCommit -cne '6c3a100f5460327df8eea21f5003dc516e63fe90' -or
        $result.targetArtifactSha256 -cne '322c1a7a43ec380010a7f5478d5e20269d62f510a149ae96f3058ed0a8457177' -or $result.generation -cne $generation -or
        $result.nowMs -isnot [long] -or $result.nowMs -ne $NowMs -or $result.cutoverAtMs -isnot [long] -or $result.cutoverAtMs -ne 1796050800000){throw 'CHILD_RECEIPT_BINDING'}
    foreach($field in @('originalTablesMatchOldAtSameTime','creditAndPurchaseRowsPreserved','ttlComparedWithOld','pendingAndReceiptsPreserved','nonMigratingFilesUnchanged','restartVerified','oldRollbackRejected','migrationOnly')){if($result[$field] -isnot [bool] -or $result[$field] -ne $true){throw 'CHILD_RECEIPT_TYPE'}}
    foreach($field in @('newManagedBudgetCreated','applicationStarted','osIsolation','networkOsEnforced','productionApproval')){if($result[$field] -isnot [bool] -or $result[$field] -ne $false){throw 'CHILD_RECEIPT_TYPE'}}
    foreach($field in @('sourceFiles','candidateFiles','networkRequests','keyCount')){if($result[$field] -isnot [int] -and $result[$field] -isnot [long]){throw 'CHILD_RECEIPT_TYPE'}}
    foreach($versionField in @('versionsBefore','versionsAfter')){
        $versions=$result[$versionField];$expectedVersions=if($versionField -ceq 'versionsBefore'){@{'credit-packs'=1;'account-ai'=2;'account-deletions'=1;'subscriptions'=1}}else{@{'credit-packs'=3;'account-ai'=3;'account-deletions'=3;'subscriptions'=2}}
        if($versions -isnot [Collections.IDictionary] -or (($versions.Keys|Sort-Object)-join '|') -cne (($expectedVersions.Keys|Sort-Object)-join '|')){throw 'CHILD_VERSIONS'}
        foreach($name in $expectedVersions.Keys){if(($versions[$name] -isnot [int] -and $versions[$name] -isnot [long]) -or $versions[$name] -ne $expectedVersions[$name]){throw 'CHILD_VERSIONS'}}
    }
    if($result -isnot [Collections.IDictionary] -or $result.status -cne 'RESTORED_ACCOUNT_MIGRATION_VERIFIED' -or $result.sourceFiles -ne 11 -or $result.candidateFiles -ne 11 -or
        $result.newManagedBudgetCreated -ne $false -or $result.migrationOnly -ne $true -or $result.networkRequests -ne 0 -or $result.applicationStarted -ne $false -or $result.oldRollbackRejected -ne $true -or $result.keyCount -ne 3){throw 'CHILD_RECEIPT'}
    $phase='SOURCE_RECHECK';Check-SourceListing
    foreach($file in $baseline.files){Assert-PcRecoveryKeyFileAcl $sources[$file.file].stream;if((Hash-Held $sources[$file.file]) -cne $file.sha256){throw 'SOURCE_CHANGED'}}
    foreach($directory in @($restoreRoot,$sourceRole,$sourceDirectory,$attempt,(Join-Path $attempt 'reference'),(Join-Path $attempt 'candidate'))){Assert-RecoveryPrivateDirectory $directory}
    $result.originalUnchanged=$true;$result.originalFilesLocked=11;$result.osIsolation=$false;$result.partialOutputsPreserved=$true
    $result|ConvertTo-Json -Depth 12 -Compress
}catch{
    [ordered]@{status='STOP';code='WINDOWS_ACCOUNT_MIGRATION_FAILED';phase=$phase;partialPreserved=$true;osIsolation=$false;applicationStarted=$false}|ConvertTo-Json -Compress
    exit 1
}finally{
    if($null -ne $process){if($started -and -not $process.HasExited){$process.Kill($true);[void]$process.WaitForExit(5000)};$process.Dispose()}
    foreach($buffer in @($keyBytes,$snapshot,$wrapping,$frame)){if($null -ne $buffer){[Array]::Clear($buffer)}}
    $keyDocument=$null;$payload=$null
    for($i=$streams.Count-1;$i -ge 0;$i--){$streams[$i].Dispose()}
    for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}
}
