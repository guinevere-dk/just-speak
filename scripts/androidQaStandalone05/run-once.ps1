param([switch]$PreflightOnly)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$qaRoot = 'C:\b\q05-cc494fc'
$qaJava = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot'
$qaJava17 = 'C:\Program Files\Eclipse Adoptium\jdk-17.0.19.10-hotspot'
$qaNode = 'C:\Program Files\nodejs'
$qaSdk = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Android\Sdk'
$qaWin = [Environment]::GetEnvironmentVariable('SystemRoot')
$qaGit = Split-Path (Get-Command git.exe).Source
$qaUtf8 = [Text.UTF8Encoding]::new($false)
function Save-QaJson($Path, $Value) {
    if (Test-Path -LiteralPath $Path) { throw 'QA_RECEIPT_ALREADY_EXISTS' }
    [IO.File]::WriteAllText($Path, ($Value | ConvertTo-Json -Depth 12), $qaUtf8)
}
function Get-QaStorage {
    $pending = [Collections.Generic.Stack[string]]::new()
    $pending.Push($qaRoot)
    [long]$bytes = 0; [long]$files = 0
    while ($pending.Count) {
        $folder = $pending.Pop()
        foreach ($entry in [IO.DirectoryInfo]::new($folder).EnumerateFileSystemInfos()) {
            if ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'QA_STORAGE_REPARSE' }
            if ($entry.Attributes -band [IO.FileAttributes]::Directory) { $pending.Push($entry.FullName) }
            else { $bytes += $entry.Length; $files++ }
        }
    }
    return @{bytes=$bytes; files=$files; freeBytes=([IO.DriveInfo]::new('C')).AvailableFreeSpace}
}
function Get-QaNetwork {
    $sample = @{}
    foreach ($adapter in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($adapter.NetworkInterfaceType -eq [Net.NetworkInformation.NetworkInterfaceType]::Loopback) { continue }
        $sample[$adapter.Id] = [long]$adapter.GetIPStatistics().BytesReceived
    }
    if (!$sample.Count) { throw 'QA_NETWORK_UNAVAILABLE' }
    return $sample
}
function Get-QaReceiveDelta($Baseline, $Current) {
    if ($Baseline.Count -ne $Current.Count) { throw 'QA_NETWORK_ADAPTER_CHANGE' }
    [long]$sum = 0
    foreach ($name in $Baseline.Keys) {
        if (!$Current.ContainsKey($name) -or $Current[$name] -lt $Baseline[$name]) { throw 'QA_NETWORK_COUNTER_RESET' }
        $sum += $Current[$name] - $Baseline[$name]
    }
    return $sum
}
if (!(Test-Path -LiteralPath (Join-Path $qaRoot 'prepared.json'))) { throw 'QA_NOT_PREPARED' }
$qaPrepared = Get-Content -LiteralPath (Join-Path $qaRoot 'prepared.json') -Raw | ConvertFrom-Json
if ($qaPrepared.sourceSha -ne '0e632c59d775e072936044d5dce247ae74fb8cc2' -or
    $qaPrepared.runnerSha -ne 'b48b187cc959e177dea71d8363c3daacdee7bfad') { throw 'QA_INPUT_BINDING' }
