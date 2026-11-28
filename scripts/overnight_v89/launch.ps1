param(
    [Parameter(Mandatory=$true)][string]$ContractSha256,
    [Parameter(Mandatory=$true)][string]$AuthorizationSha256,
    [Parameter(Mandatory=$true)][string]$PrivateBindingPath,
    [Parameter(Mandatory=$true)][string]$Java21Home,
    [Parameter(Mandatory=$true)][string]$Java17Home,
    [Parameter(Mandatory=$true)][string]$NodeExecutable,
    [Parameter(Mandatory=$true)][string]$PowerShellExecutable,
    [Parameter(Mandatory=$true)][string]$AndroidSdk,
    [switch]$FunctionsOnly
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
# Do not inherit a user's module search path (or PS7 paths in a PS5 process).
$env:PSModulePath=Join-Path $PSHOME 'Modules'
# Import only the immutable reviewed helper functions. Neither old main runs.
$ownFunctionsOnly=$FunctionsOnly
$isV89R2=(Split-Path -Leaf $PSScriptRoot) -ceq 'v89-r2'
$helperControl=if($isV89R2){Split-Path -Parent $PSScriptRoot}else{$PSScriptRoot}
$shared=Join-Path $helperControl 'helpers\run_local87_continuation.ps1'
if((Get-FileHash -LiteralPath $shared -Algorithm SHA256).Hash.ToLowerInvariant() -cne '3cadeded92cb3629cbf197f34e4525a272a9ea4e1232099c58d08fe1a709fa1b'){throw 'V89_SHARED_HELPER_HASH'}
. $shared -Java21Home $Java21Home -Java17Home $Java17Home -NodeExecutable $NodeExecutable -PowerShellExecutable $PowerShellExecutable -AndroidSdk $AndroidSdk -PrechargedReceiveBytes 0 -AttemptId 'local87-r9' -FunctionsOnly

function Assert-V89Authorization($Auth) {
    Assert-Lr03 ($Auth.schemaVersion -eq 1 -and $Auth.task -ceq 'RELEASE-004-OVERNIGHT-20261116-V89' -and
        $Auth.status -ceq 'OWNER_APPROVED' -and $Auth.sourceSha -ceq '0981bf78fd55dea8c6f3a46e98c14842216666aa' -and
        $Auth.candidateRoot -ceq 'C:\b\v89-0981bf78' -and $Auth.versionCode -eq 89 -and $Auth.versionName -ceq '1.1.10') 'V89_AUTHORIZATION_IDENTITY'
    Assert-Lr03 ($Auth.startedUtc -ceq '2026-11-15T21:42:53Z' -and $Auth.deadlineUtc -ceq '2026-11-16T03:43:00Z' -and
        [DateTimeOffset]$Auth.startedUtc -le [DateTimeOffset]::UtcNow -and [DateTimeOffset]::UtcNow -lt [DateTimeOffset]$Auth.deadlineUtc) 'V89_AUTHORIZATION_TIME'
    Assert-Lr03 ($Auth.attemptPolicy -ceq 'SEQUENTIAL_UNTIL_VERIFIED_AAB' -and $null -eq $Auth.maximumAttempts -and
        $null -eq $Auth.maximumReceivedBytes -and $Auth.stopOnSuccess -eq $true -and $Auth.maximumAttemptSeconds -eq 1200 -and
        $Auth.maximumRootBytes -eq 10GB -and $Auth.minimumFreeBytes -eq (8GB+128MB) -and $Auth.maximumOutputBytes -eq 4MB -and
        $Auth.downloadDuringPreparation -eq $false -and $Auth.playUpload -eq $false -and $Auth.deviceInstall -eq $false -and
        $Auth.productionChange -eq $false -and $Auth.existingEvidencePreserved -eq $true -and
        $Auth.privateInputs -ceq 'EXISTING_APPROVED_PATHS_READ_ONLY_AT_BUILD' -and
        ($Auth.approvalEvidence -join ',') -ceq 'CURRENT_USER_SIX_HOUR_INTERNAL_TEST_PREPARATION,EXISTING_USER_UNLIMITED_BUILD_ATTEMPTS,EXISTING_USER_UNLIMITED_RECEIVE') 'V89_AUTHORIZATION_BOUNDARY'
}
function Assert-V89Relative([string]$Relative) {
    Assert-Lr03 ($Relative -cmatch '^(?:source/|home/\.gradle/|control/)[A-Za-z0-9_@. /+(),$=~\[\]-]+$' -and
        $Relative -notmatch '(?:^|/)\.{1,2}(?:/|$)|//|[\\:\x00\r\n]' -and !$Relative.EndsWith('/')) 'V89_INPUT_PATH'
}
function Assert-V89InputSet([string]$Root,$Rows,[string]$ManifestHash,[string]$MetadataPrefix='control') {
    Assert-Lr03 ($MetadataPrefix -cin @('control','control/v89-r2')) 'V89_METADATA_PREFIX'
    $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($row in $Rows){
        $relative=[string]$row.relativePath;Assert-V89Relative $relative
        Assert-Lr03 ($seen.Add($relative) -and $row.sha256 -cmatch '^[a-f0-9]{64}$' -and $row.bytes -ge 0 -and $row.bytes -le 512MB) 'V89_INPUT_RECORD'
        $stream=Open-Lr03ReadLock (Join-Path $Root $relative)
        try {Assert-Lr03 ($stream.Length -eq $row.bytes -and (Get-Lr03Hash $stream) -ceq $row.sha256) 'V89_INPUT_CHANGED'} finally {$stream.Dispose()}
    }
    foreach($name in @('input-manifest.json','launch-contract.json','preparation.json')){[void]$seen.Add($MetadataPrefix+'/'+$name)}
    $pending=[Collections.Generic.Stack[string]]::new();$pending.Push($Root);$count=0
    while($pending.Count -gt 0){
        foreach($p in [IO.Directory]::EnumerateFileSystemEntries($pending.Pop())){
            $attributes=[IO.File]::GetAttributes($p)
            Assert-Lr03 (!($attributes -band [IO.FileAttributes]::ReparsePoint)) 'V89_INPUT_LINK'
            if($attributes -band [IO.FileAttributes]::Directory){$pending.Push($p)}else{
                $count++;Assert-Lr03 ($count -le 50000 -and $seen.Contains($p.Substring($Root.Length+1).Replace('\','/'))) 'V89_UNDECLARED_FILE'
            }
        }
    }
    Assert-Lr03 ($count -eq $seen.Count) 'V89_INPUT_SET'
}
function New-V89ChildEnvironment([string]$Root,[string]$Java21,[string]$Node,[string]$Sdk) {
    $candidateHome=Join-Path $Root 'home';$temp=Join-Path $Root 'temp'
    $child=[Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach($key in @('SystemRoot','WINDIR','ComSpec','PATHEXT')){$child[$key]=[Environment]::GetEnvironmentVariable($key,'Process')}
    $child['PATH']=(Join-Path $Java21 'bin')+';'+(Split-Path -Parent $Node)+';'+(Join-Path $env:SystemRoot 'System32')+';'+$env:SystemRoot
    $child['USERPROFILE']=$candidateHome;$child['HOME']=$candidateHome;$child['GRADLE_USER_HOME']=Join-Path $candidateHome '.gradle'
    $child['TEMP']=$temp;$child['TMP']=$temp;$child['JAVA_HOME']=$Java21;$child['JAVA_TOOL_OPTIONS']='-Duser.home='+$candidateHome+' -Djava.io.tmpdir='+$temp
    $child['ANDROID_HOME']=$Sdk;$child['ANDROID_SDK_ROOT']=$Sdk;$child['ANDROID_USER_HOME']=Join-Path $Root 'android-user-home'
    $child['APPDATA']=Join-Path $candidateHome 'AppData\Roaming';$child['LOCALAPPDATA']=Join-Path $candidateHome 'AppData\Local'
    $child['NPM_CONFIG_CACHE']=Join-Path $Root 'npm-cache';$child['METRO_CACHE_ROOT']=Join-Path $Root 'metro-cache'
    $child['CI']='true';$child['EXPO_NO_DOTENV']='1';$child['EXPO_NO_TELEMETRY']='1';$child['EXPO_OFFLINE']='1';$child['CMAKE_BUILD_PARALLEL_LEVEL']='2'
    return $child
}
if($ownFunctionsOnly){return}
$root='C:\b\v89-0981bf78';$appSha='0981bf78fd55dea8c6f3a46e98c14842216666aa';$AttemptId=if($isV89R2){'v89-r2'}else{'v89-r1'}
$control=Join-Path $root 'control';$attemptControl=Join-Path $control $AttemptId
$contractControl=if($isV89R2){$attemptControl}else{$control};$metadataPrefix=if($isV89R2){'control/v89-r2'}else{'control'}
$source=Join-Path $root 'source';$candidateHome=Join-Path $root 'home';$temp=Join-Path $root 'temp';$native=Join-Path $root 'native'
$wrapper=Join-Path $source 'scripts\buildAndroidPlayBundle-v89-r1.ps1';$helper=Join-Path $control 'playWindowsJob.cs'
$jobSha='62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
$utf8=[Text.UTF8Encoding]::new($false);$locks=@{};$before=@{};$cts=$null;$task=$null;$drive=$null;$failureCode=$null;$canWriteReceipt=$false
$receipt=[ordered]@{schemaVersion=1;task='RELEASE-004-OVERNIGHT-20261116-V89';sourceSha=$appSha;versionCode=89;versionName='1.1.10';attemptId=$AttemptId;
    status='BLOCKED';wrapperAttempts=0;gradleInvocationCount=$null;signedAabApprovalConsumed=$false;exitCode=$null;activeProcessesAfterStop=$null;
    privateInputsUnchanged=$null;stdoutPublished=$false;stderrPublished=$false;startedUtc=[DateTime]::UtcNow.ToString('o');
    limits=@{seconds=1200;rootBytes=10GB;receivedBytes=$null;minimumFreeBytes=(8GB+128MB);outputBytes=4MB};
    sampledStoragePeakBytes=0L;receivedBytesSinceLauncherStart=0L;totalReceivedChargeBytes=0L;receivePolicy='UNLIMITED_OWNER_APPROVED';
    boundary='Normal Windows Job, not an OS security sandbox. Offline Gradle does not prove OS-wide network blocking.';
    counterScope='Observed host adapter lower bound; may include unrelated traffic. Existing owner receive cap removal retained.'}
$clock=[Diagnostics.Stopwatch]::StartNew();$networkState=@{}
try {
    Assert-Lr03 ($env:OS -eq 'Windows_NT') 'WINDOWS_REQUIRED'
    Assert-Lr03 ($ContractSha256 -cmatch '^[a-f0-9]{64}$' -and $AuthorizationSha256 -cmatch '^[a-f0-9]{64}$') 'V89_EXPECTED_DIGESTS'
    Assert-Lr03 ([IO.Path]::GetFullPath($PSScriptRoot) -ceq $contractControl) 'V89_STAGED_LAUNCHER_REQUIRED'
    foreach($p in @($root,$control,$attemptControl,$source,$candidateHome,$temp,$native)){
        $item=Get-Item -LiteralPath $p -Force;Assert-Lr03 ($item.PSIsContainer -and !($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'PREPARED_DIRECTORY_REQUIRED'
    }
    foreach($name in @('signed-build-attempt.json','v89-launch-receipt.json','wrapper.stdout.local.log','wrapper.stderr.local.log')){
        Assert-Lr03 (!(Test-Path -LiteralPath (Join-Path $attemptControl $name))) 'ATTEMPT_ALREADY_CONSUMED'
    }
    Assert-Lr03 (@(Get-ChildItem -Path (Join-Path $source 'android\app\build\outputs\bundle\*\*.aab') -File -ErrorAction SilentlyContinue).Count -eq 0) 'SUCCESS_ARTIFACT_REVIEW_REQUIRED'
    $contractPath=Join-Path $contractControl 'launch-contract.json';$locks['contract']=Open-Lr03ReadLock $contractPath
    Assert-Lr03 ((Get-Lr03Hash $locks['contract']) -ceq $ContractSha256) 'V89_CONTRACT_HASH'
    $contract=Read-Lr03Json $contractPath
    Assert-Lr03 ($contract.task -ceq $receipt.task -and $contract.appSha -ceq $appSha -and $contract.versionCode -eq 89 -and
        $contract.versionName -ceq '1.1.10' -and $contract.candidateRoot -ceq $root -and $contract.attemptId -ceq $AttemptId -and
        $contract.jobSha256 -ceq $jobSha -and $contract.strictPolicySha256 -ceq 'f1567ebd19c06a5bbe13ff065b5e24ef00460aef7343a0cdf5ee89f4c2cc22c3' -and
        $contract.publicOnly -eq $true -and $contract.protectedInputsTransferred -eq 0 -and $contract.downloadCalls -eq 0 -and $contract.gradleCalls -eq 0) 'V89_CONTRACT_IDENTITY'
    if($isV89R2){
        Assert-Lr03 ($contract.continuationReason -ceq 'PS5_JSON_ARRAY_ENUMERATION' -and $contract.wrapperAttemptNamespace -ceq 'v89-r1' -and
            $contract.previousContractSha256 -cmatch '^[a-f0-9]{64}$' -and $contract.previousReceiptSha256 -cmatch '^[a-f0-9]{64}$') 'V89_CONTINUATION_IDENTITY'
        $locks['previousContract']=Open-Lr03ReadLock (Join-Path $control 'launch-contract.json')
        $priorReceiptPath=Join-Path $control 'v89-r1\v89-launch-receipt.json';$locks['previousReceipt']=Open-Lr03ReadLock $priorReceiptPath
        Assert-Lr03 ((Get-Lr03Hash $locks['previousContract']) -ceq $contract.previousContractSha256 -and
            (Get-Lr03Hash $locks['previousReceipt']) -ceq $contract.previousReceiptSha256) 'V89_PREVIOUS_EVIDENCE_HASH'
        $prior=Read-Lr03Json $priorReceiptPath
        Assert-Lr03 ($prior.task -ceq $receipt.task -and $prior.sourceSha -ceq $appSha -and $prior.attemptId -ceq 'v89-r1' -and
            $prior.contractSha256 -ceq $contract.previousContractSha256 -and $prior.authorizationSha256 -ceq $AuthorizationSha256 -and
            $prior.status -ceq 'BLOCKED' -and $prior.failureCode -ceq 'V89_INPUT_COUNT' -and $prior.wrapperAttempts -eq 0 -and
            $null -eq $prior.privateInputsUnchanged -and $prior.signedAabApprovalConsumed -eq $false -and $null -eq $prior.gradleInvocationCount) 'V89_PREVIOUS_WRAPPER_NOT_UNUSED'
        $receipt.previousReceiptSha256=$contract.previousReceiptSha256;$receipt.wrapperAttemptNamespace='v89-r1'
    }
    $authPath=Join-Path $control 'authorization.json';$locks['authorization']=Open-Lr03ReadLock $authPath
    Assert-Lr03 ((Get-Lr03Hash $locks['authorization']) -ceq $AuthorizationSha256 -and $contract.authorizationSha256 -ceq $AuthorizationSha256) 'V89_AUTHORIZATION_HASH'
    $authorization=Read-Lr03Json $authPath;Assert-V89Authorization $authorization
    $receipt.authorizationSha256=$AuthorizationSha256;$receipt.contractSha256=$ContractSha256;$canWriteReceipt=$true
    $locks['launcher']=Open-Lr03ReadLock $PSCommandPath;Assert-Lr03 ((Get-Lr03Hash $locks['launcher']) -ceq $contract.launcherSha256) 'V89_LAUNCHER_HASH'
    $inventoryPath=Join-Path $contractControl 'input-manifest.json';$locks['inventory']=Open-Lr03ReadLock $inventoryPath
    Assert-Lr03 ($locks['inventory'].Length -le 32MB -and (Get-Lr03Hash $locks['inventory']) -ceq $contract.inputManifestSha256) 'V89_INVENTORY_HASH'
    # PS5 returns the JSON array as one pipeline object; PS7 enumerates it.
    # Direct assignment followed by array normalization works in both runtimes.
    $parsedRows=ConvertFrom-Json -InputObject ([IO.File]::ReadAllText($inventoryPath))
    $rows=@($parsedRows)
    Assert-Lr03 ($rows.Count -eq $contract.inputFiles -and $rows.Count -gt 29000 -and $rows.Count -lt 50000) 'V89_INPUT_COUNT'
    Assert-V89InputSet $root $rows $contract.inputManifestSha256 $metadataPrefix
    $locks['policy']=Open-Lr03ReadLock (Join-Path $source 'android\gradle\verification-metadata.xml')
    Assert-Lr03 ((Get-Lr03Hash $locks['policy']) -ceq $contract.strictPolicySha256) 'V89_POLICY_HASH'
    $locks['wrapper']=Open-Lr03ReadLock $wrapper;Assert-Lr03 ((Get-Lr03Hash $locks['wrapper']) -ceq $contract.wrapperSha256) 'WRAPPER_HASH'
    $locks['helper']=Open-Lr03ReadLock $helper;Assert-Lr03 ((Get-Lr03Hash $locks['helper']) -ceq $jobSha) 'JOB_HASH'
    $toolPins=@(@((Join-Path $Java21Home 'bin\java.exe'),'5e0fab9f07952ceb6e71eb9fd33e1ed69959904ca00cf70869b7baf516a98016'),
        @((Join-Path $Java17Home 'bin\java.exe'),'b3afe83e1ab067da4c56f1a7b2ba4c14ec832d694333f35b2b45178e9ac596ef'),
        @($NodeExecutable,'3331e1ffe19874215472217c5e94f5a0c6d8e18c4ac7111d3937aa0ad5e9b4a5'))
    foreach($pin in $toolPins){$s=Open-Lr03ReadLock $pin[0];try{Assert-Lr03 ((Get-Lr03Hash $s) -ceq $pin[1]) 'V89_EXISTING_TOOL_CHANGED'}finally{$s.Dispose()}}
    $s=Open-Lr03ReadLock $PowerShellExecutable;$s.Dispose()
    Assert-Lr03 ([IO.Path]::IsPathRooted($AndroidSdk)) 'SDK_ABSOLUTE_PATH';$sdk=[IO.Path]::GetFullPath($AndroidSdk)
    $item=Get-Item -LiteralPath $sdk -Force;Assert-Lr03 ($item.PSIsContainer -and !($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'SDK_DIRECTORY'
    $drive=[IO.DriveInfo]::new([IO.Path]::GetPathRoot($root));$initialBytes=Get-Lr03RootBytes $root
    Assert-Lr03 ($drive.AvailableFreeSpace -ge (8GB+128MB) -and $initialBytes -lt (10GB-640MB)) 'ENTRY_RESOURCE_LIMIT'
    $receipt.initialRootBytes=$initialBytes;$receipt.initialFreeBytes=$drive.AvailableFreeSpace
    Measure-Lr03ReceiveReceipt $receipt $networkState 0 $true
    $savedTemp=$env:TEMP;$savedTmp=$env:TMP
    try{$env:TEMP=$temp;$env:TMP=$temp;Add-Type -TypeDefinition ([IO.File]::ReadAllText($helper))}finally{$env:TEMP=$savedTemp;$env:TMP=$savedTmp}
    [PlayIsolated.JobProcessRunner]::CheckSupport()
    # Recheck approval immediately before the first protected-input metadata/read.
    Assert-V89Authorization $authorization
    $locks['binding']=Open-Lr03ReadLock $PrivateBindingPath;$binding=Read-Lr03Json $PrivateBindingPath
    $required=@('keystorePath','credentialPath','firebaseConfigFile')
    Assert-Lr03 ((@($binding.PSObject.Properties.Name|Sort-Object)-join ',') -ceq (($required|Sort-Object)-join ',')) 'PRIVATE_BINDING_SCHEMA'
    foreach($key in $required){
        $path=[string]$binding.$key;Assert-Lr03 (![IO.Path]::GetFullPath($path).StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)) 'PRIVATE_INPUT_OUTSIDE_CANDIDATE'
        $locks[$key]=Open-Lr03ReadLock $path;$before[$key]=Get-Lr03Hash $locks[$key]
    }
    $arguments=@('-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',(Quote-Lr03 $wrapper),
        '-Mode','Build','-InternalPlayCanary','-TransferWorkspace','-AccountVerificationClient','-AccountAiVerification','-AccountBilling',
        '-InternalVersionCode','89','-ReactNativeArchitectures','arm64-v8a','-NativeBuildStagingDirectory',(Quote-Lr03 $native),
        '-KeystorePath',(Quote-Lr03 ([string]$binding.keystorePath)),'-CredentialPath',(Quote-Lr03 ([string]$binding.credentialPath)),
        '-FirebaseConfigFile',(Quote-Lr03 ([string]$binding.firebaseConfigFile)))-join ' '
    $child=New-V89ChildEnvironment $root $Java21Home $NodeExecutable $sdk
    foreach($key in @('ANDROID_USER_HOME','APPDATA','LOCALAPPDATA','NPM_CONFIG_CACHE','METRO_CACHE_ROOT')){Assert-Lr03 ([IO.Directory]::Exists($child[$key])) 'PREPARED_CHILD_DIRECTORY_REQUIRED'}
    $remaining=[int][Math]::Floor(([DateTimeOffset]$authorization.deadlineUtc-[DateTimeOffset]::UtcNow).TotalSeconds)
    $launchSeconds=[Math]::Min($remaining,1200-[int][Math]::Ceiling($clock.Elapsed.TotalSeconds));Assert-Lr03 ($launchSeconds -gt 0) 'ACTIVITY_TIMEOUT'
    $receipt.limits.seconds=$launchSeconds
    $marker=@{sourceSha=$appSha;attemptId=$AttemptId;wrapperSha256=$contract.wrapperSha256;jobSha256=$jobSha;authorizationSha256=$AuthorizationSha256;
        contractSha256=$ContractSha256;startedUtc=[DateTime]::UtcNow.ToString('o');maximumAttemptsForThisMarker=1;ownerAttemptPolicy='UNLIMITED_SEQUENTIAL_STOP_ON_SUCCESS'}
    Write-Lr03New (Join-Path $attemptControl 'signed-build-attempt.json') ($utf8.GetBytes(($marker|ConvertTo-Json)))
    $receipt.wrapperAttempts=1;$receipt.signedAabApprovalConsumed=$true;$cts=[Threading.CancellationTokenSource]::new()
    $task=[PlayIsolated.JobProcessRunner]::Start($PowerShellExecutable,$arguments,$source,$child,($launchSeconds*1000),524288,$cts.Token)
    $receipt.status='RUNNING';$lastStorage=-10.0
    while(!$task.IsCompleted){
        Assert-Lr03 ($clock.Elapsed.TotalSeconds -lt 1200 -and [DateTimeOffset]::UtcNow -lt [DateTimeOffset]$authorization.deadlineUtc) 'ACTIVITY_TIMEOUT'
        Assert-Lr03 ($drive.AvailableFreeSpace -ge (8GB+128MB)) 'RUNTIME_FREE_SPACE'
        Measure-Lr03ReceiveReceipt $receipt $networkState 0 $true
        if($clock.Elapsed.TotalSeconds-$lastStorage -ge 5){$bytes=Get-Lr03RootBytes $root;$lastStorage=$clock.Elapsed.TotalSeconds;$receipt.sampledStoragePeakBytes=[Math]::Max([long]$receipt.sampledStoragePeakBytes,$bytes);Assert-Lr03 ($bytes -lt (10GB-640MB)) 'ROOT_STORAGE_LIMIT'}
        Start-Sleep -Milliseconds 500
    }
    $result=$task.GetAwaiter().GetResult();$receipt.exitCode=$result.ExitCode;$receipt.activeProcessesAfterStop=$result.ActiveProcessesAfterStop
    Assert-Lr03 ($result.ActiveProcessesAfterStop -eq 0) 'DESCENDANTS_REMAIN'
    $out=$utf8.GetBytes($result.Stdout);$err=$utf8.GetBytes($result.Stderr);Assert-Lr03 (($out.Length+$err.Length) -le 4MB) 'FINAL_OUTPUT_LIMIT'
    Write-Lr03New (Join-Path $attemptControl 'wrapper.stdout.local.log') $out;Write-Lr03New (Join-Path $attemptControl 'wrapper.stderr.local.log') $err
    $receipt.stdoutSha256=(Get-FileHash -LiteralPath (Join-Path $attemptControl 'wrapper.stdout.local.log')).Hash.ToLowerInvariant()
    $receipt.stderrSha256=(Get-FileHash -LiteralPath (Join-Path $attemptControl 'wrapper.stderr.local.log')).Hash.ToLowerInvariant()
    if($result.ExitCode -eq 0){$receipt.gradleInvocationCount=1;$receipt.status='WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED'}else{$receipt.status='WRAPPER_FAILED';$failureCode='WRAPPER_NONZERO'}
}catch{
    $code=[string]$_.Exception.Message;$failureCode=if($code -cmatch '^[A-Z][A-Z0-9_]{2,100}$'){$code}else{'LAUNCHER_FAILURE_DETAIL_NOT_PUBLISHED'};$receipt.status='BLOCKED'
}finally{
    if($null -ne $cts){$cts.Cancel()}
    if($null -ne $task){
        try{
            if(!$task.IsCompleted){[void]$task.Wait(15000)}
            if($task.IsCompleted){try{$final=$task.GetAwaiter().GetResult();$receipt.activeProcessesAfterStop=$final.ActiveProcessesAfterStop}catch{
                $exception=$_.Exception;while($null -ne $exception.InnerException){$exception=$exception.InnerException}
                if($exception -is [PlayIsolated.JobProcessException]){$receipt.jobFailureCode=$exception.Code;$receipt.activeProcessesAfterStop=$exception.ActiveProcessesAfterStop;$receipt.rootProcessExited=$exception.RootProcessExited}
            }}
        }catch{$receipt.stopEvidenceUnavailable=$true}
        if($receipt.activeProcessesAfterStop -ne 0){$receipt.status='BLOCKED';$failureCode='JOB_STOP_UNCONFIRMED'}
    }
    $unchanged=$true;foreach($key in $before.Keys){try{if((Get-Lr03Hash $locks[$key]) -cne $before[$key]){$unchanged=$false}}catch{$unchanged=$false}}
    if($before.Count -eq 3){$receipt.privateInputsUnchanged=$unchanged;if(!$unchanged){$receipt.status='BLOCKED';$failureCode='PRIVATE_INPUT_CHANGED'}}
    if($canWriteReceipt -and $null -ne $drive){try{
        $bytes=Get-Lr03RootBytes $root;$receipt.sampledStoragePeakBytes=[Math]::Max([long]$receipt.sampledStoragePeakBytes,$bytes);$receipt.finalFreeBytes=$drive.AvailableFreeSpace
        Measure-Lr03ReceiveReceipt $receipt $networkState 0 $true
        Assert-Lr03 ($bytes -lt (10GB-640MB) -and $drive.AvailableFreeSpace -ge (8GB+128MB)) 'FINAL_RESOURCE_LIMIT'
    }catch{$receipt.finalResourceCheck='FAILED_OR_UNAVAILABLE';if($receipt.wrapperAttempts -gt 0){$receipt.status='BLOCKED';$failureCode='FINAL_RESOURCE_CHECK'}}}
    elseif($canWriteReceipt){$receipt.finalResourceCheck='NOT_STARTED_BEFORE_PREFLIGHT_REJECTION'}
    foreach($stream in $locks.Values){$stream.Dispose()};if($null -ne $cts){$cts.Dispose()}
    $receipt.failureCode=$failureCode;$receipt.elapsedSeconds=[Math]::Round($clock.Elapsed.TotalSeconds,3);$receipt.completedUtc=[DateTime]::UtcNow.ToString('o');$receipt.absoluteStoragePeakProven=$false
    if($canWriteReceipt){try{Write-Lr03New (Join-Path $attemptControl 'v89-launch-receipt.json') ($utf8.GetBytes(($receipt|ConvertTo-Json -Depth 8)))}catch{Write-Output '{"status":"RECEIPT_WRITE_FAILED","rawOutputPublished":false}';exit 2}}
}
Write-Output ($receipt|ConvertTo-Json -Depth 8 -Compress)
if($receipt.status -ne 'WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED'){exit 2}
