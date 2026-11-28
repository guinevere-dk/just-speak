[CmdletBinding()]
param(
    [ValidateSet('account','gateway')][string]$Role='account',
    [string]$Generation='pc-20261116t020530-451a828b',
    [Parameter(Mandatory)][string]$PreparationFile,
    [Parameter(Mandatory)][long]$ExpectedBytes,
    [Parameter(Mandatory)][string]$ExpectedSha256,
    [ValidateSet('windows-private','synthetic-only')][string]$ExecutionMode='windows-private',
    [string]$SyntheticArea,
    [string]$SyntheticCode,
    [switch]$MockReceiver
)
$ErrorActionPreference='Stop';$phase='INPUT';$process=$null;$started=$false;$code=$null;$frame=$null
$leases=[Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$streams=[Collections.Generic.List[IO.FileStream]]::new()
$locked=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $ExpectedBytes -lt 1 -or $ExpectedBytes -gt 64MB -or $ExpectedSha256 -cnotmatch '^[a-f0-9]{64}$' -or
        $Generation -cnotmatch '^pc-[a-z0-9-]{1,60}$' -or ($Role -ceq 'gateway' -and $Generation -cne 'pc-20261116t020530-451a828b')) {throw 'INPUT'}
    $workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $backupRoot='C:\MyOPIcBackups\server'
    $approvedPreparation=if($Role -ceq 'account'){Join-Path $workspace 'artifacts/recovery-live-account-r4-20261116/actual-transfer-preparation.json'}else{Join-Path $workspace 'artifacts/recovery-live-gateway-20261116/actual-transfer-preparation.json'}
    if($Role -ceq 'account' -and $Generation -cne 'pc-20261116t020530-451a828b'){$approvedPreparation=Join-Path $workspace ('artifacts/account-intake-ready-'+$Generation+'/actual-transfer-preparation.json')}
    if($Role -ceq 'gateway' -and $PreparationFile -ceq (Join-Path $workspace 'artifacts/recovery-live-gateway-20261116-r2/actual-transfer-preparation.json')){$approvedPreparation=$PreparationFile}
    $roleUpper=$Role.ToUpperInvariant();$archiveName=$Role+'-backup.zip'
    function Canonical([string]$path) {
        if ($path -cnotmatch '^[A-Z]:\\' -or $path -cne [IO.Path]::GetFullPath($path) -or $path.Substring(3).Contains(':') -or
            $path.Contains('/') -or @($path.Substring(3).Split('\')|Where-Object {$_ -eq '' -or $_ -match '[. ]$'}).Count) {throw 'PATH'}
    }
    function Lock-Chain([string]$directory) {
        $chain=[Collections.Generic.List[string]]::new();$at=$directory
        while ($null -ne $at) {$chain.Add($at);$at=[IO.Path]::GetDirectoryName($at)}
        for($i=$chain.Count-1;$i -ge 0;$i--) {if($locked.Add($chain[$i])) {$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($chain[$i]))}}
    }
    if ($ExecutionMode -ceq 'synthetic-only') {
        Canonical $SyntheticArea
        if (-not $SyntheticArea.StartsWith((Join-Path $workspace 'artifacts')+'\',[StringComparison]::OrdinalIgnoreCase) -or -not $MockReceiver) {throw 'SYNTHETIC_SCOPE'}
        $backupRoot=$SyntheticArea;$approvedPreparation=Join-Path $SyntheticArea 'preparation.json'
    } elseif ($SyntheticArea -or $SyntheticCode -or $MockReceiver) {throw 'INPUT'}
    $phase='PREPARATION'
    Canonical $PreparationFile
    if ($PreparationFile -cne [IO.Path]::GetFullPath($approvedPreparation)) {throw 'PREPARATION_SCOPE'}
    Lock-Chain ([IO.Path]::GetDirectoryName($PreparationFile))
    $reader=[IO.FileStream]::new([MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($PreparationFile),[IO.FileAccess]::Read,4096,$false)
    try {
        if($reader.Length -lt 1 -or $reader.Length -gt 8192){throw 'PREPARATION_SIZE'}
        $bytes=[byte[]]::new($reader.Length);$reader.ReadExactly($bytes,0,$bytes.Length)
        $prepared=[Text.UTF8Encoding]::new($false,$true).GetString($bytes)|ConvertFrom-Json -AsHashtable
    } finally {$reader.Dispose()}
    if($prepared.status -cne ($roleUpper+'_TRANSFER_REQUEST_PREPARED') -or $prepared.generation -cne $Generation -or
        $prepared.attemptId -cnotmatch '^[a-f0-9]{32}$' -or $prepared.executionMode -cne $ExecutionMode){throw 'PREPARATION_BINDING'}
    $incoming=Join-Path $backupRoot ('incoming-'+$Role+'-'+$prepared.attemptId)
    $archive=Join-Path $incoming $archiveName;$temporary=$archive+'.tmp'
    if($prepared.incomingDirectory -cne $incoming -or $prepared.archiveFile -cne $archive){throw 'PREPARATION_PATH'}
    $phase='PRIVATE_BOUNDARY'
    Lock-Chain $incoming
    if($ExecutionMode -ceq 'windows-private'){Assert-RecoveryPrivateDirectory 'C:\MyOPIcBackups'}
    Assert-RecoveryPrivateDirectory $backupRoot;Assert-RecoveryPrivateDirectory $incoming
    if((Test-Path -LiteralPath $archive) -or (Test-Path -LiteralPath $temporary) -or @(Get-ChildItem -LiteralPath $incoming -Force).Count){throw 'DESTINATION_EXISTS'}
    $python=Join-Path $workspace 'artifacts/wormhole-client-20261116-110432-40568/venv/Scripts/python.exe'
    $helper=Join-Path $PSScriptRoot 'receiveAccountCiphertext.py'
    $helperSha='a9d992c0e5747a974735d71c3f20536d59b2f083fb3dc731a9cf5b5540ad7150'
    if($MockReceiver){$helper=Join-Path $SyntheticArea 'mock-receiver.py';$helperSha=(Get-FileHash -LiteralPath $helper).Hash.ToLowerInvariant()}
    if(-not ('MyOPIc.CiphertextToolReadV1' -as [type])) {
        Add-Type -TypeDefinition @'
using System;using System.IO;using System.Text;using System.Threading.Tasks;using System.Runtime.InteropServices;using Microsoft.Win32.SafeHandles;
namespace MyOPIc { public static class CiphertextToolReadV1 {
 [DllImport("kernel32.dll",EntryPoint="CreateFileW",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern SafeFileHandle Open(string path,uint access,uint share,IntPtr security,uint disposition,uint flags,IntPtr template);
 public static SafeFileHandle Lease(string path){var h=Open(path,0x80000000,1,IntPtr.Zero,3,0x00200000,IntPtr.Zero);if(h.IsInvalid){h.Dispose();throw new InvalidOperationException("TOOL_OPEN");}return h;}
 public static async Task<string> Drain(StreamReader reader,int maximum){var b=new char[256];var n=0;var total=0;while((n=await reader.ReadAsync(b,0,b.Length))!=0){total+=n;if(total>maximum)throw new InvalidOperationException("OUTPUT_LIMIT");}return "SUPPRESSED";}
}}
'@
    }
    $phase='TOOL_HASHES'
    foreach($pair in @(@($python,'d21e2337a4734864e3d9c266834247ee2a8d5e8ed3583c44474f341907bf49ab'),@($helper,$helperSha))){
        Lock-Chain ([IO.Path]::GetDirectoryName($pair[0]))
        $handle=[MyOPIc.CiphertextToolReadV1]::Lease($pair[0]);[MyOPIc.RecoveryKeyFileV1]::Identity($handle,$false)|Out-Null
        $stream=[IO.FileStream]::new($handle,[IO.FileAccess]::Read,4096,$false);$streams.Add($stream)
        if([Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream)).ToLowerInvariant() -cne $pair[1]){throw 'TOOL_HASH'}
    }
    $phase='CODE'
    if($ExecutionMode -ceq 'synthetic-only'){$code=$SyntheticCode}else{
        $secure=Read-Host 'Ciphertext receive pairing code' -AsSecureString
        $pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        try{$code=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer);$secure.Dispose()}
    }
    if($code -cnotmatch '^[0-9]{1,10}(?:-[a-z]{2,24}){6}$'){throw 'CODE'}
    $frame=[Text.UTF8Encoding]::new($false).GetBytes((@{file=$archive;bytes=$ExpectedBytes;sha256=$ExpectedSha256}|ConvertTo-Json -Compress))
    if($frame.Length -gt 2048){throw 'FRAME'}
    $start=[Diagnostics.ProcessStartInfo]::new($python);$start.UseShellExecute=$false;$start.CreateNoWindow=$true
    $start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.WorkingDirectory=$incoming
    foreach($arg in @('-I','-B',$helper)){$start.ArgumentList.Add($arg)}
    $start.Environment.Clear();$start.Environment['SystemRoot']=[Environment]::GetFolderPath('Windows');$start.Environment['WINDIR']=$start.Environment['SystemRoot']
    $start.Environment['PATH']=[IO.Path]::GetDirectoryName($python)+';'+(Join-Path $start.Environment['SystemRoot'] 'System32')
    $phase='RECEIVE';$process=[Diagnostics.Process]::new();$process.StartInfo=$start;$timer=[Diagnostics.Stopwatch]::StartNew()
    $started=$process.Start();if(-not $started){throw 'CHILD_START'}
    $stdout=[MyOPIc.CiphertextToolReadV1]::Drain($process.StandardOutput,65536);$stderr=[MyOPIc.CiphertextToolReadV1]::Drain($process.StandardError,65536)
    $length=[BitConverter]::GetBytes([uint32]$frame.Length);if([BitConverter]::IsLittleEndian){[Array]::Reverse($length)}
    $process.StandardInput.BaseStream.Write($length);$process.StandardInput.BaseStream.Write($frame)
    $line=[Text.Encoding]::ASCII.GetBytes($code+"`n");$process.StandardInput.BaseStream.Write($line);$process.StandardInput.BaseStream.Flush();$process.StandardInput.Close()
    $code=$null;[Array]::Clear($line)
    while(-not $process.WaitForExit(25)){
        if($stdout.IsFaulted -or $stderr.IsFaulted){throw 'OUTPUT_LIMIT'}
        if($timer.ElapsedMilliseconds -ge 300000){throw 'TIMEOUT'}
    }
    $remaining=[Math]::Max(0,300000-[int]$timer.ElapsedMilliseconds)
    if(-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout,$stderr),$remaining)){throw 'DRAIN_TIMEOUT'}
    [void]$stdout.GetAwaiter().GetResult();[void]$stderr.GetAwaiter().GetResult()
    if($process.ExitCode -ne 0){throw 'RECEIVE_FAILED'}
    $phase='VERIFY'
    if(Test-Path -LiteralPath $temporary){throw 'PARTIAL_PRESENT'}
    $verified=[IO.FileStream]::new([MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($archive),[IO.FileAccess]::Read,4096,$false);$streams.Add($verified)
    Assert-PcRecoveryKeyFileAcl $verified
    if($verified.Length -ne $ExpectedBytes -or [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($verified)).ToLowerInvariant() -cne $ExpectedSha256){throw 'ARCHIVE_HASH'}
    Assert-RecoveryPrivateDirectory $incoming;Assert-RecoveryPrivateDirectory $backupRoot
    if((@(Get-ChildItem -LiteralPath $incoming -Force).Name -join '|') -cne $archiveName){throw 'FILE_SET'}
    [ordered]@{status=($roleUpper+'_CIPHERTEXT_RECEIVED_HASH_VERIFIED');archiveFile=$archive;archiveBytes=$ExpectedBytes;archiveSha256=$ExpectedSha256;
        rawOutputExposed=$false;keysRead=$false;archiveExtracted=$false;existingFilesOverwritten=$false;executionMode=$ExecutionMode}|ConvertTo-Json -Compress
} catch {
    [ordered]@{status='STOP';code=($Role.ToUpperInvariant()+'_CIPHERTEXT_RECEIVE_FAILED');phase=$phase;partialPreserved=$true;rawOutputExposed=$false;keysRead=$false;archiveExtracted=$false}|ConvertTo-Json -Compress
    exit 1
} finally {
    if($null -ne $process){if($started -and -not $process.HasExited){$process.Kill($true);[void]$process.WaitForExit(5000)};$process.Dispose()}
    foreach($stream in $streams){$stream.Dispose()}
    for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}
    if($null -ne $frame){[Array]::Clear($frame)};$code=$null
}
