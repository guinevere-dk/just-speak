param(
    [Parameter(Mandatory=$true)][string]$PlanPath,
    [Parameter(Mandatory=$true)][ValidatePattern('^[a-f0-9]{64}$')][string]$PlanSha256,
    [Parameter(Mandatory=$true)][string]$ApprovedRoot
)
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
    $item = Get-Item -LiteralPath $Path -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'GRAPH_REPARSE' }
    if ([bool]$item.PSIsContainer -ne $Directory) { throw 'GRAPH_PATH_TYPE' }
    $parent = if ($Directory) { $item.Parent } else { $item.Directory }
    while ($null -ne $parent) {
        if ($parent.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'GRAPH_REPARSE' }
        $parent = $parent.Parent
    }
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
function Get-GraphReceive($Baseline, $Current, [long]$Prior) {
    [long]$received = $Prior
    foreach ($id in $graphPhysicalIds) {
        $before = [long]$Baseline.PSObject.Properties[$id].Value
        if (!$Current.ContainsKey($id) -or $Current[$id] -lt $before) { throw 'GRAPH_NETWORK_COUNTER_RESET' }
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
if ($root -notmatch '^C:\\b\\[A-Za-z0-9_-]{1,64}$' -or
    $root -ne [IO.Path]::GetFullPath($ApprovedRoot).TrimEnd('\') -or
    [IO.Path]::GetFullPath($PlanPath) -ne (Join-Path $root 'control\graph-plan.json') -or
    [IO.Path]::GetFullPath($PSCommandPath) -ne (Join-Path $root 'control\run-graph.ps1')) { throw 'GRAPH_APPROVED_ROOT' }
if ($plan.schemaVersion -ne 1 -or $plan.approvalId -ne 'RELEASE-004-LAUNCH-RECOVERY-02-PHASE-A-20261112' -or
    $plan.appSha -ne '0e632c59d775e072936044d5dce247ae74fb8cc2' -or
    $plan.runnerSha -ne 'b48b187cc959e177dea71d8363c3daacdee7bfad' -or
    $plan.maximumInvocations -ne 1 -or $plan.timeoutMs -ne 1800000 -or
    $plan.hostRxLimitBytes -ne 8GB -or $plan.rootLimitBytes -ne 10GB -or $plan.minFreeBytes -ne 8GB -or
    $plan.outputLimitChars -ne 4194304 -or $plan.gradleInvoked -or $plan.AAB_READY -or
    $plan.strictPolicy.status -ne 'POLICY_PREFLIGHT_ONLY') { throw 'GRAPH_PLAN_CONTRACT' }
if ((Get-FileHash -LiteralPath $PSCommandPath).Hash.ToLowerInvariant() -ne $plan.launcherSha256) { throw 'GRAPH_LAUNCHER_DRIFT' }
foreach ($ambient in @('C:\b\node_modules','C:\node_modules')) {
    if (Test-Path -LiteralPath $ambient) { throw 'GRAPH_AMBIENT_NODE_MODULES' }
}
$expectedFiles = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach ($input in $plan.inputFiles) {
    $path = [IO.Path]::GetFullPath([string]$input.path)
    if (!$path.StartsWith($root + '\',[StringComparison]::OrdinalIgnoreCase) -or !$expectedFiles.Add($path)) { throw 'GRAPH_INPUT_PATH' }
    Assert-GraphPath $path
    if ((Get-Item -LiteralPath $path).Length -ne $input.bytes -or
        (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $input.sha256) { throw 'GRAPH_INPUT_DRIFT' }
}
[void]$expectedFiles.Add([IO.Path]::GetFullPath($PlanPath))
$pending = [Collections.Generic.Stack[string]]::new(); $pending.Push($root)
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
$initial = Get-GraphStorage $root
$received = Get-GraphReceive $plan.networkBaseline (Get-GraphNetwork) $plan.priorHostRxBytes
if ($initial.bytes -ge 10GB -or $initial.freeBytes -lt 8GB -or $received -ge 8GB) { throw 'GRAPH_PREFLIGHT_CAPACITY' }
$environment = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach ($property in $plan.environment.PSObject.Properties) { $environment.Add($property.Name,[string]$property.Value) }
foreach ($emptyConfig in @('home\empty.npmrc','home\empty-global.npmrc')) {
    $stream = [IO.File]::Open((Join-Path $root $emptyConfig),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
    $stream.Dispose()
}
$started = [DateTime]::UtcNow
$markerPath = Join-Path $root 'control\graph-invocation.json'
# CREATE_NEW is the one-shot gate. Once created, failure also consumes 1/1.
$invocationMarker = @{schemaVersion=1; approvalId=$plan.approvalId; planSha256=$PlanSha256;
    task=':app:veroryPublicClosureProbe'; invocation=1; maximumInvocations=1; startedUtc=$started.ToString('o');
    initialStorage=$initial; initialChargedHostReceiveBytes=$received; environmentNames=@($environment.Keys | Sort-Object)}
$cancellation = [Threading.CancellationTokenSource]::new()
$jobTask=$null; $result=$null; $failure=$null; $abort=$null; $active=-1; $rootExited=$false
$samples=[Collections.Generic.List[object]]::new()
$peak=$initial.bytes
$elapsed=[Diagnostics.Stopwatch]::StartNew()
try {
    # Direct Java launch: no cmd.exe, shell interpolation, Gradle batch script, or inherited environment.
    $jobTask=Start-GraphOnce $markerPath $invocationMarker {
        [PlayIsolated.JobProcessRunner]::Start([string]$plan.javaExe,[string]$plan.commandLine,
            [string]$plan.workingDirectory,$environment,1800000,4194304,$cancellation.Token)
    }
    do {
        if (!$jobTask.IsCompleted) { Start-Sleep -Milliseconds 2000 }
        $received=Get-GraphReceive $plan.networkBaseline (Get-GraphNetwork) $plan.priorHostRxBytes
        $current=Get-GraphStorage $root
        $peak=[Math]::Max($peak,$current.bytes)
        $samples.Add(@{elapsedMs=[long]$elapsed.ElapsedMilliseconds; chargedHostReceiveBytes=$received;
            rootBytes=$current.bytes; freeBytes=$current.freeBytes})
        if ($received -ge 8GB) { $abort='GRAPH_NETWORK_LIMIT'; $cancellation.Cancel() }
        if ($current.bytes -ge 10GB -or $current.freeBytes -lt 8GB) { $abort='GRAPH_STORAGE_LIMIT'; $cancellation.Cancel() }
        if ($elapsed.ElapsedMilliseconds -ge 1800000) { $abort='GRAPH_TIME_LIMIT'; $cancellation.Cancel() }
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
    $elapsed.Stop()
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
Write-GraphNewJson (Join-Path $root 'output\graph-launch-receipt.json') @{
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
    storageScope='new root logical bytes observed; not an OS quota'; sourceRootPreserved=$true; costActivated=0; AAB_READY=$false
}
# Raw child output remains private under logs; print only fixed status and counts.
Write-Output ('GRAPH_FINISHED success='+$success+' exit='+$exitCode+' activeDescendants='+$active)
if ($success) { exit 0 }
exit 1
