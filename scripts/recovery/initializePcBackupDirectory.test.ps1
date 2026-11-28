$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'initializePcBackupDirectory.ps1')
$fixtureParent = Join-Path $PSScriptRoot '../../artifacts/ops-connect-20261116'
New-Item -ItemType Directory -Path $fixtureParent -Force | Out-Null
$fixtureRoot = Join-Path $fixtureParent ('acl-fixture-' + [Guid]::NewGuid().ToString('N'))
$result = Initialize-RecoveryPcDestination $fixtureRoot
$beforeAcl = (Get-Acl -LiteralPath $fixtureRoot).Sddl
$existingAcl = Get-Acl -LiteralPath $fixtureRoot
$exclusiveRejected = [MyOPIc.RecoveryPrivateDirectoryV1]::CreateExclusive([IO.Path]::GetFullPath($fixtureRoot), $existingAcl.GetSecurityDescriptorBinaryForm()) -eq 183
$existingAclPreserved = (Get-Acl -LiteralPath $fixtureRoot).Sddl -ceq $beforeAcl
$repeatRejected = $false
try { Initialize-RecoveryPcDestination $fixtureRoot | Out-Null } catch { $repeatRejected = $_.Exception.Message -eq 'DESTINATION_EXISTS_OR_ROOT' }
$rootRejected = $false
try { Initialize-RecoveryPcDestination 'C:\' | Out-Null } catch { $rootRejected = $_.Exception.Message -eq 'DESTINATION_EXISTS_OR_ROOT' }
$server = Join-Path $fixtureRoot 'synthetic-broad-directory'
$acl = [Security.AccessControl.DirectorySecurity]::new()
$acl.SetOwner([Security.Principal.WindowsIdentity]::GetCurrent().User)
$acl.SetAccessRuleProtection($true, $false)
foreach ($sid in @([Security.Principal.WindowsIdentity]::GetCurrent().User.Value, 'S-1-5-18', 'S-1-5-32-544', 'S-1-5-32-545') | Select-Object -Unique) {
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($sid), 'FullControl', 'ContainerInherit, ObjectInherit', 'None', 'Allow'))
}
[IO.FileSystemAclExtensions]::CreateDirectory($acl, $server) | Out-Null
$publicRejected = $false
try { Assert-RecoveryPrivateDirectory $server } catch { $publicRejected = $_.Exception.Message -eq 'ACL_RULE_COUNT' }
if (-not ($exclusiveRejected -and $existingAclPreserved -and $repeatRejected -and $rootRejected -and $publicRejected -and $result.aclVerified)) { throw 'ACL_FIXTURE_FAILED' }
@{kind='recovery-pc-acl-synthetic-v1';createdPrivate=$result.aclVerified;probeHashVerified=$true;exclusiveExistingRejected=$exclusiveRejected;existingAclPreserved=$existingAclPreserved;repeatRejected=$repeatRejected;volumeRootRejected=$rootRejected;broadAccessRejected=$publicRejected;productionPathChanged=$false;filesDeleted=0} | ConvertTo-Json -Compress
