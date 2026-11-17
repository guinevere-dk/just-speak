$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$area=Join-Path $workspace ('artifacts/ciphertext-receiver-test-'+[Guid]::NewGuid().ToString('N'));New-RecoveryPrivateDirectory $area
$body=[Text.Encoding]::ASCII.GetBytes('synthetic-ciphertext');$sha=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($body)).ToLowerInvariant()
$helper=Join-Path $PSScriptRoot 'receiveAccountCiphertext.ps1';$results=@()
foreach($case in @('good','gateway-good','gateway-wrong-role','existing-final','existing-partial','wrong-hash','raw-output-overflow','account-fresh','account-generation-mismatch','legacy-generation-mismatch','gateway-fresh','invalid-generation')){
    $root=Join-Path $area $case;New-RecoveryPrivateDirectory $root
    $role=if($case.StartsWith('gateway')){'gateway'}else{'account'}
    $attempt='a'*32;$incoming=Join-Path $root ('incoming-'+$role+'-'+$attempt);New-RecoveryPrivateDirectory $incoming
    $archive=Join-Path $incoming ($role+'-backup.zip');$preparation=Join-Path $root 'preparation.json'
    $prepared=@{status=($role.ToUpperInvariant()+'_TRANSFER_REQUEST_PREPARED');generation='pc-20261116t020530-451a828b';attemptId=$attempt;executionMode='synthetic-only';incomingDirectory=$incoming;archiveFile=$archive}
    $generationArgs=@{}
    if($case -in @('account-fresh','account-generation-mismatch','gateway-fresh')){$generationArgs.Generation='pc-20261117-ciphertext-synthetic'}
    if($case -in @('account-fresh','legacy-generation-mismatch','gateway-fresh')){$prepared.generation='pc-20261117-ciphertext-synthetic'}
    if($case -ceq 'invalid-generation'){$generationArgs.Generation='pc-INVALID'}
    [IO.File]::WriteAllText($preparation,($prepared|ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
    $mock=@'
import json,os,struct,sys
n=struct.unpack('!I',sys.stdin.buffer.read(4))[0];p=json.loads(sys.stdin.buffer.read(n));code=sys.stdin.readline().strip()
assert code=='71-accept-billion-captive-direct-elder-factory'
assert code not in sys.argv and code not in os.environ.values()
assert not sys.stdin.read()
with open(p['file'],'xb') as output:output.write(b'synthetic-ciphertext')
print('SYNTHETIC_SECRET_STDOUT');print('SYNTHETIC_SECRET_STDERR',file=sys.stderr)
'@
    if($case -eq 'raw-output-overflow'){$mock+="`nprint('X'*70000)"}
    [IO.File]::WriteAllText((Join-Path $root 'mock-receiver.py'),$mock,[Text.UTF8Encoding]::new($false))
    if($case -eq 'existing-final'){[IO.File]::WriteAllBytes($archive,[Text.Encoding]::ASCII.GetBytes('KEEP'))}
    if($case -eq 'existing-partial'){[IO.File]::WriteAllBytes($archive+'.tmp',[Text.Encoding]::ASCII.GetBytes('KEEP'))}
    $expected=if($case -eq 'wrong-hash'){'0'*64}else{$sha}
    $invokedRole=if($case -eq 'gateway-wrong-role'){'account'}else{$role}
    $text=& pwsh -NoProfile -NonInteractive -File $helper -Role $invokedRole -PreparationFile $preparation -ExpectedBytes $body.Length -ExpectedSha256 $expected -ExecutionMode synthetic-only -SyntheticArea $root -SyntheticCode '71-accept-billion-captive-direct-elder-factory' -MockReceiver @generationArgs
    $code=$LASTEXITCODE;$raw=$text|Out-String;$result=$raw|ConvertFrom-Json
    if($raw.Contains('SYNTHETIC_SECRET') -or $raw.Contains('71-accept')){throw 'OUTPUT_LEAK'}
    if($case -in @('good','gateway-good','account-fresh')){
        if($code -ne 0 -or $result.status -cne ($role.ToUpperInvariant()+'_CIPHERTEXT_RECEIVED_HASH_VERIFIED') -or $result.archiveSha256 -cne $sha){throw ('GOOD_FAILED_'+$result.phase)}
    }else{
        if($code -ne 1 -or $result.status -cne 'STOP'){throw ('NEGATIVE_FAILED_'+$case)}
        if($case -in @('account-generation-mismatch','legacy-generation-mismatch','gateway-fresh','invalid-generation')){
            $expectedPhase=if($case -in @('gateway-fresh','invalid-generation')){'INPUT'}else{'PREPARATION'}
            if($result.phase -cne $expectedPhase -or @(Get-ChildItem -LiteralPath $incoming -Force).Count){throw 'GENERATION_REJECTION_BOUNDARY'}
        }
        if($case -in @('existing-final','existing-partial')){
            if($result.phase -cne 'PRIVATE_BOUNDARY'){throw 'COLLISION_PHASE'}
            $existing=if($case -eq 'existing-final'){$archive}else{$archive+'.tmp'}
            if([IO.File]::ReadAllText($existing) -cne 'KEEP'){throw 'EXISTING_CHANGED'}
        }
    }
    $results+=@{case=$case;pass=$true;phase=$result.phase}
}
@{status='PASS';cases=$results;networkCalls=0;realKeyReads=0;fixturesPreserved=$true;filesDeleted=0}|ConvertTo-Json -Depth 5 -Compress
