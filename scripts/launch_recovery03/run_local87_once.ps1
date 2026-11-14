param(
    [Parameter(Mandatory=$true)][string]$Java21Home,
    [Parameter(Mandatory=$true)][string]$Java17Home,
    [Parameter(Mandatory=$true)][string]$NodeExecutable,
    [Parameter(Mandatory=$true)][string]$PowerShellExecutable,
    [Parameter(Mandatory=$true)][string]$AndroidSdk,
    [Parameter(Mandatory=$true)][ValidateRange(0,8589934592)][long]$PrechargedReceiveBytes,
    [ValidateSet('','local87-r2')][string]$AttemptId='',
    [switch]$FunctionsOnly
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# This launcher does not discover keys, download tools, or change the frozen app.
# It is a normal Windows Job lifetime boundary, NOT an OS security sandbox.
function Assert-Lr03([bool]$Condition, [string]$Code) {
    if (!$Condition) { throw [InvalidOperationException]::new($Code) }
}
function Quote-Lr03([string]$Value) {
    Assert-Lr03 ($Value.Length -gt 0 -and $Value -notmatch '["\r\n\x00]' -and !$Value.EndsWith('\')) 'ARGUMENT_SHAPE'
    return '"' + $Value + '"'
}
function Read-Lr03Json([string]$Path) {
    $item = Get-Item -LiteralPath $Path -Force
    Assert-Lr03 (!$item.PSIsContainer -and !($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $item.Length -lt 65536) 'CONTROL_FILE'
    return [IO.File]::ReadAllText($Path) | ConvertFrom-Json
}
function Get-Lr03Hash([IO.Stream]$Stream) {
    $Stream.Position = 0
    $hash = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($hash.ComputeHash($Stream))).Replace('-','').ToLowerInvariant() }
    finally { $hash.Dispose(); $Stream.Position = 0 }
}
function Open-Lr03ReadLock([string]$Path) {
    Assert-Lr03 ([IO.Path]::IsPathRooted($Path)) 'INPUT_ABSOLUTE_PATH'
    $full = [IO.Path]::GetFullPath($Path)
    $item = Get-Item -LiteralPath $full -Force
    Assert-Lr03 (!$item.PSIsContainer) 'INPUT_REGULAR_FILE'
    $cursor = $item
    while ($null -ne $cursor) {
        Assert-Lr03 (!($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'INPUT_REPARSE_POINT'
        $cursor = if ($cursor -is [IO.FileInfo]) { $cursor.Directory } else { $cursor.Parent }
    }
    return [IO.File]::Open($full,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
}
function Get-Lr03RootBytes([string]$Root) {
    [long]$total = 0; [int]$entries = 0
    $pending = [Collections.Generic.Stack[string]]::new(); $pending.Push($Root)
    while ($pending.Count -gt 0) {
        $directory = $pending.Pop()
        foreach ($path in [IO.Directory]::EnumerateFileSystemEntries($directory)) {
            $entries++; Assert-Lr03 ($entries -lt 500000) 'STORAGE_ENTRY_LIMIT'
            $attr = [IO.File]::GetAttributes($path)
            Assert-Lr03 (!($attr -band [IO.FileAttributes]::ReparsePoint)) 'STORAGE_REPARSE_POINT'
            if ($attr -band [IO.FileAttributes]::Directory) { $pending.Push($path) }
            else { $total += [IO.FileInfo]::new($path).Length }
        }
    }
    return $total
}
function Get-Lr03ReceiveCounters {
    $adapters = @(Get-NetAdapter -Physical -ErrorAction Stop | Where-Object { $_.Status -eq 'Up' })
    Assert-Lr03 ($adapters.Count -gt 0) 'PHYSICAL_NETWORK_UNAVAILABLE'
    $counters = @{}
    foreach ($adapter in $adapters) {
        $stats = Get-NetAdapterStatistics -Name $adapter.Name -ErrorAction Stop
        $counters[[string]$adapter.InterfaceGuid] = [long]$stats.ReceivedBytes
    }
    return $counters
}
function Get-Lr03ReceiveDelta($Baseline, $Current) {
    Assert-Lr03 ((($Baseline.Keys | Sort-Object) -join ',') -ceq (($Current.Keys | Sort-Object) -join ',')) 'NETWORK_INTERFACE_CHANGED'
    [long]$delta = 0
    foreach ($key in $Baseline.Keys) {
        Assert-Lr03 ($Current[$key] -ge $Baseline[$key]) 'NETWORK_COUNTER_RESET'
        $delta += $Current[$key] - $Baseline[$key]
    }
    return $delta
}
function Write-Lr03New([string]$Path,[byte[]]$Bytes) {
    $stream = [IO.File]::Open($Path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
    try { $stream.Write($Bytes,0,$Bytes.Length); $stream.Flush($true) } finally { $stream.Dispose() }
}
function Get-Lr03AttemptLayout([string]$Root,[string]$Id) {
    Assert-Lr03 ($Id -ceq '' -or $Id -ceq 'local87-r2') 'ATTEMPT_ID'
    $base=Join-Path $Root 'control'
    return @{
        attemptId=$Id; baseControl=$base
        attemptControl=$(if ($Id -ceq '') { $base } else { Join-Path $base 'local87-r2' })
        wrapper=$(if ($Id -ceq '') { Join-Path $Root 'source\scripts\buildAndroidPlayBundle.ps1' }
                  else { Join-Path $Root 'source\scripts\buildAndroidPlayBundle-local87-r2.ps1' })
    }
}
function Assert-Lr03PriorAttempt($Marker,$Receipt,[string]$AppSha) {
    Assert-Lr03 ($Marker.sourceSha -ceq $AppSha -and $Marker.maximumAttempts -eq 1) 'PRIOR_MARKER_IDENTITY'
    Assert-Lr03 ($Receipt.sourceSha -ceq $AppSha -and $Receipt.wrapperAttempts -eq 1 -and
        $Receipt.status -ceq 'WRAPPER_FAILED' -and $Receipt.exitCode -eq 1 -and
        $Receipt.signedAabApprovalConsumed -eq $true -and $Receipt.activeProcessesAfterStop -eq 0 -and
        $Receipt.privateInputsUnchanged -eq $true) 'PRIOR_ATTEMPT_NOT_SAFELY_CLOSED'
}

if ($FunctionsOnly) { return }
$root = 'C:\b\r03-w87-f8200aa'
$appSha = '0e632c59d775e072936044d5dce247ae74fb8cc2'
$jobSha = '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
$layout=Get-Lr03AttemptLayout $root $AttemptId
$control = $layout.baseControl
$attemptControl = $layout.attemptControl
$helper = Join-Path $control 'playWindowsJob.cs'
$sdk = $AndroidSdk
$wrapper = $layout.wrapper
$source = Join-Path $root 'source'
$candidateHome = Join-Path $root 'home'
$temp = Join-Path $root 'temp'
$native = Join-Path $root 'native'
$utf8 = [Text.UTF8Encoding]::new($false)
$locks = @{}; $before = @{}; $cts = $null; $task = $null
$receipt = [ordered]@{
    schemaVersion=1; task='RELEASE-004-LAUNCH-RECOVERY-03'; sourceSha=$appSha
    route='LOCAL_WINDOWS_ALPHA87_INTERNAL_PLAY_SIGNED_ONCE'; attemptId=$AttemptId; status='BLOCKED'; wrapperAttempts=0
    gradleInvocationCount=$null; signedAabApprovalConsumed=$false; exitCode=$null
    activeProcessesAfterStop=$null; startedUtc=[DateTime]::UtcNow.ToString('o')
    privateInputsUnchanged=$null; stdoutPublished=$false; stderrPublished=$false
    boundary='Normal Windows Job; no restricted token or claim of OS isolation.'
    limits=@{seconds=1200;rootBytes=10GB;receivedBytes=8GB;minimumFreeBytes=(8GB+128MB);outputBytes=4MB}
    sampledStoragePeakBytes=0L; receivedBytesSinceLauncherStart=0L; prechargedReceivedBytes=$PrechargedReceiveBytes; totalReceivedChargeBytes=$PrechargedReceiveBytes
    counterScope='Precharged preparation plus all active physical adapter delta; includes unrelated host traffic.'
}
$clock = [Diagnostics.Stopwatch]::StartNew(); $failureCode = $null; $baseline=$null; $drive=$null
try {
    Assert-Lr03 ($env:OS -eq 'Windows_NT') 'WINDOWS_REQUIRED'
    Assert-Lr03 ([IO.Path]::IsPathRooted($sdk)) 'SDK_ABSOLUTE_PATH'
    $sdk=[IO.Path]::GetFullPath($sdk)
    $sdkItem=Get-Item -LiteralPath $sdk -Force
    Assert-Lr03 ($sdkItem.PSIsContainer -and !($sdkItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'SDK_DIRECTORY'
    Assert-Lr03 (([IO.Path]::GetFullPath($root)).TrimEnd('\') -ceq $root) 'ROOT_IDENTITY'
    foreach ($path in @($root,$control,$attemptControl,$source,$candidateHome,$temp,$native)) {
        $item=Get-Item -LiteralPath $path -Force
        Assert-Lr03 ($item.PSIsContainer -and !($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'PREPARED_DIRECTORY_REQUIRED'
    }
    Assert-Lr03 (!(Test-Path -LiteralPath (Join-Path $attemptControl 'signed-build-attempt.json'))) 'ATTEMPT_ALREADY_CONSUMED'
    if ($AttemptId -ceq 'local87-r2') {
        $priorMarkerPath=Join-Path $control 'signed-build-attempt.json'
        $priorReceiptPath=Join-Path $control 'local87-launch-receipt.json'
        $locks['priorMarker']=Open-Lr03ReadLock $priorMarkerPath
        $locks['priorReceipt']=Open-Lr03ReadLock $priorReceiptPath
        Assert-Lr03PriorAttempt (Read-Lr03Json $priorMarkerPath) (Read-Lr03Json $priorReceiptPath) $appSha
        $receipt.previousAttempt=@{wrapperAttempts=1;status='WRAPPER_FAILED';preserved=$true
            markerSha256=(Get-Lr03Hash $locks['priorMarker']);receiptSha256=(Get-Lr03Hash $locks['priorReceipt'])}
    }
    $contract = Read-Lr03Json (Join-Path $attemptControl 'launch-contract.json')
    Assert-Lr03 ($contract.appSha -ceq $appSha -and $contract.jobSha256 -ceq $jobSha -and $contract.candidateRoot -ceq $root) 'CONTRACT_IDENTITY'
    Assert-Lr03 ($contract.wrapperSha256 -cmatch '^[a-f0-9]{64}$') 'WRAPPER_PIN_REQUIRED'
    if ($AttemptId -ceq 'local87-r2') { Assert-Lr03 ($contract.attemptId -ceq $AttemptId) 'ATTEMPT_CONTRACT_IDENTITY' }
    $locks['wrapper']=Open-Lr03ReadLock $wrapper
    Assert-Lr03 ((Get-Lr03Hash $locks['wrapper']) -ceq $contract.wrapperSha256) 'WRAPPER_HASH'
    $locks['helper']=Open-Lr03ReadLock $helper
    Assert-Lr03 ((Get-Lr03Hash $locks['helper']) -ceq $jobSha) 'JOB_HASH'
    foreach ($path in @($PowerShellExecutable,$NodeExecutable,(Join-Path $Java21Home 'bin\java.exe'),(Join-Path $Java17Home 'bin\java.exe'))) {
        $lock=Open-Lr03ReadLock $path; $lock.Dispose()
    }
    $drive=[IO.DriveInfo]::new([IO.Path]::GetPathRoot($root))
    Assert-Lr03 ($drive.AvailableFreeSpace -ge 12GB) 'ENTRY_FREE_SPACE'
    $initialBytes=Get-Lr03RootBytes $root
    Assert-Lr03 ($initialBytes -lt (10GB-640MB)) 'ENTRY_STORAGE_LIMIT'
    $receipt.initialRootBytes=$initialBytes; $receipt.initialFreeBytes=$drive.AvailableFreeSpace
    $baseline=Get-Lr03ReceiveCounters
    Assert-Lr03 ($PrechargedReceiveBytes -lt (8GB-64MB)) 'PRECHARGED_RECEIVE_LIMIT'
    $savedTemp=[Environment]::GetEnvironmentVariable('TEMP','Process')
    $savedTmp=[Environment]::GetEnvironmentVariable('TMP','Process')
    try {
        [Environment]::SetEnvironmentVariable('TEMP',$temp,'Process')
        [Environment]::SetEnvironmentVariable('TMP',$temp,'Process')
        Add-Type -TypeDefinition ([IO.File]::ReadAllText($helper))
    } finally {
        [Environment]::SetEnvironmentVariable('TEMP',$savedTemp,'Process')
        [Environment]::SetEnvironmentVariable('TMP',$savedTmp,'Process')
    }
    [PlayIsolated.JobProcessRunner]::CheckSupport()
    $binding=Read-Lr03Json (Join-Path $control 'private-binding.json')
    $required=@('keystorePath','credentialPath','firebaseConfigFile')
    Assert-Lr03 ((@($binding.PSObject.Properties.Name | Sort-Object) -join ',') -ceq (($required | Sort-Object) -join ',')) 'PRIVATE_BINDING_SCHEMA'
    foreach ($key in $required) {
        $path=[string]$binding.$key
        Assert-Lr03 (![IO.Path]::GetFullPath($path).StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)) 'PRIVATE_INPUT_OUTSIDE_CANDIDATE'
        $locks[$key]=Open-Lr03ReadLock $path; $before[$key]=Get-Lr03Hash $locks[$key]
    }
    # Direct executable invocation; private paths only, never password contents.
    $arguments = @('-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',(Quote-Lr03 $wrapper),
        '-Mode','Build','-InternalPlayCanary','-TransferWorkspace','-AccountVerificationClient','-AccountAiVerification','-AccountBilling',
        '-InternalVersionCode','88','-ReactNativeArchitectures','arm64-v8a','-NativeBuildStagingDirectory',(Quote-Lr03 $native),
        '-KeystorePath',(Quote-Lr03 ([string]$binding.keystorePath)),'-CredentialPath',(Quote-Lr03 ([string]$binding.credentialPath)),
        '-FirebaseConfigFile',(Quote-Lr03 ([string]$binding.firebaseConfigFile))) -join ' '
    $child=[Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($key in @('SystemRoot','WINDIR','ComSpec','PATHEXT')) { $child[$key]=[Environment]::GetEnvironmentVariable($key,'Process') }
    $child['PATH']=(Join-Path $Java21Home 'bin')+';'+(Split-Path -Parent $NodeExecutable)+';'+(Join-Path $env:SystemRoot 'System32')+';'+$env:SystemRoot
    $child['USERPROFILE']=$candidateHome; $child['HOME']=$candidateHome; $child['GRADLE_USER_HOME']=Join-Path $candidateHome '.gradle'
    $child['TEMP']=$temp; $child['TMP']=$temp; $child['JAVA_HOME']=$Java21Home
    $child['JAVA_TOOL_OPTIONS']='-Duser.home='+$candidateHome+' -Djava.io.tmpdir='+$temp
    $child['ANDROID_HOME']=$sdk; $child['ANDROID_SDK_ROOT']=$sdk
    $child['ANDROID_USER_HOME']=Join-Path $root 'android-user-home'
    $child['APPDATA']=Join-Path $candidateHome 'AppData\Roaming'; $child['LOCALAPPDATA']=Join-Path $candidateHome 'AppData\Local'
    $child['NPM_CONFIG_CACHE']=Join-Path $root 'npm-cache'; $child['METRO_CACHE_ROOT']=Join-Path $root 'metro-cache'
    $child['CI']='true'; $child['EXPO_NO_DOTENV']='1'; $child['EXPO_NO_TELEMETRY']='1'; $child['EXPO_OFFLINE']='1'
    $child['CMAKE_BUILD_PARALLEL_LEVEL']='2'
    foreach ($key in @('ANDROID_USER_HOME','APPDATA','LOCALAPPDATA','NPM_CONFIG_CACHE','METRO_CACHE_ROOT')) {
        Assert-Lr03 ([IO.Directory]::Exists($child[$key])) 'PREPARED_CHILD_DIRECTORY_REQUIRED'
    }
    $marker=@{sourceSha=$appSha;attemptId=$AttemptId;wrapperSha256=$contract.wrapperSha256;jobSha256=$jobSha;startedUtc=[DateTime]::UtcNow.ToString('o');maximumAttempts=1}
    Write-Lr03New (Join-Path $attemptControl 'signed-build-attempt.json') ($utf8.GetBytes(($marker | ConvertTo-Json)))
    $receipt.wrapperAttempts=1; $receipt.signedAabApprovalConsumed=$true
    $cts=[Threading.CancellationTokenSource]::new()
    # Each stream is limited to524288UTF16 characters, conservatively below4MiB total UTF8.
    $task=[PlayIsolated.JobProcessRunner]::Start($PowerShellExecutable,$arguments,$source,$child,1200000,524288,$cts.Token)
    $receipt.status='RUNNING'; $lastStorage=-10.0
    while (!$task.IsCompleted) {
        Assert-Lr03 ($clock.Elapsed.TotalSeconds -lt 1200) 'ACTIVITY_TIMEOUT'
        Assert-Lr03 ($drive.AvailableFreeSpace -ge (8GB+128MB)) 'RUNTIME_FREE_SPACE'
        $rx=Get-Lr03ReceiveDelta $baseline (Get-Lr03ReceiveCounters)
        $receipt.receivedBytesSinceLauncherStart=$rx
        $receipt.totalReceivedChargeBytes=$PrechargedReceiveBytes+$rx
        Assert-Lr03 ($receipt.totalReceivedChargeBytes -lt (8GB-64MB)) 'RECEIVE_LIMIT'
        if ($clock.Elapsed.TotalSeconds-$lastStorage -ge 5) {
            $bytes=Get-Lr03RootBytes $root; $lastStorage=$clock.Elapsed.TotalSeconds
            $receipt.sampledStoragePeakBytes=[Math]::Max([long]$receipt.sampledStoragePeakBytes,$bytes)
            Assert-Lr03 ($bytes -lt (10GB-640MB)) 'ROOT_STORAGE_LIMIT'
        }
        Start-Sleep -Milliseconds 500
    }
    $result=$task.GetAwaiter().GetResult()
    $receipt.exitCode=$result.ExitCode; $receipt.activeProcessesAfterStop=$result.ActiveProcessesAfterStop
    Assert-Lr03 ($result.ActiveProcessesAfterStop -eq 0) 'DESCENDANTS_REMAIN'
    $out=$utf8.GetBytes($result.Stdout); $err=$utf8.GetBytes($result.Stderr)
    Assert-Lr03 (($out.Length+$err.Length) -le 4MB) 'FINAL_OUTPUT_LIMIT'
    Write-Lr03New (Join-Path $attemptControl 'wrapper.stdout.local.log') $out
    Write-Lr03New (Join-Path $attemptControl 'wrapper.stderr.local.log') $err
    $receipt.stdoutSha256=(Get-FileHash -LiteralPath (Join-Path $attemptControl 'wrapper.stdout.local.log') -Algorithm SHA256).Hash.ToLowerInvariant()
    $receipt.stderrSha256=(Get-FileHash -LiteralPath (Join-Path $attemptControl 'wrapper.stderr.local.log') -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($result.ExitCode -eq 0) { $receipt.gradleInvocationCount=1; $receipt.status='WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED' }
    else { $receipt.status='WRAPPER_FAILED'; $failureCode='WRAPPER_NONZERO' }
} catch {
    $code=[string]$_.Exception.Message
    $failureCode=if ($code -cmatch '^[A-Z][A-Z0-9_]{2,100}$') { $code } else { 'LAUNCHER_FAILURE_DETAIL_RETAINED_LOCALLY_NOT_PUBLISHED' }
    $receipt.status='BLOCKED'
} finally {
    if ($null -ne $cts) { $cts.Cancel() }
    if ($null -ne $task) {
        try {
            if (!$task.IsCompleted) { [void]$task.Wait(15000) }
            if ($task.IsCompleted) {
                try { $final=$task.GetAwaiter().GetResult(); $receipt.activeProcessesAfterStop=$final.ActiveProcessesAfterStop }
                catch {
                    $exception=$_.Exception
                    while ($null -ne $exception.InnerException) { $exception=$exception.InnerException }
                    if ($exception -is [PlayIsolated.JobProcessException]) {
                        $receipt.jobFailureCode=$exception.Code; $receipt.activeProcessesAfterStop=$exception.ActiveProcessesAfterStop
                        $receipt.rootProcessExited=$exception.RootProcessExited
                    }
                }
            }
        } catch { $receipt.stopEvidenceUnavailable=$true }
        if ($receipt.activeProcessesAfterStop -ne 0) { $receipt.status='BLOCKED'; $failureCode='JOB_STOP_UNCONFIRMED' }
    }
    $unchanged=$true
    foreach ($key in $before.Keys) { try { if ((Get-Lr03Hash $locks[$key]) -cne $before[$key]) { $unchanged=$false } } catch { $unchanged=$false } }
    if ($before.Count -eq 3) { $receipt.privateInputsUnchanged=$unchanged; if (!$unchanged) { $receipt.status='BLOCKED';$failureCode='PRIVATE_INPUT_CHANGED' } }
    foreach ($stream in $locks.Values) { $stream.Dispose() }
    if ($null -ne $cts) { $cts.Dispose() }
    try {
        $bytes=Get-Lr03RootBytes $root; $receipt.sampledStoragePeakBytes=[Math]::Max([long]$receipt.sampledStoragePeakBytes,$bytes)
        $receipt.finalFreeBytes=$drive.AvailableFreeSpace
        if ($null -ne $baseline) { $receipt.receivedBytesSinceLauncherStart=Get-Lr03ReceiveDelta $baseline (Get-Lr03ReceiveCounters) }
        $receipt.totalReceivedChargeBytes=$PrechargedReceiveBytes+$receipt.receivedBytesSinceLauncherStart
        Assert-Lr03 ($bytes -lt (10GB-640MB) -and $drive.AvailableFreeSpace -ge (8GB+128MB) -and $receipt.totalReceivedChargeBytes -lt (8GB-64MB)) 'FINAL_RESOURCE_LIMIT'
    } catch { $receipt.finalResourceCheck='FAILED_OR_UNAVAILABLE'; if ($receipt.wrapperAttempts -gt 0) { $receipt.status='BLOCKED';$failureCode='FINAL_RESOURCE_CHECK' } }
    $receipt.failureCode=$failureCode; $receipt.elapsedSeconds=[Math]::Round($clock.Elapsed.TotalSeconds,3)
    $receipt.completedUtc=[DateTime]::UtcNow.ToString('o'); $receipt.absoluteStoragePeakProven=$false
    try { Write-Lr03New (Join-Path $attemptControl 'local87-launch-receipt.json') ($utf8.GetBytes(($receipt | ConvertTo-Json -Depth 8))) }
    catch { Write-Output '{"status":"RECEIPT_WRITE_FAILED","rawOutputPublished":false}';exit 2 }
}
Write-Output ($receipt | ConvertTo-Json -Depth 8 -Compress)
if ($receipt.status -ne 'WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED') { exit 2 }
