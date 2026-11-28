[CmdletBinding()]
param([string]$Operation, [string]$Root, [string]$Target, [string]$ExecutionMode)
$ErrorActionPreference = 'Stop'
try {
    . (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
    if (-not $IsWindows -or $PSVersionTable.PSVersion.Major -lt 7 -or $Operation -cnotin @('directory', 'file', 'create')) {throw 'BOUNDARY_INPUT'}
    $fullRoot = [IO.Path]::GetFullPath($Root); $fullTarget = [IO.Path]::GetFullPath($Target)
    if ($Root -cne $fullRoot -or $Target -cne $fullTarget -or
        ($fullTarget -cne $fullRoot -and -not $fullTarget.StartsWith($fullRoot + '\', [StringComparison]::OrdinalIgnoreCase))) {throw 'BOUNDARY_PATH'}
    if ($ExecutionMode -ceq 'windows-private') {
        if ($fullRoot -cne 'C:\MyOPIcRestoreChecks' -and $fullRoot -cne 'C:\MyOPIcBackups\server') {throw 'BOUNDARY_ROOT'}
        if ($fullRoot -ceq 'C:\MyOPIcBackups\server' -and $Operation -ceq 'create') {throw 'BOUNDARY_READ_ONLY'}
    }
    elseif ($ExecutionMode -ceq 'synthetic-only') {
        $fixtures = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../artifacts')) + '\'
        if (-not $fullRoot.StartsWith($fixtures, [StringComparison]::OrdinalIgnoreCase)) {throw 'BOUNDARY_ROOT'}
    } else {throw 'BOUNDARY_MODE'}
    Assert-RecoveryPrivateDirectory $fullRoot
    if ($Operation -ceq 'create') {New-RecoveryPrivateDirectory $fullTarget}
    if ($Operation -cne 'file') {Assert-RecoveryPrivateDirectory $fullTarget}
    else {
        Assert-RecoveryPrivateDirectory ([IO.Path]::GetDirectoryName($fullTarget))
        # A metadata reader shares reads/writes with the in-progress restore,
        # but denies delete and never follows a leaf reparse point.
        Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class MyOPIcRestoreFileV1 {
 [DllImport("kernel32.dll", EntryPoint="CreateFileW", CharSet=CharSet.Unicode, SetLastError=true)]
 static extern SafeFileHandle Open(string n,uint a,uint s,IntPtr d,uint c,uint f,IntPtr t);
 public static SafeFileHandle ReadMetadata(string n) {
  var h=Open(n,0x80000000,3,IntPtr.Zero,3,0x00200000,IntPtr.Zero);
  if(h.IsInvalid){h.Dispose();throw new InvalidOperationException("BOUNDARY_OPEN");}return h;
 }
}
'@
        $handle = [MyOPIcRestoreFileV1]::ReadMetadata($fullTarget); $stream = $null
        try {
            $identity = [MyOPIc.RecoveryKeyFileV1]::Identity($handle, $false)
            $stream = [IO.FileStream]::new($handle, [IO.FileAccess]::Read, 4096, $false)
            Assert-PcRecoveryKeyFileAcl $stream
            if ([MyOPIc.RecoveryKeyFileV1]::Identity($handle, $false) -cne $identity) {throw 'BOUNDARY_CHANGED'}
        } finally {if ($null -ne $stream) {$stream.Dispose()} else {$handle.Dispose()}}
    }
    '{"ok":true}'
} catch {'{"ok":false,"code":"WINDOWS_RESTORE_BOUNDARY_REJECTED"}'; exit 1}
