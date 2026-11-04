param(
    [string]$KeystorePath = ([IO.Path]::Combine($env:USERPROFILE, 'Documents\Codex\private-signing\just-speak-play\just-speak-play-upload.p12')),
    [string]$CredentialPath = ([IO.Path]::Combine($env:USERPROFILE, 'Documents\Codex\private-signing\just-speak-play\just-speak-play-upload.password.dpapi')),
    [ValidateSet('Build','VerifyConfig')][string]$Mode = 'Build',
    [switch]$InternalPlayCanary,
    [switch]$TransferWorkspace,
    [switch]$AccountVerificationClient,
    [switch]$AccountAiVerification,
    [switch]$AccountBilling,
    [int]$InternalVersionCode = 0,
    [string]$FirebaseConfigFile,
    [string]$NativeBuildStagingDirectory,
    [ValidateSet('', 'arm64-v8a', 'armeabi-v7a,arm64-v8a,x86,x86_64')][string]$ReactNativeArchitectures = '',
    [string]$IsolatedGradleUserHome,
    [string]$PublicDependencyManifest,
    [string]$ExpectedSourceSha,
    [string]$ExpectedManifestSha256
)
$ErrorActionPreference = 'Stop'
$repoRoot = [IO.Directory]::GetParent($PSScriptRoot).FullName
$isolatedMode = $PSBoundParameters.ContainsKey('IsolatedGradleUserHome') -or $PSBoundParameters.ContainsKey('PublicDependencyManifest') -or $PSBoundParameters.ContainsKey('ExpectedSourceSha') -or $PSBoundParameters.ContainsKey('ExpectedManifestSha256')
$isolated = $null
$childResult = $null
$pointer = [IntPtr]::Zero
$securePassword = $null
$buildOutput = $null
$plain = $null
$savedEnvironment = @{}
$names = @('PLAY_UPLOAD_SIGNING_STORE_FILE','PLAY_UPLOAD_SIGNING_STORE_PASSWORD','PLAY_UPLOAD_SIGNING_KEY_ALIAS','PLAY_UPLOAD_SIGNING_KEY_PASSWORD',
    'EXPO_NO_DOTENV','EXPO_OFFLINE','EXPO_NO_TELEMETRY','GRADLE_USER_HOME','PSModulePath')
