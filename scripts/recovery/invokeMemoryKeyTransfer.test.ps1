$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$fixture=Join-Path $workspace ('artifacts/memory-transfer-wrapper-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $fixture | Out-Null
$python=Join-Path $workspace 'artifacts/wormhole-client-20261116-110432-40568/venv/Scripts/python.exe'
$wrapper=Join-Path $PSScriptRoot 'invokeMemoryKeyTransfer.ps1'
$pwsh=(Get-Process -Id $PID).Path
$checks=[Collections.Generic.List[string]]::new()
function Assert([bool]$ok,[string]$name){if(-not $ok){throw ('TEST_FAILED_'+$name)};$checks.Add($name)}
function Hash([string]$path){(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
$fakeSnapshot=[byte[]](1..32);$fakeWrapping=[byte[]](33..64)
$root=Join-Path $fixture 'keys'
$prepared=New-PcRecoveryKeyMaterial -Root $root -Generation 'pc-synthetic-transfer' -Mode 'synthetic-only' -SyntheticSnapshotKey $fakeSnapshot -SyntheticWrappingKey $fakeWrapping
$private=Join-Path $root 'pc-synthetic-transfer'
$sender=Join-Path $fixture 'mock-sender.py'
$program=@'
import os,sys,json,struct
n=struct.unpack('!I',sys.stdin.buffer.read(4))[0]
p=json.loads(sys.stdin.buffer.read(n)); assert len(sys.stdin.buffer.read())==0
assert set(os.environ).issubset({'SYSTEMROOT','WINDIR','PATH','LC_CTYPE'})
assert len(p['snapshotKeyBase64'])==44 and len(p['wrappingKeyBase64'])==44
assert '--generation' in sys.argv and p['code'] not in sys.argv
print(json.dumps({'status':'KEYS_CONSUMED_ACKNOWLEDGED','binding':p['binding'],'secretPrinted':False,'tls':False,'transport':'PAKE_ENCRYPTED_MESSAGES'}))
'@
[IO.File]::WriteAllText($sender,$program,[Text.UTF8Encoding]::new($false))
$request=[ordered]@{version=1;generation='pc-synthetic-transfer';role='account';serviceId='srv-db9j7ndg1s2s738ts8mg';sourceSha='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
 code='71-accept-billion-captive-direct-elder-factory';pythonSha256=(Hash $python);senderSha256=(Hash $sender);bridgeSha256=(Hash (Join-Path $PSScriptRoot 'wormholeMemoryBridge.py'));syntheticSender=$sender}
$requestFile=Join-Path $private 'transfer-request-account.json'
function Run([string]$mode='synthetic-only',[string]$trusted=''){
 [IO.File]::WriteAllText($requestFile,($request|ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
 if(-not $trusted){$trusted=Hash $requestFile}
 $output=& $pwsh -NoProfile -NonInteractive -File $wrapper -RequestFile $requestFile -TrustedRequestSha256 $trusted -ExecutionMode $mode 2>&1 | Out-String
 $exit=$LASTEXITCODE
 Assert (-not $output.Contains($request.code) -and -not $output.Contains([Convert]::ToBase64String($fakeSnapshot)) -and -not $output.Contains([Convert]::ToBase64String($fakeWrapping))) 'NoSecretOutput'
 return @{exit=$exit;result=($output|ConvertFrom-Json -AsHashtable)}
}
$before=Hash $prepared.file
$ok=Run
Assert ($ok.exit -eq 0 -and $ok.result.status -ceq 'KEYS_CONSUMED_ACKNOWLEDGED' -and $ok.result.executionMode -ceq 'synthetic-only') 'MockFramedSend'
Assert ((Hash $prepared.file) -ceq $before) 'SourceKeysPreserved'
$bad=Run 'synthetic-only' ('0'*64);Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'REQUEST') 'WrongRequestHash'
$saved=$request.pythonSha256;$request.pythonSha256='0'*64
$bad=Run;Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'TOOL_HASHES') 'WrongPythonHashBeforeKeys';$request.pythonSha256=$saved
$saved=$request.sourceSha;$request.sourceSha='0'*40
$bad=Run;Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'REQUEST') 'WrongServiceBinding';$request.sourceSha=$saved
$bad=Run 'windows-private';Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'REQUEST') 'SyntheticCannotEnterProduction'
[IO.File]::WriteAllText($sender,"import sys; sys.stdin.buffer.read(); print('X'*9000)",[Text.UTF8Encoding]::new($false));$request.senderSha256=Hash $sender
$bad=Run;Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'CHILD') 'OutputLimit'
[IO.File]::WriteAllText($sender,"import sys; sys.stdin.buffer.read(); print('SYNTHETIC_SECRET',file=sys.stderr)",[Text.UTF8Encoding]::new($false));$request.senderSha256=Hash $sender
$bad=Run;Assert ($bad.exit -eq 1 -and $bad.result.phase -ceq 'CHILD') 'StderrSuppressed'
[ordered]@{status='PASS';checks=$checks.Count;names=@($checks);networkCalls=0;realKeyReads=0;sourceKeysPreserved=((Hash $prepared.file)-ceq $before);fixturePreserved=$true}|ConvertTo-Json -Compress
