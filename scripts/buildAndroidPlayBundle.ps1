param(
    [string]$KeystorePath,
    [string]$CredentialPath,
    [string]$Mode = 'Build',
    [switch]$InternalPlayCanary,
    [switch]$TransferWorkspace,
    [switch]$AccountVerificationClient,
    [switch]$AccountAiVerification,
    [switch]$AccountBilling,
    [string]$InternalVersionCode = '0',
    [string]$FirebaseConfigFile,
    [string]$NativeBuildStagingDirectory,
    [string]$ReactNativeArchitectures = '',
    [string]$SourceSha,
    [string]$OutputRoot,
    [string]$Variant,
    [string]$ApplicationId,
    [string]$VersionName
)
$ErrorActionPreference = 'Stop'

# TASK-012: no executable signing path until settings/autolinking, included
# builds, library codegen and CMake have a separately reviewed isolation design.
# This is an unconditional barrier, before credentials, environment snapshots,
# external path checks, Gradle, logs or output creation. There is no override.
if ($Mode -ne 'Preflight') {
    Write-Output '{"status":"NO_GO_SIGNING_WRAPPER","nativeIsolation":"BLOCKED_NATIVE_ISOLATION","buildAllowed":false,"SIGNED_AAB":false,"PLAY_UPLOAD":false,"PRODUCTION_GO":false}'
    exit 1
}
try {
    # Even an empty explicit secret-input argument is rejected without inspecting
    # its location, existence or contents. Preflight accepts repository source only.
    foreach ($name in @('KeystorePath','CredentialPath','FirebaseConfigFile','NativeBuildStagingDirectory')) {
        if ($PSBoundParameters.ContainsKey($name)) { throw 'PREFLIGHT_ARGUMENT_REJECTED' }
    }
    if ($args.Count -ne 0) { throw 'PREFLIGHT_ARGUMENT_REJECTED' }
    # Node loader injection must be rejected before starting Node. Test only
    # presence, never retrieve or print the value (including empty variables).
    foreach ($name in @('NODE_OPTIONS','NODE_PATH')) {
        if (Test-Path -LiteralPath ('Env:' + $name)) { throw 'PREFLIGHT_ENVIRONMENT_REJECTED' }
    }
    $preflightArguments = @(
        (Join-Path $PSScriptRoot 'androidPlayPreflight.cjs'),
        '--source-sha', $SourceSha, '--output-root', $OutputRoot,
        '--variant', $Variant, '--abi', $ReactNativeArchitectures,
        '--version-name', $VersionName, '--version-code', [string]$InternalVersionCode,
        '--package', $ApplicationId
    )
    if ($InternalPlayCanary) { $preflightArguments += '--internal-play-canary' }
    if ($TransferWorkspace) { $preflightArguments += '--transfer-workspace' }
    if ($AccountVerificationClient) { $preflightArguments += '--account-verification-client' }
    if ($AccountAiVerification) { $preflightArguments += '--account-ai-verification' }
    if ($AccountBilling) { $preflightArguments += '--account-billing' }
    & node @preflightArguments
    exit $LASTEXITCODE
} catch {
    # Do not emit exception messages or the supplied paths/values.
    Write-Output '{"status":"PREFLIGHT_ARGUMENT_OR_ENVIRONMENT_REJECTED","buildAllowed":false,"SIGNED_AAB":false,"PLAY_UPLOAD":false,"PRODUCTION_GO":false}'
    exit 1
}

# Preserved legacy implementation for a future separately authorized redesign.
# Every current execution exits above; it must never be made reachable merely
# because a static Preflight returned exit 0. Cryptographic checks are unchanged.
[int]$InternalVersionCode = $InternalVersionCode
if (!$KeystorePath) { $KeystorePath = Join-Path $env:USERPROFILE 'Documents\Codex\private-signing\just-speak-play\just-speak-play-upload.p12' }
if (!$CredentialPath) { $CredentialPath = Join-Path $env:USERPROFILE 'Documents\Codex\private-signing\just-speak-play\just-speak-play-upload.password.dpapi' }
$repoRoot = Split-Path -Parent $PSScriptRoot
$pointer = [IntPtr]::Zero
$securePassword = $null
$buildOutput = $null
$plain = $null
$savedEnvironment = @{}
$names = @('PLAY_UPLOAD_SIGNING_STORE_FILE','PLAY_UPLOAD_SIGNING_STORE_PASSWORD','PLAY_UPLOAD_SIGNING_KEY_ALIAS','PLAY_UPLOAD_SIGNING_KEY_PASSWORD',
    'EXPO_NO_DOTENV','EXPO_OFFLINE','EXPO_NO_TELEMETRY','GRADLE_USER_HOME')
