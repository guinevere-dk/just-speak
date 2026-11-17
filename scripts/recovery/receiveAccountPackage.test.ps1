$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$area=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot ('../../artifacts/account-intake-synthetic-'+[guid]::NewGuid().ToString('N'))))
New-RecoveryPrivateDirectory $area
$results=@()
foreach($case in @('good','good-reordered','good-mixed-provenance','fresh-generation','fresh-receipt-mismatch','fresh-invalid-generation','traversal','metadata','compressed','duplicate','receipt','baseline-extra','baseline-version','baseline-hash','file-extra','file-sha','schema-sha','table-extra','table-duplicate','row-number','inventory','binding-extra','key-extra','capture-extra','capture-hash','capture-flag','limitations','reader-provenance-missing','reader-provenance-unknown','reader-provenance-type','receipt-scope','receipt-ads','receipt-device','receipt-trailing','receipt-hardlink')) {
    $root=Join-Path $area $case; New-RecoveryPrivateDirectory $root
    $incoming=Join-Path $root 'incoming'; New-RecoveryPrivateDirectory $incoming
    $generation=if($case -in @('fresh-generation','fresh-receipt-mismatch')){'pc-20261117t120000-fresh-fixture'}else{'pc-20261116t020530-451a828b'}
    $fixtureGeneration=if($case -ceq 'fresh-generation'){$generation}else{'pc-20261116t020530-451a828b'}
    $hash= & python -B (Join-Path $PSScriptRoot 'createSyntheticAccountIntake.py') $incoming $case $fixtureGeneration
    if($LASTEXITCODE -ne 0){throw 'FIXTURE_FAILED'}
    if($case -eq 'receipt'){$hash='0'*64}
    $receiptFile=Join-Path $root 'public-server-receipt.json'
    if($case -eq 'receipt-scope'){$receiptFile=Join-Path $root 'not-approved-keys.json'}
    if($case -eq 'receipt-ads'){$receiptFile+=':stream'}
    if($case -eq 'receipt-device'){$receiptFile='\\?\'+$receiptFile}
    if($case -eq 'receipt-trailing'){$receiptFile+='.'}
    if($case -eq 'receipt-hardlink'){
        try {New-Item -ItemType HardLink -Path $receiptFile -Target (Join-Path $root 'receipt-source.json')|Out-Null}
        catch {
            $failure=$_.Exception;$denied=$false
            while($null -ne $failure){if(($failure.HResult -band 0xFFFF) -eq 5 -or ($failure -is [ComponentModel.Win32Exception] -and $failure.NativeErrorCode -eq 5)){$denied=$true};$failure=$failure.InnerException}
            if(-not $denied){throw};$results+=@{case=$case;skipped=$true;reason='ENVIRONMENT_HARDLINK_CREATE_DENIED'};continue
        }
    }
    $arguments=@('-NoProfile','-NonInteractive','-File',(Join-Path $PSScriptRoot 'receiveAccountPackage.ps1'),'-ArchiveFile',(Join-Path $incoming 'account-backup.zip'),'-ReceiptFile',$receiptFile,'-TrustedReceiptFileSha256',$hash,'-ExecutionMode','synthetic-only','-SyntheticBackupRoot',$root)
    if($case -in @('fresh-generation','fresh-receipt-mismatch')){$arguments+=@('-Generation',$generation)}
    if($case -ceq 'fresh-invalid-generation'){$arguments+=@('-Generation','../outside')}
    if($case -ceq 'fresh-generation'){
        $prior=Join-Path $root 'pc-20261116t020530-451a828b';New-RecoveryPrivateDirectory $prior
        $priorFile=Join-Path $prior 'preserved-marker.txt';[IO.File]::WriteAllText($priorFile,'PRIOR_SYNTHETIC_GENERATION_MUST_STAY')
        $priorHash=(Get-FileHash -LiteralPath $priorFile -Algorithm SHA256).Hash
    }
    $text=& pwsh @arguments; $code=$LASTEXITCODE; $result=$text|ConvertFrom-Json
    $destination=Join-Path $root $generation
    if($case -in @('good','good-reordered','good-mixed-provenance','fresh-generation')){
        if($code -ne 0 -or $result.status -cne 'ACCOUNT_CIPHERTEXT_RECEIVED_HASH_VERIFIED'){throw ('GOOD_FAILED_'+$result.phase)}
        $again=& pwsh @arguments; $againCode=$LASTEXITCODE
        if($againCode -ne 1 -or ($again|ConvertFrom-Json).status -cne 'STOP'){throw 'COLLISION_FAILED'}
        if((Get-FileHash -LiteralPath $result.requestFile -Algorithm SHA256).Hash.ToLowerInvariant() -cne $result.requestSha256){throw 'REQUEST_HASH_FAILED'}
        Assert-RecoveryPrivateDirectory (Join-Path $destination 'account/snapshot')
        if($case -ceq 'fresh-generation'){
            $request=Get-Content -LiteralPath $result.requestFile -Raw|ConvertFrom-Json
            if($request.generation -cne $generation -or $request.baseline.generation -cne $generation -or $request.keyEnvelope.binding.generation -cne $generation -or
                $request.outputDirectory -cne (Join-Path (Join-Path (Join-Path $root 'unused-restore-root') $generation) 'account') -or
                (Get-FileHash -LiteralPath $priorFile -Algorithm SHA256).Hash -cne $priorHash){throw 'FRESH_BINDING_OR_PRIOR_CHANGED'}
        }
        if($case -eq 'good-mixed-provenance'){
            $retained=Get-Content -LiteralPath (Join-Path $destination 'account/metadata.json') -Raw|ConvertFrom-Json
            $versions=@($retained.capture.receipt.observedVersions)
            if(@($versions|Where-Object readerProvenance -ceq 'VERIFIED_PRIVATE_COPY').Count -ne 1 -or
                @($versions|Where-Object readerProvenance -ceq 'SOURCE_CONNECTION').Count -ne 10 -or
                ($versions|Where-Object file -ceq 'subscription-sales.sqlite').readerProvenance -cne 'VERIFIED_PRIVATE_COPY'){throw 'MIXED_PROVENANCE_NOT_PRESERVED'}
        }
    } else {
        if($code -ne 1 -or $result.status -cne 'STOP' -or (Test-Path -LiteralPath $destination)){throw ('NEGATIVE_FAILED_'+$case)}
        if($case -ceq 'fresh-receipt-mismatch' -and $result.phase -cne 'INDEPENDENT_RECEIPT'){throw 'FRESH_RECEIPT_NOT_BOUND'}
        if($case -ceq 'fresh-invalid-generation' -and $result.phase -cne 'INPUT'){throw 'FRESH_GENERATION_NOT_BOUNDED'}
        if($case -in @('receipt-scope','receipt-ads','receipt-device','receipt-trailing') -and $result.phase -cne 'RECEIPT_SCOPE'){throw ('SCOPE_BEFORE_READ_FAILED_'+$case)}
        if($case -in @('baseline-extra','baseline-version','baseline-hash','file-extra','file-sha','schema-sha','table-extra','table-duplicate','row-number','inventory','binding-extra','key-extra','capture-extra','capture-hash','capture-flag','limitations','reader-provenance-missing','reader-provenance-unknown','reader-provenance-type') -and $result.phase -cne 'STRICT_METADATA'){throw ('STRICT_STAGE_FAILED_'+$case+'_'+$result.phase)}
    }
    $results+=@{case=$case;pass=$true;phase=$result.phase}
}
@{status='SYNTHETIC_INTAKE_PASS';cases=$results;passCount=@($results|Where-Object pass -eq $true).Count;skipCount=@($results|Where-Object skipped -eq $true).Count;collisionRejected=$true;actualKeysRead=$false;restoreExecuted=$false;fixturesPreserved=$true}|ConvertTo-Json -Depth 8 -Compress