foreach ($name in $names) { $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
try {
    if ($isolatedMode) {
        # Check the host module search path before any autoloaded public cmdlet.
        $trustedModules = [IO.Path]::Combine($PSHOME,'Modules')
        $startupModules = @($trustedModules,
            [IO.Path]::Combine([Environment]::GetFolderPath('MyDocuments'),'WindowsPowerShell\Modules'),
            [IO.Path]::Combine([Environment]::GetFolderPath('MyDocuments'),'PowerShell\Modules'),
            [IO.Path]::Combine([Environment]::GetFolderPath('ProgramFiles'),'WindowsPowerShell\Modules'),
            [IO.Path]::Combine([Environment]::GetFolderPath('ProgramFiles'),'PowerShell\Modules'),
            [IO.Path]::Combine([Environment]::GetFolderPath('Windows'),'System32\WindowsPowerShell\v1.0\Modules'))
        foreach ($modulePath in ($env:PSModulePath -split ';')) {
            if (!$modulePath -or $modulePath.TrimEnd('\') -inotin $startupModules) { throw 'PLAY_ISOLATED_ENVIRONMENT' }
        }
        # PowerShell adds its standard user/system search roots during startup.
        # Remove them before any cmdlet can autoload; restore the caller in finally.
        $env:PSModulePath = $trustedModules
        if (!$IsolatedGradleUserHome -or !$PublicDependencyManifest -or !$ExpectedSourceSha -or !$ExpectedManifestSha256 -or
            !$InternalPlayCanary -or !$TransferWorkspace -or !$AccountVerificationClient -or !$AccountAiVerification -or !$AccountBilling -or
            $Mode -ne 'Build' -or $InternalVersionCode -ne 88 -or $ReactNativeArchitectures -cne 'arm64-v8a') { throw 'PLAY_ISOLATED_INPUT' }
        . (Join-Path $PSScriptRoot 'playIsolatedPreflight.ps1')
        $isolated = Test-PlayIsolatedPreflight -RepoRoot $repoRoot -GradleHome $IsolatedGradleUserHome -ManifestPath $PublicDependencyManifest -SourceSha $ExpectedSourceSha -ManifestSha $ExpectedManifestSha256 -FirebasePath $FirebaseConfigFile -KeystorePath $KeystorePath -CredentialPath $CredentialPath -NativeStagingPath $NativeBuildStagingDirectory
        foreach ($path in $isolated.Writable) { $null = New-Item -ItemType Directory -Path $path -Force }
    }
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
        if ($isolatedMode -and ($expo.version -cne '1.1.9' -or $expo.android.package -cne 'com.justspeak.app')) { throw 'PLAY_ISOLATED_PRODUCT_DRIFT' }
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
    $env:GRADLE_USER_HOME = if ($isolatedMode) { $isolated.GradleHome } else { Join-Path $env:USERPROFILE '.gradle' }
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
    if ($isolatedMode) {
        $signingEnvironment = @{}
        foreach ($name in $names | Where-Object { $_ -like 'PLAY_UPLOAD_SIGNING_*' }) {
            $signingEnvironment[$name] = [Environment]::GetEnvironmentVariable($name,'Process')
        }
        try {
            $childResult = Invoke-PlayIsolatedProcess $isolated $isolated.Cmd (@((Join-Path $repoRoot 'android\gradlew.bat')) + $gradleArguments) $signingEnvironment
            $buildExit = $childResult.ExitCode
        } finally {
            $signingEnvironment.Clear()
            $childResult = $null
        }
        # Public logs deliberately contain no native output, paths or identities.
        $safeLog = 'PLAY_ISOLATED_CHILD_EXIT=' + [string]$buildExit
        $logDir = $isolated.LogDir
        $stream = [IO.File]::Open((Join-Path $logDir 'gradle-redacted.log'),[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
        try { $bytes = [Text.Encoding]::UTF8.GetBytes($safeLog); $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
    } else {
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
    }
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
    if ($isolatedMode) {
        $jdkBin = $isolated.JdkBin
        $childResult = Invoke-PlayIsolatedProcess $isolated (Join-Path $jdkBin 'jarsigner.exe') @('-verify',$bundle)
        if ($childResult.ExitCode -ne 0 -or $childResult.Stdout -notmatch 'jar verified') { throw 'Bundle JAR signature invalid.' }
        $childResult = Invoke-PlayIsolatedProcess $isolated (Join-Path $jdkBin 'keytool.exe') @('-printcert','-jarfile',$bundle)
        if ($childResult.ExitCode -ne 0) { throw 'Bundle certificate unavailable.' }
        $certificate = $childResult.Stdout
        $childResult = $null
    } else {
        $jdkBin = Split-Path -Parent (Get-Command java.exe -ErrorAction Stop).Source
        $jarVerify = & (Join-Path $jdkBin 'jarsigner.exe') -verify $bundle 2>&1
        if ($LASTEXITCODE -ne 0 -or (($jarVerify | Out-String) -notmatch 'jar verified')) { throw 'Bundle JAR signature invalid.' }
        $certificate = & (Join-Path $jdkBin 'keytool.exe') -printcert -jarfile $bundle 2>&1
        if ($LASTEXITCODE -ne 0) { throw 'Bundle certificate unavailable.' }
    }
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
        path = $(if ($isolatedMode) { 'android/app/build/outputs/bundle/' + $variant + '/app-' + $variant + '.aab' } else { [IO.Path]::GetFullPath($bundle) })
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
        sourceRevision = $(if ($isolatedMode) { $ExpectedSourceSha } else { & git -C $repoRoot rev-parse HEAD })
    }
    $identity | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $logDir 'identity.json') -Encoding utf8
    $identity | ConvertTo-Json
} catch {
    if ($isolatedMode) {
        if ($_.Exception.Message -cmatch '^PLAY_ISOLATED_[A-Z_]+$') { [Console]::WriteLine($_.Exception.Message) }
        else { [Console]::WriteLine('PLAY_ISOLATED_FAILED') }
    } else { Write-Output 'PLAY_UPLOAD_SIGNING_BUILD_FAILED: check external inputs and .local-beta/09b-a/play-aab/gradle-redacted.log if present.' }
    exit 1
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process') }
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    if ($null -ne $securePassword) { $securePassword.Dispose() }
    $plain = $null
    $buildOutput = $null
    $childResult = $null
    $certificate = $null
    $jarVerify = $null
}
