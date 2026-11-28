[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$TrustedReceiptFileSha256,
    [ValidateSet('windows-private','synthetic-only')][string]$ExecutionMode='windows-private',
    [string]$SyntheticArea
)
$ErrorActionPreference='Stop';$phase='INPUT';$keyBytes=$null;$snapshot=$null;$wrapping=$null
$leases=[Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$locked=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
try{
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if(-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $TrustedReceiptFileSha256 -cnotmatch '^[a-f0-9]{64}$'){throw 'INPUT'}
    $generation='pc-20261116t020530-451a828b';$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $cipherRoot='C:\MyOPIcBackups\server';$keyRoot='C:\MyOPIcRecoveryKeys'
    $receiptFile=Join-Path $workspace 'artifacts/gateway-intake-ready-20261116/public-server-receipt.json'
    if($ExecutionMode -ceq 'synthetic-only'){
        if(-not $SyntheticArea -or $SyntheticArea -cne [IO.Path]::GetFullPath($SyntheticArea) -or [IO.Path]::GetDirectoryName($SyntheticArea) -cne (Join-Path $workspace 'artifacts') -or [IO.Path]::GetFileName($SyntheticArea) -cnotmatch '^gateway-supplemental-test-[a-f0-9]{32}$'){throw 'SYNTHETIC_SCOPE'}
        $cipherRoot=Join-Path $SyntheticArea 'server';$keyRoot=Join-Path $SyntheticArea 'keys';$receiptFile=Join-Path $SyntheticArea 'public-server-receipt.json'
    }elseif($SyntheticArea){throw 'INPUT'}
    $roleDirectory=Join-Path (Join-Path $cipherRoot $generation) 'gateway';$directory=Join-Path $roleDirectory 'supplemental'
    $metadataFile=Join-Path $roleDirectory 'metadata.json';$keyDirectory=Join-Path $keyRoot $generation;$keyFile=Join-Path $keyDirectory 'recovery-keys.json'
    function Hash([byte[]]$b){[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($b)).ToLowerInvariant()}
    function Lock-Chain([string]$value){$chain=[Collections.Generic.List[string]]::new();for($at=$value;$null -ne $at;$at=[IO.Path]::GetDirectoryName($at)){$chain.Add($at)};for($i=$chain.Count-1;$i -ge 0;$i--){if($locked.Add($chain[$i])){$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($chain[$i]))}}}
    function Read-Bounded([string]$file,[int]$maximum,[bool]$private){
        $handle=[MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($file);$stream=[IO.FileStream]::new($handle,[IO.FileAccess]::Read,4096,$false)
        try{if($private){Assert-PcRecoveryKeyFileAcl $stream};if($stream.Length -lt 1 -or $stream.Length -gt $maximum){throw 'SIZE'};$b=[byte[]]::new($stream.Length);$stream.ReadExactly($b,0,$b.Length);return ,$b}finally{$stream.Dispose()}
    }
    $authFile=Join-Path $PSScriptRoot 'authenticateGatewaySupplemental.cjs'
    $authPin='23800a7adea06254f43a66ffb51f5319c622ad5cd00bfa26df3138f192cc260c'
    Lock-Chain $PSScriptRoot
    if((Hash (Read-Bounded $authFile 65536 $false)) -cne $authPin){throw 'SOURCE_PIN'}
    $node=(Get-Command node -CommandType Application|Select-Object -First 1).Source;$pwsh=(Get-Process -Id $PID).Path
    if(-not ('MyOPIc.SupplementalBoundedReadV1' -as [type])){
        Add-Type -TypeDefinition @'
using System;using System.IO;using System.Text;using System.Threading.Tasks;
namespace MyOPIc {public static class SupplementalBoundedReadV1 {
 public static async Task<string> Read(StreamReader r,int max){var b=new StringBuilder();var c=new char[256];int n;while((n=await r.ReadAsync(c,0,c.Length))!=0){if(b.Length+n>max)throw new InvalidOperationException("OUTPUT_LIMIT");b.Append(c,0,n);}return b.ToString();}
}}
'@
    }
    function Invoke-AuthenticationChild($inputMetadata,[byte[]]$keys){
        $process=$null;$started=$false;$frame=$null;$metaBytes=$null
        try{
            if((Hash (Read-Bounded $authFile 65536 $false)) -cne $authPin){throw 'SOURCE_PIN'}
            $metaBytes=[Text.UTF8Encoding]::new($false).GetBytes(($inputMetadata|ConvertTo-Json -Compress))
            $keyLength=if($null -eq $keys){0}else{$keys.Length}
            if($metaBytes.Length -gt 196000 -or $keyLength -gt 2048){throw 'FRAME_LIMIT'}
            $frame=[byte[]]::new(8+$metaBytes.Length+$keyLength)
            $prefix=[BitConverter]::GetBytes([uint32]$metaBytes.Length);[Array]::Reverse($prefix);$prefix.CopyTo($frame,0);$metaBytes.CopyTo($frame,4)
            $suffix=[BitConverter]::GetBytes([uint32]$keyLength);[Array]::Reverse($suffix);$suffix.CopyTo($frame,4+$metaBytes.Length);if($keyLength){$keys.CopyTo($frame,8+$metaBytes.Length)}
            $start=[Diagnostics.ProcessStartInfo]::new($node);$start.UseShellExecute=$false;$start.CreateNoWindow=$true;$start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.WorkingDirectory=$workspace
            $start.ArgumentList.Add('--max-old-space-size=128');$start.ArgumentList.Add($authFile)
            $start.Environment.Clear();$start.Environment['SystemRoot']=[Environment]::GetFolderPath('Windows');$start.Environment['WINDIR']=$start.Environment['SystemRoot'];$start.Environment['PATH']=(Join-Path $start.Environment['SystemRoot'] 'System32')
            $process=[Diagnostics.Process]::new();$process.StartInfo=$start;$timer=[Diagnostics.Stopwatch]::StartNew();$started=$process.Start();if(-not $started){throw 'START'}
            $stdout=[MyOPIc.SupplementalBoundedReadV1]::Read($process.StandardOutput,4096);$stderr=[MyOPIc.SupplementalBoundedReadV1]::Read($process.StandardError,1024)
            $write=$process.StandardInput.BaseStream.WriteAsync($frame,0,$frame.Length)
            while(-not $write.IsCompleted){if($stdout.IsFaulted -or $stderr.IsFaulted -or $process.HasExited -or $timer.ElapsedMilliseconds -ge 120000){throw 'INPUT_DEADLINE_OR_OUTPUT'};Start-Sleep -Milliseconds 25}
            [void]$write.GetAwaiter().GetResult();$process.StandardInput.Close();[Array]::Clear($frame)
            while(-not $process.WaitForExit(25)){if($stdout.IsFaulted -or $stderr.IsFaulted -or $timer.ElapsedMilliseconds -ge 120000){throw 'DEADLINE_OR_OUTPUT'}}
            $remaining=[Math]::Max(0,120000-[int]$timer.ElapsedMilliseconds)
            if(-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout,$stderr),$remaining)){throw 'DRAIN_DEADLINE'}
            if($process.ExitCode -ne 0 -or $stderr.GetAwaiter().GetResult() -cne ''){throw 'CHILD'}
            if((Hash (Read-Bounded $authFile 65536 $false)) -cne $authPin){throw 'SOURCE_PIN'}
            return ($stdout.GetAwaiter().GetResult()|ConvertFrom-Json -AsHashtable)
        }finally{if($null -ne $process){if($started -and -not $process.HasExited){$process.Kill($true);[void]$process.WaitForExit(5000)};$process.Dispose()};foreach($b in @($frame,$metaBytes)){if($null -ne $b){[Array]::Clear($b)}}}
    }
    $phase='PUBLIC_BINDING';Lock-Chain ([IO.Path]::GetDirectoryName($receiptFile));Lock-Chain $directory
    foreach($d in @($cipherRoot,(Join-Path $cipherRoot $generation),$roleDirectory,$directory)){Assert-RecoveryPrivateDirectory $d}
    $receiptBytes=Read-Bounded $receiptFile 8192 $false
    if((Hash $receiptBytes) -cne $TrustedReceiptFileSha256){throw 'RECEIPT_HASH'}
    $metadataBytes=Read-Bounded $metadataFile 131072 $true
    $inputMetadata=@{phase='validate';executionMode=$ExecutionMode;syntheticArea=$(if($ExecutionMode -ceq 'synthetic-only'){$SyntheticArea}else{''});receiptBase64=[Convert]::ToBase64String($receiptBytes);metadataBase64=[Convert]::ToBase64String($metadataBytes);trustedReceiptFileSha256=$TrustedReceiptFileSha256;powershell=$pwsh}
    $validated=Invoke-AuthenticationChild $inputMetadata $null
    if($validated -isnot [Collections.IDictionary] -or $validated.status -cne 'GATEWAY_SUPPLEMENTAL_INPUT_VALID'){throw 'PUBLIC_VALIDATION'}
    $phase='KEY_VALIDATION';Lock-Chain $keyDirectory;Assert-RecoveryPrivateDirectory $keyRoot;Assert-RecoveryPrivateDirectory $keyDirectory
    $keyBytes=Read-Bounded $keyFile 2048 $true
    $document=[Text.UTF8Encoding]::new($false,$true).GetString($keyBytes)|ConvertFrom-Json -AsHashtable
    $snapshot=[Convert]::FromBase64String($document.snapshotKeyBase64);$wrapping=[Convert]::FromBase64String($document.wrappingKeyBase64)
    $keyMode=if($ExecutionMode -ceq 'windows-private'){'production-preparation'}else{'synthetic-only'}
    Assert-PcRecoveryKeyPayload $keyBytes $generation $keyMode $snapshot $wrapping
    $phase='AUTHENTICATION';$inputMetadata.phase='authenticate';$result=Invoke-AuthenticationChild $inputMetadata $keyBytes
    if($result -isnot [Collections.IDictionary] -or $result.status -cne 'GATEWAY_SUPPLEMENTAL_AUTHENTICATED' -or $result.fileCount -ne 4 -or $result.plaintextBytes -ne 65880 -or $result.plaintextFilesCreated -ne 0 -or $result.supplementalSemanticRecoveryVerified -ne $false -or $result.restoreExecuted -ne $false -or $result.applicationStarted -ne $false){throw 'RESULT'}
    $result|ConvertTo-Json -Compress
}catch{[ordered]@{status='STOP';code='GATEWAY_SUPPLEMENTAL_VERIFICATION_FAILED';phase=$phase;plaintextFilesCreated=0;restoreExecuted=$false;applicationStarted=$false}|ConvertTo-Json -Compress;exit 1}
finally{foreach($b in @($keyBytes,$snapshot,$wrapping)){if($null -ne $b){[Array]::Clear($b)}};$document=$null;for($i=$leases.Count-1;$i -ge 0;$i--){$leases[$i].Dispose()}}
