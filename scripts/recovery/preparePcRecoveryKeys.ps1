[CmdletBinding()]
param(
    # Unique variable name prevents dot-sourcing from clearing a caller's
    # capture Generation parameter. The explicit CLI spelling is -Generation.
    [Alias('Generation')][string]$RequestedKeyGeneration,
    [switch]$AllowExistingPrivateRoot
)
$ErrorActionPreference = 'Stop'
$script:PcRecoveryKeyCli = $MyInvocation.InvocationName -ne '.'
$requestedGenerationProvided = $PSBoundParameters.ContainsKey('RequestedKeyGeneration')
$requestedGenerationForCli = $RequestedKeyGeneration
$allowExistingForCli = $AllowExistingPrivateRoot.IsPresent
if ($script:PcRecoveryKeyCli -and $requestedGenerationProvided -and $requestedGenerationForCli -cnotmatch '^pc-[a-z0-9-]{1,60}$') {
    [ordered]@{kind='pc-recovery-key-preparation-v1';status='STOP';reason='PC_KEY_PREPARATION_FAILED';partialPreserved=$true;phoneCopyVerified=$false;backupReady=$false} | ConvertTo-Json -Compress
    exit 1
}
. (Join-Path $PSScriptRoot 'initializePcBackupDirectory.ps1')

