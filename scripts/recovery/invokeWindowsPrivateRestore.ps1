[CmdletBinding()]
param([string]$RequestFile, [string]$TrustedRequestSha256, [string]$ExecutionMode)
$ErrorActionPreference = 'Stop'
$leases = [Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$keyBytes = $null; $snapshot = $null; $wrapping = $null; $process = $null
$started = $false; $phase = 'REQUEST'
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $ExecutionMode -cnotin @('synthetic-only', 'windows-private') -or $TrustedRequestSha256 -cnotmatch '^[a-f0-9]{64}$') {throw 'RESTORE_INPUT'}
    $requestHandle = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow([IO.Path]::GetFullPath($RequestFile))
    $reader = [IO.FileStream]::new($requestHandle, [IO.FileAccess]::Read, 4096, $false)
    try {
        if ($reader.Length -gt 131072) {throw 'RESTORE_REQUEST_SIZE'}
        $requestBytes = [byte[]]::new($reader.Length); $reader.ReadExactly($requestBytes, 0, $requestBytes.Length)
    } finally {$reader.Dispose()}
    if ([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($requestBytes)).ToLowerInvariant() -cne $TrustedRequestSha256) {throw 'RESTORE_REQUEST_HASH'}
    $request = [Text.Encoding]::UTF8.GetString($requestBytes) | ConvertFrom-Json -AsHashtable
    if (($request.Keys | Sort-Object) -join '|' -cne 'baseline|directory|generation|keyFile|limits|outputDirectory|root|trustedBaselineSha256|trustedReceiptSha256' -or
        $request.generation -cnotmatch '^pc-[a-z0-9-]{1,60}$') {throw 'RESTORE_REQUEST_FIELDS'}
    foreach ($value in @($request.root, $request.directory, $request.keyFile, $request.outputDirectory)) {if ($value -cne [IO.Path]::GetFullPath($value)) {throw 'RESTORE_PATH'}}
    if ($request.outputDirectory -cne (Join-Path $request.root $request.generation) -or $request.baseline.generation -cne $request.generation) {throw 'RESTORE_GENERATION'}
    if ($ExecutionMode -ceq 'windows-private') {
        if ($request.root -cne 'C:\MyOPIcRestoreChecks' -or $request.directory -cne ('C:\MyOPIcBackups\server\' + $request.generation) -or
            $request.keyFile -cne ('C:\MyOPIcRecoveryKeys\' + $request.generation + '\recovery-keys.json')) {throw 'RESTORE_PRODUCTION_SCOPE'}
    } else {
        $fixtures = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../artifacts')) + '\'
        foreach ($value in @($request.root, $request.directory, $request.keyFile)) {if (-not $value.StartsWith($fixtures, [StringComparison]::OrdinalIgnoreCase)) {throw 'RESTORE_SYNTHETIC_SCOPE'}}
    }
    $parents = [Collections.Generic.List[string]]::new(); $at = [IO.Path]::GetDirectoryName($request.root)
    while ($null -ne $at) {$parents.Add($at); $at = [IO.Path]::GetDirectoryName($at)}
    for ($i = $parents.Count - 1; $i -ge 0; $i--) {$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($parents[$i]))}
    if (-not (Test-Path -LiteralPath $request.root)) {New-RecoveryPrivateDirectory $request.root}
    Assert-RecoveryPrivateDirectory $request.root
    $leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($request.root))
    if (Test-Path -LiteralPath $request.outputDirectory) {throw 'RESTORE_OUTPUT_EXISTS'}
    $phase = 'KEY_VALIDATION'
    Assert-RecoveryPrivateDirectory ([IO.Path]::GetDirectoryName($request.keyFile))
    $handle = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($request.keyFile)
    $reader = [IO.FileStream]::new($handle, [IO.FileAccess]::Read, 4096, $false)
    try {
        Assert-PcRecoveryKeyFileAcl $reader
        if ($reader.Length -gt 2048 -or $reader.Length -lt 100) {throw 'RESTORE_KEY_SIZE'}
        $keyBytes = [byte[]]::new($reader.Length); $reader.ReadExactly($keyBytes, 0, $keyBytes.Length)
    } finally {$reader.Dispose()}
    $keyDocument = [Text.Encoding]::UTF8.GetString($keyBytes) | ConvertFrom-Json -AsHashtable
    $snapshot = [Convert]::FromBase64String($keyDocument.snapshotKeyBase64); $wrapping = [Convert]::FromBase64String($keyDocument.wrappingKeyBase64)
    $keyMode = if ($ExecutionMode -ceq 'windows-private') {'production-preparation'} else {'synthetic-only'}
    Assert-PcRecoveryKeyPayload $keyBytes $request.generation $keyMode $snapshot $wrapping
    $helper = Join-Path $PSScriptRoot 'windowsRestoreBoundary.ps1'
    $node = (Get-Command node -CommandType Application | Select-Object -First 1).Source; $powershell = (Get-Process -Id $PID).Path
    $payload = @{request=$request;snapshotKeyBase64=[Convert]::ToBase64String($snapshot);scriptRoot=$PSScriptRoot;powershell=$powershell;
        helper=$helper;helperSha256=(Get-FileHash -LiteralPath $helper -Algorithm SHA256).Hash.ToLowerInvariant();executionMode=$ExecutionMode}
    $program = @'
'use strict';
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const chunks=[];let total=0;
process.stdin.on('data',b=>{total+=b.length;if(total>262144){process.exitCode=1;process.stdin.destroy();return;}chunks.push(b);});
process.stdin.on('end',async()=>{let key,raw;try{
 raw=Buffer.concat(chunks);const input=JSON.parse(raw.toString('utf8'));raw.fill(0);for(const b of chunks)b.fill(0);
 const ts=require('typescript');
 const load=name=>{const filename=path.join(input.scriptRoot,name+'.ts'),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(input.scriptRoot);
  m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);return m.exports;};
 const restore=load('encryptedSnapshot'),boundary=load('windowsPrivateRestore');key=Buffer.from(input.snapshotKeyBase64,'base64');input.snapshotKeyBase64='';
 const windowsBoundary=boundary.createWindowsPrivateRestoreBoundary({powershell:input.powershell,helper:input.helper,trustedHelperSha256:input.helperSha256,root:input.request.root,executionMode:input.executionMode});
 const result=await restore.restoreEncryptedSnapshot({directory:input.request.directory,outputDirectory:input.request.outputDirectory,key,baseline:input.request.baseline,
  trustedReceiptSha256:input.request.trustedReceiptSha256,trustedBaselineSha256:input.request.trustedBaselineSha256,limits:input.request.limits,mode:'windows-private',windowsBoundary});
 process.stdout.write(JSON.stringify({...result,executionMode:input.executionMode,osIsolation:false,networkOsEnforced:false,applicationStarted:false})+'\n');
 }catch{process.stdout.write('{"status":"STOP","code":"WINDOWS_PRIVATE_RESTORE_FAILED"}\n');process.exitCode=1;}finally{key?.fill(0);raw?.fill(0);for(const b of chunks)b.fill(0);}});
