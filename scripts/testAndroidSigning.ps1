$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$names = @('DKSOFT_SIGNING_STORE_FILE','DKSOFT_SIGNING_STORE_PASSWORD','DKSOFT_SIGNING_KEY_ALIAS','DKSOFT_SIGNING_KEY_PASSWORD',
    'EXPO_NO_DOTENV','EXPO_OFFLINE','EXPO_NO_TELEMETRY','GRADLE_USER_HOME')
$saved = @{}
foreach ($name in $names) { $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$apk = Join-Path $repoRoot 'android\app\build\outputs\apk\release\app-release.apk'
$priorHash = if (Test-Path -LiteralPath $apk) { (Get-FileHash -LiteralPath $apk).Hash } else { $null }
try {
    $shellExe = (Get-Process -Id $PID).Path
    $buildScript = Join-Path $PSScriptRoot 'buildAndroidRelease.ps1'
    $primaryPath = Join-Path $env:USERPROFILE 'Documents\Codex\private-signing\crooked-judge\dksoft-upload.p12'
    $guardCases = @(
        @{ Name = 'explicit-credential'; Args = @('-Mode','RecoveryBuild','-KeystorePath','C:\nonexistent\recovery-test.p12','-CredentialPath','C:\nonexistent\dksoft-upload.password.dpapi'); Expected = 'DKSOFT_RECOVERY_DPAPI_FORBIDDEN' },
        @{ Name = 'primary-keystore'; Args = @('-Mode','RecoveryBuild','-KeystorePath',$primaryPath); Expected = 'DKSOFT_RECOVERY_PRIMARY_FORBIDDEN' }
    )
    foreach ($guard in $guardCases) {
        $guardOutput = & $shellExe -NoProfile -File $buildScript @($guard.Args) 2>&1
        if ($LASTEXITCODE -eq 0 -or (($guardOutput -join [Environment]::NewLine) -notmatch $guard.Expected)) {
            throw 'Recovery signing guard did not reject an unsafe input.'
        }
        Write-Output "$($guard.Name) : RECOVERY_BUILD_REJECTED_BEFORE_PROMPT"
    }
    foreach ($name in $names[0..3]) { [Environment]::SetEnvironmentVariable($name, $null, 'Process') }
    $env:GRADLE_USER_HOME = Join-Path $env:USERPROFILE '.gradle'
    $env:EXPO_NO_DOTENV = '1'
    $env:EXPO_OFFLINE = '1'
    $env:EXPO_NO_TELEMETRY = '1'
    foreach ($case in @('missing','invalid-path')) {
        if ($case -eq 'invalid-path') {
            $invalidPath = Join-Path $env:TEMP ('missing-dksoft-' + [guid]::NewGuid().ToString() + '.p12')
            if (Test-Path -LiteralPath $invalidPath) { throw 'Unexpected test file.' }
            $env:DKSOFT_SIGNING_STORE_FILE = $invalidPath
            $env:DKSOFT_SIGNING_KEY_ALIAS = 'dksoft-upload'
            # Non-secret sentinels; path rejection happens before any keystore is opened.
            $env:DKSOFT_SIGNING_STORE_PASSWORD = 'non-secret-negative-test'
            $env:DKSOFT_SIGNING_KEY_PASSWORD = 'non-secret-negative-test'
        }
        $output = & (Join-Path $repoRoot 'android\gradlew.bat') -p (Join-Path $repoRoot 'android') :app:assembleRelease --offline --no-daemon --no-configuration-cache --console=plain 2>&1
        $code = $LASTEXITCODE
        $expected = if ($case -eq 'missing') { 'DKSOFT_SIGNING_REQUIRED' } else { 'DKSOFT_SIGNING_INVALID' }
        if ($code -eq 0 -or (($output -join "`n") -notmatch $expected)) { throw 'Negative signing case did not fail at the expected boundary.' }
        $afterHash = if (Test-Path -LiteralPath $apk) { (Get-FileHash -LiteralPath $apk).Hash } else { $null }
        if ($priorHash -ne $afterHash) { throw 'Rejected build changed the APK output.' }
        Write-Output "$case : BUILD_FAIL_PASS; APK_OUTPUT_UNCHANGED"
    }
} catch { Write-Output 'ANDROID_SIGNING_NEGATIVE_TEST_FAILED'; exit 1 }
finally { foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process') } }
