[CmdletBinding()]
param([ValidateSet('windows-private','synthetic-only')][string]$ExecutionMode='windows-private',
    [switch]$OwnerConfirmedSecureLock,[string]$AttemptId=([Guid]::NewGuid().ToString('N')),[string]$SyntheticArea)
$ErrorActionPreference='Stop'
$phase='INPUT';$original=$null;$recovered=$null;$snapshot=$null;$wrapping=$null;$keyStream=$null
$leases=[Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
$copyStarted=$false;$copied=$false;$readback=$false;$originalCleared=$false
$generation='pc-20261116t020530-451a828b'
function Assert-PhonePublicPin([string]$File,[string]$Sha){
    $item=Get-Item -LiteralPath $File -Force
    if($item -isnot [IO.FileInfo] -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant() -cne $Sha){throw 'PHONE_TOOL_PIN'}
}
function Lock-PhoneParents([string]$Directory){
    $parents=[Collections.Generic.List[string]]::new();$at=$Directory
    while($null -ne $at){$parents.Add($at);$at=[IO.Path]::GetDirectoryName($at)}
    for($i=$parents.Count-1;$i -ge 0;$i--){$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($parents[$i]))}
}
function Read-PhonePrivateSmall([string]$File,[int]$Maximum){
    $handle=[MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($File);$stream=[IO.FileStream]::new($handle,[IO.FileAccess]::Read,4096,$false)
    try{Assert-PcRecoveryKeyFileAcl $stream;if($stream.Length -lt 1 -or $stream.Length -gt $Maximum){throw 'PHONE_FILE_BOUND'}
        $bytes=[byte[]]::new($stream.Length);$stream.ReadExactly($bytes);return ,$bytes
    }finally{$stream.Dispose()}
}
function Invoke-PhoneProcess([string]$Executable,[string[]]$Tokens,[byte[]]$InputBytes,[int]$OutLimit,[int]$TimeoutMs){
    $start=[Diagnostics.ProcessStartInfo]::new($Executable);$start.UseShellExecute=$false;$start.CreateNoWindow=$true
    $start.RedirectStandardInput=$true;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true
    foreach($token in $Tokens){$start.ArgumentList.Add($token)}
    $start.Environment.Clear();$start.Environment['SystemRoot']=[Environment]::GetFolderPath('Windows');$start.Environment['WINDIR']=$start.Environment['SystemRoot']
    $start.Environment['PATH']=[IO.Path]::GetDirectoryName($Executable)+';'+(Join-Path $start.Environment['SystemRoot'] 'System32')
    return [MyOPIc.PhoneBoundedIOV1]::Run($start,$InputBytes,$OutLimit,2048,$TimeoutMs).GetAwaiter().GetResult()
}
function Invoke-PhoneAdb([string[]]$Tokens,[byte[]]$InputBytes,[int]$OutLimit=512){
    $args=@('-s','R3CW70K1F9N')+$Tokens
    if($ExecutionMode -ceq 'synthetic-only'){$exe=$node;$args=@((Join-Path $SyntheticArea 'mock-adb.cjs'),$SyntheticArea)+$args}else{$exe=$adb}
    $result=Invoke-PhoneProcess $exe $args $InputBytes $OutLimit 15000
    if($result.ExitCode -ne 0 -or $result.Error.Length -ne 0){[Array]::Clear($result.Output);[Array]::Clear($result.Error);throw 'PHONE_TRANSPORT_FAILED'}
    return ,$result.Output
}
try{
    if(-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or -not $OwnerConfirmedSecureLock -or $AttemptId -cnotmatch '^[a-f0-9]{32}$'){throw 'PHONE_INPUT_OR_OWNER_LOCK_CONFIRMATION'}
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    $workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $node=(Get-Command node -CommandType Application|Select-Object -First 1).Source
    $adb=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Android\Sdk\platform-tools\adb.exe'
    $auth=Join-Path $PSScriptRoot 'authenticatePhoneRecoveryKeys.cjs'
    $authPin='148c21379fa905adf58f2529a681febcff1ced7a7fc8d7769fd4ecf87919cc3c'
    $requestPin='170689c0c50f4c010add94e0b780fc1aaf909c89dde89ac9bf85639b46520265'
    if($ExecutionMode -ceq 'windows-private'){
        if($SyntheticArea){throw 'PHONE_PRODUCTION_SCOPE'}
        Assert-PhonePublicPin $adb '1e1c2280b90b3f01ad84cd8df4858b1b1995012814f3ca8893bcc3ba3848edec'
        $keyParent='C:\MyOPIcRecoveryKeys\'+$generation;$cipherRoot='C:\MyOPIcBackups\server'
    }else{
        $fixtures=Join-Path $workspace 'artifacts'
        if($SyntheticArea -cne [IO.Path]::GetFullPath($SyntheticArea) -or [IO.Path]::GetDirectoryName($SyntheticArea) -cne $fixtures -or [IO.Path]::GetFileName($SyntheticArea) -cnotmatch '^phone-key-test-[a-f0-9]{32}$'){throw 'PHONE_SYNTHETIC_SCOPE'}
        $keyParent=Join-Path $SyntheticArea 'keys';$cipherRoot=Join-Path $SyntheticArea 'received'
        $requestPin=[IO.File]::ReadAllText((Join-Path $SyntheticArea 'request.sha256')).Trim()
    }
    Assert-PhonePublicPin $auth $authPin
    foreach($pin in @(
        @('encryptedSnapshot.ts','a2eaf008d0af6b1ef94c0405f776e9b161e6fe7019c52c495034171c47773cfc'),
        @('recoveryKeyEnvelope.ts','9384722d6415c484d34808387e7264737592554d5f593b9852d8679eb311efb9'),
        @('windowsPrivateRestore.ts','a1bfca874c1f075a3b88aad3e6e615f8beee8954871a9a2c9a6b7d8d4d21bb08'),
        @('windowsRestoreBoundary.ps1','cf02d8954f40aeccc18a94fa21600339d81399f400a6a9288a0256fb4c53544c'))){Assert-PhonePublicPin (Join-Path $PSScriptRoot $pin[0]) $pin[1]}
    $keyFile=Join-Path $keyParent 'recovery-keys.json';$requestFile=Join-Path (Join-Path $cipherRoot $generation) 'account-restore-request.json'
    $phase='PUBLIC_BOUNDARY';Lock-PhoneParents $keyParent;Lock-PhoneParents ([IO.Path]::GetDirectoryName($requestFile))
    Assert-RecoveryPrivateDirectory $keyParent;Assert-RecoveryPrivateDirectory $cipherRoot;Assert-RecoveryPrivateDirectory ([IO.Path]::GetDirectoryName($requestFile))
    $requestBytes=Read-PhonePrivateSmall $requestFile 131072
    if((Get-FileHash -LiteralPath $requestFile -Algorithm SHA256).Hash.ToLowerInvariant() -cne $requestPin -or [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($requestBytes)).ToLowerInvariant() -cne $requestPin){throw 'PHONE_REQUEST_PIN'}
    if(-not ('MyOPIc.PhoneBoundedIOV1' -as [type])){Add-Type -TypeDefinition @'
using System;using System.IO;using System.Diagnostics;using System.Threading.Tasks;
namespace MyOPIc {public sealed class PhoneProcessResultV1 {public int ExitCode;public byte[] Output;public byte[] Error;}
public static class PhoneBoundedIOV1 {
 static async Task<byte[]> Read(Stream source,int maximum){using(var result=new MemoryStream()){var block=new byte[1024];try{int n;while((n=await source.ReadAsync(block,0,block.Length))!=0){if(result.Length+n>maximum)throw new Exception("PHONE_OUTPUT_BOUND");result.Write(block,0,n);}return result.ToArray();}finally{Array.Clear(block,0,block.Length);if(result.TryGetBuffer(out var segment))Array.Clear(segment.Array,0,segment.Array.Length);}}}
 static async Task Write(Stream sink,byte[] input){try{if(input!=null)await sink.WriteAsync(input,0,input.Length);await sink.FlushAsync();}finally{sink.Close();}}
 public static async Task<PhoneProcessResultV1> Run(ProcessStartInfo start,byte[] input,int outLimit,int errLimit,int timeout){
  using(var p=new Process()){p.StartInfo=start;bool begun=false,success=false;Task<byte[]> output=null,error=null;
   try{begun=p.Start();if(!begun)throw new Exception("PHONE_START");output=Read(p.StandardOutput.BaseStream,outLimit);error=Read(p.StandardError.BaseStream,errLimit);var write=Write(p.StandardInput.BaseStream,input);var exit=p.WaitForExitAsync();var timer=Task.Delay(timeout);
    while(!exit.IsCompleted||!output.IsCompleted||!error.IsCompleted||!write.IsCompleted){if(output.IsFaulted||error.IsFaulted||write.IsFaulted)throw new Exception("PHONE_IO");if(timer.IsCompleted)throw new Exception("PHONE_TIMEOUT");await Task.Delay(10);}
    await Task.WhenAll(exit,write);var result=new PhoneProcessResultV1{ExitCode=p.ExitCode,Output=await output,Error=await error};success=true;return result;
   }finally{if(begun&&!p.HasExited){p.Kill(true);p.WaitForExit(5000);}if(!success){if(output!=null&&output.IsCompletedSuccessfully)Array.Clear(output.Result,0,output.Result.Length);if(error!=null&&error.IsCompletedSuccessfully)Array.Clear(error.Result,0,error.Result.Length);}}
  }
 }
}}
'@}
    $phase='PHONE_METADATA'
    foreach($entry in @(@(@('shell','getprop','ro.crypto.state'),'encrypted'),@(@('shell','getprop','ro.crypto.type'),'file'),@(@('shell','am','get-current-user'),'0'))){
        $bytes=Invoke-PhoneAdb $entry[0] $null
        if([Text.Encoding]::ASCII.GetString($bytes).Trim() -cne $entry[1]){throw 'PHONE_FBE_OR_USER'}
    }
    $phase='KEY_READ';$handle=[MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($keyFile);$keyStream=[IO.FileStream]::new($handle,[IO.FileAccess]::Read,4096,$false)
    Assert-PcRecoveryKeyFileAcl $keyStream
    if($keyStream.Length -lt 100 -or $keyStream.Length -gt 2048){throw 'PHONE_KEY_BOUND'}
    $original=[byte[]]::new($keyStream.Length);$keyStream.ReadExactly($original)
    $doc=[Text.UTF8Encoding]::new($false,$true).GetString($original)|ConvertFrom-Json -AsHashtable
    $snapshot=[Convert]::FromBase64String($doc.snapshotKeyBase64);$wrapping=[Convert]::FromBase64String($doc.wrappingKeyBase64)
    $keyMode=if($ExecutionMode -ceq 'windows-private'){'production-preparation'}else{'synthetic-only'}
    Assert-PcRecoveryKeyPayload $original $generation $keyMode $snapshot $wrapping
    $doc.snapshotKeyBase64='';$doc.wrappingKeyBase64='';$doc=$null;[Array]::Clear($snapshot);[Array]::Clear($wrapping)
    $phoneDirectory='/storage/emulated/0/MyOPIcRecovery-'+$generation+'-'+$AttemptId;$phoneFile=$phoneDirectory+'/recovery-keys.json'
    $phase='PHONE_COPY';$copyStarted=$true
    # Fixed shell text and strictly generated path. stdin carries bytes; no key
    # material appears in argv/environment. mkdir and noclobber are exclusive.
    $writeCommand='set -eu; set -C; umask 077; test -d /storage/emulated/0; test ! -L /storage/emulated/0; mkdir '+$phoneDirectory+'; cat > '+$phoneFile+'; sync '+$phoneFile
    $writeOutput=Invoke-PhoneAdb @('shell','-T',$writeCommand) $original 64
    if($writeOutput.Length -ne 0){throw 'PHONE_COPY_OUTPUT'};$copied=$true
    $phase='PHONE_READBACK'
    $readCommand='set -eu; test ! -L '+$phoneDirectory+'; test -d '+$phoneDirectory+'; test ! -L '+$phoneFile+'; test -f '+$phoneFile+'; test "$(stat -c %h '+$phoneFile+')" = 1; test "$(stat -c %s '+$phoneFile+')" = '+$original.Length+'; cat '+$phoneFile
    $recovered=Invoke-PhoneAdb @('exec-out',$readCommand) $null 2048
    if(-not [MyOPIc.RecoveryKeyFileV1]::Equal($original,$recovered)){throw 'PHONE_READBACK_MISMATCH'};$readback=$true
    [Array]::Clear($original);$originalCleared=$true;$keyStream.Dispose();$keyStream=$null
    $phase='PHONE_ONLY_AUTHENTICATION'
    $meta=@{executionMode=$ExecutionMode;syntheticArea=$(if($ExecutionMode -ceq 'synthetic-only'){$SyntheticArea}else{''});requestBase64=[Convert]::ToBase64String($requestBytes);trustedRequestSha256=$requestPin;powershell=(Get-Process -Id $PID).Path}
    $metaBytes=[Text.UTF8Encoding]::new($false).GetBytes(($meta|ConvertTo-Json -Compress));$frame=[byte[]]::new(8+$metaBytes.Length+$recovered.Length)
    $lengthBytes=[BitConverter]::GetBytes([uint32]$metaBytes.Length);[Array]::Reverse($lengthBytes);[Array]::Copy($lengthBytes,0,$frame,0,4)
    [Array]::Copy($metaBytes,0,$frame,4,$metaBytes.Length)
    $lengthBytes=[BitConverter]::GetBytes([uint32]$recovered.Length);[Array]::Reverse($lengthBytes);[Array]::Copy($lengthBytes,0,$frame,4+$metaBytes.Length,4)
    [Array]::Copy($recovered,0,$frame,8+$metaBytes.Length,$recovered.Length)
    try{$result=Invoke-PhoneProcess $node @('--max-old-space-size=128',$auth) $frame 2048 180000}finally{[Array]::Clear($frame);[Array]::Clear($recovered)}
    if($result.ExitCode -ne 0 -or $result.Error.Length -ne 0){throw 'PHONE_AUTHENTICATION_FAILED'}
    $authResult=[Text.Encoding]::UTF8.GetString($result.Output)|ConvertFrom-Json -AsHashtable
    if($authResult.status -cne 'PHONE_KEYS_AUTHENTICATED' -or -not $authResult.accountCiphertextAuthenticated -or -not $authResult.accountKeyEnvelopeAuthenticated -or $authResult.restoreExecuted -or $authResult.plaintextFilesCreated -ne 0){throw 'PHONE_AUTHENTICATION_RESULT'}
    [ordered]@{status='PHONE_COPY_READBACK_AND_ACCOUNT_AUTHENTICATION_VERIFIED';phonePath=$phoneFile;ownerConfirmedSecureLock=$true;fileBasedEncryption=$true;phoneCopyVerified=$true;
        phoneReadbackVerified=$true;originalBufferClearedBeforeAuthentication=$originalCleared;authenticationKeySource='PHONE_READBACK_ONLY';accountCiphertextAuthenticated=$true;accountKeyEnvelopeAuthenticated=$true;
        databaseCiphertexts=$authResult.databaseCiphertexts;dataKeys=$authResult.dataKeys;gatewayAuthenticated=$false;restoreExecuted=$false;plaintextPcFilesCreated=0;filesDeleted=0;
        rawOutputExposed=$false;sharedStorage=$true;appPrivateIsolation=$false;executionMode=$ExecutionMode}|ConvertTo-Json -Compress
}catch{
    [ordered]@{status='STOP';code='PHONE_COPY_OR_AUTHENTICATION_FAILED';phase=$phase;copyAttempted=$copyStarted;copyCompleted=$copied;readbackVerified=$readback;
        originalBufferClearedBeforeAuthentication=$originalCleared;partialPreserved=$true;phoneCopyVerified=$false;restoreExecuted=$false;rawOutputExposed=$false}|ConvertTo-Json -Compress
    exit 1
}finally{
    foreach($bytes in @($original,$recovered,$snapshot,$wrapping)){if($null -ne $bytes){[Array]::Clear($bytes)}}
    if($null -ne $keyStream){$keyStream.Dispose()};foreach($lease in $leases){$lease.Dispose()}
}
