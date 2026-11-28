$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$area=Join-Path $workspace ('artifacts/account-transfer-attempt-test-'+[Guid]::NewGuid().ToString('N'))
New-RecoveryPrivateDirectory $area
$generation='pc-20261116t020530-451a828b'
$snapshot=[byte[]](1..32);$wrapping=[byte[]](33..64)
$keys=New-PcRecoveryKeyMaterial -Root (Join-Path $area 'keys') -Generation $generation -Mode synthetic-only -SyntheticSnapshotKey $snapshot -SyntheticWrappingKey $wrapping
$server=Join-Path $area 'server';New-RecoveryPrivateDirectory $server
$private=Join-Path (Join-Path $area 'keys') $generation
$helper=Join-Path $PSScriptRoot 'prepareAccountTransferAttempt.ps1'
$wrapper=Join-Path $PSScriptRoot 'invokeMemoryKeyTransfer.ps1'
$pwsh=(Get-Process -Id $PID).Path
$checks=[Collections.Generic.List[string]]::new()
function Assert([bool]$ok,[string]$name) {if (-not $ok) {throw ('TEST_FAILED_'+$name)};$checks.Add($name)}
function Hash([string]$path) {(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
function Write-New([string]$path,[string]$text) {
    $s=[IO.FileStream]::new($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try {$b=[Text.UTF8Encoding]::new($false).GetBytes($text);$s.Write($b);$s.Flush($true)} finally {$s.Dispose()}
}
$prior=Join-Path $private 'transfer-request-account.json';Write-New $prior 'SYNTHETIC_PRIOR_REQUEST'
$priorHash=Hash $prior;$keyHash=Hash $keys.file
$pair='71-accept-billion-captive-direct-elder-factory'
function Prepare([string]$id) {
    $text=& $pwsh -NoProfile -NonInteractive -File $helper -PairCode $pair -AttemptId $id -ExecutionMode synthetic-only -SyntheticArea $area
    $code=$LASTEXITCODE
    Assert (-not ($text|Out-String).Contains($pair)) 'PairCodeNotPrinted'
    return @{exit=$code;result=($text|ConvertFrom-Json)}
}
$one=Prepare ('a'*32);$two=Prepare ('b'*32)
Assert ($one.exit -eq 0 -and $two.exit -eq 0) 'TwoNewAttempts'
Assert ($one.result.requestFile -cne $two.result.requestFile -and $one.result.incomingDirectory -cne $two.result.incomingDirectory) 'UniqueOutputs'
Assert ((Hash $one.result.requestFile) -ceq $one.result.requestSha256 -and (Hash $two.result.requestFile) -ceq $two.result.requestSha256) 'ReadbackHashes'
Assert ($one.result.existingKeysRead -eq $false -and $one.result.networkStarted -eq $false) 'PreparationDoesNotReadKeysOrNetwork'
Assert ((Hash $prior) -ceq $priorHash -and (Hash $keys.file) -ceq $keyHash) 'PriorRequestAndKeysUnchanged'
$duplicate=Prepare ('a'*32)
Assert ($duplicate.exit -eq 1 -and $duplicate.result.phase -ceq 'BOUNDARIES' -and (Hash $one.result.requestFile) -ceq $one.result.requestSha256) 'DuplicateAttemptDoesNotOverwrite'
Assert (@(Get-ChildItem -LiteralPath $server).Count -eq 2) 'DuplicateCreatesNoIncomingDirectory'
foreach ($path in @($one.result.incomingDirectory,$two.result.incomingDirectory)) {Assert-RecoveryPrivateDirectory $path}
$blocked=Join-Path $server $generation;New-RecoveryPrivateDirectory $blocked
$collision=Prepare ('c'*32)
Assert ($collision.exit -eq 1 -and $collision.result.phase -ceq 'BOUNDARIES' -and -not (Test-Path -LiteralPath (Join-Path $private ('transfer-request-account-'+('c'*32)+'.json')))) 'CanonicalGenerationCollisionStopsWithoutOverwrite'
$freshGeneration='pc-20261117-fresh-synthetic'
$freshKeys=New-PcRecoveryKeyMaterial -Root (Join-Path $area 'keys') -Generation $freshGeneration -Mode synthetic-only -SyntheticSnapshotKey $snapshot -SyntheticWrappingKey $wrapping -AllowExistingPrivateRoot
$freshKeyHash=Hash $freshKeys.file
$freshText=& $pwsh -NoProfile -NonInteractive -File $helper -PairCode $pair -AttemptId ('1'*32) -Generation $freshGeneration -ExecutionMode synthetic-only -SyntheticArea $area
$freshCode=$LASTEXITCODE;$freshResult=$freshText|ConvertFrom-Json
Assert ($freshCode -eq 0 -and $freshResult.generation -ceq $freshGeneration -and $freshResult.requestFile -ceq (Join-Path $freshKeys.directory ('transfer-request-account-'+('1'*32)+'.json'))) 'ExplicitFreshGenerationPreparedBesidePreservedDefault'
$freshRequest=Get-Content -LiteralPath $freshResult.requestFile -Raw|ConvertFrom-Json
Assert ($freshRequest.generation -ceq $freshGeneration -and $freshResult.backupGenerationAbsent -eq $true -and $freshResult.restoreGenerationAbsent -eq $true) 'FreshGenerationBindsRequestAndDestinations'
Assert ((Hash $freshKeys.file) -ceq $freshKeyHash -and (Hash $keys.file) -ceq $keyHash -and (Hash $prior) -ceq $priorHash -and (Test-Path -LiteralPath $blocked)) 'FreshPreparationPreservesOldGenerationAndBothKeys'
foreach($invalidGeneration in @('../escape','pc-UPPER',('pc-'+('x'*61)),'C:\outside')){
    $invalidText=& $pwsh -NoProfile -NonInteractive -File $helper -PairCode $pair -AttemptId ('2'*32) -Generation $invalidGeneration -ExecutionMode synthetic-only -SyntheticArea $area
    $invalidCode=$LASTEXITCODE;$invalidResult=$invalidText|ConvertFrom-Json
    Assert ($invalidCode -eq 1 -and $invalidResult.phase -ceq 'INPUT' -and -not (Test-Path -LiteralPath (Join-Path $server ('incoming-account-'+('2'*32))))) 'InvalidGenerationRejectedBeforeOutput'
}
$python=Join-Path $workspace 'artifacts/wormhole-client-20261116-110432-40568/venv/Scripts/python.exe'
$sender=Join-Path $area 'mock-sender.py'
Write-New $sender @'
import json,struct,sys
n=struct.unpack('!I',sys.stdin.buffer.read(4))[0]
p=json.loads(sys.stdin.buffer.read(n));assert not sys.stdin.buffer.read()
assert len(p['snapshotKeyBase64'])==44 and len(p['wrappingKeyBase64'])==44
print(json.dumps({'status':'KEYS_CONSUMED_ACKNOWLEDGED','binding':p['binding'],'secretPrinted':False,'tls':False,'transport':'PAKE_ENCRYPTED_MESSAGES'}))
'@
$request=Get-Content -LiteralPath $one.result.requestFile -Raw|ConvertFrom-Json -AsHashtable
$request.syntheticSender=$sender;$request.senderSha256=Hash $sender;$request.pythonSha256=Hash $python
function Transfer([string]$filename,[string]$directory=$private) {
    $path=Join-Path $directory $filename;Write-New $path ($request|ConvertTo-Json -Compress)
    $text=& $pwsh -NoProfile -NonInteractive -File $wrapper -RequestFile $path -TrustedRequestSha256 (Hash $path) -ExecutionMode synthetic-only
    $code=$LASTEXITCODE
    $out=$text|Out-String
    Assert (-not $out.Contains($pair) -and -not $out.Contains([Convert]::ToBase64String($snapshot)) -and -not $out.Contains([Convert]::ToBase64String($wrapping))) 'NoFixtureSecretsPrinted'
    return @{exit=$code;result=($text|ConvertFrom-Json)}
}
$ok=Transfer ('transfer-request-account-'+('d'*32)+'.json')
Assert ($ok.exit -eq 0 -and $ok.result.status -ceq 'KEYS_CONSUMED_ACKNOWLEDGED') 'SuffixedRequestMockSend'
foreach ($name in @(('transfer-request-account-'+('e'*31)+'.json'),('transfer-request-account-'+('F'*32)+'.json'),('transfer-request-gateway-'+('9'*32)+'.json'))) {
    $bad=Transfer $name;Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'REQUEST') 'MalformedOrRoleMismatchedNameStopsBeforeKeys'
}
$other=Join-Path (Join-Path $area 'keys') 'pc-other';New-RecoveryPrivateDirectory $other
$bad=Transfer ('transfer-request-account-'+('8'*32)+'.json') $other
Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'REQUEST') 'RequestRemainsBoundToGenerationParent'
$request=Get-Content -LiteralPath $freshResult.requestFile -Raw|ConvertFrom-Json -AsHashtable
$request.syntheticSender=$sender;$request.senderSha256=Hash $sender;$request.pythonSha256=Hash $python
$freshSent=Transfer ('transfer-request-account-'+('6'*32)+'.json') $freshKeys.directory
Assert ($freshSent.exit -eq 0 -and $freshSent.result.status -ceq 'KEYS_CONSUMED_ACKNOWLEDGED' -and $freshSent.result.binding.generation -ceq $freshGeneration -and (Hash $freshKeys.file) -ceq $freshKeyHash) 'FreshGenerationMockTransferPreservesExactBinding'
Assert ((Hash $prior) -ceq $priorHash -and (Hash $keys.file) -ceq $keyHash) 'PriorOutputsPreservedAfterMockTransfers'
[ordered]@{status='PASS';checks=$checks.Count;names=@($checks);networkCalls=0;realKeyReads=0;fixturePreserved=$true;filesDeleted=0}|ConvertTo-Json -Compress
