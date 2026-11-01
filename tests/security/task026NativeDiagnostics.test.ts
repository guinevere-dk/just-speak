import {mkdtempSync, mkdirSync} from 'fs';
import {join, resolve, dirname} from 'path';
import {spawnSync} from 'child_process';

// Never invoke task026Run.ps1 or construct a restricted token. Evaluate only
// AST-checked environment assignments and compile/call the pure C# validator.
const windows = process.platform === 'win32' ? test : test.skip;
function powershell(code: string) {
  const base = resolve('artifacts/task-026-native-diagnostics-tests');
  mkdirSync(base, {recursive: true});
  const temp = mkdtempSync(join(base, 'pure-'));
  const shell = join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const quietCode = "$ProgressPreference='SilentlyContinue';" + code;
  const result = spawnSync(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(quietCode, 'utf16le').toString('base64')], {
    cwd: resolve('.'), encoding: 'utf8', timeout: 30000,
    env: {NODE_ENV: 'test', SystemRoot: process.env.SystemRoot, WINDIR: process.env.SystemRoot,
      TEMP: temp, TMP: temp, PSModulePath: join(dirname(shell), 'Modules')},
  });
  expect(result.error).toBeUndefined();
  expect(result.stderr.trim()).toBe('');
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout.trim());
}

windows('real PowerShell assignments yield four plus four separate environment values', () => {
  const result = powershell(String.raw`
    $ErrorActionPreference='Stop'
    $tokens=$null; $errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path (Get-Location) 'scripts/task026Run.ps1'),[ref]$tokens,[ref]$errors)
    if($errors.Count){throw 'PARSE_FAILED'}
    $assignments=@($ast.FindAll({param($n) $n -is [Management.Automation.Language.AssignmentStatementAst] -and $n.Left -is [Management.Automation.Language.VariableExpressionAst] -and $n.Left.VariablePath.UserPath -ceq 'childEnvironment'},$true))
    if($assignments.Count -ne 2){throw 'EXPECTED_TWO_ENV_ASSIGNMENTS'}
    foreach($assignment in $assignments){
      foreach($command in @($assignment.FindAll({param($n) $n -is [Management.Automation.Language.CommandAst]},$true))){
        if($command.GetCommandName() -cnotin @('Split-Path','Join-Path')){throw 'UNEXPECTED_ENV_COMMAND'}
      }
      foreach($variable in @($assignment.FindAll({param($n) $n -is [Management.Automation.Language.VariableExpressionAst]},$true))){
        if($variable.VariablePath.UserPath -cnotin @('childEnvironment','env:SystemRoot','node','gitExecutable','leafPath')){throw 'UNEXPECTED_ENV_VARIABLE'}
      }
    }
    $node=Join-Path 'C:/synthetic/tools' 'node.exe'
    $gitExecutable=Join-Path 'C:/synthetic/git' 'git.exe'
    $leafPath=Join-Path 'C:/synthetic' 'candidate'
    Invoke-Expression $assignments[0].Extent.Text
    $baseCount=$childEnvironment.Count
    $expected=@(('SystemRoot='+$env:SystemRoot),('windir='+$env:SystemRoot),('PATH='+(Split-Path $node)+';'+(Split-Path $gitExecutable)+';'+(Join-Path $env:SystemRoot 'System32')),'GIT_OPTIONAL_LOCKS=0')
    $baseEqual=$baseCount -eq 4
    for($i=0;$i -lt $expected.Count;$i++){if($childEnvironment[$i] -cne $expected[$i]){$baseEqual=$false}}
    Invoke-Expression $assignments[1].Extent.Text
    $expected+=@(('TEMP='+(Join-Path $leafPath 'temp')),('TMP='+(Join-Path $leafPath 'temp')),('HOME='+(Join-Path $leafPath 'home')),('USERPROFILE='+(Join-Path $leafPath 'home')))
    $allEqual=$childEnvironment.Count -eq 8
    for($i=0;$i -lt $expected.Count;$i++){if($childEnvironment[$i] -cne $expected[$i]){$allEqual=$false}}
    @{baseCount=$baseCount;totalCount=$childEnvironment.Count;baseEqual=$baseEqual;allEqual=$allEqual} | ConvertTo-Json -Compress
  `);
  expect(result).toEqual({baseCount: 4, totalCount: 8, baseEqual: true, allEqual: true});
});

