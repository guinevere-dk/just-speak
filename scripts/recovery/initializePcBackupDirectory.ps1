[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'

# New empty destination only. No existing ACL, backup, key, or source is changed.
# Requires PowerShell 7 on Windows. Same-user/admin access is not OS isolation.
if (-not ('MyOPIc.RecoveryPrivateDirectoryV1' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace MyOPIc {
 public static class RecoveryPrivateDirectoryV1 {
  [StructLayout(LayoutKind.Sequential)] struct SecurityAttributes {
   public int Length;
   public IntPtr Descriptor;
   [MarshalAs(UnmanagedType.Bool)] public bool Inherit;
  }
  [DllImport("kernel32.dll", EntryPoint="CreateDirectoryW", CharSet=CharSet.Unicode, SetLastError=true)]
  [return: MarshalAs(UnmanagedType.Bool)]
  static extern bool CreateDirectory(string path, ref SecurityAttributes security);
  public static int CreateExclusive(string path, byte[] descriptor) {
   var handle = GCHandle.Alloc(descriptor, GCHandleType.Pinned);
   try {
    var security = new SecurityAttributes {Length=Marshal.SizeOf<SecurityAttributes>(),Descriptor=handle.AddrOfPinnedObject(),Inherit=false};
    return CreateDirectory(path, ref security) ? 0 : Marshal.GetLastWin32Error();
   } finally {handle.Free();}
  }
 }
}
'@
}
function Assert-RecoveryDirectoryChain([string]$Directory) {
    $item = Get-Item -LiteralPath $Directory -Force
    while ($null -ne $item) {
        if ($item -isnot [IO.DirectoryInfo] -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'UNSAFE_PARENT' }
        $item = $item.Parent
    }
}
function New-RecoveryPrivateDirectory([string]$Directory) {
    $full = [IO.Path]::GetFullPath($Directory)
    if (Test-Path -LiteralPath $full) { throw 'DESTINATION_EXISTS' }
    Assert-RecoveryDirectoryChain ([IO.Path]::GetDirectoryName($full))
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User
    $acl = [Security.AccessControl.DirectorySecurity]::new()
    $acl.SetOwner($sid)
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($principal in @($sid.Value, 'S-1-5-18', 'S-1-5-32-544') | Select-Object -Unique) {
        $rule = [Security.AccessControl.FileSystemAccessRule]::new(
            [Security.Principal.SecurityIdentifier]::new($principal),
            [Security.AccessControl.FileSystemRights]::FullControl,
            [Security.AccessControl.InheritanceFlags]'ContainerInherit, ObjectInherit',
            [Security.AccessControl.PropagationFlags]::None,
            [Security.AccessControl.AccessControlType]::Allow)
        $acl.AddAccessRule($rule)
    }
    # Create with the restrictive security descriptor, not create-then-tighten.
    $created = [MyOPIc.RecoveryPrivateDirectoryV1]::CreateExclusive($full, $acl.GetSecurityDescriptorBinaryForm())
    if ($created -eq 183) { throw 'DESTINATION_EXISTS' }
    if ($created -ne 0) { throw 'PRIVATE_DIRECTORY_CREATE_FAILED' }
    Assert-RecoveryPrivateDirectory $full
}
function Assert-RecoveryPrivateDirectory([string]$Directory) {
    Assert-RecoveryDirectoryChain $Directory
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $allowed = @($sid, 'S-1-5-18', 'S-1-5-32-544') | Select-Object -Unique
    $acl = Get-Acl -LiteralPath $Directory
    if (-not $acl.AreAccessRulesProtected -or $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid) { throw 'ACL_OWNER_OR_INHERITANCE' }
    $rules = @($acl.GetAccessRules($true, $true, [Security.Principal.SecurityIdentifier]))
    if ($rules.Count -ne $allowed.Count) { throw 'ACL_RULE_COUNT' }
    foreach ($rule in $rules) {
        if ($rule.IdentityReference.Value -notin $allowed -or $rule.AccessControlType -ne 'Allow' -or $rule.IsInherited -or
            $rule.FileSystemRights -ne [Security.AccessControl.FileSystemRights]::FullControl -or
            $rule.InheritanceFlags -ne [Security.AccessControl.InheritanceFlags]'ContainerInherit, ObjectInherit' -or
            $rule.PropagationFlags -ne [Security.AccessControl.PropagationFlags]::None) { throw 'ACL_RULE_INVALID' }
    }
    if (@($rules.IdentityReference.Value | Select-Object -Unique).Count -ne $allowed.Count) { throw 'ACL_PRINCIPALS_INVALID' }
}
function Initialize-RecoveryPcDestination([string]$Root) {
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7) { throw 'WINDOWS_PS7_REQUIRED' }
    $full = [IO.Path]::GetFullPath($Root)
    if ($full -eq [IO.Path]::GetPathRoot($full) -or (Test-Path -LiteralPath $full)) { throw 'DESTINATION_EXISTS_OR_ROOT' }
    New-RecoveryPrivateDirectory $full
    $server = Join-Path $full 'server'
    New-RecoveryPrivateDirectory $server
    $probe = Join-Path $server 'private-storage-probe.txt'
    $bytes = [Text.Encoding]::UTF8.GetBytes('MyOPIc encrypted backup destination probe v1')
    $stream = [IO.FileStream]::new($probe, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($bytes); $stream.Flush($true) } finally { $stream.Dispose() }
    Assert-RecoveryPrivateDirectory $full
    Assert-RecoveryPrivateDirectory $server
    $file = Get-Item -LiteralPath $probe -Force
    if (($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $file.Length -ne $bytes.Length) { throw 'PROBE_INVALID' }
    $expected = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
    if ((Get-FileHash -LiteralPath $probe -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected) { throw 'PROBE_HASH_MISMATCH' }
    [ordered]@{kind='recovery-pc-destination-v1';status='PRIVATE_EMPTY_DESTINATION_PREPARED';createdDirectories=2;probeBytes=$bytes.Length;probeSha256=$expected;aclVerified=$true;existingAclChanges=0;backupFiles=0;keysGenerated=0;filesDeleted=0;sameUserIsolation=$false;syncExclusion='OWNER_CONFIRMATION_REQUIRED';backupReady=$false}
}
if ($MyInvocation.InvocationName -ne '.') {
    try { Initialize-RecoveryPcDestination 'C:\MyOPIcBackups' | ConvertTo-Json -Compress }
    catch {
        $safe = if ($_.Exception.Message -match '^[A-Z_]+$') {$_.Exception.Message} else {'DESTINATION_PREPARATION_FAILED'}
        @{kind='recovery-pc-destination-v1';status='STOP';reason=$safe;partialPreserved=$true;backupReady=$false} | ConvertTo-Json -Compress
        exit 1
    }
}
