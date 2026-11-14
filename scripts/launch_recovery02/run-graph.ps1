param(
    [Parameter(Mandatory=$true)][string]$PlanPath,
    [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{64}$')][string]$PlanSha256,
    [Parameter(Mandatory=$true)][string]$ApprovedRoot
)
$graphSupervisorStartedUtc=[DateTime]::UtcNow
$graphSupervisorWatch=[Diagnostics.Stopwatch]::StartNew()
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$graphUtf8 = [Text.UTF8Encoding]::new($false)
$graphJobHash = '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
# Physical adapter IDs are loaded only from the externally hash-pinned plan.

function Write-GraphNewJson($Path, $Value) {
    $data = $graphUtf8.GetBytes(($Value | ConvertTo-Json -Depth 16 -Compress) + [Environment]::NewLine)
    $stream = [IO.File]::Open($Path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::Read)
    try { $stream.Write($data,0,$data.Length); $stream.Flush($true) } finally { $stream.Dispose() }
}
function Start-GraphOnce($MarkerPath, $Marker, [scriptblock]$StartChild) {
    # FileMode.CreateNew in Write-GraphNewJson is atomic. Never remove the
    # marker if Start fails: this launch request has spent the one attempt.
    Write-GraphNewJson $MarkerPath $Marker
    return (& $StartChild)
}
function Assert-GraphPath($Path, [bool]$Directory=$false) {
    # Direct .NET metadata retains every ancestor check without repeated PowerShell provider overhead.
    $item = if ($Directory) { [IO.DirectoryInfo]::new($Path) } else { [IO.FileInfo]::new($Path) }
    $item.Refresh()
    if (!$item.Exists) { throw 'GRAPH_PATH_TYPE' }
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'GRAPH_REPARSE' }
    if ([bool]($item.Attributes -band [IO.FileAttributes]::Directory) -ne $Directory) { throw 'GRAPH_PATH_TYPE' }
    $parent = if ($Directory) { $item.Parent } else { $item.Directory }
    while ($null -ne $parent) {
        if ($parent.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'GRAPH_REPARSE' }
        $parent = $parent.Parent
    }
}
function Assert-GraphPreflightFreeSpace([long]$MeasuredFreeBytes, [long]$MinimumFreeBytes) {
    if ($MeasuredFreeBytes -lt $MinimumFreeBytes) { throw 'GRAPH_PREFLIGHT_FREE_SPACE' }
}
function Get-GraphChildTimeout([long]$AttemptLimitMs, [long]$PreflightElapsedMs, [long]$ReserveMs) {
    $remaining=$AttemptLimitMs-$PreflightElapsedMs-$ReserveMs
    if ($remaining -le 0) { throw 'GRAPH_PREFLIGHT_TIME_LIMIT' }
    return [int]$remaining
}
function Get-GraphFreeBytes {
    return ([IO.DriveInfo]::new('C')).AvailableFreeSpace
}
function Get-GraphStorage($Root) {
    $pending = [Collections.Generic.Stack[string]]::new()
    $pending.Push($Root)
    [long]$bytes = 0; [long]$files = 0
    while ($pending.Count) {
        $directory = $pending.Pop()
        Assert-GraphPath $directory $true
        foreach ($entry in [IO.DirectoryInfo]::new($directory).EnumerateFileSystemInfos()) {
            if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'GRAPH_REPARSE' }
            if ($entry.Attributes -band [IO.FileAttributes]::Directory) { $pending.Push($entry.FullName) }
            else { $bytes += $entry.Length; $files++ }
            if ($files + $pending.Count -gt 250000) { throw 'GRAPH_STORAGE_ENTRY_LIMIT' }
        }
    }
    return @{bytes=$bytes; files=$files; freeBytes=([IO.DriveInfo]::new('C')).AvailableFreeSpace}
}
function Get-GraphNetwork {
    # Match physical GUIDs, not all .NET aliases (Windows can duplicate counters).
    $physical = @(Get-NetAdapter -Physical -ErrorAction Stop)
    $ids = @($physical | ForEach-Object { ([string]$_.InterfaceGuid).Trim('{}').ToLowerInvariant() } | Sort-Object)
    if (($ids -join ',') -ne (($graphPhysicalIds | Sort-Object) -join ',')) { throw 'GRAPH_NETWORK_ADAPTER_CHANGE' }
    $sample = @{}
    foreach ($adapter in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        $id = ([string]$adapter.Id).Trim('{}').ToLowerInvariant()
        if ($graphPhysicalIds -contains $id) {
            if ($sample.ContainsKey($id)) { throw 'GRAPH_NETWORK_DUPLICATE' }
            $sample[$id] = [long]$adapter.GetIPStatistics().BytesReceived
        }
    }
    if ($sample.Count -ne $graphPhysicalIds.Count) { throw 'GRAPH_NETWORK_UNAVAILABLE' }
    return $sample
}
function Get-GraphReceive($Baseline, $Current, [long]$Prior, $Previous=$null) {
    [long]$received = $Prior
    foreach ($id in $graphPhysicalIds) {
        $before = [long]$Baseline.PSObject.Properties[$id].Value
        if (!$Current.ContainsKey($id) -or $Current[$id] -lt $before) { throw 'GRAPH_NETWORK_COUNTER_RESET' }
        if ($null -ne $Previous) {
            $last = if ($Previous -is [Collections.IDictionary]) { $Previous[$id] } else { $Previous.PSObject.Properties[$id].Value }
            if ($null -eq $last -or $Current[$id] -lt [long]$last) { throw 'GRAPH_NETWORK_COUNTER_RESET' }
        }
        $received += $Current[$id] - $before
    }
    return $received
}
function Get-GraphFailure($ErrorRecord) {
    $exception = $ErrorRecord.Exception
    while ($exception.InnerException) { $exception = $exception.InnerException }
    if ($exception.PSObject.Properties['Code'] -and ([string]$exception.Code -match '^PLAY_ISOLATED_[A-Z_]+$')) {
        return [string]$exception.Code
    }
    if ([string]$exception.Message -match '^GRAPH_[A-Z_]+$') { return [string]$exception.Message }
    return 'GRAPH_MONITOR_OR_CHILD_FAILURE'
}