$qaJobSource = Join-Path $qaRoot 'qa-control\playWindowsJob.cs'
if ((Get-FileHash -LiteralPath $qaJobSource).Hash.ToLower() -ne '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22') { throw 'QA_JOB_CHECKSUM' }
foreach ($qaTool in @("$qaJava\bin\java.exe", "$qaJava17\bin\java.exe", "$qaNode\node.exe",
    "$qaSdk\platforms\android-36\android.jar", "$qaSdk\build-tools\36.0.0\aapt.exe",
    "$qaSdk\ndk\27.1.12297006\source.properties", "$qaSdk\cmake\3.22.1\bin\cmake.exe")) {
    if (!(Test-Path -LiteralPath $qaTool -PathType Leaf)) { throw 'QA_INSTALLED_TOOL_MISSING' }
}
# Compile trusted lifetime helper in the NEW root, not the ambient user's temp.
$env:TEMP = Join-Path $qaRoot 'temp'; $env:TMP = $env:TEMP
Add-Type -Path $qaJobSource
[PlayIsolated.JobProcessRunner]::CheckSupport()
$qaBefore = Get-QaStorage
$qaNetwork = Get-QaNetwork
[void](Get-QaReceiveDelta $qaNetwork (Get-QaNetwork))
if ($qaBefore.bytes -gt 2GB -or $qaBefore.freeBytes -lt 18GB) { throw 'QA_PREFLIGHT_CAPACITY' }
foreach ($qaPatch in $qaPrepared.patches) {
    if ((Get-FileHash -LiteralPath (Join-Path $qaRoot $qaPatch.path)).Hash.ToLower() -ne $qaPatch.afterSha256) { throw 'QA_PATCH_DRIFT' }
}
$qaEnvironment = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
$qaSettings = @{
    PATH="$qaNode;$qaJava\bin;$qaGit;$qaWin\System32;$qaWin"; PATHEXT='.COM;.EXE;.BAT;.CMD'
    SystemRoot=$qaWin; WINDIR=$qaWin; JAVA_HOME=$qaJava; ANDROID_HOME=$qaSdk; ANDROID_SDK_ROOT=$qaSdk
    ANDROID_USER_HOME=(Join-Path $qaRoot 'android-home'); USERPROFILE=(Join-Path $qaRoot 'home'); HOME=(Join-Path $qaRoot 'home')
    APPDATA=(Join-Path $qaRoot 'appdata'); LOCALAPPDATA=(Join-Path $qaRoot 'localappdata')
    GRADLE_USER_HOME=(Join-Path $qaRoot 'gradle-home'); TEMP=(Join-Path $qaRoot 'temp'); TMP=(Join-Path $qaRoot 'temp')
    EXPO_OFFLINE='1'; EXPO_NO_DOTENV='1'; EXPO_NO_TELEMETRY='1'; CI='1'
    NPM_CONFIG_CACHE=(Join-Path $qaRoot 'npm-cache'); METRO_CACHE_ROOT=(Join-Path $qaRoot 'metro-cache')
    NPM_CONFIG_USERCONFIG=(Join-Path $qaRoot 'home\empty.npmrc'); NPM_CONFIG_GLOBALCONFIG=(Join-Path $qaRoot 'home\empty-global.npmrc')
}
foreach ($qaPair in $qaSettings.GetEnumerator()) { $qaEnvironment.Add($qaPair.Key,[string]$qaPair.Value) }
if ($PreflightOnly) {
    $qaToolObservations = @()
    foreach ($qaVersionProbe in @(
        @{file="$qaNode\node.exe"; args='--version'; expected='^v24\.15\.0'},
        @{file="$qaJava\bin\java.exe"; args='-version'; expected='21\.0\.11'},
        @{file="$qaSdk\cmake\3.22.1\bin\cmake.exe"; args='--version'; expected='^cmake version 3\.22\.1(?:\s|-)'})) {
        $qaProbe = [PlayIsolated.JobProcessRunner]::Run($qaVersionProbe.file, $qaVersionProbe.args,
            $qaRoot, $qaEnvironment, 30000, 65536, [Threading.CancellationToken]::None)
        if ($qaProbe.ExitCode -ne 0 -or $qaProbe.ActiveProcessesAfterStop -ne 0 -or
            ($qaProbe.Stdout + $qaProbe.Stderr) -notmatch $qaVersionProbe.expected) { throw 'QA_NORMAL_TOOL_VERSION_PROBE_FAILED' }
        $qaToolObservations += @{name=[IO.Path]::GetFileName($qaVersionProbe.file); sha256=(Get-FileHash -LiteralPath $qaVersionProbe.file).Hash.ToLower(); exitCode=0; activeDescendants=0; expectedVersionMatched=$true}
    }
    Save-QaJson (Join-Path $qaRoot 'preflight.json') @{tools=$qaToolObservations; storage=$qaBefore; publicOnly=$true; jobSupport=$true; osSandbox=$false}
    Write-Output ('QA_PREFLIGHT_PASS storageBytes=' + $qaBefore.bytes + ' freeBytes=' + $qaBefore.freeBytes)
    exit 0
}
if (!(Test-Path -LiteralPath (Join-Path $qaRoot 'preflight.json'))) { throw 'QA_PREFLIGHT_RECEIPT_REQUIRED' }
if (Test-Path -LiteralPath (Join-Path $qaRoot 'gradle-attempt.json')) { throw 'QA_ALREADY_ATTEMPTED_NO_RETRY' }
$qaKey = Join-Path $qaRoot 'qa-debug.keystore'
if (Test-Path -LiteralPath $qaKey) { throw 'QA_KEY_ALREADY_EXISTS' }
[IO.File]::WriteAllText((Join-Path $qaRoot 'home\empty-global.npmrc'), '', $qaUtf8)
$qaKeyResult = [PlayIsolated.JobProcessRunner]::Run("$qaJava\bin\keytool.exe",
    ('-genkeypair -keystore "' + $qaKey + '" -storepass android -keypass android -alias androiddebugkey -dname "CN=My OPIc QA 88,O=Disposable QA,C=US" -keyalg RSA -keysize 2048 -validity 365'),
    $qaRoot, $qaEnvironment, 30000, 65536, [Threading.CancellationToken]::None)
