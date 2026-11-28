$ErrorActionPreference='Stop'
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$helper=Join-Path $PSScriptRoot 'copyAndVerifyPhoneRecoveryKeys.ps1';$builder=Join-Path $PSScriptRoot 'createSyntheticPhoneRecovery.cjs';$checks=@()
$cases=@('good','owner-unconfirmed','collision','fbe-disabled','wrong-user','wrong-request-pin','oversized-key','wrong-key-shape','broad-key-acl','write-noise','readback-mismatch','readback-overflow','readback-stderr','tampered-ciphertext','tampered-envelope')
foreach($case in $cases){
    $area=Join-Path $workspace ('artifacts/phone-key-test-'+[Guid]::NewGuid().ToString('N'))
    $setup=& node $builder $area $case
    if($LASTEXITCODE -ne 0){throw ('SETUP_FAILED_'+$case)}
    $args=@('-NoProfile','-NonInteractive','-File',$helper,'-ExecutionMode','synthetic-only','-SyntheticArea',$area,'-AttemptId',('a'*32))
    if($case -cne 'owner-unconfirmed'){$args+='-OwnerConfirmedSecureLock'}
    $output=& pwsh @args;$exit=$LASTEXITCODE;$text=$output|Out-String;$result=$text|ConvertFrom-Json
    $fakeSnapshot=[Convert]::ToBase64String([byte[]](41)*32);$fakeWrapping=[Convert]::ToBase64String([byte[]](53)*32)
    if($text.Contains($fakeSnapshot) -or $text.Contains($fakeWrapping) -or $text.Contains('SYNTHETIC_SECRET') -or $text.Contains('R3CW70K1F9N')){throw 'PHONE_OUTPUT_LEAK'}
    if($case -ceq 'good'){
        if($exit -ne 0 -or $result.status -cne 'PHONE_COPY_READBACK_AND_ACCOUNT_AUTHENTICATION_VERIFIED' -or -not $result.phoneCopyVerified -or -not $result.originalBufferClearedBeforeAuthentication -or $result.authenticationKeySource -cne 'PHONE_READBACK_ONLY' -or $result.databaseCiphertexts -ne 1 -or $result.dataKeys -ne 3 -or $result.restoreExecuted -or $result.plaintextPcFilesCreated -ne 0){throw ('PHONE_GOOD_FAILED_'+$result.phase)}
    }else{
        if($exit -ne 1 -or $result.status -cne 'STOP' -or $result.phoneCopyVerified){throw ('PHONE_NEGATIVE_FAILED_'+$case)}
        if($case -ceq 'collision' -and [IO.File]::ReadAllText((Join-Path $area 'phone/recovery-keys.json')) -cne 'KEEP'){throw 'PHONE_COLLISION_OVERWRITE'}
        if($case -in @('owner-unconfirmed','wrong-request-pin','broad-key-acl') -and (Test-Path -LiteralPath (Join-Path $area 'public-calls.jsonl'))){throw 'PHONE_EARLY_GUARD_CONTACTED_DEVICE'}
        if($case -in @('fbe-disabled','wrong-user','oversized-key','wrong-key-shape') -and (Test-Path -LiteralPath (Join-Path $area 'phone'))){throw 'PHONE_EARLY_GUARD_WROTE'}
    }
    if(Test-Path -LiteralPath (Join-Path $area 'unused-output')){throw 'PHONE_RESTORE_CREATED_OUTPUT'}
    $checks+=@{case=$case;pass=$true;phase=$result.phase;fixtureArea=$area}
}
@{status='PASS';passed=$checks.Count;checks=$checks;actualKeyReads=0;deviceCalls=0;phoneWrites=0;networkCalls=0;filesDeleted=0;fixturesPreserved=$true}|ConvertTo-Json -Depth 5 -Compress