function Read-GraphPinnedJson($Path, $Sha256) {
    Assert-GraphPath $Path
    if ($Sha256 -cnotmatch '^[a-f0-9]{64}$' -or
        (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $Sha256) {
        throw 'GRAPH_BATCH_PIN'
    }
    return ([IO.File]::ReadAllText($Path, $graphUtf8) | ConvertFrom-Json)
}
function Get-GraphBatchEntries($Root) {
    return @([IO.DirectoryInfo]::new($Root).EnumerateFileSystemInfos())
}
function Get-GraphUtcNow { return [DateTimeOffset]::UtcNow }
function Assert-GraphBatch($Plan) {
    $batch = $Plan.batch
    $batchRoot = [IO.Path]::GetFullPath([string]$batch.root).TrimEnd('\')
    $attempt = [int]$batch.attempt
    if ($batchRoot -notmatch '^C:\\b\\[A-Za-z0-9_-]{1,64}$' -or $attempt -lt 1 -or $attempt -gt 3 -or
        [string]$Plan.root -ne (Join-Path $batchRoot ('a' + $attempt)) -or
        [string]$batch.approvalPath -ne (Join-Path $batchRoot 'batch-approval.json')) { throw 'GRAPH_BATCH_ROOT_OR_ATTEMPT' }
    Assert-GraphPath $batchRoot $true
    $approval = Read-GraphPinnedJson $batch.approvalPath $batch.approvalSha256
    $expectedNames = @('schemaVersion','approvalId','appSha','runnerSha','root','networkBaseline',
        'maximumInvocations','cumulativeTimeoutMs','perInvocationTimeoutMs','hostRxLimitBytes','rootLimitBytes','minFreeBytes')
    if ((@($approval.PSObject.Properties.Name | Sort-Object) -join ',') -ne (($expectedNames | Sort-Object) -join ',') -or
        $approval.schemaVersion -ne 1 -or $approval.approvalId -ne 'RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-20261113' -or
        $approval.appSha -ne $Plan.appSha -or $approval.runnerSha -ne $Plan.runnerSha -or
        $approval.root -ne $batchRoot -or $approval.maximumInvocations -ne 3 -or
        $approval.cumulativeTimeoutMs -ne 3600000 -or $approval.perInvocationTimeoutMs -ne 1800000 -or
        $approval.hostRxLimitBytes -ne 8GB -or $approval.rootLimitBytes -ne 10GB -or $approval.minFreeBytes -ne 8GB -or
        $Plan.priorHostRxBytes -ne 0 -or $batch.stopReserveBytes -ne 128MB -or $batch.stopReserveMs -ne 60000) { throw 'GRAPH_BATCH_APPROVAL_CONTRACT' }
    $approvalIds = @($approval.networkBaseline.PSObject.Properties.Name | Sort-Object)
    $planIds = @($Plan.networkBaseline.PSObject.Properties.Name | Sort-Object)
    if (($approvalIds -join ',') -ne ($planIds -join ',')) { throw 'GRAPH_BATCH_NETWORK_BASELINE' }
    foreach ($id in $approvalIds) {
        if ([long]$approval.networkBaseline.PSObject.Properties[$id].Value -ne [long]$Plan.networkBaseline.PSObject.Properties[$id].Value) {
            throw 'GRAPH_BATCH_NETWORK_BASELINE'
        }
    }
    $a2=$null; $a3=$null; [long]$cumulativeLimit=3600000; [long]$invocationLimit=1800000
    [long]$entryMinFree=8GB+128MB; [long]$postDebitMs=0
    if ($batch.PSObject.Properties['a3AuthorizationSha256']) {
        if($attempt -ne 3 -or $batch.PSObject.Properties['a2AuthorizationSha256']){throw 'GRAPH_A3_ONLY'}
        # Unbound until the finite official preflight is independently reviewed.
        $a3PolicySha=''; $a3PreflightSha=''
        if($a3PolicySha -cnotmatch '^[a-f0-9]{64}$' -or $a3PreflightSha -cnotmatch '^[a-f0-9]{64}$' -or $Plan.policySha256 -cne $a3PolicySha){throw 'GRAPH_A3_POLICY_OR_PREFLIGHT_UNBOUND'}
        $a3Path=Join-Path $batchRoot 'batch-a3-authorization-20261114.json'
        $a3PreflightPath=Join-Path $batchRoot 'batch-a3-preflight-20261114.json'
        $a3PriorPath=Join-Path $batchRoot 'batch-a2-authorization-20261114.json'
        if($batch.a3AuthorizationPath -ne $a3Path -or $batch.a3PreflightPath -ne $a3PreflightPath -or $batch.a3PriorAuthorizationPath -ne $a3PriorPath){throw 'GRAPH_A3_AUTHORIZATION_CONTRACT'}
        $a3=Read-GraphPinnedJson $a3Path $batch.a3AuthorizationSha256
        $a3Expected=@{
            schemaVersion=1; approvalId='RELEASE-004-LAUNCH-RECOVERY-02-A3-20261114';
            approvalGitSha='28279263e32d17ce7203ca1343cce781757fadac';
            originalApprovalSha256=$batch.approvalSha256;
            priorAuthorizationSha256='d9bcf6efaf4b00ab0409afaaf4b2e4d82cd0024be666ea3406331dc0cbb80dcd';
            root=$batchRoot; appSha=$Plan.appSha; runnerSha=$Plan.runnerSha;
            attempt=3; maximumNewInvocations=1; a4Forbidden=$true;
            cumulativeTimeoutMs=9000000; perInvocationTimeoutMs=1200000;
            hostRxLimitBytes=8GB; rootLimitBytes=10GB; entryMinFreeBytes=12GB; runtimeMinFreeBytes=(8GB+128MB);
            previousCumulativeElapsedMs=6222748; reviewDebitMs=623169; resumedUtc='2026-11-14T04:30:00Z';
            priorCompletedUtc='2026-11-14T04:04:36.8319389Z'; reviewPausedUtc='2026-11-14T04:15:00Z';
            reviewCommitSha='1a6685cd533a2990e9738543794319382224af69';
            policySha256=$a3PolicySha; staticPreflightSha256=$a3PreflightSha
        }
        if((@($a3.PSObject.Properties.Name|Sort-Object)-join ',') -ne (($a3Expected.Keys|Sort-Object)-join ',')){throw 'GRAPH_A3_AUTHORIZATION_CONTRACT'}
        foreach($key in $a3Expected.Keys){
            $value=$a3.PSObject.Properties[$key].Value
            if($value -cne $a3Expected[$key]){throw 'GRAPH_A3_AUTHORIZATION_CONTRACT'}
            if(($a3Expected[$key] -is [int] -or $a3Expected[$key] -is [long]) -and $value -isnot [int] -and $value -isnot [long]){throw 'GRAPH_A3_AUTHORIZATION_CONTRACT'}
        }
        if($a3.a4Forbidden -isnot [bool]){throw 'GRAPH_A3_AUTHORIZATION_CONTRACT'}
        [void](Read-GraphPinnedJson $a3PriorPath $a3.priorAuthorizationSha256)
        $staticPreflight=Read-GraphPinnedJson $a3PreflightPath $a3PreflightSha
        $requiredPreflight=@{status='STATIC_PREFLIGHT_COMPLETE';unverifiedArtifactCount=0;unresolvedRequirementCount=0;
            policySha256=$a3PolicySha;basePolicySha256='4ee2bd7c194b4c41414ed0e2d63306592a8f5da0db0ebc78ce0587e4072799ea';
            baseChecksumCount=812;existingPinsPreserved=$true;gradleInvoked=$false;AAB_READY=$false}
        foreach($key in $requiredPreflight.Keys){
            if(!$staticPreflight.PSObject.Properties[$key]){throw 'GRAPH_A3_STATIC_PREFLIGHT_INCOMPLETE'}
            $value=$staticPreflight.PSObject.Properties[$key].Value
            if($value -cne $requiredPreflight[$key] -or ($requiredPreflight[$key] -is [bool] -and $value -isnot [bool]) -or
                ($requiredPreflight[$key] -is [int] -and $value -isnot [int] -and $value -isnot [long])){throw 'GRAPH_A3_STATIC_PREFLIGHT_INCOMPLETE'}
        }
        $cumulativeLimit=9000000; $invocationLimit=1200000; $entryMinFree=12GB
    } elseif ($batch.PSObject.Properties['a2AuthorizationSha256']) {
        if ($attempt -ne 2) { throw 'GRAPH_A2_ONLY' }
        if($Plan.policySha256 -cne '4ee2bd7c194b4c41414ed0e2d63306592a8f5da0db0ebc78ce0587e4072799ea'){throw 'GRAPH_A2_POLICY_PIN'}
        $a2Path=Join-Path $batchRoot 'batch-a2-authorization-20261114.json'
        if ($batch.a2AuthorizationPath -ne $a2Path) { throw 'GRAPH_A2_AUTHORIZATION_CONTRACT' }
        $a2=Read-GraphPinnedJson $a2Path $batch.a2AuthorizationSha256
        $a2Expected=@{
            schemaVersion=1; approvalId='RELEASE-004-LAUNCH-RECOVERY-02-A2-20261114';
            approvalGitSha='7fcfe6005d6571d35efb542df5e26cdb2d98afba';
            originalApprovalSha256=$batch.approvalSha256; root=$batchRoot;
            appSha=$Plan.appSha; runnerSha=$Plan.runnerSha; attempt=2; maximumNewInvocations=1; a3Hold=$true;
            cumulativeTimeoutMs=7200000; perInvocationTimeoutMs=1200000; hostRxLimitBytes=8GB; rootLimitBytes=10GB;
            entryMinFreeBytes=12GB; runtimeMinFreeBytes=(8GB+128MB); previousCumulativeElapsedMs=3209132;
            reviewDebitMs=1836055; resumedUtc='2026-11-14T03:45:00Z';
            priorCompletedUtc='2026-11-14T00:27:37.9452746Z'; reviewPausedUtc='2026-11-14T00:58:14Z';
            reviewCommitSha='aadbc12abec1d776d4c57da9979e5f9a53ba9a31';
            policySha256='4ee2bd7c194b4c41414ed0e2d63306592a8f5da0db0ebc78ce0587e4072799ea'
        }
        if ((@($a2.PSObject.Properties.Name|Sort-Object)-join ',') -ne (($a2Expected.Keys|Sort-Object)-join ',')) { throw 'GRAPH_A2_AUTHORIZATION_CONTRACT' }
        foreach($key in $a2Expected.Keys){
            $value=$a2.PSObject.Properties[$key].Value
            if($value -cne $a2Expected[$key]){throw 'GRAPH_A2_AUTHORIZATION_CONTRACT'}
            if(($a2Expected[$key] -is [int] -or $a2Expected[$key] -is [long]) -and $value -isnot [int] -and $value -isnot [long]){throw 'GRAPH_A2_AUTHORIZATION_CONTRACT'}
        }
        if($a2.a3Hold -isnot [bool]){throw 'GRAPH_A2_AUTHORIZATION_CONTRACT'}
        $cumulativeLimit=7200000; $invocationLimit=1200000; $entryMinFree=12GB
    } elseif ($attempt -ne 1) { throw 'GRAPH_A2_AUTHORIZATION_REQUIRED' }
    if($batch.cumulativeTimeoutMs -ne $cumulativeLimit -or $batch.perInvocationTimeoutMs -ne $invocationLimit -or $batch.entryMinFreeBytes -ne $entryMinFree){throw 'GRAPH_A2_AUTHORIZATION_CONTRACT'}
    $debitPath=Join-Path $batchRoot ('batch-preparation-a'+$attempt+'.json')
    if ($batch.preparationDebitPath -ne $debitPath) { throw 'GRAPH_PREPARATION_DEBIT_INVALID' }
    $debit=Read-GraphPinnedJson $debitPath $batch.preparationDebitSha256
    $debitNames=if($a3){'a3AuthorizationSha256,approvalSha256,observedUtc,preparationElapsedMs'}elseif($a2){'a2AuthorizationSha256,approvalSha256,observedUtc,preparationElapsedMs'}else{'approvalSha256,preparationElapsedMs'}
    if ((@($debit.PSObject.Properties.Name | Sort-Object) -join ',') -ne $debitNames -or
        $debit.approvalSha256 -ne $batch.approvalSha256 -or
        ($debit.preparationElapsedMs -isnot [int] -and $debit.preparationElapsedMs -isnot [long]) -or
        $debit.preparationElapsedMs -lt 0 -or $debit.preparationElapsedMs -ge $cumulativeLimit -or
        $debit.preparationElapsedMs -ne $batch.preparationElapsedMs) { throw 'GRAPH_PREPARATION_DEBIT_INVALID' }
    if($a2 -and ($debit.a2AuthorizationSha256 -ne $batch.a2AuthorizationSha256 -or $debit.observedUtc -ne $batch.debitObservedUtc)){throw 'GRAPH_A2_DEBIT_BINDING'}
    if($a3 -and ($debit.a3AuthorizationSha256 -ne $batch.a3AuthorizationSha256 -or $debit.observedUtc -ne $batch.debitObservedUtc)){throw 'GRAPH_A3_DEBIT_BINDING'}
    [long]$preparationMs=$debit.preparationElapsedMs
    $prior = @($batch.priorAttempts)
    if ($prior.Count -ne $attempt - 1) { throw 'GRAPH_BATCH_SEQUENCE' }
    [long]$elapsed = 0; [long]$lastPreparation=0; [long]$lastReceive = 0
    $lastCounters = @{}
    foreach ($id in $approvalIds) { $lastCounters[$id]=[long]$approval.networkBaseline.PSObject.Properties[$id].Value }
    for ($index=0; $index -lt $prior.Count; $index++) {
        $row = $prior[$index]; $number = $index + 1
        if ($row.attempt -ne $number) { throw 'GRAPH_BATCH_SEQUENCE' }
        $oldRoot = Join-Path $batchRoot ('a' + $number)
        $marker = Read-GraphPinnedJson (Join-Path $oldRoot 'control\graph-invocation.json') $row.markerSha256
        $receipt = Read-GraphPinnedJson (Join-Path $oldRoot 'output\graph-launch-receipt.json') $row.receiptSha256
        if ($marker.approvalId -ne $approval.approvalId -or $marker.batchAttempt -ne $number -or
            $marker.batchApprovalSha256 -ne $batch.approvalSha256 -or
            $receipt.approvalId -ne $approval.approvalId -or $receipt.batchAttempt -ne $number -or
            $receipt.batchApprovalSha256 -ne $batch.approvalSha256 -or
            $marker.planSha256 -cnotmatch '^[a-f0-9]{64}$' -or $receipt.planSha256 -ne $marker.planSha256 -or
            $receipt.gradleLaunchRequests -ne 1 -or $receipt.activeDescendantsAfterStop -ne 0 -or
            !$receipt.rootProcessExited -or $null -ne $receipt.abort -or $null -ne $receipt.failure -or
            $null -eq $receipt.exitCode -or $receipt.elapsedMs -lt 0 -or $receipt.elapsedMs -gt 1800000 -or
            $receipt.chargedHostReceiveBytes -lt $lastReceive) { throw 'GRAPH_BATCH_PRIOR_UNSAFE' }
        $counterIds = @($receipt.finalNetworkCounters.PSObject.Properties.Name | Sort-Object)
        if (($counterIds -join ',') -ne ($approvalIds -join ',')) { throw 'GRAPH_BATCH_NETWORK_HISTORY' }
        [long]$derivedReceive=0
        foreach ($id in $approvalIds) {
            [long]$next=$receipt.finalNetworkCounters.PSObject.Properties[$id].Value
            if ($next -lt $lastCounters[$id]) { throw 'GRAPH_BATCH_NETWORK_HISTORY' }
            $lastCounters[$id]=$next
            $derivedReceive += $next - [long]$approval.networkBaseline.PSObject.Properties[$id].Value
        }
        if ($derivedReceive -ne $receipt.chargedHostReceiveBytes) { throw 'GRAPH_BATCH_NETWORK_HISTORY' }
        if ($receipt.preparationElapsedMs -lt $lastPreparation -or $preparationMs -lt $receipt.preparationElapsedMs) { throw 'GRAPH_PREPARATION_DEBIT_ROLLBACK' }
        $lastPreparation=[long]$receipt.preparationElapsedMs
        $elapsed += [long]$receipt.elapsedMs
        $lastReceive = [long]$receipt.chargedHostReceiveBytes
        if($a2){
            [long]$previousCumulative=[long]$receipt.preparationElapsedMs+[long]$receipt.elapsedMs
            if($receipt.cumulativeElapsedMs -ne $previousCumulative -or $previousCumulative -ne 3209132 -or $receipt.completedUtc -cne $a2.priorCompletedUtc){throw 'GRAPH_A2_PREVIOUS_ELAPSED'}
            try{
                $completed=[DateTimeOffset]::Parse([string]$a2.resumedUtc,[Globalization.CultureInfo]::InvariantCulture)
                $observed=[DateTimeOffset]::Parse([string]$debit.observedUtc,[Globalization.CultureInfo]::InvariantCulture)
                if($completed.Offset -ne [TimeSpan]::Zero -or $observed.Offset -ne [TimeSpan]::Zero){throw 'GRAPH_A2_WALL_CLOCK'}
                [long]$deltaMs=[Math]::Ceiling(($observed-$completed).TotalMilliseconds)
                [long]$postDebitMs=[Math]::Ceiling(((Get-GraphUtcNow)-$observed).TotalMilliseconds)
            }catch{throw 'GRAPH_A2_WALL_CLOCK'}
            if($deltaMs -lt 0 -or $postDebitMs -lt 0 -or $preparationMs -lt ([long]$receipt.preparationElapsedMs+1836055+$deltaMs)){throw 'GRAPH_A2_WALL_DEBIT_ROLLBACK'}
        }
        if($a3 -and $number -eq 2){
            if($row.markerSha256 -cne 'a98f6987487cfc7c0ced09954e8d01473c6a3fa6c42ad6587e61b33a69b9c520' -or
                $row.receiptSha256 -cne 'd0d69e4f145429814e019cdd720bc137f5bceacf61327ce55215df774b7b7bf2' -or
                ($receipt.postDebitElapsedMs -isnot [int] -and $receipt.postDebitElapsedMs -isnot [long]) -or $receipt.postDebitElapsedMs -lt 0 -or
                $receipt.cumulativeElapsedMs -ne ([long]$receipt.preparationElapsedMs+$elapsed+[long]$receipt.postDebitElapsedMs) -or
                $receipt.cumulativeElapsedMs -ne 6222748 -or $receipt.completedUtc -cne $a3.priorCompletedUtc -or
                $receipt.a2AuthorizationSha256 -cne $a3.priorAuthorizationSha256 -or $marker.a2AuthorizationSha256 -cne $a3.priorAuthorizationSha256){throw 'GRAPH_A3_PREVIOUS_ELAPSED'}
            try{
                $resumed=[DateTimeOffset]::Parse([string]$a3.resumedUtc,[Globalization.CultureInfo]::InvariantCulture)
                $observed=[DateTimeOffset]::Parse([string]$debit.observedUtc,[Globalization.CultureInfo]::InvariantCulture)
                if($resumed.Offset -ne [TimeSpan]::Zero -or $observed.Offset -ne [TimeSpan]::Zero){throw 'GRAPH_A3_WALL_CLOCK'}
                [long]$deltaMs=[Math]::Ceiling(($observed-$resumed).TotalMilliseconds)
                [long]$postDebitMs=[Math]::Ceiling(((Get-GraphUtcNow)-$observed).TotalMilliseconds)
            }catch{throw 'GRAPH_A3_WALL_CLOCK'}
            if($deltaMs -lt 0 -or $postDebitMs -lt 0 -or $preparationMs -lt ([long]$receipt.preparationElapsedMs+[long]$receipt.postDebitElapsedMs+623169+$deltaMs)){throw 'GRAPH_A3_WALL_DEBIT_ROLLBACK'}
        }
    }
    if ($elapsed -ne $batch.priorRuntimeElapsedMs) { throw 'GRAPH_BATCH_TIME_EXHAUSTED' }
    $elapsed += $preparationMs
    if ($elapsed -ge ($cumulativeLimit-60000) -or $elapsed -ne $batch.priorElapsedMs -or
        $Plan.timeoutMs -ne [Math]::Min($invocationLimit,$cumulativeLimit-$elapsed) -or $batch.timeoutMs -ne $Plan.timeoutMs) {
        throw 'GRAPH_BATCH_TIME_EXHAUSTED'
    }
    $elapsed += $postDebitMs
    if($elapsed -ge ($cumulativeLimit-60000)){throw 'GRAPH_BATCH_TIME_EXHAUSTED'}
    foreach ($id in $approvalIds) {
        if ([long]$batch.priorNetworkCounters.PSObject.Properties[$id].Value -ne $lastCounters[$id]) { throw 'GRAPH_BATCH_NETWORK_HISTORY' }
    }
    $allowed = @('tools','batch-approval.json') + @(1..$attempt | ForEach-Object { 'a'+$_; 'batch-preparation-a'+$_+'.json' })
    if($a2){$allowed += 'batch-a2-authorization-20261114.json'}
    if($a3){$allowed += @('batch-a2-authorization-20261114.json','batch-a3-authorization-20261114.json','batch-a3-preflight-20261114.json')}
    foreach ($entry in (Get-GraphBatchEntries $batchRoot)) {
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint -or $allowed -notcontains $entry.Name) {
            throw 'GRAPH_BATCH_UNEXPECTED_ENTRY'
        }
    }
    return @{root=$batchRoot; toolsRoot=(Join-Path $batchRoot 'tools'); attempt=$attempt;
        cumulativeTimeoutMs=$cumulativeLimit; timeoutMs=[Math]::Min($invocationLimit,$cumulativeLimit-$elapsed);
        entryMinFreeBytes=$entryMinFree; postDebitElapsedMs=$postDebitMs; a2AuthorizationSha256=$(if($a2){$batch.a2AuthorizationSha256}else{$null});
        a3AuthorizationSha256=$(if($a3){$batch.a3AuthorizationSha256}else{$null});
        priorElapsedMs=$elapsed; preparationElapsedMs=$preparationMs; preparationDebitSha256=$batch.preparationDebitSha256; lastReceiveBytes=$lastReceive; lastNetworkCounters=$lastCounters; reserveBytes=128MB; reserveMs=60000; approvalSha256=$batch.approvalSha256}
}

# The separately supplied plan digest/root bind this exact reviewed candidate.
Assert-GraphPath $PlanPath
if ((Get-FileHash -LiteralPath $PlanPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $PlanSha256) { throw 'GRAPH_PLAN_DIGEST' }
$plan = [IO.File]::ReadAllText($PlanPath, $graphUtf8) | ConvertFrom-Json
$graphPhysicalIds = @($plan.networkBaseline.PSObject.Properties | ForEach-Object { $_.Name })
if ($graphPhysicalIds.Count -lt 1 -or $graphPhysicalIds.Count -gt 16) { throw 'GRAPH_NETWORK_BASELINE' }
foreach ($id in $graphPhysicalIds) {
    if ($id -cnotmatch '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$') {
        throw 'GRAPH_NETWORK_BASELINE'
    }
}

$root = [IO.Path]::GetFullPath([string]$plan.root).TrimEnd('\')
$batchState = $null
if ($plan.approvalId -eq 'RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-20261113') { $batchState = Assert-GraphBatch $plan }
if ($batchState) { $plan.timeoutMs=$batchState.timeoutMs }
$controlRevision=1
if ($plan.PSObject.Properties['controlRevision']) {
    if (!$batchState -or $batchState.attempt -ne 1 -or $plan.controlRevision -ne 2) { throw 'GRAPH_CONTROL_REVISION' }
    $controlRevision=2
}
$planLeaf=if($controlRevision -eq 2){'control\graph-plan-r2.json'}else{'control\graph-plan.json'}
$runnerLeaf=if($controlRevision -eq 2){'control\run-graph-r2.ps1'}else{'control\run-graph.ps1'}
if($controlRevision -eq 2 -and (Test-Path -LiteralPath (Join-Path $root 'control\graph-invocation.json'))){throw 'GRAPH_REVISION_AFTER_START'}
$rootPattern = if ($batchState) { '^C:\\b\\[A-Za-z0-9_-]{1,64}\\a[123]$' } else { '^C:\\b\\[A-Za-z0-9_-]{1,64}$' }
if ($root -notmatch $rootPattern -or
    $root -ne [IO.Path]::GetFullPath($ApprovedRoot).TrimEnd('\') -or
    [IO.Path]::GetFullPath($PlanPath) -ne (Join-Path $root $planLeaf) -or
    [IO.Path]::GetFullPath($PSCommandPath) -ne (Join-Path $root $runnerLeaf)) { throw 'GRAPH_APPROVED_ROOT' }
if ($plan.schemaVersion -ne 1 -or (!$batchState -and $plan.approvalId -ne 'RELEASE-004-LAUNCH-RECOVERY-02-PHASE-A-20261112') -or
    $plan.appSha -ne '0e632c59d775e072936044d5dce247ae74fb8cc2' -or
    $plan.runnerSha -ne 'b48b187cc959e177dea71d8363c3daacdee7bfad' -or
    $plan.maximumInvocations -ne 1 -or (!$batchState -and $plan.timeoutMs -ne 1800000) -or
    $plan.hostRxLimitBytes -ne 8GB -or $plan.rootLimitBytes -ne 10GB -or $plan.minFreeBytes -ne 8GB -or
    $plan.outputLimitChars -ne 4194304 -or $plan.gradleInvoked -or $plan.AAB_READY -or
    $plan.strictPolicy.status -ne 'POLICY_PREFLIGHT_ONLY') { throw 'GRAPH_PLAN_CONTRACT' }
if ((Get-FileHash -LiteralPath $PSCommandPath).Hash.ToLowerInvariant() -ne $plan.launcherSha256) { throw 'GRAPH_LAUNCHER_DRIFT' }
$ambientPaths = @('C:\b\node_modules','C:\node_modules')
if ($batchState) { $ambientPaths += @((Join-Path $batchState.root 'node_modules'),(Join-Path $root 'node_modules')) }
foreach ($ambient in $ambientPaths) {
    if (Test-Path -LiteralPath $ambient) { throw 'GRAPH_AMBIENT_NODE_MODULES' }
}
# Check before the long immutable-input hash pass and every 128 completed files.
# A shared-host disk consumer can exhaust free space while this read-only pass runs.
$graphPreflightMinFree = if ($batchState) { [long]$batchState.entryMinFreeBytes } else { 8GB }
Assert-GraphPreflightFreeSpace (Get-GraphFreeBytes) $graphPreflightMinFree
        if ($batchState) { [void](Get-GraphChildTimeout $plan.timeoutMs $graphSupervisorWatch.ElapsedMilliseconds $batchState.reserveMs) }
$graphPreflightHashed = 0
$expectedFiles = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach ($input in $plan.inputFiles) {
    $path = [IO.Path]::GetFullPath([string]$input.path)
    if ((!$path.StartsWith($root + '\',[StringComparison]::OrdinalIgnoreCase) -and
        !($batchState -and $path.StartsWith($batchState.toolsRoot + '\',[StringComparison]::OrdinalIgnoreCase))) -or
        !$expectedFiles.Add($path)) { throw 'GRAPH_INPUT_PATH' }
    Assert-GraphPath $path
    if ((Get-Item -LiteralPath $path).Length -ne $input.bytes -or
        (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $input.sha256) { throw 'GRAPH_INPUT_DRIFT' }
    $graphPreflightHashed++
    if (($graphPreflightHashed % 128) -eq 0) {
        Assert-GraphPreflightFreeSpace (Get-GraphFreeBytes) $graphPreflightMinFree
        if ($batchState) { [void](Get-GraphChildTimeout $plan.timeoutMs $graphSupervisorWatch.ElapsedMilliseconds $batchState.reserveMs) }
    }
}
Assert-GraphPreflightFreeSpace (Get-GraphFreeBytes) $graphPreflightMinFree
        if ($batchState) { [void](Get-GraphChildTimeout $plan.timeoutMs $graphSupervisorWatch.ElapsedMilliseconds $batchState.reserveMs) }
[void]$expectedFiles.Add([IO.Path]::GetFullPath($PlanPath))
$pending = [Collections.Generic.Stack[string]]::new(); $pending.Push($root)
if ($batchState) { $pending.Push($batchState.toolsRoot) }
while ($pending.Count) {
    $directory = $pending.Pop()
    foreach ($entry in [IO.DirectoryInfo]::new($directory).EnumerateFileSystemInfos()) {
        if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'GRAPH_REPARSE' }
        if ($entry.Attributes -band [IO.FileAttributes]::Directory) { $pending.Push($entry.FullName) }
        elseif (!$expectedFiles.Contains($entry.FullName)) { throw 'GRAPH_UNLISTED_INPUT' }
    }
}
foreach ($name in $plan.mutableDirectories) {
    $directory = Join-Path $root $name
    Assert-GraphPath $directory $true
    if (@([IO.Directory]::EnumerateFileSystemEntries($directory)).Count) { throw 'GRAPH_FRESH_DIRECTORY_REQUIRED' }
}
$jobSource = Join-Path $root 'control\playWindowsJob.cs'
if ($plan.jobSha256 -ne $graphJobHash -or (Get-FileHash -LiteralPath $jobSource).Hash.ToLowerInvariant() -ne $graphJobHash) { throw 'GRAPH_JOB_PIN' }
$policyPath = Join-Path $root 'source\android\gradle\verification-metadata.xml'
if ((Get-FileHash -LiteralPath $policyPath).Hash.ToLowerInvariant() -ne $plan.policySha256) { throw 'GRAPH_POLICY_DRIFT' }

# Compile only pinned code, with compiler scratch under the fresh root.
$env:TEMP = Join-Path $root 'temp'; $env:TMP = $env:TEMP
Add-Type -Path $jobSource
[PlayIsolated.JobProcessRunner]::CheckSupport()
$storageRoot = if ($batchState) { $batchState.root } else { $root }
$reserve = if ($batchState) { [long]$batchState.reserveBytes } else { 0L }
$initial = Get-GraphStorage $storageRoot
$lastNetwork = if ($batchState) { $batchState.lastNetworkCounters } else { $null }
$currentNetwork = Get-GraphNetwork
$received = Get-GraphReceive $plan.networkBaseline $currentNetwork $plan.priorHostRxBytes $lastNetwork
$lastNetwork = $currentNetwork
if ($initial.bytes -ge (10GB-$reserve) -or $initial.freeBytes -lt $graphPreflightMinFree -or $received -ge (8GB-$reserve)) { throw 'GRAPH_PREFLIGHT_CAPACITY' }
if ($batchState -and $received -lt $batchState.lastReceiveBytes) { throw 'GRAPH_NETWORK_COUNTER_RESET' }
$environment = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach ($property in $plan.environment.PSObject.Properties) { $environment.Add($property.Name,[string]$property.Value) }
foreach ($emptyConfig in @('home\empty.npmrc','home\empty-global.npmrc')) {
    $stream = [IO.File]::Open((Join-Path $root $emptyConfig),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
    $stream.Dispose()
}
$started = if ($batchState) { $graphSupervisorStartedUtc } else { [DateTime]::UtcNow }
$markerPath = Join-Path $root 'control\graph-invocation.json'
# CREATE_NEW is the one-shot gate. Once created, failure also consumes 1/1.
$invocationMarker = @{schemaVersion=1; approvalId=$plan.approvalId; planSha256=$PlanSha256;
    task=':app:veroryPublicClosureProbe'; invocation=1; maximumInvocations=1; startedUtc=$started.ToString('o');
    initialStorage=$initial; initialChargedHostReceiveBytes=$received; environmentNames=@($environment.Keys | Sort-Object)}
if ($batchState) {
    $invocationMarker.batchAttempt=$batchState.attempt
    $invocationMarker.batchApprovalSha256=$batchState.approvalSha256
    $invocationMarker.batchPriorElapsedMs=$batchState.priorElapsedMs
    $invocationMarker.a2AuthorizationSha256=$batchState.a2AuthorizationSha256
    $invocationMarker.a3AuthorizationSha256=$batchState.a3AuthorizationSha256
}
$cancellation = [Threading.CancellationTokenSource]::new()
$jobTask=$null; $result=$null; $failure=$null; $abort=$null; $active=-1; $rootExited=$false
$samples=[Collections.Generic.List[object]]::new()
$peak=$initial.bytes
$elapsed = if ($batchState) { $graphSupervisorWatch } else { [Diagnostics.Stopwatch]::StartNew() }
$childTimeoutMs = if ($batchState) { Get-GraphChildTimeout $plan.timeoutMs $elapsed.ElapsedMilliseconds $batchState.reserveMs } else { [int]$plan.timeoutMs }
$childStopAtMs = [long]$elapsed.ElapsedMilliseconds + [long]$childTimeoutMs
try {
    # Direct Java launch: no cmd.exe, shell interpolation, Gradle batch script, or inherited environment.
    $jobTask=Start-GraphOnce $markerPath $invocationMarker {
        [PlayIsolated.JobProcessRunner]::Start([string]$plan.javaExe,[string]$plan.commandLine,
            [string]$plan.workingDirectory,$environment,[int]$childTimeoutMs,4194304,$cancellation.Token)
    }
    do {
        if (!$jobTask.IsCompleted) { Start-Sleep -Milliseconds 2000 }
        $currentNetwork=Get-GraphNetwork
        $received=Get-GraphReceive $plan.networkBaseline $currentNetwork $plan.priorHostRxBytes $lastNetwork
        $lastNetwork=$currentNetwork
        $current=Get-GraphStorage $storageRoot
        $peak=[Math]::Max($peak,$current.bytes)
        $samples.Add(@{elapsedMs=[long]$elapsed.ElapsedMilliseconds; chargedHostReceiveBytes=$received;
            rootBytes=$current.bytes; freeBytes=$current.freeBytes})
        if ($received -ge (8GB-$reserve)) { $abort='GRAPH_NETWORK_LIMIT'; $cancellation.Cancel() }
        if ($current.bytes -ge (10GB-$reserve) -or $current.freeBytes -lt (8GB+$reserve)) { $abort='GRAPH_STORAGE_LIMIT'; $cancellation.Cancel() }
        if ($elapsed.ElapsedMilliseconds -ge $childStopAtMs) { $abort='GRAPH_TIME_LIMIT'; $cancellation.Cancel() }
    } while (!$jobTask.IsCompleted)
    $result=$jobTask.GetAwaiter().GetResult()
    $active=[int]$result.ActiveProcessesAfterStop
    $rootExited=$true
} catch {
    $cancellation.Cancel()
    $failure=Get-GraphFailure $_
    $exception=$_.Exception
    while ($exception.InnerException) { $exception=$exception.InnerException }
    if ($exception.PSObject.Properties['ActiveProcessesAfterStop']) { $active=[int]$exception.ActiveProcessesAfterStop }
    if ($exception.PSObject.Properties['RootProcessExited']) { $rootExited=[bool]$exception.RootProcessExited }
} finally {
    $cancellation.Cancel()
    if ($jobTask -and !$jobTask.IsCompleted) {
        try { [void]$jobTask.Wait(10000) } catch {}
    }
    if ($jobTask -and $jobTask.IsCompleted -and !$result) {
        try {
            $result=$jobTask.GetAwaiter().GetResult()
            $active=[int]$result.ActiveProcessesAfterStop; $rootExited=$true
        } catch {
            $exception=$_.Exception
            while ($exception.InnerException) { $exception=$exception.InnerException }
            if ($exception.PSObject.Properties['ActiveProcessesAfterStop']) { $active=[int]$exception.ActiveProcessesAfterStop }
            if ($exception.PSObject.Properties['RootProcessExited']) { $rootExited=[bool]$exception.RootProcessExited }
        }
    }
    if (!$batchState) { $elapsed.Stop() }
}
$exitCode=$null; $stdoutHash=$null; $stderrHash=$null
if ($result) {
    $exitCode=[int]$result.ExitCode
    foreach ($pair in @(@('stdout',[string]$result.Stdout),@('stderr',[string]$result.Stderr))) {
        $path=Join-Path $root ('logs\gradle.'+$pair[0]+'.log')
        $stream=[IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
        try { $data=$graphUtf8.GetBytes($pair[1]); $stream.Write($data,0,$data.Length) } finally { $stream.Dispose() }
        $hash=(Get-FileHash -LiteralPath $path).Hash.ToLowerInvariant()
        if ($pair[0] -eq 'stdout') { $stdoutHash=$hash } else { $stderrHash=$hash }
    }
}
$success=($null -ne $exitCode -and $exitCode -eq 0 -and !$failure -and !$abort -and $active -eq 0 -and $rootExited)
$finalStorage = Get-GraphStorage $storageRoot
$currentNetwork=Get-GraphNetwork
$finalReceive = Get-GraphReceive $plan.networkBaseline $currentNetwork $plan.priorHostRxBytes $lastNetwork
$lastNetwork=$currentNetwork
if ($batchState) {
    $elapsed.Stop()
    if ($elapsed.ElapsedMilliseconds -ge $plan.timeoutMs -or $elapsed.ElapsedMilliseconds + $batchState.priorElapsedMs -ge $batchState.cumulativeTimeoutMs) { $abort='GRAPH_FINAL_TIME_LIMIT' }
}
if ($finalReceive -lt $received) { $abort='GRAPH_NETWORK_COUNTER_RESET' }
$received=[Math]::Max($received,$finalReceive)
$peak=[Math]::Max($peak,$finalStorage.bytes)
if ($received -ge (8GB-$reserve) -or $finalStorage.bytes -ge (10GB-$reserve) -or $finalStorage.freeBytes -lt (8GB+$reserve)) { $abort='GRAPH_FINAL_CAPACITY_LIMIT' }
$success=($success -and !$abort)
$receipt = @{
    schemaVersion=1; status=$(if($success){'PROCESS_COMPLETED_GRAPH_REQUIRES_REVIEW'}else{'FAILED'});
    planSha256=$PlanSha256; manifestSha256=$plan.manifestSha256; appSha=$plan.appSha; runnerSha=$plan.runnerSha;
    invocation=1; maximumInvocations=1; gradleLaunchRequests=1; startedUtc=$started.ToString('o');
    completedUtc=[DateTime]::UtcNow.ToString('o'); elapsedMs=[long]$elapsed.ElapsedMilliseconds;
    exitCode=$exitCode; abort=$abort; failure=$failure; activeDescendantsAfterStop=$active; rootProcessExited=$rootExited;
    chargedHostReceiveBytes=$received; peakObservedRootBytes=$peak; samples=$samples;
    stdoutSha256=$stdoutHash; stderrSha256=$stderrHash; rawLogsAvailable=[bool]$result;
    taskEntryPresent=(Test-Path -LiteralPath (Join-Path $root 'output\probe-task-entry.json'));
    runtimeGraphPresent=(Test-Path -LiteralPath (Join-Path $root 'output\runtime-graph.json'));
    networkScope='pinned physical adapter lifetime counters conservatively charged; observational, not per-process or hard quota';
    storageScope='new root logical bytes observed; not an OS quota'; sourceRootPreserved=$true; costActivated=0; AAB_READY=$false;
    finalStorage=$finalStorage
}
if ($batchState) {
    $receipt.approvalId=$plan.approvalId
    $receipt.batchAttempt=$batchState.attempt
    $receipt.batchApprovalSha256=$batchState.approvalSha256
    $receipt.cumulativeElapsedMs=([long]$batchState.priorElapsedMs + [long]$elapsed.ElapsedMilliseconds)
    $receipt.stopReserveBytes=$reserve
    $receipt.stopReserveMs=$batchState.reserveMs
    $receipt.preparationElapsedMs=$batchState.preparationElapsedMs
    $receipt.preparationDebitSha256=$batchState.preparationDebitSha256
    $receipt.postDebitElapsedMs=$batchState.postDebitElapsedMs
    $receipt.a2AuthorizationSha256=$batchState.a2AuthorizationSha256
    $receipt.a3AuthorizationSha256=$batchState.a3AuthorizationSha256
    $receipt.preflightElapsedMs=($childStopAtMs-$childTimeoutMs)
    $receipt.finalNetworkCounters=$lastNetwork
    $receipt.networkScope='all physical host receive since immutable batch baseline; includes preparation/inter-attempt traffic; observational'
    $receipt.storageScope='entire new batch root including shared tools and all completed attempts; observational'
}
Write-GraphNewJson (Join-Path $root 'output\graph-launch-receipt.json') $receipt
# Raw child output remains private under logs; print only fixed status and counts.
Write-Output ('GRAPH_FINISHED success='+$success+' exit='+$exitCode+' activeDescendants='+$active)
if ($success) { exit 0 }
exit 1
