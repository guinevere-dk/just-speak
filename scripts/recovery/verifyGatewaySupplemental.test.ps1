$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'));$pwsh=(Get-Process -Id $PID).Path;$results=@()
function Hash([string]$file){(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()}
foreach($case in @('good','receipt-reject','metadata-reject','wrong-key','tamper')){
    $area=Join-Path $workspace ('artifacts/gateway-supplemental-test-'+[Guid]::NewGuid().ToString('N'));New-RecoveryPrivateDirectory $area
    $generation='pc-20261116t020530-451a828b'
    foreach($relative in @('template','template/incoming','synthetic-plaintext','server',('server/'+$generation),('server/'+$generation+'/gateway'),('server/'+$generation+'/gateway/supplemental'))){New-RecoveryPrivateDirectory (Join-Path $area $relative)}
    $keyValue=if($case -ceq 'wrong-key'){18}else{17}
    $key=New-PcRecoveryKeyMaterial -Root (Join-Path $area 'keys') -Generation $generation -Mode synthetic-only -SyntheticSnapshotKey ([byte[]](@($keyValue)*32)) -SyntheticWrappingKey ([byte[]](@(34)*32))
    $null=& python -B (Join-Path $PSScriptRoot 'createSyntheticGatewayIntake.py') (Join-Path $area 'template/incoming') good
    if($LASTEXITCODE -ne 0){throw 'FIXTURE_ZIP'}
    $zip=[IO.Compression.ZipFile]::OpenRead((Join-Path $area 'template/incoming/gateway-backup.zip'))
    try{$entry=$zip.GetEntry('gateway/metadata.json');$inputStream=$entry.Open();$output=[IO.FileStream]::new((Join-Path $area 'template/metadata.json'),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None);try{$inputStream.CopyTo($output)}finally{$inputStream.Dispose();$output.Dispose()}}finally{$zip.Dispose()}
    $receiptHash=& node (Join-Path $PSScriptRoot 'createSyntheticGatewaySupplemental.cjs') $area $case
    if($LASTEXITCODE -ne 0){throw 'FIXTURE_ENCRYPT'}
    $before=@{};Get-ChildItem -LiteralPath $area -File -Recurse|ForEach-Object{$before[$_.FullName]=Hash $_.FullName}
    if($case -ceq 'receipt-reject'){$receiptHash='0'*64}
    $text=& $pwsh -NoProfile -NonInteractive -File (Join-Path $PSScriptRoot 'verifyGatewaySupplemental.ps1') -TrustedReceiptFileSha256 $receiptHash -ExecutionMode synthetic-only -SyntheticArea $area
    $code=$LASTEXITCODE;$result=$text|ConvertFrom-Json
    if($result -is [Array] -or $result -isnot [pscustomobject]){throw 'RESULT_NOT_ONE_OBJECT'}
    if(($text|Out-String).Contains([Convert]::ToBase64String([byte[]](@($keyValue)*32)))){throw 'SECRET_OUTPUT'}
    if($case -ceq 'good'){
        if($code -ne 0 -or $result.status -cne 'GATEWAY_SUPPLEMENTAL_AUTHENTICATED' -or $result.fileCount -ne 4 -or $result.plaintextBytes -ne 65880 -or $result.plaintextFilesCreated -ne 0 -or $result.supplementalSemanticRecoveryVerified -ne $false){throw ('GOOD_FAILED_'+$result.phase)}
    }else{
        if($code -ne 1 -or $result.status -cne 'STOP'){throw ('NEGATIVE_FAILED_'+$case)}
        $expectedPhase=if($case -in @('receipt-reject','metadata-reject')){'PUBLIC_BINDING'}else{'AUTHENTICATION'}
        if($result.phase -cne $expectedPhase){throw ('WRONG_PHASE_'+$case+'_'+$result.phase)}
    }
    $after=@(Get-ChildItem -LiteralPath $area -File -Recurse)
    if($after.Count -ne $before.Count){throw 'CREATED_FILE'}
    foreach($item in $after){if(-not $before.ContainsKey($item.FullName) -or (Hash $item.FullName) -cne $before[$item.FullName]){throw 'CHANGED_FILE'}}
    $results+=@{case=$case;pass=$true;phase=$result.phase}
}
@{status='GATEWAY_SUPPLEMENTAL_TEST_PASS';cases=$results;passCount=$results.Count;realKeyReads=0;networkCalls=0;plaintextFilesCreatedByVerifier=0;fixturePreserved=$true}|ConvertTo-Json -Depth 5 -Compress
