[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$PairCode,
    [ValidatePattern('^[a-f0-9]{32}$')][string]$AttemptId = [Guid]::NewGuid().ToString('N'),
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
        $PairCode -cnotmatch '^[0-9]{1,10}(?:-[a-z]{2,24}){6}$' -or $AttemptId -cnotmatch '^[a-f0-9]{32}$') {throw 'INPUT'}
    $workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $generation='pc-20261116t020530-451a828b'
    $keyRoot='C:\MyOPIcRecoveryKeys'; $backupRoot='C:\MyOPIcBackups\server'; $restoreRoot='C:\MyOPIcRestoreChecks'
    if ($ExecutionMode -ceq 'synthetic-only') {
        $fixtures=(Join-Path $workspace 'artifacts')+'\'
        if (-not $SyntheticArea -or $SyntheticArea -cne [IO.Path]::GetFullPath($SyntheticArea) -or
            $SyntheticArea -cnotmatch '^[A-Z]:\\' -or $SyntheticArea.Substring(3).Contains(':') -or
            -not $SyntheticArea.StartsWith($fixtures,[StringComparison]::OrdinalIgnoreCase)) {throw 'SYNTHETIC_SCOPE'}
        $keyRoot=Join-Path $SyntheticArea 'keys'; $backupRoot=Join-Path $SyntheticArea 'server'; $restoreRoot=Join-Path $SyntheticArea 'restore'
    } elseif ($SyntheticArea) {throw 'INPUT'}
    $keyDirectory=Join-Path $keyRoot $generation
    $requestFile=Join-Path $keyDirectory ('transfer-request-gateway-'+$AttemptId+'.json')
    $incoming=Join-Path $backupRoot ('incoming-gateway-'+$AttemptId)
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
    # Account evidence in this generation is retained. Lock and validate existing
    # generation directories, but never open or change their children.
    foreach ($directory in @($backupGeneration,$restoreGeneration)) {
        if (Test-Path -LiteralPath $directory) {Lock-ExistingChain $directory;Assert-RecoveryPrivateDirectory $directory}
    }
    $backupGateway=Join-Path $backupGeneration 'gateway';$restoreGateway=Join-Path $restoreGeneration 'gateway'
    $gatewayRequest=Join-Path $backupGeneration 'gateway-restore-request.json'
    $gatewayReceipt=Join-Path $backupGeneration 'gateway-independent-server-receipt.json'
    foreach ($path in @($requestFile,$incoming,$backupGateway,$restoreGateway,$gatewayRequest,$gatewayReceipt)) {if (Test-Path -LiteralPath $path) {throw 'DESTINATION_EXISTS'}}
    $request=[ordered]@{
        version=1;generation=$generation;role='gateway'
        serviceId='srv-dapr62s9v7es739l8ejg';sourceSha='2c7e5c970cdf95a587178ed988dee1d6b2ada609';code=$PairCode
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
    if ((Test-Path -LiteralPath $backupGateway) -or (Test-Path -LiteralPath $restoreGateway) -or (Test-Path -LiteralPath $gatewayRequest) -or (Test-Path -LiteralPath $gatewayReceipt)) {throw 'DESTINATION_CHANGED'}
    [ordered]@{status='GATEWAY_TRANSFER_REQUEST_PREPARED';generation=$generation;attemptId=$AttemptId;executionMode=$ExecutionMode;
        requestFile=$requestFile;requestSha256=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($readback)).ToLowerInvariant();
        incomingDirectory=$incoming;archiveFile=(Join-Path $incoming 'gateway-backup.zip');
        backupRoleAbsent=$true;restoreRoleAbsent=$true;existingGenerationPreserved=$true;existingKeysRead=$false;networkStarted=$false;existingAclChanges=0;filesDeleted=0}|ConvertTo-Json -Compress
} catch {
    [ordered]@{status='STOP';code='GATEWAY_TRANSFER_PREPARATION_FAILED';phase=$phase;partialPreserved=$true;existingKeysRead=$false;networkStarted=$false}|ConvertTo-Json -Compress
    exit 1
} finally {
    if ($null -ne $stream) {$stream.Dispose()}
    for ($i=$leases.Count-1;$i -ge 0;$i--) {$leases[$i].Dispose()}
    foreach ($buffer in @($bytes,$readback)) {if ($null -ne $buffer) {[Array]::Clear($buffer)}}
    $PairCode=$null;$request=$null
}