windows('compiled pure validator rejects collapsed arrays, duplicate names and embedded NUL', () => {
  const result = powershell(String.raw`
    $ErrorActionPreference='Stop'
    Add-Type -Path (Join-Path (Get-Location) 'scripts/task026RestrictedProcess.cs')
    $valid=@(('SystemRoot='+$env:SystemRoot),('windir='+$env:SystemRoot),'PATH=C:/synthetic/tools','GIT_OPTIONAL_LOCKS=0')
    [Task026RestrictedProcess]::ValidateEnvironment([string[]]$valid)
    function Reject-Code([string[]]$values){
      try{[Task026RestrictedProcess]::ValidateEnvironment($values);return 'ACCEPTED'}
      catch{$exception=$_.Exception;while($exception.InnerException){$exception=$exception.InnerException};return $exception.Message}
    }
    $collapsed=@('SystemRoot='+$env:SystemRoot,'windir='+$env:SystemRoot,'PATH=C:/synthetic/tools','GIT_OPTIONAL_LOCKS=0')
    $duplicate=$valid+@(('systemroot='+$env:SystemRoot))
    $nul=@($valid[0]+[char]0)+$valid[1..3]
    $emptyPath=@($valid[0],$valid[1],'PATH=',$valid[3])
    @{valid='ACCEPTED';collapsedCount=$collapsed.Count;collapsed=(Reject-Code $collapsed);duplicate=(Reject-Code $duplicate);nul=(Reject-Code $nul);emptyPath=(Reject-Code $emptyPath);creationFlags=[Task026RestrictedProcess]::CreationFlags} | ConvertTo-Json -Compress
  `);
  expect(result).toEqual({valid: 'ACCEPTED', collapsedCount: 1,
    collapsed: 'CHILD_ENVIRONMENT_INVALID', duplicate: 'CHILD_ENVIRONMENT_DUPLICATE',
    nul: 'CHILD_ENVIRONMENT_INVALID', emptyPath: 'CHILD_ENVIRONMENT_INVALID', creationFlags: 0x00080404});
});

windows('additional diagnostic reservation is exclusive and cannot overwrite its spent receipt', () => {
  const result = powershell(String.raw`
    $ErrorActionPreference='Stop'
    $tokens=$null; $errors=$null
    $ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path (Get-Location) 'scripts/task026Run.ps1'),[ref]$tokens,[ref]$errors)
    if($errors.Count){throw 'PARSE_FAILED'}
    $functions=@($ast.FindAll({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -ceq 'Reserve-AdditionalNativeDiagnostic'},$true))
    if($functions.Count -ne 1){throw 'RESERVATION_FUNCTION_MISSING'}
    # Import this one filesystem-only function; never dot-source the native runner.
    Invoke-Expression $functions[0].Extent.Text
    $budget=Join-Path $env:TEMP 'synthetic-budget'
    Reserve-AdditionalNativeDiagnostic $budget
    $receipt=Join-Path $budget 'attempt-3.json'
    $before=[IO.File]::ReadAllText($receipt)
    $rejected=$false
    try{Reserve-AdditionalNativeDiagnostic $budget}catch{$rejected=$true}
    $after=[IO.File]::ReadAllText($receipt)
    $record=$after | ConvertFrom-Json
    @{rejected=$rejected;unchanged=$before -ceq $after;attempt=$record.diagnosticAttempt;reserved=$record.reserved;files=@([IO.Directory]::GetFiles($budget)).Count} | ConvertTo-Json -Compress
  `);
  expect(result).toEqual({rejected: true, unchanged: true, attempt: 3, reserved: true, files: 1});
});
