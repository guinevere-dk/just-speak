import {readFileSync} from 'fs';
import {resolve, join, dirname} from 'path';
import {spawnSync} from 'child_process';
import {createHash} from 'crypto';

// TASK-012 forbids executing Build/VerifyConfig, including the old credential
// path. Parse the public entry point; Preflight has separate process tests.
const wrapper = readFileSync(resolve('scripts/buildAndroidPlayBundle.ps1'), 'utf8').replace(/\r\n/g, '\n');
const legacy = wrapper.slice(wrapper.indexOf('$repoRoot = Split-Path -Parent $PSScriptRoot'));
const windows = process.platform === 'win32' ? test : test.skip;

windows('PowerShell AST proves unconditional signing denial and no Preflight fallthrough', () => {
  const shell = join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const code = String.raw`
    $ProgressPreference = 'SilentlyContinue'
    $tokens = $null; $errors = $null
    $ast = [System.Management.Automation.Language.Parser]::ParseFile((Join-Path (Get-Location) 'scripts/buildAndroidPlayBundle.ps1'), [ref]$tokens, [ref]$errors)
    if ($errors.Count -ne 0) { throw 'PARSE_FAILED' }
    foreach ($p in $ast.ParamBlock.Parameters) {
      if ($null -ne $p.DefaultValue -and $p.DefaultValue -isnot [System.Management.Automation.Language.ConstantExpressionAst] -and $p.DefaultValue -isnot [System.Management.Automation.Language.StringConstantExpressionAst]) { throw 'EXECUTABLE_DEFAULT' }
    }
    $s = @($ast.EndBlock.Statements)
    if ($s[0].Extent.Text -cne ("$" + "ErrorActionPreference = 'Stop'")) { throw 'EARLY_SIDE_EFFECT' }
    if ($s[1] -isnot [System.Management.Automation.Language.IfStatementAst] -or $s[1].Clauses.Count -ne 1 -or $null -ne $s[1].ElseClause) { throw 'BARRIER_REQUIRED' }
    if ($s[1].Clauses[0].Item1.Extent.Text -cne ("$" + "Mode -ne 'Preflight'")) { throw 'BARRIER_OVERRIDE' }
    $deny = @($s[1].Clauses[0].Item2.Statements)
    if ($deny.Count -ne 2 -or $deny[1].Extent.Text -cne 'exit 1') { throw 'BARRIER_MUST_EXIT' }
    $commands = @($s[1].FindAll({param($n) $n -is [System.Management.Automation.Language.CommandAst]}, $true))
    if ($commands.Count -ne 1 -or $commands[0].GetCommandName() -cne 'Write-Output') { throw 'DENIAL_SIDE_EFFECT' }
    $preflight = $s[2]
    if ($preflight -isnot [System.Management.Automation.Language.TryStatementAst] -or $null -ne $preflight.Finally -or $preflight.CatchClauses.Count -ne 1) { throw 'PREFLIGHT_MUST_TERMINATE' }
    if ($preflight.Body.Statements[-1].Extent.Text -cne 'exit $LASTEXITCODE' -or $preflight.CatchClauses[0].Body.Statements[-1].Extent.Text -cne 'exit 1') { throw 'PREFLIGHT_FALLTHROUGH' }
    'AST_NO_SIGNING_PATH'
  `;
  const childEnvironment: NodeJS.ProcessEnv = {NODE_ENV: 'test', SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR,
    TEMP: process.env.TEMP, TMP: process.env.TMP, PSModulePath: join(dirname(shell), 'Modules')};
  const result = spawnSync(shell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(code, 'utf16le').toString('base64')],
    {cwd: resolve('.'), encoding: 'utf8', timeout: 30000, env: childEnvironment});
  expect(result.stderr).toBe('');
  expect(result.status).toBe(0);
  expect(result.stdout.trim()).toBe('AST_NO_SIGNING_PATH');
});

test('legacy signing and post-build verification bytes are unchanged behind the barrier', () => {
  // Base bfd390a: full old body from $repoRoot through EOF, normalized to LF.
  expect(createHash('sha256').update(legacy).digest('hex'))
    .toBe('4365bd5a986a2ed7b3516f99c775b2f82fa096b0d8d7a29bf1416a6c05a42705');
});

test('preserved contract retains exact internal variant, separate flags and console version checks', () => {
  for (const value of ['internalPlayRelease', 'playRelease', "':app:bundle'", "':app:verifyPlayUploadSigning'",
    '-PveroryInternalPlayAccountCanary=true', '-PveroryInternalPlayTransferWorkspace=true',
    '-PveroryInternalPlayAccountVerificationClient=true', '-PveroryInternalPlayAccountAiVerification=true',
    '-PveroryInternalPlayAccountBilling=true', '-PveroryInternalPlayVersionCode=', '-PreactNativeArchitectures=',
    'Internal Play version/configuration required.', 'Release version metadata must agree with the Console-checked code.']) {
    expect(legacy).toContain(value);
  }
  expect(legacy).not.toContain('-PveroryInternalPlayUnsignedPreview=true');
});

test('preserved cryptography retains external key, input hash, certificate and bundle identity verification', () => {
  for (const value of ['External Play upload signing input unavailable.', 'ConvertTo-SecureString',
    'SecureStringToBSTR', 'ZeroFreeBSTR', 'Play upload signing input changed.', 'Bundle JAR signature invalid.',
    'Bundle upload signer mismatch.', 'Bundle package, version, or debuggable state mismatch.',
    'consoleVersionConflictVerifiedByThisScript = $false', "Replace($plain, '[REDACTED]')"]) {
    expect(legacy).toContain(value);
  }
});

test('Preflight terminates before credential, environment snapshot or output operations', () => {
  const active = wrapper.slice(0, wrapper.indexOf('# Preserved legacy implementation'));
  for (const command of ['Get-FileHash', 'ConvertTo-SecureString', 'GetEnvironmentVariable(',
    'SetEnvironmentVariable(', 'Get-Content', 'New-Item', 'WriteAllText', 'gradlew.bat',
    'jarsigner.exe', 'keytool.exe', 'USERPROFILE']) expect(active).not.toContain(command);
  expect(active).toContain('$PSBoundParameters.ContainsKey($name)');
  expect(active).toContain("'KeystorePath','CredentialPath','FirebaseConfigFile','NativeBuildStagingDirectory'");
  expect(active).toContain("Test-Path -LiteralPath ('Env:' + $name)");
  expect(active).toContain('"buildAllowed":false');
  expect(active).not.toMatch(/-Force|Bypass|Approve|ShouldProcess/);
});