if ($qaKeyResult.ExitCode -ne 0 -or $qaKeyResult.ActiveProcessesAfterStop -ne 0) { throw 'QA_KEY_GENERATION_FAILED' }
Save-QaJson (Join-Path $qaRoot 'qa-key-receipt.json') @{created=$true; exitCode=$qaKeyResult.ExitCode; activeDescendants=$qaKeyResult.ActiveProcessesAfterStop; debugOnly=$true}
$qaFlags = @('veroryDevelopmentAccountAuth','veroryDevelopmentAccountCanary','veroryInternalPlayAccountCanary',
    'veroryInternalPlayAccountBilling','veroryInternalPlayAccountAiVerification','veroryInternalPlayAccountVerificationClient',
    'veroryLocalLearningTransferPreview','veroryInternalPlayTransferWorkspace','veroryLocalLearningMetadataPreview','veroryInternalPlayUnsignedPreview')
$qaArgs = '/d /c gradlew.bat :app:assembleQaDebug --no-daemon --no-problems-report --no-configuration-cache --max-workers=2 --console=plain' +
    ' -Duser.home=' + $qaRoot + '\home -Djava.io.tmpdir=' + $qaRoot + '\temp' +
    ' -Porg.gradle.java.installations.auto-download=false -Porg.gradle.java.installations.auto-detect=false' +
    ' -Porg.gradle.java.installations.paths="' + $qaJava17 + ',' + $qaJava + '"' +
    ' -PreactNativeArchitectures=arm64-v8a -Pandroid.builder.sdkDownload=false -PveroryDebugKeystoreFile=' + $qaKey +
    ' -I ' + $qaRoot + '\qa-control\qa-guard.init.gradle' + (($qaFlags | ForEach-Object { ' -P' + $_ + '=false' }) -join '')