foreach ($name in $names) { $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
try {
    if ($AccountBilling -and (!$AccountVerificationClient -or !$AccountAiVerification)) { throw 'Billing requires a signed AI account client.' }
    if ($AccountAiVerification -and !$AccountVerificationClient) { throw 'AI verification requires the signed dedicated verification client.' }
    if ($AccountVerificationClient -and (!$InternalPlayCanary -or !$TransferWorkspace -or $Mode -ne 'Build')) {
        throw 'Verification client requires an isolated internal transfer build.'
    }
    if ($TransferWorkspace -and (!$InternalPlayCanary -or $Mode -ne 'Build')) {
        throw 'Transfer workspace requires an isolated internal Play build.'
    }
    # Require an operator-supplied Console-checked code before reading signing
    # inputs. The wrapper cannot establish remote version availability itself.
    if ($Mode -eq 'Build' -and (($InternalPlayCanary -and
        ($InternalVersionCode -lt 1 -or $InternalVersionCode -gt 2100000000 -or !$FirebaseConfigFile)) -or
        (!$InternalPlayCanary -and ($InternalVersionCode -ne 0 -or $FirebaseConfigFile)))) {
        throw 'Internal Play version/configuration required.'
    }
    # A shipped verification client must have one coherent version in every
    # source; reject stale JS/Expo metadata before reading signing credentials.
    if ($AccountVerificationClient) {
        $expo = (Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'app.json') | ConvertFrom-Json).expo
        $versionSource = Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'src\config\appVersion.ts')
        $gradleSource = Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'android\app\build.gradle')
        $sourceName = [regex]::Match($versionSource, "APP_VERSION = '([^']+)'").Groups[1].Value
        $sourceCode = [regex]::Match($versionSource, 'ANDROID_VERSION_CODE = (\d+)').Groups[1].Value
        $gradleName = [regex]::Match($gradleSource, 'versionName\s+"([^"]+)"').Groups[1].Value
        $gradleCode = [regex]::Match($gradleSource, 'versionCode\s+(\d+)').Groups[1].Value
        if ($expo.version -notmatch '^[0-9]+\.[0-9]+\.[0-9]+$' -or $expo.version -cne $sourceName -or
            $expo.version -cne $gradleName -or [string]$expo.android.versionCode -ne [string]$InternalVersionCode -or
            $sourceCode -ne [string]$InternalVersionCode -or $gradleCode -ne [string]$InternalVersionCode) {
            throw 'Release version metadata must agree with the Console-checked code.'
        }
    }
    $repoPath = [IO.Path]::GetFullPath($repoRoot).TrimEnd('\','/') + [IO.Path]::DirectorySeparatorChar
    foreach ($path in @($KeystorePath, $CredentialPath)) {
        if (!(Test-Path -LiteralPath $path -PathType Leaf) -or
            [IO.Path]::GetFullPath($path).StartsWith($repoPath, [StringComparison]::OrdinalIgnoreCase)) {
            throw 'External Play upload signing input unavailable.'
        }
    }
    $policy = Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'android\play-upload-signing-policy.json') | ConvertFrom-Json
    $keyHash = (Get-FileHash -LiteralPath $KeystorePath -Algorithm SHA256).Hash
    $credentialHash = (Get-FileHash -LiteralPath $CredentialPath -Algorithm SHA256).Hash
    $securePassword = (Get-Content -Raw -LiteralPath $CredentialPath).Trim() | ConvertTo-SecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $env:PLAY_UPLOAD_SIGNING_STORE_FILE = [IO.Path]::GetFullPath($KeystorePath)
    $env:PLAY_UPLOAD_SIGNING_KEY_ALIAS = $policy.alias
    $env:PLAY_UPLOAD_SIGNING_STORE_PASSWORD = $plain
    $env:PLAY_UPLOAD_SIGNING_KEY_PASSWORD = $plain
    $env:EXPO_NO_DOTENV = '1'
    $env:EXPO_OFFLINE = '1'
    $env:EXPO_NO_TELEMETRY = '1'
    $env:GRADLE_USER_HOME = Join-Path $env:USERPROFILE '.gradle'
    $variant = if ($InternalPlayCanary) { 'internalPlayRelease' } else { 'playRelease' }
    $task = if ($Mode -eq 'VerifyConfig') { ':app:verifyPlayUploadSigning' } else { ':app:bundle' + $variant.Substring(0,1).ToUpperInvariant() + $variant.Substring(1) }
    $gradleArguments = @('-p',(Join-Path $repoRoot 'android'),$task,'--offline','--no-daemon','--no-configuration-cache','--console=plain')
    if ($InternalPlayCanary -and $Mode -eq 'Build') {
        $gradleArguments += @('-PveroryInternalPlayAccountCanary=true',
            ('-PveroryInternalPlayVersionCode=' + $InternalVersionCode),
            ('-PveroryFirebaseConfigFile=' + $FirebaseConfigFile))
    }
    if ($TransferWorkspace) { $gradleArguments += '-PveroryInternalPlayTransferWorkspace=true' }
    if ($AccountVerificationClient) { $gradleArguments += '-PveroryInternalPlayAccountVerificationClient=true' }
    if ($AccountAiVerification) { $gradleArguments += '-PveroryInternalPlayAccountAiVerification=true' }
    if ($AccountBilling) { $gradleArguments += '-PveroryInternalPlayAccountBilling=true' }
    if ($NativeBuildStagingDirectory) { $gradleArguments += '-PveroryNativeBuildStagingDirectory=' + $NativeBuildStagingDirectory }
    if ($ReactNativeArchitectures) { $gradleArguments += '-PreactNativeArchitectures=' + $ReactNativeArchitectures }
    # Windows PowerShell 5 treats native stderr as RemoteException under Stop.
    # Capture both streams first, redact, and judge only the real exit code.
    $taskNativeErrorPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $buildOutput = & (Join-Path $repoRoot 'android\gradlew.bat') @gradleArguments 2>&1
        $buildExit = $LASTEXITCODE
    } finally { $ErrorActionPreference = $taskNativeErrorPreference }

    $safeLog = (($buildOutput | ForEach-Object { [string]$_ }) -join [Environment]::NewLine).Replace($plain, '[REDACTED]')
    $logDir = Join-Path $repoRoot $(if ($AccountVerificationClient) { '.local-beta\verification-client-20261017\signed' } elseif ($TransferWorkspace) { '.local-beta\internal-play-transfer\signed' } elseif ($InternalPlayCanary) { '.local-beta\internal-play-canary\signed' } else { '.local-beta\09b-a\play-aab' })
    New-Item -ItemType Directory -Force -Path $logDir | Out-Null
    [IO.File]::WriteAllText((Join-Path $logDir 'gradle-redacted.log'), $safeLog)
    if ($buildExit -ne 0) { throw 'Play bundle build rejected.' }
    if ($keyHash -ne (Get-FileHash -LiteralPath $KeystorePath -Algorithm SHA256).Hash -or
        $credentialHash -ne (Get-FileHash -LiteralPath $CredentialPath -Algorithm SHA256).Hash) {
        throw 'Play upload signing input changed.'
    }
    foreach ($name in @('PLAY_UPLOAD_SIGNING_STORE_PASSWORD','PLAY_UPLOAD_SIGNING_KEY_PASSWORD')) {
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
    }
    if ($Mode -eq 'VerifyConfig') {
        Write-Output 'PLAY_UPLOAD_SIGNING_CONFIG_VERIFIED'
        return
    }

    $bundle = Join-Path $repoRoot ('android\app\build\outputs\bundle\' + $variant + '\app-' + $variant + '.aab')
    if (!(Test-Path -LiteralPath $bundle -PathType Leaf)) { throw 'Play bundle missing.' }
    $jdkBin = Split-Path -Parent (Get-Command java.exe -ErrorAction Stop).Source
    $jarVerify = & (Join-Path $jdkBin 'jarsigner.exe') -verify $bundle 2>&1
    if ($LASTEXITCODE -ne 0 -or (($jarVerify | Out-String) -notmatch 'jar verified')) { throw 'Bundle JAR signature invalid.' }
    $certificate = & (Join-Path $jdkBin 'keytool.exe') -printcert -jarfile $bundle 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Bundle certificate unavailable.' }
    $fingerprintMatch = [regex]::Match(($certificate | Out-String), 'SHA256:\s*([0-9A-F:]+)', [Text.RegularExpressions.RegexOptions]::IgnoreCase)
    $fingerprint = $fingerprintMatch.Groups[1].Value.Replace(':','').ToUpperInvariant()
    if ($fingerprint -ne $policy.certificateSha256) { throw 'Bundle upload signer mismatch.' }

    # AGP's bundle input manifest is the authoritative source used to produce the
    # binary manifest in this exact AAB. Play independently revalidates it on upload.
    $capitalVariant = $variant.Substring(0,1).ToUpperInvariant() + $variant.Substring(1)
    $manifestPath = Join-Path $repoRoot ('android\app\build\intermediates\merged_manifests\' + $variant + '\process' + $capitalVariant + 'Manifest\AndroidManifest.xml')
    if (!(Test-Path -LiteralPath $manifestPath -PathType Leaf)) { throw 'Bundle manifest unavailable.' }
    $manifest = Get-Content -Raw -LiteralPath $manifestPath
    $package = [regex]::Match($manifest, '<manifest[\s\S]*?\bpackage="([^"]+)"').Groups[1].Value
    $versionCode = [regex]::Match($manifest, 'android:versionCode="(\d+)"').Groups[1].Value
    $versionName = [regex]::Match($manifest, 'android:versionName="([^"]+)"').Groups[1].Value
    $gradleText = Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'android\app\build.gradle')
    $expectedCode = [regex]::Match($gradleText, 'versionCode\s+(\d+)').Groups[1].Value
    $expectedVersion = [regex]::Match($gradleText, 'versionName\s+"([^"]+)"').Groups[1].Value
    if ($InternalPlayCanary) { $expectedCode = [string]$InternalVersionCode; if (!$AccountVerificationClient) { $expectedVersion += '.internal-play.canary' } }
    if ($package -ne $policy.applicationId -or $versionCode -ne $expectedCode -or $versionName -ne $expectedVersion -or
        $manifest -match 'android:debuggable="true"') {
        throw 'Bundle package, version, or debuggable state mismatch.'
    }
    $identity = [ordered]@{
        path = [IO.Path]::GetFullPath($bundle)
        filename = [IO.Path]::GetFileName($bundle)
        package = $package
        versionCode = [int]$versionCode
        versionName = $versionName
        sha256 = (Get-FileHash -LiteralPath $bundle -Algorithm SHA256).Hash
        uploadCertificateSha256 = $fingerprint
        debuggable = $false
        internalPlayCanary = [bool]$InternalPlayCanary
        transferWorkspace = [bool]$TransferWorkspace
        accountVerificationClient = [bool]$AccountVerificationClient
        accountAiVerification = [bool]$AccountAiVerification
        accountBilling = [bool]$AccountBilling
        consoleVersionConflictVerifiedByThisScript = $false
        sourceRevision = (& git -C $repoRoot rev-parse HEAD)
    }
    $identity | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $logDir 'identity.json') -Encoding utf8
    $identity | ConvertTo-Json
} catch {
    Write-Output 'PLAY_UPLOAD_SIGNING_BUILD_FAILED: check external inputs and .local-beta/09b-a/play-aab/gradle-redacted.log if present.'
    exit 1
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process') }
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    if ($null -ne $securePassword) { $securePassword.Dispose() }
    $plain = $null
    $buildOutput = $null
}