'@
    $start = [Diagnostics.ProcessStartInfo]::new($node)
    $start.UseShellExecute = $false; $start.CreateNoWindow = $true
    $start.RedirectStandardInput = $true; $start.RedirectStandardOutput = $true; $start.RedirectStandardError = $true
    $start.WorkingDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $start.ArgumentList.Add('--max-old-space-size=256'); $start.ArgumentList.Add('-e'); $start.ArgumentList.Add($program)
    $start.Environment.Clear(); $start.Environment['SystemRoot'] = [Environment]::GetFolderPath('Windows'); $start.Environment['WINDIR'] = $start.Environment['SystemRoot']
    $start.Environment['PATH'] = [IO.Path]::GetDirectoryName($node) + ';' + (Join-Path $start.Environment['SystemRoot'] 'System32')
    $phase = 'START_CHILD'
    $process = [Diagnostics.Process]::new(); $process.StartInfo = $start
    $started = $process.Start(); if (-not $started) {throw 'RESTORE_CHILD_START'}
    $phase = 'RESTORE_CHILD'
    $stdout = $process.StandardOutput.ReadToEndAsync(); $stderr = $process.StandardError.ReadToEndAsync()
    $process.StandardInput.Write(($payload | ConvertTo-Json -Depth 16 -Compress)); $process.StandardInput.Close()
    if (-not $process.WaitForExit(120000)) {$process.Kill($true); $process.WaitForExit(); throw 'RESTORE_TIMEOUT'}
    $text = $stdout.GetAwaiter().GetResult(); $errorText = $stderr.GetAwaiter().GetResult()
    if ($process.ExitCode -ne 0 -or $text.Length -gt 4096 -or $errorText.Length -ne 0) {throw 'RESTORE_CHILD_FAILED'}
    $result = $text | ConvertFrom-Json -AsHashtable
    if ($result.status -cne 'OFFLINE_SQLITE_RESTORE_VERIFIED' -or $result.privacy -cne 'WINDOWS_ACL_VERIFIED_NOT_OS_ISOLATION' -or
        $result.osIsolation -ne $false -or $result.networkOsEnforced -ne $false -or $result.applicationStarted -ne $false) {throw 'RESTORE_RECEIPT'}
    $phase = 'FINAL_BOUNDARY'
    Assert-RecoveryPrivateDirectory $request.root; Assert-RecoveryPrivateDirectory $request.outputDirectory
    $result | ConvertTo-Json -Depth 8 -Compress
} catch {
    [ordered]@{status='STOP';code='WINDOWS_PRIVATE_RESTORE_FAILED';phase=$phase;partialPreserved=$true;osIsolation=$false;networkOsEnforced=$false} | ConvertTo-Json -Compress
    exit 1
} finally {
    if ($null -ne $process) {if ($started -and -not $process.HasExited) {$process.Kill($true); $process.WaitForExit()}; $process.Dispose()}
    for ($i = $leases.Count - 1; $i -ge 0; $i--) {$leases[$i].Dispose()}
    foreach ($buffer in @($keyBytes, $snapshot, $wrapping)) {if ($null -ne $buffer) {[Array]::Clear($buffer)}}
}
