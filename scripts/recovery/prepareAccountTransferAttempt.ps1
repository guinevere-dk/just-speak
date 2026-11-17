[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$PairCode,
    [ValidatePattern('^[a-f0-9]{32}$')][string]$AttemptId = [Guid]::NewGuid().ToString('N'),
    [string]$Generation = 'pc-20261116t020530-451a828b',
    [ValidateSet('windows-private','synthetic-only')][string]$ExecutionMode = 'windows-private',
    [string]$SyntheticArea
)
$ErrorActionPreference = 'Stop'
$phase='INPUT'; $stream=$null; $bytes=$null; $readback=$null; $request=$null
$leases=[Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$locked=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or
        $PairCode -cnotmatch '^[0-9]{1,10}(?:-[a-z]{2,24}){6}$' -or $AttemptId -cnotmatch '^[a-f0-9]{32}$' -or
        $Generation -cnotmatch '^pc-[a-z0-9-]{1,60}$') {throw 'INPUT'}
    $workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $keyRoot='C:\MyOPIcRecoveryKeys'; $backupRoot='C:\MyOPIcBackups\server'; $restoreRoot='C:\MyOPIcRestoreChecks'
    if ($ExecutionMode -ceq 'synthetic-only') {
        $fixtures=(Join-Path $workspace 'artifacts')+'\'
        if (-not $SyntheticArea -or $SyntheticArea -cne [IO.Path]::GetFullPath($SyntheticArea) -or
            $SyntheticArea -cnotmatch '^[A-Z]:\\' -or $SyntheticArea.Substring(3).Contains(':') -or
            -not $SyntheticArea.StartsWith($fixtures,[StringComparison]::OrdinalIgnoreCase)) {throw 'SYNTHETIC_SCOPE'}
        $keyRoot=Join-Path $SyntheticArea 'keys'; $backupRoot=Join-Path $SyntheticArea 'server'; $restoreRoot=Join-Path $SyntheticArea 'restore'
    } elseif ($SyntheticArea) {throw 'INPUT'}
    $keyDirectory=Join-Path $keyRoot $generation
    $requestFile=Join-Path $keyDirectory ('transfer-request-account-'+$AttemptId+'.json')
    $incoming=Join-Path $backupRoot ('incoming-account-'+$AttemptId)
    $backupGeneration=Join-Path $backupRoot $generation; $restoreGeneration=Join-Path $restoreRoot $generation
    function Lock-ExistingChain([string]$Directory) {
        $chain=[Collections.Generic.List[string]]::new(); $at=$Directory
        while ($null -ne $at) {$chain.Add($at);$at=[IO.Path]::GetDirectoryName($at)}
        for ($i=$chain.Count-1;$i -ge 0;$i--) {if ($locked.Add($chain[$i])) {$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($chain[$i]))}}
    }
    $phase='BOUNDARIES'
    Lock-ExistingChain $keyDirectory; Lock-ExistingChain $backupRoot
    Assert-RecoveryPrivateDirectory $keyRoot; Assert-RecoveryPrivateDirectory $keyDirectory
    Assert-RecoveryPrivateDirectory $backupRoot
    if ($ExecutionMode -ceq 'windows-private') {Assert-RecoveryPrivateDirectory 'C:\MyOPIcBackups'}
    if (Test-Path -LiteralPath $restoreRoot) {Lock-ExistingChain $restoreRoot;Assert-RecoveryPrivateDirectory $restoreRoot}
    else {Lock-ExistingChain ([IO.Path]::GetDirectoryName($restoreRoot));if (Test-Path -LiteralPath $restoreRoot) {throw 'RESTORE_ROOT_CHANGED'}}
    # A completed or partial intake/restore uses the canonical generation path.
    # Do not overwrite it or start another capture while it needs reconciliation.
    foreach ($path in @($requestFile,$incoming,$backupGeneration,$restoreGeneration)) {if (Test-Path -LiteralPath $path) {throw 'DESTINATION_EXISTS'}}
    $request=[ordered]@{
        version=1;generation=$generation;role='account'
        serviceId='srv-db9j7ndg1s2s738ts8mg';sourceSha='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';code=$PairCode
        pythonSha256='d21e2337a4734864e3d9c266834247ee2a8d5e8ed3583c44474f341907bf49ab'
        senderSha256='a9f437d3355e85b719c4960f161675fbc4c60a81a216d259f8e26c529ed063bf'
        bridgeSha256='492568e69af8871bb71efffbc4ba4b28eb08759f6be5977a382e4e1baec4ea96'
    }
    $bytes=[Text.UTF8Encoding]::new($false).GetBytes(($request|ConvertTo-Json -Compress))
    if ($bytes.Length -lt 100 -or $bytes.Length -gt 4096) {throw 'REQUEST_SIZE'}
    $phase='NEW_OUTPUTS'
    New-RecoveryPrivateDirectory $incoming; Lock-ExistingChain $incoming
    $stream=[IO.FileStream]::new($requestFile,[IO.FileMode]::CreateNew,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
    $identity=[MyOPIc.RecoveryKeyFileV1]::Identity($stream.SafeFileHandle,$false)
    Assert-PcRecoveryKeyFileAcl $stream
    $stream.Write($bytes);$stream.Flush($true);$stream.Position=0
    $readback=[byte[]]::new($bytes.Length);$stream.ReadExactly($readback,0,$readback.Length)
    if ($stream.ReadByte() -ne -1 -or -not [MyOPIc.RecoveryKeyFileV1]::Equal($bytes,$readback) -or
        [MyOPIc.RecoveryKeyFileV1]::Identity($stream.SafeFileHandle,$false) -cne $identity) {throw 'REQUEST_CHANGED'}
    Assert-PcRecoveryKeyFileAcl $stream
    foreach ($directory in @($keyRoot,$keyDirectory,$backupRoot,$incoming)) {Assert-RecoveryPrivateDirectory $directory}
    if ((Test-Path -LiteralPath $backupGeneration) -or (Test-Path -LiteralPath $restoreGeneration)) {throw 'DESTINATION_CHANGED'}
    [ordered]@{status='ACCOUNT_TRANSFER_REQUEST_PREPARED';generation=$generation;attemptId=$AttemptId;executionMode=$ExecutionMode;
        requestFile=$requestFile;requestSha256=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($readback)).ToLowerInvariant();
        incomingDirectory=$incoming;archiveFile=(Join-Path $incoming 'account-backup.zip');
        backupGenerationAbsent=$true;restoreGenerationAbsent=$true;existingKeysRead=$false;networkStarted=$false;existingAclChanges=0;filesDeleted=0}|ConvertTo-Json -Compress
} catch {
    [ordered]@{status='STOP';code='ACCOUNT_TRANSFER_PREPARATION_FAILED';phase=$phase;partialPreserved=$true;existingKeysRead=$false;networkStarted=$false}|ConvertTo-Json -Compress
    exit 1
} finally {
    if ($null -ne $stream) {$stream.Dispose()}
    for ($i=$leases.Count-1;$i -ge 0;$i--) {$leases[$i].Dispose()}
    foreach ($buffer in @($bytes,$readback)) {if ($null -ne $buffer) {[Array]::Clear($buffer)}}
    $PairCode=$null;$request=$null
}