# Native handles deny delete/rename while new key bytes are written and read
# back. This is a filesystem boundary, NOT isolation from the same user/admin.
if (-not ('MyOPIc.RecoveryKeyFileV1' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using Microsoft.Win32.SafeHandles;
namespace MyOPIc {
 public static class RecoveryKeyFileV1 {
  public static bool Equal(byte[] first, byte[] second) {return CryptographicOperations.FixedTimeEquals(first, second);}
  public static void Fill(byte[] value) {RandomNumberGenerator.Fill(value);}
  [StructLayout(LayoutKind.Sequential)] struct Info {
   public uint Attributes, CtimeLow, CtimeHigh, AtimeLow, AtimeHigh, MtimeLow, MtimeHigh;
   public uint Volume, SizeHigh, SizeLow, Links, IndexHigh, IndexLow;
  }
  [DllImport("kernel32.dll", EntryPoint="CreateFileW", CharSet=CharSet.Unicode, SetLastError=true)]
  static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError=true)]
  [return: MarshalAs(UnmanagedType.Bool)] static extern bool GetFileInformationByHandle(SafeFileHandle handle, out Info info);
  public static SafeFileHandle LockDirectory(string name) {
   var handle = CreateFile(name, 0x80000000, 3, IntPtr.Zero, 3, 0x02200000, IntPtr.Zero);
   if (handle.IsInvalid) {handle.Dispose(); throw new InvalidOperationException("PC_KEY_DIRECTORY_LOCK_FAILED");}
   try {Identity(handle, true); return handle;} catch {handle.Dispose(); throw;}
  }
  public static SafeFileHandle OpenReadNoFollow(string name) {
   var handle = CreateFile(name, 0x80000000, 0, IntPtr.Zero, 3, 0x00200000, IntPtr.Zero);
   if (handle.IsInvalid) {handle.Dispose(); throw new InvalidOperationException("PC_KEY_READ_OPEN_FAILED");}
   try {Identity(handle, false); return handle;} catch {handle.Dispose(); throw;}
  }
  public static string Identity(SafeFileHandle handle, bool directory) {
   Info info;
   if (!GetFileInformationByHandle(handle, out info) || (info.Attributes & 0x400) != 0 ||
      ((info.Attributes & 0x10) != 0) != directory || (!directory && info.Links != 1))
      throw new InvalidOperationException("PC_KEY_NATIVE_BOUNDARY");
   return info.Volume.ToString("x8") + ":" + info.IndexHigh.ToString("x8") + info.IndexLow.ToString("x8");
  }
 }
}
'@
}
function Assert-PcRecoveryKeyFileAcl([IO.FileStream]$Stream) {
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $allowed = @($sid, 'S-1-5-18', 'S-1-5-32-544') | Select-Object -Unique
    $acl = [IO.FileSystemAclExtensions]::GetAccessControl($Stream)
    if ($acl.AreAccessRulesProtected -or $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid) { throw 'PC_KEY_FILE_ACL' }
    $rules = @($acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]))
    if ($rules.Count -ne $allowed.Count -or @($rules.IdentityReference.Value | Select-Object -Unique).Count -ne $allowed.Count) { throw 'PC_KEY_FILE_ACL' }
    foreach ($rule in $rules) {
        if ($rule.IdentityReference.Value -notin $allowed -or $rule.AccessControlType -ne 'Allow' -or -not $rule.IsInherited -or
            $rule.FileSystemRights -ne [Security.AccessControl.FileSystemRights]::FullControl -or
            $rule.InheritanceFlags -ne [Security.AccessControl.InheritanceFlags]::None -or
            $rule.PropagationFlags -ne [Security.AccessControl.PropagationFlags]::None) { throw 'PC_KEY_FILE_ACL' }
    }
}
function Assert-PcRecoveryKeyPayload([byte[]]$Bytes, [string]$Generation, [string]$Mode, [byte[]]$Snapshot, [byte[]]$Wrapping) {
    $first = $null; $second = $null
    try {
        if ($Bytes.Length -gt 2048 -or $Bytes.Length -lt 100) { throw 'PC_KEY_PAYLOAD_INVALID' }
        $value = [Text.UTF8Encoding]::new($false, $true).GetString($Bytes) | ConvertFrom-Json -AsHashtable
        if (($value.Keys | Sort-Object) -join '|' -cne 'generation|kind|mode|purpose|snapshotKeyBase64|version|wrappingKeyBase64' -or
            $value.kind -cne 'myopic-recovery-keys-v1' -or $value.version -ne 1 -or $value.purpose -cne 'OFFLINE_RECOVERY_PHONE_COPY' -or
            $value.generation -cne $Generation -or $value.mode -cne $Mode) { throw 'PC_KEY_PAYLOAD_INVALID' }
        $first = [Convert]::FromBase64String($value.snapshotKeyBase64); $second = [Convert]::FromBase64String($value.wrappingKeyBase64)
        if ($first.Length -ne 32 -or $second.Length -ne 32 -or
            [Convert]::ToBase64String($first) -cne $value.snapshotKeyBase64 -or [Convert]::ToBase64String($second) -cne $value.wrappingKeyBase64 -or
            [MyOPIc.RecoveryKeyFileV1]::Equal($first, $second) -or
            -not [MyOPIc.RecoveryKeyFileV1]::Equal($first, $Snapshot) -or
            -not [MyOPIc.RecoveryKeyFileV1]::Equal($second, $Wrapping)) { throw 'PC_KEY_PAYLOAD_INVALID' }
    } catch { throw 'PC_KEY_PAYLOAD_INVALID' }
    finally { if ($null -ne $first) {[Array]::Clear($first)}; if ($null -ne $second) {[Array]::Clear($second)} }
}
function New-PcRecoveryKeyMaterial {
    [CmdletBinding()]
    param([string]$Root, [string]$Generation, [string]$Mode,
        [byte[]]$SyntheticSnapshotKey, [byte[]]$SyntheticWrappingKey,
        [switch]$AllowExistingPrivateRoot)
    $leases = [Collections.Generic.List[Microsoft.Win32.SafeHandles.SafeFileHandle]]::new()
    $stream = $null; $snapshot = $null; $wrapping = $null; $bytes = $null; $reread = $null
    try {
        if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7) { throw 'PC_KEY_WINDOWS_PS7_REQUIRED' }
        if ($Mode -cnotin @('production-preparation', 'synthetic-only') -or $Generation -cnotmatch '^pc-[a-z0-9-]{1,60}$') { throw 'PC_KEY_MODE_OR_GENERATION' }
        $full = [IO.Path]::GetFullPath($Root)
        if ($Root -cne $full -or $full -notmatch '^[A-Z]:\\' -or $full.Substring(3).Contains(':')) { throw 'PC_KEY_ROOT_INVALID' }
        if ($Mode -ceq 'production-preparation') {
            if (-not $script:PcRecoveryKeyCli -or $full -cne 'C:\MyOPIcRecoveryKeys' -or $null -ne $SyntheticSnapshotKey -or $null -ne $SyntheticWrappingKey) { throw 'PC_KEY_PRODUCTION_BOUNDARY' }
        } else {
            $fixtures = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../artifacts')) + [IO.Path]::DirectorySeparatorChar
            if (-not $full.StartsWith($fixtures, [StringComparison]::OrdinalIgnoreCase) -or $SyntheticSnapshotKey.Length -ne 32 -or $SyntheticWrappingKey.Length -ne 32) { throw 'PC_KEY_SYNTHETIC_BOUNDARY' }
        }
        $rootExists = Test-Path -LiteralPath $full
        if ($rootExists -and -not $AllowExistingPrivateRoot) { throw 'PC_KEY_DESTINATION_EXISTS' }
        # Lock every existing ancestor before creating a private child. Share
        # READ|WRITE omits DELETE, so rename/reparse replacement cannot proceed.
        $parents = [Collections.Generic.List[string]]::new(); $at = [IO.Path]::GetDirectoryName($full)
        while ($null -ne $at) {$parents.Add($at); $at = [IO.Path]::GetDirectoryName($at)}
        for ($i = $parents.Count - 1; $i -ge 0; $i--) {$leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($parents[$i]))}
        if (-not $rootExists) {New-RecoveryPrivateDirectory $full}
        $rootLease = [MyOPIc.RecoveryKeyFileV1]::LockDirectory($full); $leases.Add($rootLease)
        $rootIdentity = [MyOPIc.RecoveryKeyFileV1]::Identity($rootLease, $true)
        Assert-RecoveryPrivateDirectory $full
        $generationDirectory = Join-Path $full $Generation
        if (Test-Path -LiteralPath $generationDirectory) {throw 'PC_KEY_DESTINATION_EXISTS'}
        New-RecoveryPrivateDirectory $generationDirectory
        $leases.Add([MyOPIc.RecoveryKeyFileV1]::LockDirectory($generationDirectory))
        Assert-RecoveryPrivateDirectory $full; Assert-RecoveryPrivateDirectory $generationDirectory
        $keyPath = Join-Path $generationDirectory 'recovery-keys.json'
        $stream = [IO.FileStream]::new($keyPath, [IO.FileMode]::CreateNew, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
        $identity = [MyOPIc.RecoveryKeyFileV1]::Identity($stream.SafeFileHandle, $false)
        Assert-PcRecoveryKeyFileAcl $stream
        # Production randomness is generated only after private boundaries and
        # the exclusive new output handle have been verified. No service keys.
        $snapshot = [byte[]]::new(32); $wrapping = [byte[]]::new(32)
        if ($Mode -ceq 'synthetic-only') {$SyntheticSnapshotKey.CopyTo($snapshot, 0); $SyntheticWrappingKey.CopyTo($wrapping, 0)}
        else {[MyOPIc.RecoveryKeyFileV1]::Fill($snapshot); [MyOPIc.RecoveryKeyFileV1]::Fill($wrapping)}
        if ([MyOPIc.RecoveryKeyFileV1]::Equal($snapshot, $wrapping)) { throw 'PC_KEY_DISTINCT_REQUIRED' }
        $payload = [ordered]@{version=1;kind='myopic-recovery-keys-v1';purpose='OFFLINE_RECOVERY_PHONE_COPY';generation=$Generation;mode=$Mode;
            snapshotKeyBase64=[Convert]::ToBase64String($snapshot);wrappingKeyBase64=[Convert]::ToBase64String($wrapping)}
        $bytes = [Text.UTF8Encoding]::new($false).GetBytes(($payload | ConvertTo-Json -Compress))
        $stream.Write($bytes); $stream.Flush($true); $stream.Position = 0
        $reread = [byte[]]::new($bytes.Length); $stream.ReadExactly($reread, 0, $reread.Length)
        if ($stream.ReadByte() -ne -1 -or -not [MyOPIc.RecoveryKeyFileV1]::Equal($bytes, $reread)) { throw 'PC_KEY_READBACK_MISMATCH' }
        Assert-PcRecoveryKeyPayload $reread $Generation $Mode $snapshot $wrapping
        Assert-PcRecoveryKeyFileAcl $stream
        Assert-RecoveryPrivateDirectory $full; Assert-RecoveryPrivateDirectory $generationDirectory
        if ([MyOPIc.RecoveryKeyFileV1]::Identity($stream.SafeFileHandle, $false) -cne $identity) { throw 'PC_KEY_FILE_CHANGED' }
        $size = $stream.Length
        $stream.Dispose(); $stream = $null
        # Reopen exclusively and compare identity/ACL/content; a replacement or
        # hardlink between handles fails closed. This is not same-user isolation.
        $readHandle = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($keyPath)
        try {$stream = [IO.FileStream]::new($readHandle, [IO.FileAccess]::Read, 4096, $false)}
        catch {$readHandle.Dispose(); throw 'PC_KEY_READ_OPEN_FAILED'}
        if ([MyOPIc.RecoveryKeyFileV1]::Identity($stream.SafeFileHandle, $false) -cne $identity) { throw 'PC_KEY_FILE_CHANGED' }
        Assert-PcRecoveryKeyFileAcl $stream
        [Array]::Clear($reread); $stream.ReadExactly($reread, 0, $reread.Length)
        if ($stream.ReadByte() -ne -1 -or -not [MyOPIc.RecoveryKeyFileV1]::Equal($bytes, $reread)) { throw 'PC_KEY_READBACK_MISMATCH' }
        if ([MyOPIc.RecoveryKeyFileV1]::Identity($stream.SafeFileHandle, $false) -cne $identity) { throw 'PC_KEY_FILE_CHANGED' }
        Assert-PcRecoveryKeyFileAcl $stream
        Assert-RecoveryPrivateDirectory $full; Assert-RecoveryPrivateDirectory $generationDirectory
        if ([MyOPIc.RecoveryKeyFileV1]::Identity($rootLease, $true) -cne $rootIdentity) {throw 'PC_KEY_ROOT_CHANGED'}
        $stream.Dispose(); $stream = $null
        $generated = if ($Mode -ceq 'production-preparation') {2} else {0}
        [ordered]@{kind='pc-recovery-key-preparation-v1';status='NEW_KEYS_PREPARED_NOT_BACKUP_BOUND';generation=$Generation;mode=$Mode;
            directory=$generationDirectory;file=$keyPath;bytes=$size;aclVerified=$true;readbackVerified=$true;hardlinkCountVerified=1;
            keyMaterialCount=2;keysGenerated=$generated;serviceKeysRead=0;phoneCopyVerified=$false;backupReady=$false;sameUserIsolation=$false;filesDeleted=0}
    } catch { throw 'PC_KEY_PREPARATION_FAILED' }
    finally {
        if ($null -ne $stream) {$stream.Dispose()}
        for ($i = $leases.Count - 1; $i -ge 0; $i--) {$leases[$i].Dispose()}
        foreach ($buffer in @($snapshot, $wrapping, $bytes, $reread)) {if ($null -ne $buffer) {[Array]::Clear($buffer)}}
        $payload = $null
    }
}
if ($script:PcRecoveryKeyCli) {
    try {
        # Validate an explicit generation before accessing any protected path.
        if ($requestedGenerationProvided -and $requestedGenerationForCli -cnotmatch '^pc-[a-z0-9-]{1,60}$') {throw 'PC_KEY_GENERATION'}
        $generation = if ($requestedGenerationProvided) {$requestedGenerationForCli} else {'pc-' + [DateTime]::UtcNow.ToString('yyyyMMddTHHmmss').ToLowerInvariant() + '-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)}
        New-PcRecoveryKeyMaterial -Root 'C:\MyOPIcRecoveryKeys' -Generation $generation -Mode 'production-preparation' -AllowExistingPrivateRoot:$allowExistingForCli | ConvertTo-Json -Compress
    } catch {
        [ordered]@{kind='pc-recovery-key-preparation-v1';status='STOP';reason='PC_KEY_PREPARATION_FAILED';partialPreserved=$true;phoneCopyVerified=$false;backupReady=$false} | ConvertTo-Json -Compress
        exit 1
    }
}
