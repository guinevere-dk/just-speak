param(
    [string]$KeystorePath = (Join-Path $env:USERPROFILE 'Documents\Codex\private-signing\crooked-judge\dksoft-upload.p12'),
    [string]$CredentialPath = (Join-Path $env:USERPROFILE 'Documents\Codex\private-signing\crooked-judge\dksoft-upload.password.dpapi'),
    [ValidateSet('Build','VerifyConfig','RecoveryBuild')][string]$Mode = 'Build'
)
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$pointer = [IntPtr]::Zero
$securePassword = $null
$buildOutput = $null
$plain = $null
$savedEnvironment = @{}
$names = @('DKSOFT_SIGNING_STORE_FILE','DKSOFT_SIGNING_STORE_PASSWORD','DKSOFT_SIGNING_KEY_ALIAS','DKSOFT_SIGNING_KEY_PASSWORD',
    'EXPO_NO_DOTENV','EXPO_OFFLINE','EXPO_NO_TELEMETRY','GRADLE_USER_HOME')
foreach ($name in $names) { $savedEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
try {
    $repoPath = [IO.Path]::GetFullPath($repoRoot).TrimEnd('\','/') + [IO.Path]::DirectorySeparatorChar
    $isRecovery = $Mode -eq 'RecoveryBuild'
    if ($isRecovery) {
        if ($PSBoundParameters.ContainsKey('CredentialPath')) { throw 'DKSOFT_RECOVERY_DPAPI_FORBIDDEN' }
        if (!$PSBoundParameters.ContainsKey('KeystorePath')) { throw 'DKSOFT_RECOVERY_KEY_REQUIRED' }
        $primaryPath = [IO.Path]::GetFullPath((Join-Path $env:USERPROFILE 'Documents\Codex\private-signing\crooked-judge\dksoft-upload.p12'))
        if ([IO.Path]::GetFullPath($KeystorePath).Equals($primaryPath, [StringComparison]::OrdinalIgnoreCase)) {
            throw 'DKSOFT_RECOVERY_PRIMARY_FORBIDDEN'
        }
    }
    $inputPaths = if ($isRecovery) { @($KeystorePath) } else { @($KeystorePath, $CredentialPath) }
    foreach ($path in $inputPaths) {
        if (!(Test-Path -LiteralPath $path -PathType Leaf) -or
            [IO.Path]::GetFullPath($path).StartsWith($repoPath, [StringComparison]::OrdinalIgnoreCase)) {
            throw 'External signing input unavailable.'
        }
    }
    $policy = Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'android\signing-policy.json') | ConvertFrom-Json
    $keyHash = (Get-FileHash -LiteralPath $KeystorePath -Algorithm SHA256).Hash
    if ($isRecovery) {
        # Hidden interactive input only. Never read a credential file in recovery mode.
        $securePassword = Read-Host 'DKSoft recovery signing password' -AsSecureString
        if ($null -eq $securePassword -or $securePassword.Length -eq 0) { throw 'Recovery password missing.' }
    } else {
        $credentialHash = (Get-FileHash -LiteralPath $CredentialPath -Algorithm SHA256).Hash
        # Reuse DKSoft's existing Windows-user-bound DPAPI secret in normal mode.
        $securePassword = (Get-Content -Raw -LiteralPath $CredentialPath).Trim() | ConvertTo-SecureString
    }
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
    $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    $env:DKSOFT_SIGNING_STORE_FILE = [IO.Path]::GetFullPath($KeystorePath)
    $env:DKSOFT_SIGNING_KEY_ALIAS = $policy.alias
    $env:DKSOFT_SIGNING_STORE_PASSWORD = $plain
    $env:DKSOFT_SIGNING_KEY_PASSWORD = $plain
    $env:EXPO_NO_DOTENV = '1'
    $env:EXPO_OFFLINE = '1'
    $env:EXPO_NO_TELEMETRY = '1'
    $env:GRADLE_USER_HOME = Join-Path $env:USERPROFILE '.gradle'
    $task = if ($Mode -eq 'VerifyConfig') { ':app:verifyDksoftSigning' } else { ':app:assembleRelease' }
    $buildOutput = & (Join-Path $repoRoot 'android\gradlew.bat') -p (Join-Path $repoRoot 'android') $task --offline --no-daemon --no-configuration-cache --console=plain 2>&1
    $buildExit = $LASTEXITCODE
    # Keep credential-bearing process output in memory until redacted; never forward raw exceptions/output.
    $safeLog = (($buildOutput | ForEach-Object { [string]$_ }) -join [Environment]::NewLine).Replace($plain, '[REDACTED]')
    $logDir = Join-Path $repoRoot '.local-beta\signing'
    New-Item -ItemType Directory -Force -Path $logDir | Out-Null
    [IO.File]::WriteAllText((Join-Path $logDir 'gradle-redacted.log'), $safeLog)
    if ($buildExit -ne 0) { throw 'Signed build rejected.' }
    if ($keyHash -ne (Get-FileHash -LiteralPath $KeystorePath -Algorithm SHA256).Hash -or
        (!$isRecovery -and $credentialHash -ne (Get-FileHash -LiteralPath $CredentialPath -Algorithm SHA256).Hash)) {
        throw 'Signing input changed.'
    }
    # Remove secrets before running the independent artifact inspector.
    foreach ($name in @('DKSOFT_SIGNING_STORE_PASSWORD','DKSOFT_SIGNING_KEY_PASSWORD')) {
        [Environment]::SetEnvironmentVariable($name, $null, 'Process')
    }
    if ($Mode -ne 'VerifyConfig') {
        $gradleText = Get-Content -Raw -LiteralPath (Join-Path $repoRoot 'android\app\build.gradle')
        $code = [regex]::Match($gradleText, 'versionCode\s+(\d+)').Groups[1].Value
        $version = [regex]::Match($gradleText, 'versionName\s+"([^"]+)"').Groups[1].Value
        & node (Join-Path $PSScriptRoot 'verifyAndroidRelease.cjs') (Join-Path $repoRoot 'android\app\build\outputs\apk\release\app-release.apk') $code $version
        if ($LASTEXITCODE -ne 0) { throw 'Artifact rejected.' }
    } else { Write-Output 'DKSOFT_SIGNING_CONFIG_VERIFIED' }
} catch {
    if ($_.Exception.Message -in @('DKSOFT_RECOVERY_DPAPI_FORBIDDEN','DKSOFT_RECOVERY_KEY_REQUIRED','DKSOFT_RECOVERY_PRIMARY_FORBIDDEN')) {
        Write-Output $_.Exception.Message
    } else {
        Write-Output 'DKSOFT_SIGNING_BUILD_FAILED: check external inputs and .local-beta/signing/gradle-redacted.log if present.'
    }
    exit 1
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $savedEnvironment[$name], 'Process') }
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    if ($null -ne $securePassword) { $securePassword.Dispose() }
    $plain = $null
    $buildOutput = $null
}