$qaStarted = [DateTime]::UtcNow
$qaNetwork = Get-QaNetwork
$qaInitial = Get-QaStorage
Save-QaJson (Join-Path $qaRoot 'gradle-attempt.json') @{startedUtc=$qaStarted.ToString('o'); task=':app:assembleQaDebug'; maximumInvocations=1; arguments=$qaArgs; environmentNames=@($qaEnvironment.Keys | Sort-Object); initialStorage=$qaInitial}
$qaCancellation = [Threading.CancellationTokenSource]::new()
$qaTask = $null; $qaResult = $null; $qaAbort = $null; $qaFailure = $null; $qaActive = -1
$qaSamples = [Collections.Generic.List[object]]::new()
$qaReceive = 0L; $qaPeakStorage = $qaInitial.bytes; $qaElapsed = [Diagnostics.Stopwatch]::StartNew()
try {
    # The sole Gradle launch. No --version, help, dry-run or second invocation.
    $qaTask = [PlayIsolated.JobProcessRunner]::Start("$qaWin\System32\cmd.exe", $qaArgs,
        (Join-Path $qaRoot 'android'), $qaEnvironment, 1800000, 4194304, $qaCancellation.Token)
    do {
        Start-Sleep -Seconds 10
        $qaReceive = Get-QaReceiveDelta $qaNetwork (Get-QaNetwork)
        if ($qaReceive -ge 2GB) { $qaAbort='NETWORK_RECEIVE_GOAL'; $qaCancellation.Cancel() }
        $qaCurrent = Get-QaStorage
        $qaPeakStorage = [Math]::Max($qaPeakStorage, $qaCurrent.bytes)
        $qaSamples.Add(@{elapsedSeconds=[int]$qaElapsed.Elapsed.TotalSeconds; hostReceiveDeltaBytes=$qaReceive; storageBytes=$qaCurrent.bytes; freeBytes=$qaCurrent.freeBytes})
        if ($qaCurrent.bytes -ge 10GB -or $qaCurrent.freeBytes -lt 8GB) { $qaAbort='STORAGE_GOAL'; $qaCancellation.Cancel() }
        Write-Output ('QA_BUILD elapsed=' + [int]$qaElapsed.Elapsed.TotalSeconds + ' hostRxBytes=' + $qaReceive + ' storageBytes=' + $qaCurrent.bytes)
    } while (!$qaTask.IsCompleted)
    $qaResult = $qaTask.GetAwaiter().GetResult()
    $qaActive = [int]$qaResult.ActiveProcessesAfterStop
} catch {
    $qaCancellation.Cancel()
    # Do not print an exception that might contain host paths or child output.
    $qaFailure = 'MONITOR_OR_CHILD_FAILURE'
    $qaException = $_.Exception
    while ($qaException.InnerException) { $qaException = $qaException.InnerException }
    if ($qaException.PSObject.Properties['Code']) { $qaFailure = $qaException.Code }
    if ($qaException.PSObject.Properties['ActiveProcessesAfterStop']) { $qaActive = $qaException.ActiveProcessesAfterStop }
} finally {
    $qaCancellation.Cancel()
    if ($qaTask -and !$qaTask.IsCompleted) {
        try { [void]$qaTask.GetAwaiter().GetResult() } catch {
            $qaException = $_.Exception
            while ($qaException.InnerException) { $qaException=$qaException.InnerException }
            if ($qaException.PSObject.Properties['ActiveProcessesAfterStop']) { $qaActive=$qaException.ActiveProcessesAfterStop }
        }
    }
    $qaElapsed.Stop()
}
$qaExit = $null; $qaOutHash = $null; $qaErrHash = $null
if ($qaResult) {
    $qaExit = $qaResult.ExitCode
    [IO.File]::WriteAllText((Join-Path $qaRoot 'logs\gradle.stdout.log'), $qaResult.Stdout, $qaUtf8)
    [IO.File]::WriteAllText((Join-Path $qaRoot 'logs\gradle.stderr.log'), $qaResult.Stderr, $qaUtf8)
    $qaOutHash=(Get-FileHash -LiteralPath (Join-Path $qaRoot 'logs\gradle.stdout.log')).Hash.ToLower()
    $qaErrHash=(Get-FileHash -LiteralPath (Join-Path $qaRoot 'logs\gradle.stderr.log')).Hash.ToLower()
}
Save-QaJson (Join-Path $qaRoot 'build-receipt.json') @{startedUtc=$qaStarted.ToString('o'); completedUtc=[DateTime]::UtcNow.ToString('o'); elapsedSeconds=$qaElapsed.Elapsed.TotalSeconds; gradleLaunchRequests=1; exitCode=$qaExit; abort=$qaAbort; failure=$qaFailure; activeDescendantsAfterStop=$qaActive; hostReceiveDeltaBytes=$qaReceive; peakObservedStorageBytes=$qaPeakStorage; samples=$qaSamples; stdoutSha256=$qaOutHash; stderrSha256=$qaErrHash; networkScope='whole-host adapter counter upper bound; no per-process attribution or hard quota'; costActivated=0}
Write-Output ('QA_BUILD_FINISHED exit=' + $qaExit + ' failure=' + $qaFailure + ' abort=' + $qaAbort + ' activeDescendants=' + $qaActive)
if ($null -ne $qaExit -and $qaExit -eq 0 -and !$qaFailure -and !$qaAbort -and $qaActive -eq 0) { exit 0 }
exit 1
