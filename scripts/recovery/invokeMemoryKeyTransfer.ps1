[CmdletBinding()]
param([string]$RequestFile, [string]$TrustedRequestSha256, [string]$ExecutionMode)
$ErrorActionPreference = 'Stop'
$phase = 'REQUEST'; $process = $null; $started = $false
$leases = [Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$streams = [Collections.Generic.List[IO.FileStream]]::new()
$keyBytes = $null; $snapshot = $null; $wrapping = $null; $requestBytes = $null; $payloadBytes = $null
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $ExecutionMode -cnotin @('windows-private','synthetic-only') -or
        $TrustedRequestSha256 -cnotmatch '^[a-f0-9]{64}$') {throw 'TRANSFER_INPUT'}
    $root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $full = [IO.Path]::GetFullPath($RequestFile)
    if ($RequestFile -cne $full -or $full -notmatch '^[A-Z]:\\' -or $full.Substring(3).Contains(':')) {throw 'TRANSFER_REQUEST_PATH'}
    $privateDirectory = [IO.Path]::GetDirectoryName($full)
    if ($ExecutionMode -ceq 'windows-private') {
        if ($privateDirectory -cnotmatch '^C:\\MyOPIcRecoveryKeys\\pc-[a-z0-9-]{1,60}$' -or
            [IO.Path]::GetFileName($full) -cnotmatch '^transfer-request-(account|gateway)(?:-[a-f0-9]{32})?\.json$') {throw 'TRANSFER_REQUEST_SCOPE'}
    } elseif (-not $full.StartsWith((Join-Path $root 'artifacts') + '\', [StringComparison]::OrdinalIgnoreCase)) {throw 'TRANSFER_SYNTHETIC_SCOPE'}
    $parents = [Collections.Generic.List[string]]::new(); $at = $privateDirectory
    while ($null -ne $at) {$parents.Add($at); $at = [IO.Path]::GetDirectoryName($at)}
    for ($i=$parents.Count-1; $i -ge 0; $i--) {$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($parents[$i]))}
    Assert-RecoveryPrivateDirectory $privateDirectory
    $handle = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($full)
    $reader = [IO.FileStream]::new($handle,[IO.FileAccess]::Read,4096,$false); $streams.Add($reader)
    Assert-PcRecoveryKeyFileAcl $reader
    if ($reader.Length -gt 4096 -or $reader.Length -lt 100) {throw 'TRANSFER_REQUEST_SIZE'}
    $requestBytes = [byte[]]::new($reader.Length); $reader.ReadExactly($requestBytes,0,$requestBytes.Length)
    if ([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($requestBytes)).ToLowerInvariant() -cne $TrustedRequestSha256) {throw 'TRANSFER_REQUEST_HASH'}
    $request = [Text.UTF8Encoding]::new($false,$true).GetString($requestBytes) | ConvertFrom-Json -AsHashtable
    $fields = @('version','generation','role','serviceId','sourceSha','code','pythonSha256','senderSha256','bridgeSha256')
    if ($ExecutionMode -ceq 'synthetic-only') {$fields += 'syntheticSender'}
    if ((($request.Keys | Sort-Object) -join '|') -cne (($fields | Sort-Object) -join '|') -or $request.version -ne 1 -or
        $request.generation -cnotmatch '^pc-[a-z0-9-]{1,60}$' -or $request.role -cnotin @('account','gateway') -or
        $request.code -cnotmatch '^[0-9]{1,10}(?:-[a-z]{2,24}){6}$' -or
        [IO.Path]::GetFileName($privateDirectory) -cne $request.generation -or
        [IO.Path]::GetFileName($full) -cnotmatch ('^transfer-request-' + $request.role + '(?:-[a-f0-9]{32})?\.json$')) {throw 'TRANSFER_REQUEST_FIELDS'}
    $service = if ($request.role -ceq 'account') {'srv-db9j7ndg1s2s738ts8mg'} else {'srv-dapr62s9v7es739l8ejg'}
    $source = if ($request.role -ceq 'account') {'4e1b54c6ebf53bd7ef6f347be3e65441c829563e'} else {'2c7e5c970cdf95a587178ed988dee1d6b2ada609'}
    if ($request.serviceId -cne $service -or $request.sourceSha -cne $source) {throw 'TRANSFER_BINDING'}
    $python = Join-Path $root 'artifacts/wormhole-client-20261116-110432-40568/venv/Scripts/python.exe'
    $sender = Join-Path $PSScriptRoot 'wormholeMemorySender.py'
    $bridge = Join-Path $PSScriptRoot 'wormholeMemoryBridge.py'
    if ($ExecutionMode -ceq 'synthetic-only') {
        $sender = $request.syntheticSender
        if ($sender -cne [IO.Path]::GetFullPath($sender) -or -not $sender.StartsWith((Join-Path $root 'artifacts')+'\',[StringComparison]::OrdinalIgnoreCase)) {throw 'TRANSFER_SYNTHETIC_SENDER'}
    }
    $phase = 'TOOL_HASHES'
    if (-not ('MyOPIc.TransferReadLeaseV1' -as [type])) {
        Add-Type -TypeDefinition @'
using System;using System.Runtime.InteropServices;using Microsoft.Win32.SafeHandles;
namespace MyOPIc { public static class TransferReadLeaseV1 {
 [DllImport("kernel32.dll",EntryPoint="CreateFileW",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern SafeFileHandle Open(string path,uint access,uint share,IntPtr security,uint disposition,uint flags,IntPtr template);
 public static SafeFileHandle Read(string path){var h=Open(path,0x80000000,1,IntPtr.Zero,3,0x00200000,IntPtr.Zero);if(h.IsInvalid){h.Dispose();throw new InvalidOperationException("TRANSFER_TOOL_OPEN");}return h;}
}}
'@
    }
    foreach ($pair in @(@($python,$request.pythonSha256),@($sender,$request.senderSha256),@($bridge,$request.bridgeSha256))) {
        if ($pair[1] -cnotmatch '^[a-f0-9]{64}$') {throw 'TRANSFER_TOOL_HASH'}
        $at=[IO.Path]::GetDirectoryName($pair[0]);while($null -ne $at){$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($at));$at=[IO.Path]::GetDirectoryName($at)}
        $h = [MyOPIc.TransferReadLeaseV1]::Read($pair[0])
        try {[MyOPIc.RecoveryKeyFileV1]::Identity($h,$false)|Out-Null} catch {$h.Dispose();throw 'TRANSFER_TOOL_BOUNDARY'}
        $s = [IO.FileStream]::new($h,[IO.FileAccess]::Read,4096,$false); $streams.Add($s)
        if ([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($s)).ToLowerInvariant() -cne $pair[1]) {throw 'TRANSFER_TOOL_HASH'}
    }
    $phase = 'KEY_VALIDATION'
    $keyPath = Join-Path $privateDirectory 'recovery-keys.json'
    $handle = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($keyPath)
    $reader = [IO.FileStream]::new($handle,[IO.FileAccess]::Read,4096,$false); $streams.Add($reader)
    Assert-PcRecoveryKeyFileAcl $reader
    if ($reader.Length -gt 2048 -or $reader.Length -lt 100) {throw 'TRANSFER_KEY_SIZE'}
    $keyBytes = [byte[]]::new($reader.Length); $reader.ReadExactly($keyBytes,0,$keyBytes.Length)
    $document = [Text.UTF8Encoding]::new($false,$true).GetString($keyBytes) | ConvertFrom-Json -AsHashtable
    $snapshot=[Convert]::FromBase64String($document.snapshotKeyBase64); $wrapping=[Convert]::FromBase64String($document.wrappingKeyBase64)
    $keyMode = if ($ExecutionMode -ceq 'windows-private') {'production-preparation'} else {'synthetic-only'}
    Assert-PcRecoveryKeyPayload $keyBytes $request.generation $keyMode $snapshot $wrapping
    $binding = [ordered]@{generation=$request.generation;role=$request.role;serviceId=$service;sourceSha=$source}
    $payload=[ordered]@{binding=$binding;code=$request.code;snapshotKeyBase64=[Convert]::ToBase64String($snapshot);wrappingKeyBase64=[Convert]::ToBase64String($wrapping)}
    $payloadBytes=[Text.UTF8Encoding]::new($false).GetBytes(($payload | ConvertTo-Json -Compress)); if($payloadBytes.Length -gt 4096){throw 'TRANSFER_FRAME_SIZE'}
    if (-not ('MyOPIc.TransferBoundedReadV1' -as [type])) {
        Add-Type -TypeDefinition @'
using System;using System.IO;using System.Text;using System.Threading.Tasks;
namespace MyOPIc { public static class TransferBoundedReadV1 {
 public static async Task<string> Read(StreamReader reader,int maximum) {
  var result=new StringBuilder();var block=new char[256];int n;
  while((n=await reader.ReadAsync(block,0,block.Length))!=0){if(result.Length+n>maximum)throw new InvalidOperationException("TRANSFER_OUTPUT_LIMIT");result.Append(block,0,n);}
  return result.ToString();
 }
}}
'@
    }
    $start=[Diagnostics.ProcessStartInfo]::new($python); $start.UseShellExecute=$false;$start.CreateNoWindow=$true
    $start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.WorkingDirectory=$root
    foreach($arg in @('-I','-B',$sender,'--role',$request.role,'--generation',$request.generation)){$start.ArgumentList.Add($arg)}
    $start.Environment.Clear();$start.Environment['SystemRoot']=[Environment]::GetFolderPath('Windows');$start.Environment['WINDIR']=$start.Environment['SystemRoot']
    $start.Environment['PATH']=[IO.Path]::GetDirectoryName($python)+';'+(Join-Path $start.Environment['SystemRoot'] 'System32')
    $phase='CHILD';$process=[Diagnostics.Process]::new();$process.StartInfo=$start;$started=$process.Start();if(-not $started){throw 'TRANSFER_CHILD_START'}
    $stdout=[MyOPIc.TransferBoundedReadV1]::Read($process.StandardOutput,4096);$stderr=[MyOPIc.TransferBoundedReadV1]::Read($process.StandardError,1024)
    $length=[BitConverter]::GetBytes([uint32]$payloadBytes.Length);if([BitConverter]::IsLittleEndian){[Array]::Reverse($length)}
    $process.StandardInput.BaseStream.Write($length);$process.StandardInput.BaseStream.Write($payloadBytes);$process.StandardInput.BaseStream.Flush();$process.StandardInput.Close()
    $timer=[Diagnostics.Stopwatch]::StartNew()
    while(-not $process.WaitForExit(25)){
        if($stdout.IsFaulted -or $stderr.IsFaulted){$process.Kill($true);$process.WaitForExit();throw 'TRANSFER_OUTPUT_LIMIT'}
        if($timer.ElapsedMilliseconds -ge 180000){$process.Kill($true);$process.WaitForExit();throw 'TRANSFER_TIMEOUT'}
    }
    # A closed parent can leave inherited stdout pipes open in a descendant.
    # Bound stream draining too; no unbounded ReadToEnd/GetResult wait.
    $remaining=[Math]::Max(0,180000-[int]$timer.ElapsedMilliseconds)
    if(-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout,$stderr),$remaining)){throw 'TRANSFER_OUTPUT_TIMEOUT'}
    $text=$stdout.GetAwaiter().GetResult();$errorText=$stderr.GetAwaiter().GetResult()
    if($process.ExitCode -ne 0 -or $errorText.Length -ne 0){throw 'TRANSFER_CHILD_FAILED'}
    $result=$text | ConvertFrom-Json -AsHashtable
    if((($result.Keys|Sort-Object)-join '|') -cne 'binding|secretPrinted|status|tls|transport' -or $result.status -cne 'KEYS_CONSUMED_ACKNOWLEDGED' -or
        $result.secretPrinted -isnot [bool] -or $result.secretPrinted -ne $false -or $result.tls -isnot [bool] -or $result.tls -ne $false -or $result.transport -cne 'PAKE_ENCRYPTED_MESSAGES' -or
        (($result.binding.Keys|Sort-Object)-join '|') -cne 'generation|role|serviceId|sourceSha') {throw 'TRANSFER_RECEIPT'}
    foreach($name in $binding.Keys){if($result.binding[$name] -cne $binding[$name]){throw 'TRANSFER_RECEIPT_BINDING'}}
    Assert-RecoveryPrivateDirectory $privateDirectory
    [ordered]@{status='KEYS_CONSUMED_ACKNOWLEDGED';binding=$binding;executionMode=$ExecutionMode;keysOnCommandLine=$false;keysInEnvironment=$false;rawOutputExposed=$false;tls=$false;backupVerified=$false} | ConvertTo-Json -Depth 4 -Compress
} catch {
    [ordered]@{status='STOP';code='MEMORY_KEY_TRANSFER_FAILED';phase=$phase;rawOutputExposed=$false;backupVerified=$false}|ConvertTo-Json -Compress
    exit 1
} finally {
    if($null -ne $process){if($started -and -not $process.HasExited){$process.Kill($true);$process.WaitForExit()};$process.Dispose()}
    foreach($s in $streams){$s.Dispose()}
    for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}
    foreach($b in @($keyBytes,$snapshot,$wrapping,$requestBytes,$payloadBytes)){if($null -ne $b){[Array]::Clear($b)}}
    $payload=$null;$document=$null;$request=$null
}
