$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$area=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot ('../../artifacts/gateway-intake-synthetic-'+[guid]::NewGuid().ToString('N'))))
New-RecoveryPrivateDirectory $area
$generation='pc-20261116t020530-451a828b';$results=@();$pwsh=(Get-Process -Id $PID).Path
function Write-New([string]$path,[string]$text){$s=[IO.FileStream]::new($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None);try{$s.Write([Text.Encoding]::UTF8.GetBytes($text));$s.Flush($true)}finally{$s.Dispose()}}
function Hash([string]$path){(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
$cases=@('good','good-reordered','good-private-copy','good-fresh-generation','traversal','account-member','metadata','manifest','compressed','duplicate','receipt','receipt-count-type','baseline-extra','baseline-version','baseline-hash','file-extra','schema-sha','table-duplicate','row-number','capture-extra','capture-flag','capture-version','reader-provenance','source','supplemental-extra','supplemental-path','supplemental-purpose','supplemental-count','supplemental-bytes','supplemental-empty-hash','supplemental-sha','supplemental-order','limitations','snapshot-length','supplemental-length','receipt-scope','receipt-ads','receipt-device','receipt-trailing','existing-gateway','existing-request','existing-receipt')
foreach($case in $cases){
    $root=Join-Path $area $case;New-RecoveryPrivateDirectory $root
    $incoming=Join-Path $root 'incoming';New-RecoveryPrivateDirectory $incoming
    $destination=Join-Path $root $generation;$sentinel=$null
    if($case -cne 'good-fresh-generation'){
        New-RecoveryPrivateDirectory $destination
        $account=Join-Path $destination 'account';New-RecoveryPrivateDirectory $account
        $sentinel=Join-Path $account 'preserved-fixture.txt';Write-New $sentinel 'SYNTHETIC_ACCOUNT_PRESERVE';$before=Hash $sentinel
        Write-New (Join-Path $destination 'account-restore-request.json') 'SYNTHETIC_ACCOUNT_REQUEST'
        Write-New (Join-Path $destination 'independent-server-receipt.json') 'SYNTHETIC_ACCOUNT_RECEIPT'
    }
    if($case -ceq 'existing-gateway'){New-RecoveryPrivateDirectory (Join-Path $destination 'gateway')}
    if($case -ceq 'existing-request'){Write-New (Join-Path $destination 'gateway-restore-request.json') 'SYNTHETIC_PRIOR_REQUEST'}
    if($case -ceq 'existing-receipt'){Write-New (Join-Path $destination 'gateway-independent-server-receipt.json') 'SYNTHETIC_PRIOR_RECEIPT'}
    $hash=& python -B (Join-Path $PSScriptRoot 'createSyntheticGatewayIntake.py') $incoming $case
    if($LASTEXITCODE -ne 0){throw 'FIXTURE_FAILED'}
    if($case -ceq 'receipt'){$hash='0'*64}
    $receiptFile=Join-Path $root 'public-server-receipt.json'
    if($case -ceq 'receipt-scope'){$receiptFile=Join-Path $root 'not-approved-keys.json'}
    if($case -ceq 'receipt-ads'){$receiptFile+=':stream'}
    if($case -ceq 'receipt-device'){$receiptFile='\\?\'+$receiptFile}
    if($case -ceq 'receipt-trailing'){$receiptFile+='.'}
    $arguments=@('-NoProfile','-NonInteractive','-File',(Join-Path $PSScriptRoot 'receiveGatewayPackage.ps1'),'-ArchiveFile',(Join-Path $incoming 'gateway-backup.zip'),'-ReceiptFile',$receiptFile,'-TrustedReceiptFileSha256',$hash,'-ExecutionMode','synthetic-only','-SyntheticBackupRoot',$root)
    $text=& $pwsh @arguments;$code=$LASTEXITCODE;$result=$text|ConvertFrom-Json
    if($case.StartsWith('good')){
        if($code -ne 0 -or $result.status -cne 'GATEWAY_CIPHERTEXT_RECEIVED_HASH_VERIFIED'){throw ('GOOD_FAILED_'+$case+'_'+$result.phase)}
        if((Hash $result.requestFile) -cne $result.requestSha256){throw 'REQUEST_HASH'}
        $request=Get-Content -LiteralPath $result.requestFile -Raw|ConvertFrom-Json -AsHashtable
        if($request.role -cne 'gateway' -or $request.ContainsKey('keyEnvelope') -or $request.baseline.files.Count -ne 1 -or $request.limits.timeoutMs -ne 300000 -or $result.keysRead -ne $false -or $result.supplementalAuthenticated -ne $false){throw 'REQUEST_OR_CLAIM'}
        if(@(Get-ChildItem -LiteralPath (Join-Path $destination 'gateway') -File -Recurse).Count -ne 10){throw 'EXACT_OUTPUTS'}
        Assert-RecoveryPrivateDirectory (Join-Path $destination 'gateway/snapshot');Assert-RecoveryPrivateDirectory (Join-Path $destination 'gateway/supplemental')
        $again=& $pwsh @arguments
        if($LASTEXITCODE -ne 1 -or ($again|ConvertFrom-Json).status -cne 'STOP' -or (Hash $result.requestFile) -cne $result.requestSha256){throw 'COLLISION_OVERWRITE'}
    }else{
        if($code -ne 1 -or $result.status -cne 'STOP'){throw ('NEGATIVE_FAILED_'+$case)}
        if(-not $case.StartsWith('existing-') -and ((Test-Path -LiteralPath (Join-Path $destination 'gateway')) -or (Test-Path -LiteralPath (Join-Path $destination 'gateway-restore-request.json')) -or (Test-Path -LiteralPath (Join-Path $destination 'gateway-independent-server-receipt.json')))){throw ('NEGATIVE_CREATED_OUTPUT_'+$case)}
        if($case -in @('receipt-scope','receipt-ads','receipt-device','receipt-trailing') -and $result.phase -cne 'RECEIPT_SCOPE'){throw 'SCOPE_READ'}
    }
    if($sentinel -and (Hash $sentinel) -cne $before){throw 'ACCOUNT_CHANGED'}
    if($sentinel -and ((Get-Content -LiteralPath (Join-Path $destination 'account-restore-request.json') -Raw) -cne 'SYNTHETIC_ACCOUNT_REQUEST' -or (Get-Content -LiteralPath (Join-Path $destination 'independent-server-receipt.json') -Raw) -cne 'SYNTHETIC_ACCOUNT_RECEIPT')){throw 'ACCOUNT_SIBLING_CHANGED'}
    $results+=@{case=$case;pass=$true;phase=$result.phase}
}
@{status='SYNTHETIC_GATEWAY_INTAKE_PASS';passCount=$results.Count;cases=$results;realKeyReads=0;networkCalls=0;restoreExecuted=$false;accountFixturesPreserved=$true;filesDeleted=0}|ConvertTo-Json -Depth 6 -Compress
