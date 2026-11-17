$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$fixture = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot ('../../artifacts/pc-key-fixture-' + [Guid]::NewGuid().ToString('N'))))
New-RecoveryPrivateDirectory $fixture
$snapshot = [Text.Encoding]::ASCII.GetBytes('SYNTHETIC_SNAPSHOT_ONLY_01234567')
$wrapping = [Text.Encoding]::ASCII.GetBytes('SYNTHETIC_WRAPPING_ONLY_01234567')
$checks = [Collections.Generic.List[string]]::new()
function Confirm([bool]$Condition, [string]$Name) {if (-not $Condition) {throw ('SYNTHETIC_TEST_FAILED_' + $Name)}; $checks.Add($Name)}
function Attempt([string]$Directory, [string]$Generation = 'pc-test', [string]$Mode = 'synthetic-only', [byte[]]$Other = $wrapping, [switch]$AllowExistingPrivateRoot) {
    New-PcRecoveryKeyMaterial -Root $Directory -Generation $Generation -Mode $Mode -SyntheticSnapshotKey $snapshot -SyntheticWrappingKey $Other -AllowExistingPrivateRoot:$AllowExistingPrivateRoot
}
function Refuses([scriptblock]$Action) {
    try {& $Action | Out-Null; return $false} catch {return $_.Exception.Message -eq 'PC_KEY_PREPARATION_FAILED'}
}
$firstRoot = Join-Path $fixture 'success'
$receipt = Attempt $firstRoot
$output = $receipt | ConvertTo-Json -Compress
$raw = [IO.File]::ReadAllBytes($receipt.file)
$keys = [Text.Encoding]::UTF8.GetString($raw) | ConvertFrom-Json -AsHashtable
Confirm ($keys.snapshotKeyBase64 -ceq [Convert]::ToBase64String($snapshot) -and $keys.wrappingKeyBase64 -ceq [Convert]::ToBase64String($wrapping)) 'ExactSyntheticBytes'
Confirm ($keys.purpose -ceq 'OFFLINE_RECOVERY_PHONE_COPY' -and $keys.version -eq 1 -and $receipt.status -ceq 'NEW_KEYS_PREPARED_NOT_BACKUP_BOUND') 'PurposeAndUnboundGeneration'
Confirm ($receipt.aclVerified -and $receipt.readbackVerified -and $receipt.hardlinkCountVerified -eq 1 -and $receipt.keysGenerated -eq 0 -and $receipt.keyMaterialCount -eq 2 -and -not $receipt.phoneCopyVerified -and -not $receipt.backupReady -and -not $receipt.sameUserIsolation) 'LimitedReceipt'
Confirm ($output -notmatch 'snapshotKey|wrappingKey|sha256|hash' -and -not $output.Contains($keys.snapshotKeyBase64) -and -not $output.Contains($keys.wrappingKeyBase64)) 'NoSecretOrKeyHashOutput'
$aclBefore = (Get-Acl -LiteralPath $firstRoot).Sddl
Confirm (Refuses {Attempt $firstRoot}) 'ExistingDirectoryRefused'
Confirm ((Get-Acl -LiteralPath $firstRoot).Sddl -ceq $aclBefore -and [Linq.Enumerable]::SequenceEqual([byte[]][IO.File]::ReadAllBytes($receipt.file), [byte[]]$raw)) 'ExistingOutputUnchanged'
$generationAclBefore=(Get-Acl -LiteralPath $receipt.directory).Sddl;$keyAclBefore=(Get-Acl -LiteralPath $receipt.file).Sddl
$fresh=Attempt $firstRoot 'pc-fresh-20261117-synthetic' -AllowExistingPrivateRoot
Confirm ($fresh.generation -ceq 'pc-fresh-20261117-synthetic' -and $fresh.directory -cne $receipt.directory -and $fresh.file -cne $receipt.file -and $fresh.keysGenerated -eq 0) 'ExplicitExistingPrivateRootNewGeneration'
Confirm ((Get-Acl -LiteralPath $firstRoot).Sddl -ceq $aclBefore -and (Get-Acl -LiteralPath $receipt.directory).Sddl -ceq $generationAclBefore -and (Get-Acl -LiteralPath $receipt.file).Sddl -ceq $keyAclBefore -and [Linq.Enumerable]::SequenceEqual([byte[]][IO.File]::ReadAllBytes($receipt.file),[byte[]]$raw)) 'AppendPreservesPriorBytesAndAllAcls'
Confirm (Refuses {Attempt $firstRoot -AllowExistingPrivateRoot}) 'ExistingGenerationStillRefusedWithOptIn'
Confirm ([Linq.Enumerable]::SequenceEqual([byte[]][IO.File]::ReadAllBytes($receipt.file),[byte[]]$raw)) 'CollisionPreservesOldKeys'
Confirm (Refuses {Attempt $firstRoot '../escape' -AllowExistingPrivateRoot}) 'AppendGenerationTraversalRefused'
Confirm (Refuses {Attempt $firstRoot 'pc-extra-without-opt-in'}) 'DefaultStillRefusesExistingRootForNewGeneration'
Confirm (Refuses {Attempt (Join-Path $fixture 'bad-mode') 'pc-test' 'wrong-mode'}) 'WrongModeRefused'
Confirm (Refuses {Attempt (Join-Path $fixture 'bad-generation') '../escape'}) 'GenerationTraversalRefused'
Confirm (Refuses {Attempt (Join-Path $fixture 'no-production') 'pc-test' 'production-preparation'}) 'DotSourceProductionRefused'
Confirm (Refuses {Attempt ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../outside-artifacts-fixture')))}) 'OutsideFixtureRefused'
$sameRoot = Join-Path $fixture 'same-key'
Confirm (Refuses {Attempt $sameRoot 'pc-test' 'synthetic-only' $snapshot}) 'IdenticalKeysRefused'
Confirm ((Get-Item -LiteralPath (Join-Path $sameRoot 'pc-test/recovery-keys.json')).Length -eq 0) 'FailedEmptyOutputPreserved'

# Inject a preexisting file only inside a newly owned synthetic directory.
$originalCreate = (Get-Item Function:New-RecoveryPrivateDirectory).ScriptBlock
function New-RecoveryPrivateDirectory([string]$Directory) {
    & $originalCreate $Directory
    if ([IO.Path]::GetFileName($Directory) -ceq 'pc-collision') {[IO.File]::WriteAllText((Join-Path $Directory 'recovery-keys.json'), 'SYNTHETIC_PRESERVED')}
}
$collisionRoot = Join-Path $fixture 'collision'
try {Confirm (Refuses {Attempt $collisionRoot 'pc-collision'}) 'ExistingFileRefused'}
finally {Set-Item Function:New-RecoveryPrivateDirectory $originalCreate}
Confirm ([IO.File]::ReadAllText((Join-Path $collisionRoot 'pc-collision/recovery-keys.json')) -ceq 'SYNTHETIC_PRESERVED') 'ExistingFilePreserved'

$originalValidator = (Get-Item Function:Assert-PcRecoveryKeyPayload).ScriptBlock
function Assert-PcRecoveryKeyPayload {throw ([Convert]::ToBase64String($snapshot))}
$lateRoot = Join-Path $fixture 'late-failure'
try {Confirm (Refuses {Attempt $lateRoot}) 'LateFailureSecretSanitized'}
finally {Set-Item Function:Assert-PcRecoveryKeyPayload $originalValidator}
Confirm ((Get-Item -LiteralPath (Join-Path $lateRoot 'pc-test/recovery-keys.json')).Length -gt 0) 'LateFailureCompleteOutputPreserved'

foreach ($kind in @('corrupt', 'mode', 'generation', 'swapped')) {
    $changed = [Text.Encoding]::UTF8.GetString($raw) | ConvertFrom-Json -AsHashtable
    switch ($kind) {
        'corrupt' {$changed.snapshotKeyBase64 = 'not-base64'}
        'mode' {$changed.mode = 'production-preparation'}
        'generation' {$changed.generation = 'pc-other'}
        'swapped' {$changed.snapshotKeyBase64 = $keys.wrappingKeyBase64; $changed.wrappingKeyBase64 = $keys.snapshotKeyBase64}
    }
    $encoded = [Text.Encoding]::UTF8.GetBytes(($changed | ConvertTo-Json -Compress))
    $denied = $false
    try {Assert-PcRecoveryKeyPayload $encoded 'pc-test' 'synthetic-only' $snapshot $wrapping}
    catch {$denied = $_.Exception.Message -eq 'PC_KEY_PAYLOAD_INVALID'}
    Confirm $denied ('PayloadRefused_' + $kind)
}

$hard = Join-Path $fixture 'synthetic-hardlink.json'
[IO.File]::WriteAllBytes($hard, $raw)
New-Item -ItemType HardLink -Path (Join-Path $fixture 'hard-alias.json') -Target $hard | Out-Null
$stream = [IO.FileStream]::new($hard, 'Open', 'Read', 'None'); $hardRefused = $false
try {try {[MyOPIc.RecoveryKeyFileV1]::Identity($stream.SafeFileHandle, $false) | Out-Null} catch {$hardRefused = $true}}
finally {$stream.Dispose()}
Confirm $hardRefused 'ActualHardlinkRefused'
$leaf = Join-Path $fixture 'leaf-swap.json'; $preservedLeaf = Join-Path $fixture 'leaf-original-preserved.json'
[IO.File]::WriteAllBytes($leaf, $raw)
$originalHandle = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($leaf)
$originalIdentity = [MyOPIc.RecoveryKeyFileV1]::Identity($originalHandle, $false); $originalHandle.Dispose()
[IO.File]::Move($leaf, $preservedLeaf)
New-Item -ItemType SymbolicLink -Path $leaf -Target $preservedLeaf | Out-Null
$leafRefused = $false
try {$unexpected = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($leaf); $unexpected.Dispose()} catch {$leafRefused = $true}
Confirm $leafRefused 'ReopenLeafSymlinkRefused'
$preservedHandle = [MyOPIc.RecoveryKeyFileV1]::OpenReadNoFollow($preservedLeaf)
try {Confirm ([MyOPIc.RecoveryKeyFileV1]::Identity($preservedHandle, $false) -ceq $originalIdentity) 'SymlinkTargetIdentityReallyUnchanged'}
finally {$preservedHandle.Dispose()}
$alias = Join-Path $fixture 'junction'
New-Item -ItemType Junction -Path $alias -Target $firstRoot | Out-Null
Confirm (Refuses {Attempt (Join-Path $alias 'new-child')}) 'ReparseAncestorRefused'
Confirm (Refuses {Attempt $alias 'pc-new-generation' -AllowExistingPrivateRoot}) 'ExistingRootReparseRefused'

$broadFile = Join-Path $fixture 'synthetic-broad.json'; [IO.File]::WriteAllBytes($broadFile, $raw)
$broadAcl = Get-Acl -LiteralPath $broadFile
$broadAcl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new('S-1-1-0'), 'Read', 'Allow'))
Set-Acl -LiteralPath $broadFile -AclObject $broadAcl
$stream = [IO.FileStream]::new($broadFile, 'Open', 'Read', 'None'); $aclRefused = $false
try {try {Assert-PcRecoveryKeyFileAcl $stream} catch {$aclRefused = $true}} finally {$stream.Dispose()}
Confirm $aclRefused 'BroadFileAclRefused'
$broadRoot=Join-Path $fixture 'broad-root';New-RecoveryPrivateDirectory $broadRoot
$broadRootAcl=[IO.FileSystemAclExtensions]::GetAccessControl([IO.DirectoryInfo]::new($broadRoot),[Security.AccessControl.AccessControlSections]::Access)
$broadRootAcl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new('S-1-1-0'),'Read','Allow'))
[IO.FileSystemAclExtensions]::SetAccessControl([IO.DirectoryInfo]::new($broadRoot),$broadRootAcl)
Confirm (Refuses {Attempt $broadRoot 'pc-new-generation' -AllowExistingPrivateRoot}) 'BroadExistingRootRefused'
Confirm (-not (Test-Path -LiteralPath (Join-Path $broadRoot 'pc-new-generation'))) 'BroadRootCreatesNoGeneration'

