# Read-only Windows prerequisite measurement. Never creates or changes paths/ACLs.
$ErrorActionPreference = 'Stop'
$parentPath = 'C:\b'
$leafPath = 'C:\b\t025-a217d7f-f240a08d'
$measurement = @{ schema = 1; parentPresent = $false; ownerMatches = $false; reparse = $false; leafPresent = $false; unsafeWrite = $false; measured = $false }
try {
    $parentItem = Get-Item -LiteralPath $parentPath -Force
    $measurement.parentPresent = $parentItem -is [IO.DirectoryInfo]
    $cursor = $parentItem
    while ($null -ne $cursor) {
        if (($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { $measurement.reparse = $true }
        $cursor = $cursor.Parent
    }
    $measurement.leafPresent = Test-Path -LiteralPath $leafPath
    $acl = Get-Acl -LiteralPath $parentPath
    $currentSid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $measurement.ownerMatches = $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -eq $currentSid
    # A conservative parent gate: unknown Allow writers require separate review.
    # Deny ACEs are not used to silently accept an ambiguous inherited DACL.
    $trustedSids = @($currentSid, 'S-1-5-18', 'S-1-5-32-544')
    $writeMask = [int64]0x500D0156 # generic write/all, data/append, delete, ACL/owner changes
    foreach ($ace in $acl.Access) {
        if ($ace.AccessControlType -ne [Security.AccessControl.AccessControlType]::Allow) { continue }
        if (($ace.PropagationFlags -band [Security.AccessControl.PropagationFlags]::InheritOnly) -ne 0) { continue }
        $sid = $ace.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value
        if ($sid -notin $trustedSids -and (([int64]$ace.FileSystemRights -band $writeMask) -ne 0)) { $measurement.unsafeWrite = $true }
    }
    $measurement.measured = $true
} catch {
    # Emit neither account names, ACL dumps, private paths nor exception contents.
}
$measurement | ConvertTo-Json -Compress
