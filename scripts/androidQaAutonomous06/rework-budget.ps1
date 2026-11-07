# QA06 REWORK authorization only. Original receipt/marker are immutable.
$script:QaReceiveLimit = 8GB
function Assert-QaResourceBudget([double]$Seconds, [long]$Received, [long]$Storage, [long]$FreeBytes) {
    if ($Seconds -lt 0 -or $Received -lt 0 -or $Seconds -ge 3600 -or $Received -ge $script:QaReceiveLimit -or $Storage -ge 10GB -or $FreeBytes -lt 8GB) { throw 'QA_BUDGET_EXHAUSTED' }
}
function Get-QaReworkBudget([string]$Root, [int]$Attempt) {
    if ($Attempt -notin @(2,3)) { throw 'QA_REWORK_ATTEMPT_SCOPE' }
    foreach ($qaLater in $Attempt..3) {
        foreach ($qaName in @("gradle-attempt-$qaLater.json", "build-receipt-$qaLater.json")) {
            if (Test-Path -LiteralPath (Join-Path $Root $qaName)) { throw 'QA_ATTEMPT_ALREADY_CONSUMED' }
        }
    }
    $qaPins = @{
        'build-receipt-1.json'='a895880897d75240a1aadd91b739a4ea806e63d770a3894d94098c7c67574922'
        'gradle-attempt-1.json'='96bdfeeb8e94d5cbf87dc88292722c313ff3fe5e1ec66711d07830ab09ec9a68'
    }
    foreach ($qaPin in $qaPins.GetEnumerator()) {
        if ((Get-FileHash -LiteralPath (Join-Path $Root $qaPin.Key)).Hash.ToLower() -ne $qaPin.Value) { throw 'QA_ORIGINAL_RECEIPT_DRIFT' }
    }
    $qaFirst = Get-Content -LiteralPath (Join-Path $Root 'build-receipt-1.json') -Raw | ConvertFrom-Json
    if ($qaFirst.abort -cne 'NETWORK_RECEIVE_GOAL' -or $qaFirst.failure -cne 'PLAY_ISOLATED_CHILD_CANCELLED' -or
        $qaFirst.activeDescendantsAfterStop -ne 0 -or $null -ne $qaFirst.exitCode -or $qaFirst.mainGraphAccepted -ne $false -or
        $qaFirst.attempt -ne 1 -or $qaFirst.gradleLaunchRequests -ne 1 -or $qaFirst.hostReceiveDeltaBytes -ne 2269203209 -or
        $qaFirst.elapsedSeconds -ne 239.9406551) { throw 'QA_APPROVED_CANCEL_MISMATCH' }
    [double]$qaSeconds=$qaFirst.elapsedSeconds; [long]$qaReceived=$qaFirst.hostReceiveDeltaBytes
    if ($Attempt -eq 3) {
        $qaIntegrity=Get-Content -LiteralPath (Join-Path $Root 'attempt-2-integrity.json') -Raw | ConvertFrom-Json
        foreach ($qaPin in $qaIntegrity.PSObject.Properties) {
            if ($qaPin.Name -notin @('build-receipt-2.json','gradle-attempt-2.json')) { throw 'QA_RECEIPT_PIN_SCOPE' }
            if ((Get-FileHash -LiteralPath (Join-Path $Root $qaPin.Name)).Hash.ToLower() -ne $qaPin.Value) { throw 'QA_RECEIPT_DRIFT' }
        }
        if (@($qaIntegrity.PSObject.Properties).Count -ne 2) { throw 'QA_RECEIPT_PIN_MISSING' }
        $qaSecond=Get-Content -LiteralPath (Join-Path $Root 'build-receipt-2.json') -Raw | ConvertFrom-Json
        if ($qaSecond.abort -or $qaSecond.failure -or $qaSecond.activeDescendantsAfterStop -ne 0 -or
            $null -eq $qaSecond.exitCode -or $qaSecond.exitCode -eq 0 -or $qaSecond.attempt -ne 2 -or
            $qaSecond.gradleLaunchRequests -ne 1 -or $qaSecond.elapsedSeconds -lt 0 -or $qaSecond.hostReceiveDeltaBytes -lt 0) { throw 'QA_RETRY_NOT_ALLOWED' }
        $qaSeconds += $qaSecond.elapsedSeconds; $qaReceived += $qaSecond.hostReceiveDeltaBytes
        if ([Math]::Abs($qaSecond.cumulativeSeconds - $qaSeconds) -gt 0.000001 -or $qaSecond.cumulativeReceiveBytes -ne $qaReceived) { throw 'QA_CUMULATIVE_RECEIPT_DRIFT' }
    }
    Assert-QaResourceBudget $qaSeconds $qaReceived 0 8GB
    return @{seconds=$qaSeconds; received=$qaReceived; timeoutMs=[int][Math]::Min(1800000,(3600-$qaSeconds)*1000)}
}