# A held directory cannot be renamed while its children could contain secrets.
$locked = Join-Path $fixture 'locked-directory'; New-RecoveryPrivateDirectory $locked
$lease = [MyOPIc.RecoveryKeyFileV1]::LockDirectory($locked); $renameRefused = $false
try {try {[IO.Directory]::Move($locked, (Join-Path $fixture 'renamed-directory'))} catch {$renameRefused = $true}}
finally {$lease.Dispose()}
Confirm $renameRefused 'HeldDirectoryRenameRefused'

$captured = (& {try {Attempt $firstRoot | ConvertTo-Json -Compress} catch {Write-Output $_.Exception.Message}} *>&1 | Out-String)
Confirm ($captured.Trim() -ceq 'PC_KEY_PREPARATION_FAILED' -and -not $captured.Contains($keys.snapshotKeyBase64) -and -not $captured.Contains($keys.wrappingKeyBase64)) 'FailureOutputSanitized'
$pwsh=(Get-Process -Id $PID).Path
$invalid=& $pwsh -NoProfile -NonInteractive -File (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1') -Generation '../escape' -AllowExistingPrivateRoot
$invalidCode=$LASTEXITCODE;$invalidResult=$invalid|ConvertFrom-Json
Confirm ($invalidCode -eq 1 -and $invalidResult.status -ceq 'STOP' -and $invalidResult.reason -ceq 'PC_KEY_PREPARATION_FAILED') 'CliInvalidGenerationStopsBeforeProtectedPaths'
[ordered]@{kind='pc-recovery-key-synthetic-tests-v1';passed=$checks.Count;checks=@($checks);productionKeysGenerated=0;productionPathChanged=$false;serviceKeysRead=0;filesDeleted=0;phoneCopyVerified=$false;backupReady=$false} | ConvertTo-Json -Compress
