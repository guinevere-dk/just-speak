param([ValidateSet('FixtureCheck','Run')][string]$Mode = 'FixtureCheck')
$ErrorActionPreference='Stop'
$repo = Split-Path -Parent $PSScriptRoot
$parentPath = 'C:\b'
$leafPath = 'C:\b\t025-a217d7f-f240a08d'
# External execution stays suspended until every additional authorization gate is implemented and verified.
if($Mode -eq 'Run'){throw 'RUN_SUSPENDED_NATIVE_DIAGNOSTIC_REWORK'}
# This separately approved third diagnostic never resets or reuses the exhausted two-run budget.
function Reserve-AdditionalNativeDiagnostic([string]$budgetPath) {
    [IO.Directory]::CreateDirectory($budgetPath) | Out-Null
    $receipt=Join-Path $budgetPath 'attempt-3.json'
    $reservation=[IO.File]::Open($receipt,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
    try{$bytes=[Text.Encoding]::UTF8.GetBytes('{"reserved":true,"diagnosticAttempt":3,"authorizationCommit":"706ac7c155c6c8fc94bc4f858499ef942eb6b959"}');$reservation.Write($bytes,0,$bytes.Length);$reservation.Flush($true)}finally{$reservation.Dispose()}
}
foreach($number in @(1,2)){if(-not (Test-Path -LiteralPath (Join-Path $repo ('artifacts/task-026-native-diagnostics-c600b01/attempt-'+$number+'.json')))){throw 'PRIOR_DIAGNOSTIC_EVIDENCE_MISSING'}}
$budgetPath=Join-Path $repo 'artifacts/task-026-native-additional-706ac7c'
Reserve-AdditionalNativeDiagnostic $budgetPath
$attempt=3
$evidencePath = Join-Path $repo ('artifacts\task-026-executor-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($evidencePath) | Out-Null
$outcome = @{status='BLOCKED_PRECHECK';reason='NOT_STARTED';physicalStageInvocations=0;gradleInvocations=0;rootCreated=$false;aclChanged=$false;debugKeyCreated=$false;SIGNED_PLAY_AAB=$false;PLAY_UPLOAD=$false;PRODUCTION_GO=$false}
$outcome.diagnosticAttempt=$attempt
$fence=$null
$qualificationFile=Join-Path $repo 'artifacts/task-026-executor-native-qualification.json'
function Code-Fingerprints {
    $result=@{}
    foreach($name in @('task026Run.ps1','task026RestrictedProcess.cs','task026Executor.cjs')){$result[$name]=(Get-FileHash -LiteralPath (Join-Path $PSScriptRoot $name) -Algorithm SHA256).Hash}
    return $result
}
function Save-NewJson($file,$value) {
    $stream=[IO.File]::Open($file,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::Read)
    try { $bytes=[Text.Encoding]::UTF8.GetBytes(($value | ConvertTo-Json -Depth 30)); $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
}
function Assert-Chain($file) {
    $cursor=Get-Item -LiteralPath $file -Force
    while($null -ne $cursor) {
        if(($cursor.Attributes -band [IO.FileAttributes]::ReparsePoint)-ne 0){throw 'REPARSE_BOUNDARY'}
        $cursor=if($cursor -is [IO.FileInfo]){$cursor.Directory}else{$cursor.Parent}
    }
}
function Grant-NewCandidate($folder,$sid) {
    $acl=Get-Acl -LiteralPath $folder
    $rule=[Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($sid),[Security.AccessControl.FileSystemRights]::Modify,([Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [Security.AccessControl.InheritanceFlags]::ObjectInherit),[Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow)
    $acl.AddAccessRule($rule)
    Set-Acl -LiteralPath $folder -AclObject $acl # only the new owned candidate, never source/tool/profile ACLs
}
try {
    if($Mode -eq 'Run') {
        if(-not (Test-Path -LiteralPath $qualificationFile)){throw 'NATIVE_EXECUTOR_NOT_QUALIFIED'}
        $qualification=Get-Content -LiteralPath $qualificationFile -Raw | ConvertFrom-Json
        if($qualification.status -ne 'FIXTURE_NATIVE_FENCE_AND_LAUNCH_PASS'){throw 'NATIVE_EXECUTOR_NOT_QUALIFIED'}
        $fingerprints=Code-Fingerprints
        foreach($name in $fingerprints.Keys){if($qualification.code.$name -cne $fingerprints[$name]){throw 'NATIVE_QUALIFICATION_CODE_DRIFT'}}
    }
    # Compilation writes only into this fresh ignored evidence directory.
    $env:TEMP=$evidencePath; $env:TMP=$evidencePath
    Add-Type -Path (Join-Path $PSScriptRoot 'task026RestrictedProcess.cs')
    $outcome.creationFlags=('0x{0:X8}' -f [Task026RestrictedProcess]::CreationFlags)
    $random=[guid]::NewGuid().ToByteArray()
    $restrictedSid='S-1-5-21-' + [BitConverter]::ToUInt32($random,0) + '-' + [BitConverter]::ToUInt32($random,4) + '-' + [BitConverter]::ToUInt32($random,8) + '-1026'
    $fence=[Task026RestrictedProcess]::new($restrictedSid)
    $sourceProbe=Join-Path $repo 'App.tsx'
    foreach($folder in @($repo,(Join-Path $repo 'node_modules'),(Join-Path $repo '.git'))){
        Assert-Chain $folder
        if(-not $fence.DeniesWrite($folder,$true)){throw 'NATIVE_SOURCE_DIRECTORY_WRITE_FENCE_FAILED'}
    }
    if(-not $fence.DeniesWrite($sourceProbe,$false)){throw 'NATIVE_SOURCE_FILE_WRITE_FENCE_FAILED'}
    $outcome.sourceWriteFence='WRITE_RESTRICTED_TOKEN_NATIVE_ACCESS_DENIED'
    # Get-Command can return several installed Applications; never stringify an array into an executable path.
    $node=(Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $gitExecutable=(Get-Command git.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
    $childEnvironment=@(
        ('SystemRoot='+$env:SystemRoot)
        ('windir='+$env:SystemRoot)
        ('PATH='+(Split-Path $node)+';'+(Split-Path $gitExecutable)+';'+(Join-Path $env:SystemRoot 'System32'))
        'GIT_OPTIONAL_LOCKS=0'
    )
    if($Mode -eq 'FixtureCheck') {
        $candidate=Join-Path $evidencePath 'synthetic-child'
        [Task026RestrictedProcess]::ClaimDirectory($candidate)
        Grant-NewCandidate $candidate $restrictedSid
        $outcome.environmentEntryCount=$childEnvironment.Count
        $outcome.environmentNames=@($childEnvironment | ForEach-Object {($_ -split '=',2)[0]})
        $probeCode="console.log('TASK026_PROBE_STARTED');try{require('fs').writeFileSync('native-child.txt','synthetic',{flag:'wx'});const c=require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});c.on('error',()=>{console.error('DESCENDANT_START_FAILED');process.exit(24)});setTimeout(()=>{console.log('TASK026_PROBE_WRITTEN');process.exit(0)},300)}catch(e){console.error('TASK026_PROBE_ERROR='+e.code);process.exit(23)}"
        $exit=$fence.Run($node,('-e "'+$probeCode+'"'),$candidate,$childEnvironment,30000)
        $outcome.fixtureChildExit=$exit
        if($exit -ne 0 -or -not (Test-Path -LiteralPath (Join-Path $candidate 'native-child.txt'))){throw 'RESTRICTED_PROCESS_FIXTURE_FAILED'}
        $outputFile=Join-Path $candidate 'native-child.txt'
        $outputBytes=[IO.File]::ReadAllBytes($outputFile)
        $outcome.syntheticOutputBytes=$outputBytes.Length
        $outcome.syntheticOutputSha256=(Get-FileHash -LiteralPath $outputFile -Algorithm SHA256).Hash.ToLowerInvariant()
        $expected=[Text.Encoding]::UTF8.GetBytes('synthetic')
        $byteExact=$outputBytes.Length -eq $expected.Length
        if($byteExact){for($i=0;$i -lt $expected.Length;$i++){if($outputBytes[$i] -ne $expected[$i]){$byteExact=$false}}}
        $outcome.syntheticOutputByteExact=$byteExact
        if(-not $fence.CaptureComplete -or -not $fence.JobAssigned -or -not $fence.JobClosed -or -not $fence.DescendantsTerminated -or -not $byteExact){throw 'NATIVE_TELEMETRY_OR_JOB_CHECK_FAILED'}
        $outcome.status='FIXTURE_NATIVE_FENCE_AND_LAUNCH_PASS';$outcome.reason='SYNTHETIC_ONLY'
        Save-NewJson $qualificationFile @{status=$outcome.status;code=(Code-Fingerprints)}
    } else {
        $env:GIT_OPTIONAL_LOCKS='0'
        if((git -C $repo status --porcelain=v1 -uall)){throw 'SOURCE_DIRTY'}
        $head=git -C $repo rev-parse HEAD
        $outcome.implementationHead=$head
        Assert-Chain $parentPath
        $parent=Get-Item -LiteralPath $parentPath -Force
        if($parent.FullName -cne $parentPath -or -not ($parent -is [IO.DirectoryInfo])){throw 'PARENT_ALIAS_OR_TYPE'}
        if(@(Get-ChildItem -LiteralPath $parentPath -Force).Count -ne 0){throw 'UNEXPECTED_PARENT_CONTENT'}
        $fence.HoldDirectory($parentPath)
        $before=Get-Acl -LiteralPath $parentPath
        $currentSid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
        if($before.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $currentSid){throw 'PARENT_OWNER_CHANGED'}
        if(@($before.Access | Where-Object {$_.AccessControlType -eq 'Deny'}).Count -ne 0){throw 'COMPLEX_DENY_ACL'}
        $trusted=@($currentSid,'S-1-5-18','S-1-5-32-544')
        $outcome.aclBackupDirectory='LOCAL_IGNORED_ONLY'
        Save-NewJson (Join-Path $evidencePath 'parent-acl-before.json') @{owner=$currentSid;sddl=$before.Sddl;head=$head;children=@()}
        $adjusted=Get-Acl -LiteralPath $parentPath
        $adjusted.SetAccessRuleProtection($true,$true)
        $writeMask=[int64]0x500D0156
        foreach($ace in @($adjusted.Access)) {
            $sid=$ace.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value
            if($sid -notin $trusted -and (([int64]$ace.FileSystemRights -band $writeMask)-ne 0)){
                $adjusted.RemoveAccessRuleSpecific($ace)
                $bits=[BitConverter]::ToUInt32([BitConverter]::GetBytes([int]$ace.FileSystemRights),0)
                # Map generic rights to file rights before removing write. Preserve read/execute.
                $mapped=[int64]$bits -band 0x0fffffff
                if(($bits -band 0x80000000L)-ne 0){$mapped=$mapped -bor 0x120089}
                if(($bits -band 0x20000000L)-ne 0){$mapped=$mapped -bor 0x1200a0}
                if(($bits -band 0x40000000L)-ne 0){$mapped=$mapped -bor 0x120116}
                if(($bits -band 0x10000000L)-ne 0){$mapped=$mapped -bor 0x1f01ff}
                $remaining=$mapped -band (-bnot $writeMask)
                if($remaining -ne 0){$adjusted.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($sid),[Security.AccessControl.FileSystemRights]$remaining,$ace.InheritanceFlags,$ace.PropagationFlags,$ace.AccessControlType))}
            }
        }
        # The owner's previously effective access through Authenticated Users must survive removal.
        $adjusted.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.SecurityIdentifier]::new($currentSid),[Security.AccessControl.FileSystemRights]::Modify,([Security.AccessControl.InheritanceFlags]::ContainerInherit -bor [Security.AccessControl.InheritanceFlags]::ObjectInherit),[Security.AccessControl.PropagationFlags]::None,[Security.AccessControl.AccessControlType]::Allow))
        if((Get-Acl -LiteralPath $parentPath).Sddl -cne $before.Sddl -or @(Get-ChildItem -LiteralPath $parentPath -Force).Count -ne 0){throw 'ACL_OR_CHILD_DRIFT_BEFORE_CHANGE'}
        Set-Acl -LiteralPath $parentPath -AclObject $adjusted # exactly once; no recursive apply or rollback
        $outcome.aclChanged=$true
        $after=Get-Acl -LiteralPath $parentPath
        Save-NewJson (Join-Path $evidencePath 'parent-acl-after.json') @{sddl=$after.Sddl;owner=$after.GetOwner([Security.Principal.SecurityIdentifier]).Value}
        if($after.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $currentSid){throw 'OWNER_POSTCHECK'}
        foreach($sid in @('S-1-5-18','S-1-5-32-544')){
            $old=@($before.Access | Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -eq $sid})
            foreach($ace in $old){if(-not @($after.Access | Where-Object {$_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -eq $sid -and $_.FileSystemRights -eq $ace.FileSystemRights -and $_.InheritanceFlags -eq $ace.InheritanceFlags -and $_.PropagationFlags -eq $ace.PropagationFlags}).Count){throw 'TRUSTED_ACE_NOT_PRESERVED'}}
        }
        $native = & (Join-Path $PSScriptRoot 'task026NativeRootGate.ps1') | ConvertFrom-Json
        if(-not $native.measured -or $native.unsafeWrite -or -not $native.ownerMatches -or $native.reparse -or $native.leafPresent){throw 'ACL_NATIVE_POSTCHECK'}
        $outcome.parentGate='PASS'
        $manifestFile=Join-Path $repo 'artifacts/task-025-rn-01/actual/public-manifest.json'
        if((Get-FileHash -LiteralPath $manifestFile -Algorithm SHA256).Hash.ToLowerInvariant() -ne 'f240a08dd9507729c3c1196ba9f0f8e3335866ee1f5b4022da2b8e970d191910'){throw 'MANIFEST_DRIFT'}
        $manifest=Get-Content -LiteralPath $manifestFile -Raw | ConvertFrom-Json
        if($manifest.files.Count -ne 14918 -or ($manifest.files | Measure-Object bytes -Sum).Sum -ne 157969783){throw 'APPROVAL_DRIFT'}
        if((Get-FileHash -LiteralPath (Join-Path $repo 'package-lock.json') -Algorithm SHA256).Hash.ToLowerInvariant() -ne '5a35c379ac68c71e812ce387c9d29578804efb5841aa119f560505234b2f0997'){throw 'LOCK_DRIFT'}
        if((Get-FileHash -LiteralPath (Join-Path $PSScriptRoot 'androidRnPublicFiles.json') -Algorithm SHA256).Hash.ToLowerInvariant() -ne '13497bd2f90cca89ff5d16d9de927ccec3efe70b4529daf9cc600a465559f0b1'){throw 'RN_POLICY_DRIFT'}
        $changed=@(git -C $repo diff --name-only 'a217d7fab1a7ee3c63e6be0ce37d87fb1348a513' HEAD)
        if($LASTEXITCODE -ne 0){throw 'SOURCE_GIT_COMPARE_FAILED'}
        if(@($manifest.files | Where-Object {$_.kind -eq 'source' -and $_.path -cin $changed}).Count){throw 'SOURCE_BLOB_DRIFT'}
        $guarded=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
        foreach($entry in $manifest.files){
            if($entry.path -match '(^/|\\|\.\.|:)' -or $entry.path -notmatch '^[A-Za-z0-9_@.\-/]+$'){throw 'MANIFEST_PATH'}
            $file=Join-Path $repo $entry.path
            Assert-Chain $file
            $cursor=(Get-Item -LiteralPath $file).Directory
            while($cursor -and $cursor.FullName.StartsWith($repo,[StringComparison]::OrdinalIgnoreCase)){if($guarded.Add($cursor.FullName)){$fence.HoldDirectory($cursor.FullName)};$cursor=$cursor.Parent}
            $fence.HoldSource($file)
            if((Get-Item -LiteralPath $file).Length -ne $entry.bytes -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.sha256){throw 'SOURCE_BYTES_DRIFT'}
            if((Join-Path $leafPath $entry.path).Length -gt 240){throw 'DESTINATION_PATH_LIMIT'}
        }
        if((Get-PSDrive C).Free -lt 18GB){throw 'DISK_HEADROOM'}
        if(Test-Path -LiteralPath $leafPath){throw 'LEAF_EXISTS'}
        [Task026RestrictedProcess]::ClaimDirectory($leafPath)
        $outcome.rootCreated=$true
        Grant-NewCandidate $leafPath $restrictedSid
        $fence.HoldDirectory($leafPath)
        [IO.Directory]::CreateDirectory((Join-Path $leafPath 'evidence')) | Out-Null
        foreach($folder in @('temp','home')){[IO.Directory]::CreateDirectory((Join-Path $leafPath $folder)) | Out-Null}
        $childEnvironment+=@(
            ('TEMP='+(Join-Path $leafPath 'temp'))
            ('TMP='+(Join-Path $leafPath 'temp'))
            ('HOME='+(Join-Path $leafPath 'home'))
            ('USERPROFILE='+(Join-Path $leafPath 'home'))
        )
        $outcome.physicalStageInvocations=1
        $exit=$fence.Run($node,('"'+(Join-Path $PSScriptRoot 'task026Executor.cjs')+'" --copy-child'),$leafPath,$childEnvironment,600000)
        if($exit -ne 0){$outcome.status='PUBLIC_STAGE_FAILED';throw 'COPY_CHILD_FAILED'}
        $copy=Get-Content -LiteralPath (Join-Path $leafPath 'evidence/copy.json') -Raw | ConvertFrom-Json
        if($copy.status -ne 'PUBLIC_STAGE_PASS' -or $copy.copiedFiles -ne 14918 -or $copy.copiedBytes -ne 157969783){throw 'COPY_RESULT_FAILED'}
        $outcome.status='PUBLIC_STAGE_PASS_DEBUG_BLOCKED';$outcome.copiedFiles=$copy.copiedFiles;$outcome.copiedBytes=$copy.copiedBytes
        # Explicit installed JDKs and the independently staged distribution, never the owner's wrapper cache.
        $jdk17=Join-Path $env:ProgramFiles 'Eclipse Adoptium/jdk-17.0.19.10-hotspot'
        $jdk21=Join-Path $env:ProgramFiles 'Eclipse Adoptium/jdk-21.0.11.10-hotspot'
        $java=Join-Path $jdk21 'bin/java.exe'
        $sdk=if($env:ANDROID_HOME){$env:ANDROID_HOME}else{Join-Path $env:LOCALAPPDATA 'Android/Sdk'}
        $gradleCli=Join-Path $leafPath 'tools/gradle-9.3.1/lib/gradle-gradle-cli-main-9.3.1.jar'
        foreach($required in @($java,(Join-Path $jdk17 'bin/java.exe'),$gradleCli,(Join-Path $leafPath 'gradle-home/caches/modules-2/files-2.1'),(Join-Path $leafPath 'gradle-home/caches/modules-2/metadata-2.107'))){if(-not (Test-Path -LiteralPath $required)){throw 'DEBUG_BLOCKED_MISSING_OFFLINE_TOOL_DEPS'}}
        # Only an independently validated manifest and copy receipt can admit Debug.
        # Run stays blocked above until that staging/preflight integration is verified.
        $cacheManifestFile=Join-Path $leafPath 'evidence/cache-manifest.json'
        $cacheReceiptFile=Join-Path $leafPath 'evidence/cache-copy.json'
        if(-not (Test-Path -LiteralPath $cacheManifestFile) -or -not (Test-Path -LiteralPath $cacheReceiptFile)){throw 'CACHE_STAGE_REQUIRED'}
        $cacheManifestSha256=(Get-FileHash -LiteralPath $cacheManifestFile -Algorithm SHA256).Hash.ToLowerInvariant()
        $cacheReceipt=Get-Content -LiteralPath $cacheReceiptFile -Raw | ConvertFrom-Json
        if($cacheReceipt.status -ne 'PUBLIC_CACHE_STAGE_PASS' -or $cacheReceipt.manifestSha256 -cne $cacheManifestSha256){throw 'CACHE_STAGE_REQUIRED'}
        Save-NewJson (Join-Path $leafPath 'evidence/offline-tools.json') @{java=$java;jdk17=$jdk17;jdk21=$jdk21;gradle=$gradleCli;sdk=$sdk;node=$node;cacheManifestSha256=$cacheManifestSha256}
        $exit=$fence.Run($node,('"'+(Join-Path $PSScriptRoot 'task026Executor.cjs')+'" --debug-child'),$leafPath,$childEnvironment,1900000)
        if(Test-Path -LiteralPath (Join-Path $leafPath 'evidence/gradle-started.json')){$outcome.gradleInvocations=1}
        if(Test-Path -LiteralPath (Join-Path $leafPath 'evidence/debug-key-created.json')){$outcome.debugKeyCreated=$true}
        if($exit -ne 0){throw 'DEBUG_CHILD_FAILED'}
        $outcome.status='DEBUG_AAB_NOT_YET_VERIFIED';$outcome.reason='VERIFY_AAB_REQUIRED'
    }
} catch {
    if($null -ne $fence){$outcome.nativePhase=$fence.Phase;$outcome.fixtureChildExit=$fence.LastExitCode}
    $errorObject=$_.Exception
    while($errorObject.InnerException){$errorObject=$errorObject.InnerException}
    if($errorObject -is [ComponentModel.Win32Exception]){$outcome.reason='NATIVE_WIN32_'+$errorObject.NativeErrorCode}
    elseif($errorObject.Message -match '^[A-Z_]+$'){$outcome.reason=$errorObject.Message}
    else{$outcome.reason='NATIVE_OR_IO_FAILURE'}
} finally {
    if($null -ne $fence){
        $outcome.nativePhase=$fence.Phase;$outcome.fixtureChildExit=$fence.LastExitCode;$outcome.childExitHex=$fence.LastExitHex
        $outcome.waitResult=$fence.WaitResult;$outcome.win32Error=$fence.LastWin32Error
        $outcome.jobAssigned=$fence.JobAssigned;$outcome.jobClosed=$fence.JobClosed
        $outcome.observedDescendants=$fence.ObservedDescendants;$outcome.descendantsTerminated=$fence.DescendantsTerminated
        $outcome.captureComplete=$fence.CaptureComplete;$outcome.stdoutBytes=$fence.StdoutBytes;$outcome.stderrBytes=$fence.StderrBytes
        $outcome.stdoutTruncated=$fence.StdoutBytes -gt 16384;$outcome.stderrTruncated=$fence.StderrBytes -gt 16384
        Save-NewJson (Join-Path $evidencePath 'child-output.json') @{stdout=$fence.Stdout;stderr=$fence.Stderr}
        $fence.Dispose()
    }
    if($Mode -eq 'FixtureCheck'){$outcome.outputFilePresent=Test-Path -LiteralPath (Join-Path $evidencePath 'synthetic-child/native-child.txt')}
    $outcome.evidenceId=Split-Path -Leaf $evidencePath
    Save-NewJson (Join-Path $evidencePath 'outcome.json') $outcome
}
$outcome | ConvertTo-Json -Compress
if($outcome.status -ne 'FIXTURE_NATIVE_FENCE_AND_LAUNCH_PASS'){exit 1}
