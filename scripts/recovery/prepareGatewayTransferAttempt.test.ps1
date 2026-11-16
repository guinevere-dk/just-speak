$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$area=Join-Path $workspace ('artifacts/gateway-transfer-attempt-test-'+[Guid]::NewGuid().ToString('N'))
New-RecoveryPrivateDirectory $area
$generation='pc-20261116t020530-451a828b'
$keyRoot=Join-Path $area 'keys';New-RecoveryPrivateDirectory $keyRoot
$private=Join-Path $keyRoot $generation;New-RecoveryPrivateDirectory $private
$server=Join-Path $area 'server';New-RecoveryPrivateDirectory $server
$restore=Join-Path $area 'restore';New-RecoveryPrivateDirectory $restore
$backupGeneration=Join-Path $server $generation;New-RecoveryPrivateDirectory $backupGeneration
$restoreGeneration=Join-Path $restore $generation;New-RecoveryPrivateDirectory $restoreGeneration
$accountBackup=Join-Path $backupGeneration 'account';New-RecoveryPrivateDirectory $accountBackup
$accountRestore=Join-Path $restoreGeneration 'account';New-RecoveryPrivateDirectory $accountRestore
function Write-New([string]$path,[string]$text){$s=[IO.FileStream]::new($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None);try{$s.Write([Text.Encoding]::UTF8.GetBytes($text));$s.Flush($true)}finally{$s.Dispose()}}
function Hash([string]$path){(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
$preserved=@((Join-Path $private 'recovery-keys.json'),(Join-Path $private 'transfer-request-account.json'),(Join-Path $accountBackup 'fixture.txt'),(Join-Path $accountRestore 'fixture.txt'),(Join-Path $backupGeneration 'account-restore-request.json'),(Join-Path $backupGeneration 'independent-server-receipt.json'))
foreach($path in $preserved){Write-New $path 'SYNTHETIC_OPAQUE_PRIOR_NOT_A_KEY'}
$before=@{};foreach($path in $preserved){$before[$path]=Hash $path}
$checks=[Collections.Generic.List[string]]::new()
function Assert([bool]$ok,[string]$name){if(-not $ok){throw ('TEST_FAILED_'+$name)};$checks.Add($name)}
$pair='71-accept-billion-captive-direct-elder-factory';$helper=Join-Path $PSScriptRoot 'prepareGatewayTransferAttempt.ps1';$pwsh=(Get-Process -Id $PID).Path
function Prepare([string]$id){
    $text=& $pwsh -NoProfile -NonInteractive -File $helper -PairCode $pair -AttemptId $id -ExecutionMode synthetic-only -SyntheticArea $area
    $code=$LASTEXITCODE;Assert (-not ($text|Out-String).Contains($pair)) 'PairCodeNotPrinted';return @{exit=$code;result=($text|ConvertFrom-Json)}
}
$one=Prepare ('a'*32);$two=Prepare ('b'*32)
Assert ($one.exit -eq 0 -and $two.exit -eq 0) 'ExistingAccountBackupAndRestoreAllowed'
Assert ($one.result.requestFile -cne $two.result.requestFile -and $one.result.incomingDirectory -cne $two.result.incomingDirectory) 'FreshAttemptOutputs'
foreach($result in @($one.result,$two.result)){
    Assert ((Hash $result.requestFile) -ceq $result.requestSha256) 'ReadbackHash'
    $request=Get-Content -LiteralPath $result.requestFile -Raw|ConvertFrom-Json
    Assert ($request.role -ceq 'gateway' -and $request.serviceId -ceq 'srv-dapr62s9v7es739l8ejg' -and $request.sourceSha -ceq '2c7e5c970cdf95a587178ed988dee1d6b2ada609' -and $request.generation -ceq $generation) 'PinnedGatewayBinding'
    Assert ($result.existingKeysRead -eq $false -and $result.networkStarted -eq $false -and $result.backupRoleAbsent -eq $true -and $result.restoreRoleAbsent -eq $true -and $result.existingGenerationPreserved -eq $true) 'NoProtectedReadOrNetwork'
    Assert ([IO.Path]::GetFileName($result.archiveFile) -ceq 'gateway-backup.zip') 'GatewayArchiveName'
    Assert-RecoveryPrivateDirectory $result.incomingDirectory
}
$duplicate=Prepare ('a'*32)
Assert ($duplicate.exit -eq 1 -and $duplicate.result.phase -ceq 'BOUNDARIES' -and (Hash $one.result.requestFile) -ceq $one.result.requestSha256) 'DuplicatePreservesRequest'
Assert (@(Get-ChildItem -LiteralPath $server -Directory -Filter 'incoming-gateway-*').Count -eq 2) 'DuplicateCreatesNoIncoming'
New-RecoveryPrivateDirectory (Join-Path $restoreGeneration 'gateway')
$collision=Prepare ('c'*32)
Assert ($collision.exit -eq 1 -and $collision.result.phase -ceq 'BOUNDARIES' -and -not (Test-Path -LiteralPath (Join-Path $private ('transfer-request-gateway-'+('c'*32)+'.json')))) 'ExistingGatewayRestoreStops'
foreach($path in $preserved){Assert ((Hash $path) -ceq $before[$path]) 'ExistingAccountAndOpaqueKeyFixtureUnchanged'}
[ordered]@{status='PASS';checks=$checks.Count;names=@($checks);realKeyReads=0;networkCalls=0;fixturePreserved=$true;filesDeleted=0}|ConvertTo-Json -Compress
