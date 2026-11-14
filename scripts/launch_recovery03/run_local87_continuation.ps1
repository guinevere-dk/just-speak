param(
    [Parameter(Mandatory=$true)][string]$Java21Home,
    [Parameter(Mandatory=$true)][string]$Java17Home,
    [Parameter(Mandatory=$true)][string]$NodeExecutable,
    [Parameter(Mandatory=$true)][string]$PowerShellExecutable,
    [Parameter(Mandatory=$true)][string]$AndroidSdk,
    [Parameter(Mandatory=$true)][ValidateRange(0,9223372036854775807)][long]$PrechargedReceiveBytes,
    [Parameter(Mandatory=$true)][string]$AttemptId,
    [string]$UnlimitedReceiveAuthorizationSha256='',
    [switch]$FunctionsOnly
)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$legacy=Join-Path $PSScriptRoot 'run_local87_once.ps1'
if ((Get-FileHash -LiteralPath $legacy -Algorithm SHA256).Hash.ToLowerInvariant() -cne 'f250017c2363eaf30aec9af403857fed3fac051adb2ec296ecccb0a09ecc3902') { throw 'FROZEN_LAUNCHER_HELPERS_CHANGED' }
$continuationId=$AttemptId;$continuationFunctionsOnly=$FunctionsOnly;$continuationPrecharge=$PrechargedReceiveBytes
. $legacy -Java21Home $Java21Home -Java17Home $Java17Home -NodeExecutable $NodeExecutable -PowerShellExecutable $PowerShellExecutable -AndroidSdk $AndroidSdk -PrechargedReceiveBytes 0 -AttemptId '' -FunctionsOnly
$AttemptId=$continuationId;$FunctionsOnly=$continuationFunctionsOnly;$PrechargedReceiveBytes=$continuationPrecharge

function Get-Lr03ContinuationNumber([string]$Id) {
    Assert-Lr03 ($Id -cmatch '^local87-r(?:[6-9]|[1-9][0-9]+)$') 'CONTINUATION_ATTEMPT_ID'
    return [int]$Id.Substring(9)
}
function Get-Lr03ContinuationLayout([string]$Root,[string]$Id) {
    $null=Get-Lr03ContinuationNumber $Id
    return @{baseControl=(Join-Path $Root 'control');attemptControl=(Join-Path $Root ('control\'+$Id));wrapper=(Join-Path $Root ('source\scripts\buildAndroidPlayBundle-'+$Id+'.ps1'))}
}
function Assert-Lr03ContinuationAuthorization($Auth,[string]$Root,[string]$App,[long]$Charge,[bool]$Unlimited=$false) {
    Assert-Lr03 ($Auth.schemaVersion -eq 1 -and $Auth.batchId -ceq 'local87-continuation' -and $Auth.status -ceq 'OWNER_APPROVED' -and
        $Auth.task -ceq 'RELEASE-004-LAUNCH-RECOVERY-03' -and $Auth.candidateRoot -ceq $Root -and $Auth.sourceSha -ceq $App -and
        $Auth.firstAttemptNumber -eq 6 -and $Auth.attemptPolicy -ceq 'SEQUENTIAL_UNTIL_VERIFIED_AAB' -and $Auth.stopOnSuccess -eq $true) 'CONTINUATION_AUTHORIZATION_SCOPE'
    Assert-Lr03 ($null -eq $Auth.PSObject.Properties['maximumAttempts'] -and $null -eq $Auth.PSObject.Properties['deadlineUtc']) 'CONTINUATION_NO_REPLACEMENT_CAP'
    Assert-Lr03 ($Auth.baselinePolicySha256 -ceq 'f7c76a7a77c427021c47fde37eace208469437d5571735918e4ddeb67eee5074' -and
        $Auth.policyChangeScope -ceq 'APPEND_ONLY_VERIFIED_PUBLIC_DEPENDENCIES' -and
        $Auth.maximumAttemptSeconds -eq 1200 -and $Auth.maximumReceivedBytes -eq 8GB -and $Auth.maximumRootBytes -eq 10GB -and
        $Auth.minimumFreeBytes -eq (8GB+128MB) -and $Auth.maximumOutputBytes -eq 4MB -and
        $Auth.minimumReceivedChargeBytes -ge 1284078020 -and
        $Auth.networkBaselineSha256 -ceq '2567bcc753a786a0e74c14a0275b55ac7eb69f8d0b8174e8aaf03a3ed8b0a438' -and
        $Auth.playUpload -eq $false -and $Auth.deviceInstall -eq $false -and $Auth.productionChange -eq $false -and $Auth.priorAttemptsPreserved -eq $true) 'CONTINUATION_AUTHORIZATION_LIMITS'
    Assert-Lr03 (![string]::IsNullOrWhiteSpace($Auth.userApproval) -and [DateTimeOffset]$Auth.startedUtc -le [DateTimeOffset]::UtcNow) 'CONTINUATION_USER_APPROVAL'
    Assert-Lr03 ($Charge -ge $Auth.minimumReceivedChargeBytes -and ($Unlimited -or $Charge -lt (8GB-64MB))) 'CONTINUATION_NETWORK_CARRYOVER'
}
function Open-Lr03ContinuationPublic([string]$Root,$Row) {
    $relative=[string]$Row.relativePath
    $maven=$relative -cmatch '^control/local87-(?:r2|transform|lint|public-r(?:[6-9]|[1-9][0-9]+))/(?:public-maven/[A-Za-z0-9_./-]+|public-repository-manifest.json|verification-metadata.xml|official-proof/artifact-observations.jsonl)$'
    $npmProof=$relative -cmatch '^control/local87-npm-r(?:[6-9]|[1-9][0-9]+)/(?:verification-metadata.xml|base-verification-metadata.xml|public-repository-manifest.json|npm-provenance.json)$'
    $npmPrefixes=@('source/node_modules/expo-asset/local-maven-repo/','source/node_modules/expo-audio/local-maven-repo/',
        'source/node_modules/expo-file-system/local-maven-repo/','source/node_modules/expo-font/local-maven-repo/',
        'source/node_modules/expo-sqlite/local-maven-repo/','source/node_modules/expo-status-bar/local-maven-repo/',
        'source/node_modules/expo/node_modules/expo-keep-awake/local-maven-repo/','source/node_modules/expo/node_modules/@expo/dom-webview/local-maven-repo/')
    $npmInput=$relative -ceq 'source/package-lock.json' -or (@($npmPrefixes|Where-Object{$relative.StartsWith($_,[StringComparison]::Ordinal)}).Count -eq 1 -and
        $relative -cmatch '^source/[A-Za-z0-9_@./-]+\.(?:module|pom|aar|jar|sha1|sha256|sha512|md5|xml)$')
    Assert-Lr03 (($maven -or $npmProof -or $npmInput) -and
        $relative -notmatch '(?:^|/)\.\.(?:/|$)' -and $Row.sha256 -cmatch '^[a-f0-9]{64}$' -and $Row.bytes -ge 0 -and $Row.bytes -le 256MB) 'CONTINUATION_PUBLIC_INPUT_PATH'
    $stream=Open-Lr03ReadLock (Join-Path $Root $relative)
    try {
        Assert-Lr03 ($stream.Length -eq $Row.bytes -and (Get-Lr03Hash $stream) -ceq $Row.sha256) 'CONTINUATION_PUBLIC_INPUT_HASH'
        return $stream
    } catch { $stream.Dispose(); throw }
}
function Assert-Lr03ContinuationPrior($Marker,$Receipt,[string]$App,[bool]$Unlimited=$false) {
    Assert-Lr03 ($Marker.sourceSha -ceq $App -and $Marker.maximumAttempts -eq 1 -and $Receipt.sourceSha -ceq $App -and
        $Receipt.wrapperAttempts -eq 1 -and $Receipt.signedAabApprovalConsumed -eq $true -and
        $Receipt.activeProcessesAfterStop -eq 0 -and $Receipt.privateInputsUnchanged -eq $true) 'CONTINUATION_PRIOR_NOT_SAFELY_CLOSED'
    $failed=$Receipt.status -ceq 'WRAPPER_FAILED' -and $null -ne $Receipt.exitCode -and $Receipt.exitCode -ne 0
    $timeout=$Receipt.status -ceq 'BLOCKED' -and ($Receipt.failureCode -ceq 'ACTIVITY_TIMEOUT' -or
        ($null -ne $Receipt.PSObject.Properties['jobFailureCode'] -and $Receipt.jobFailureCode -ceq 'PLAY_ISOLATED_CHILD_TIMEOUT'))
    Assert-Lr03 (($failed -or $timeout) -and $Receipt.sampledStoragePeakBytes -lt (10GB-640MB) -and
        ($Unlimited -or $Receipt.totalReceivedChargeBytes -lt (8GB-64MB)) -and $Receipt.finalFreeBytes -ge (8GB+128MB) -and
        $null -eq $Receipt.PSObject.Properties['finalResourceCheck']) 'CONTINUATION_PRIOR_NOT_SAFELY_CLOSED'
}
function Assert-Lr03UnlimitedReceive($Auth,[string]$Root,[string]$App,[string]$ContinuationSha,[long]$Charge) {
    Assert-Lr03 ($Auth.schemaVersion -eq 1 -and $Auth.status -ceq 'OWNER_APPROVED' -and
        $Auth.task -ceq 'RELEASE-004-LAUNCH-RECOVERY-03' -and $Auth.candidateRoot -ceq $Root -and $Auth.sourceSha -ceq $App -and
        $Auth.continuationAuthorizationSha256 -ceq $ContinuationSha -and $Auth.receivePolicy -ceq 'UNLIMITED_OWNER_APPROVED' -and
        $null -ne $Auth.PSObject.Properties['maximumReceivedBytes'] -and $null -eq $Auth.maximumReceivedBytes -and
        $Auth.originalNetworkContinuity -ceq 'UNKNOWN_AFTER_WINDOWS_COUNTER_RESET' -and $Auth.lastProvenCumulativeReceivedBytes -eq 1698860581 -and
        $Auth.lastProvenReceiptSha256 -ceq 'a0c4b15dc6eec15fa5ae740f6ffe57ea23a8dfd355e9c89b79e412a97f989e4c' -and
        $Auth.attemptPolicy -ceq 'SEQUENTIAL_UNTIL_VERIFIED_AAB' -and $Auth.stopOnSuccess -eq $true -and
        $Auth.maximumAttemptSeconds -eq 1200 -and $Auth.maximumRootBytes -eq 10GB -and
        $Auth.minimumFreeBytes -eq (8GB+128MB) -and $Auth.maximumOutputBytes -eq 4MB -and $Auth.priorEvidencePreserved -eq $true -and
        $Auth.playUpload -eq $false -and $Auth.deviceInstall -eq $false -and $Auth.productionChange -eq $false -and
        ![string]::IsNullOrWhiteSpace($Auth.userApproval) -and [DateTimeOffset]$Auth.approvedUtc -le [DateTimeOffset]::UtcNow -and
        $Charge -ge $Auth.lastProvenCumulativeReceivedBytes) 'UNLIMITED_RECEIVE_APPROVAL_REQUIRED'
}
function Set-Lr03ReceiveUnknown($Receipt,[string]$Code) {
    $Receipt.networkCounterContinuity='UNKNOWN';$Receipt.originalContinuityUnknown=$true
    $Receipt.networkCounterFailure=if($Code -cin @('NETWORK_INTERFACE_CHANGED','NETWORK_COUNTER_RESET')){$Code}else{'NETWORK_TELEMETRY_UNAVAILABLE'}
}
function Update-Lr03ReceiveReceipt($Receipt,$State,$Current,[long]$Precharge,[bool]$Unlimited=$false) {
    try {
        Assert-Lr03 ($null -ne $Current -and $Current.Count -gt 0) 'PHYSICAL_NETWORK_UNAVAILABLE'
        if(!$State.ContainsKey('baseline')){$State.baseline=$Current.Clone();$State.previous=$Current.Clone()}
        $null=Get-Lr03ReceiveDelta $State.previous $Current
        $received=Get-Lr03ReceiveDelta $State.baseline $Current
        $State.previous=$Current.Clone()
        $Receipt.receivedBytesSinceLauncherStart=[Math]::Max([long]$Receipt.receivedBytesSinceLauncherStart,[long]$received)
        $Receipt.totalReceivedChargeBytes=[Math]::Max([long]$Receipt.totalReceivedChargeBytes,($Precharge+$Receipt.receivedBytesSinceLauncherStart))
        if($Unlimited){$Receipt.knownReceivedBytesLowerBound=$Receipt.totalReceivedChargeBytes}
        else {Assert-Lr03 ($Receipt.totalReceivedChargeBytes -lt (8GB-64MB)) 'RECEIVE_LIMIT'}
    } catch {
        Set-Lr03ReceiveUnknown $Receipt $_.Exception.Message
        if(!$Unlimited){throw}
    }
}
function Measure-Lr03ReceiveReceipt($Receipt,$State,[long]$Precharge,[bool]$Unlimited=$false) {
    try {$current=Get-Lr03ReceiveCounters} catch {Set-Lr03ReceiveUnknown $Receipt $_.Exception.Message;if(!$Unlimited){throw};return}
    Update-Lr03ReceiveReceipt $Receipt $State $current $Precharge $Unlimited
}
if ($FunctionsOnly) { return }

# The main below preserves the reviewed one-Job launch and shutdown flow. Only
# authorization, sequential history and per-attempt public inputs differ.
$root = 'C:\b\r03-w87-f8200aa'
$appSha = '0e632c59d775e072936044d5dce247ae74fb8cc2'
$jobSha = '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
$layout=Get-Lr03ContinuationLayout $root $AttemptId
$control = $layout.baseControl
$attemptControl = $layout.attemptControl
$helper = Join-Path $control 'playWindowsJob.cs'
$sdk = $AndroidSdk
$wrapper = $layout.wrapper
$source = Join-Path $root 'source'
$candidateHome = Join-Path $root 'home'
$temp = Join-Path $root 'temp'
$native = Join-Path $root 'native'
$utf8 = [Text.UTF8Encoding]::new($false)
$locks = @{}; $before = @{}; $cts = $null; $task = $null
$receipt = [ordered]@{
    schemaVersion=1; task='RELEASE-004-LAUNCH-RECOVERY-03'; sourceSha=$appSha
    route='LOCAL_WINDOWS_ALPHA87_INTERNAL_PLAY_CONTINUATION'; attemptId=$AttemptId; status='BLOCKED'; wrapperAttempts=0
    gradleInvocationCount=$null; signedAabApprovalConsumed=$false; exitCode=$null
    activeProcessesAfterStop=$null; startedUtc=[DateTime]::UtcNow.ToString('o')
    privateInputsUnchanged=$null; stdoutPublished=$false; stderrPublished=$false
    boundary='Normal Windows Job; no restricted token or claim of OS isolation.'
    limits=@{seconds=1200;rootBytes=10GB;receivedBytes=8GB;minimumFreeBytes=(8GB+128MB);outputBytes=4MB}
    sampledStoragePeakBytes=0L; receivedBytesSinceLauncherStart=0L; prechargedReceivedBytes=$PrechargedReceiveBytes; totalReceivedChargeBytes=$PrechargedReceiveBytes
    counterScope='Precharged preparation plus all active physical adapter delta; includes unrelated host traffic.'
}
$clock = [Diagnostics.Stopwatch]::StartNew(); $failureCode = $null; $drive=$null
$unlimitedMode=![string]::IsNullOrWhiteSpace($UnlimitedReceiveAuthorizationSha256);$networkState=@{};$networkPrecharge=$PrechargedReceiveBytes

$launchSeconds=1200
try {
    Assert-Lr03 ($env:OS -eq 'Windows_NT') 'WINDOWS_REQUIRED'
    $attemptNumber=Get-Lr03ContinuationNumber $AttemptId
    Assert-Lr03 ([IO.Path]::IsPathRooted($sdk)) 'SDK_ABSOLUTE_PATH'
    $sdk=[IO.Path]::GetFullPath($sdk)
    $sdkItem=Get-Item -LiteralPath $sdk -Force
    Assert-Lr03 ($sdkItem.PSIsContainer -and !($sdkItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'SDK_DIRECTORY'
    foreach ($path in @($root,$control,$attemptControl,$source,$candidateHome,$temp,$native)) {
        $item=Get-Item -LiteralPath $path -Force
        Assert-Lr03 ($item.PSIsContainer -and !($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'PREPARED_DIRECTORY_REQUIRED'
    }
    foreach ($name in @('signed-build-attempt.json','local87-launch-receipt.json','wrapper.stdout.local.log','wrapper.stderr.local.log')) {
        Assert-Lr03 (!(Test-Path -LiteralPath (Join-Path $attemptControl $name))) 'ATTEMPT_ALREADY_CONSUMED'
    }
    Assert-Lr03 (@(Get-ChildItem -Path (Join-Path $source 'android\app\build\outputs\bundle\*\*.aab') -File -ErrorAction SilentlyContinue).Count -eq 0) 'SUCCESS_ARTIFACT_REVIEW_REQUIRED'
    $contractPath=Join-Path $attemptControl 'launch-contract.json'
    $locks['contract']=Open-Lr03ReadLock $contractPath;$contract=Read-Lr03Json $contractPath
    Assert-Lr03 ($contract.appSha -ceq $appSha -and $contract.candidateRoot -ceq $root -and $contract.jobSha256 -ceq $jobSha -and
        $contract.attemptId -ceq $AttemptId -and $contract.attemptNumber -eq $attemptNumber -and $contract.batchId -ceq 'local87-continuation') 'CONTRACT_IDENTITY'
    $authPath=Join-Path $control 'local87-continuation-authorization.json'
    $locks['authorization']=Open-Lr03ReadLock $authPath;$authorizationSha=Get-Lr03Hash $locks['authorization'];$authorization=Read-Lr03Json $authPath
    Assert-Lr03 ($authorizationSha -ceq $contract.authorizationSha256) 'CONTINUATION_AUTHORIZATION_HASH'
    if($unlimitedMode){
        Assert-Lr03 ($UnlimitedReceiveAuthorizationSha256 -cmatch '^[a-f0-9]{64}$') 'UNLIMITED_RECEIVE_AUTHORIZATION_HASH_FORMAT'
        $unlimitedPath=Join-Path $control 'local87-unlimited-receive-authorization.json'
        $locks['unlimitedReceiveAuthorization']=Open-Lr03ReadLock $unlimitedPath
        Assert-Lr03 ((Get-Lr03Hash $locks['unlimitedReceiveAuthorization']) -ceq $UnlimitedReceiveAuthorizationSha256) 'UNLIMITED_RECEIVE_AUTHORIZATION_HASH'
        $unlimitedAuth=Read-Lr03Json $unlimitedPath
        Assert-Lr03UnlimitedReceive $unlimitedAuth $root $appSha $authorizationSha $PrechargedReceiveBytes
        $receipt.unlimitedReceiveAuthorizationSha256=$UnlimitedReceiveAuthorizationSha256
        $receipt.receivePolicy=$unlimitedAuth.receivePolicy;$receipt.limits.receivedBytes=$null
        $receipt.originalContinuityUnknown=$true;$receipt.originalNetworkCapFullyProven=$false
        $receipt.lastProvenCumulativeReceivedBytes=$unlimitedAuth.lastProvenCumulativeReceivedBytes
        $receipt.networkCounterContinuity='UNKNOWN';$receipt.knownReceivedBytesLowerBound=$PrechargedReceiveBytes
        $receipt.counterScope='Best-effort observed lower bound including unrelated host traffic; original total is unknown after counter reset. Owner removed the receive cap.'
    } else {
        Assert-Lr03 (!(Test-Path -LiteralPath (Join-Path $control 'local87-unlimited-receive-authorization.json'))) 'UNLIMITED_RECEIVE_AUTHORIZATION_REQUIRED'
    }
    Assert-Lr03ContinuationAuthorization $authorization $root $appSha $PrechargedReceiveBytes $unlimitedMode
    $receipt.batchId=$authorization.batchId;$receipt.authorizationSha256=$authorizationSha;$receipt.networkBaselineSha256=$authorization.networkBaselineSha256
    $receipt.continuationAttemptNumber=$attemptNumber-5;$receipt.previousAttempts=@()
    Assert-Lr03 ($contract.previousAttempts.Count -eq $attemptNumber-1) 'CONTINUATION_HISTORY_COUNT'
    for ($i=1;$i -lt $attemptNumber;$i++) {
        $id=if($i -eq 1){''}else{'local87-r'+$i}
        $folder=if($i -eq 1){$control}else{Join-Path $control $id}
        $markerPath=Join-Path $folder 'signed-build-attempt.json';$priorPath=Join-Path $folder 'local87-launch-receipt.json'
        $markerKey='priorMarker'+$i;$priorKey='priorReceipt'+$i
        $locks[$markerKey]=Open-Lr03ReadLock $markerPath;$locks[$priorKey]=Open-Lr03ReadLock $priorPath
        $marker=Read-Lr03Json $markerPath;$previous=Read-Lr03Json $priorPath
        if($null -ne $previous.PSObject.Properties['originalContinuityUnknown'] -and $previous.originalContinuityUnknown -eq $true){Assert-Lr03 $unlimitedMode 'UNLIMITED_RECEIVE_AUTHORIZATION_REQUIRED'}
        if($null -ne $previous.PSObject.Properties['unlimitedReceiveAuthorizationSha256']){
            Assert-Lr03 ($unlimitedMode -and $previous.unlimitedReceiveAuthorizationSha256 -ceq $UnlimitedReceiveAuthorizationSha256 -and
                $marker.unlimitedReceiveAuthorizationSha256 -ceq $UnlimitedReceiveAuthorizationSha256) 'UNLIMITED_RECEIVE_PRIOR_AUTHORIZATION'
        }
        if($i -lt 6){Assert-Lr03PriorAttempt $marker $previous $appSha}else{Assert-Lr03ContinuationPrior $marker $previous $appSha $unlimitedMode}
        if($i -gt 1){Assert-Lr03 ($marker.attemptId -ceq $id -and $previous.attemptId -ceq $id) 'PRIOR_ATTEMPT_IDENTITY'}
        if($i -ge 6){Assert-Lr03 ($marker.authorizationSha256 -ceq $authorizationSha -and $previous.authorizationSha256 -ceq $authorizationSha) 'PRIOR_CONTINUATION_AUTHORIZATION'}
        if(!$unlimitedMode){Assert-Lr03 ($PrechargedReceiveBytes -ge $previous.totalReceivedChargeBytes) 'PRIOR_NETWORK_CARRYOVER'}
        $networkPrecharge=[Math]::Max($networkPrecharge,[long]$previous.totalReceivedChargeBytes)
        Assert-Lr03 ($previous.sampledStoragePeakBytes -lt (10GB-640MB)) 'PRIOR_STORAGE_LIMIT'
        $receipt.sampledStoragePeakBytes=[Math]::Max([long]$receipt.sampledStoragePeakBytes,[long]$previous.sampledStoragePeakBytes)
        $expected=$contract.previousAttempts[$i-1]
        Assert-Lr03 ($expected.attemptId -ceq $id -and $expected.markerSha256 -ceq (Get-Lr03Hash $locks[$markerKey]) -and $expected.receiptSha256 -ceq (Get-Lr03Hash $locks[$priorKey])) 'PRIOR_EVIDENCE_CHANGED'
        $receipt.previousAttempts+=@{attemptId=$id;preserved=$true;status=$previous.status;markerSha256=$expected.markerSha256;receiptSha256=$expected.receiptSha256}
    }
    foreach($directory in (Get-ChildItem -LiteralPath $control -Directory)) {
        if($directory.Name -cmatch '^local87-r([0-9]+)$'){Assert-Lr03 ([int]$Matches[1] -le $attemptNumber) 'CONTINUATION_OUT_OF_SEQUENCE'}
    }
    Assert-Lr03 ($contract.inits.Count -ge 4) 'CONTINUATION_INIT_COUNT'
    $expectedNames=@('local87-release-repository.init.gradle','local87-transform-repository.init.gradle','local87-lint-repository.init.gradle')
    foreach($init in $contract.inits){
        $name=Split-Path -Leaf $init.relativePath
        Assert-Lr03 (($name -cin $expectedNames -or $name -cmatch '^local87-public-repository(?:-r[0-9]+)?\.init\.gradle$') -and $init.relativePath -ceq ('control/'+$AttemptId+'/'+$name)) 'CONTINUATION_INIT_PATH'
        $locks[$name]=Open-Lr03ReadLock (Join-Path $root $init.relativePath)
        Assert-Lr03 ((Get-Lr03Hash $locks[$name]) -ceq $init.sha256) 'CONTINUATION_INIT_HASH'
    }
    Assert-Lr03 (@($contract.inits.relativePath|Sort-Object -Unique).Count -eq $contract.inits.Count) 'CONTINUATION_INIT_DUPLICATE'
    foreach($name in $expectedNames){Assert-Lr03 (('control/'+$AttemptId+'/'+$name) -cin $contract.inits.relativePath) 'CONTINUATION_LEGACY_INIT_REQUIRED'}
    $locks['policy']=Open-Lr03ReadLock (Join-Path $source 'android\gradle\verification-metadata.xml')
    Assert-Lr03 ((Get-Lr03Hash $locks['policy']) -ceq $contract.strictPolicySha256) 'CONTINUATION_POLICY_HASH'
    $inventoryPath=Join-Path $attemptControl 'public-inputs.json';$locks['inventory']=Open-Lr03ReadLock $inventoryPath
    Assert-Lr03 ($locks['inventory'].Length -le 8MB -and (Get-Lr03Hash $locks['inventory']) -ceq $contract.publicInventorySha256) 'CONTINUATION_INVENTORY_HASH'
    $inventory=@([IO.File]::ReadAllText($inventoryPath)|ConvertFrom-Json)
    Assert-Lr03 ($inventory.Count -gt 0 -and $inventory.Count -le 1600) 'CONTINUATION_PUBLIC_INPUT_COUNT'
    $publicIndex=0
    foreach($row in $inventory){$locks['public'+$publicIndex]=Open-Lr03ContinuationPublic $root $row;$publicIndex++}
    $locks['sourceManifest']=Open-Lr03ReadLock (Join-Path $control 'source-manifest.json')
    Assert-Lr03 ((Get-Lr03Hash $locks['sourceManifest']) -ceq $contract.sourceManifestSha256) 'CONTINUATION_SOURCE_MANIFEST_HASH'
    $locks['wrapper']=Open-Lr03ReadLock $wrapper
    Assert-Lr03 ((Get-Lr03Hash $locks['wrapper']) -ceq $contract.wrapperSha256) 'WRAPPER_HASH'
    $locks['helper']=Open-Lr03ReadLock $helper
    Assert-Lr03 ((Get-Lr03Hash $locks['helper']) -ceq $jobSha) 'JOB_HASH'
    foreach($path in @($PowerShellExecutable,$NodeExecutable,(Join-Path $Java21Home 'bin\java.exe'),(Join-Path $Java17Home 'bin\java.exe'))){$lock=Open-Lr03ReadLock $path;$lock.Dispose()}
    $drive=[IO.DriveInfo]::new([IO.Path]::GetPathRoot($root))
    Assert-Lr03 ($drive.AvailableFreeSpace -ge (8GB+128MB)) 'ENTRY_FREE_SPACE'
    $initialBytes=Get-Lr03RootBytes $root
    Assert-Lr03 ($initialBytes -lt (10GB-640MB)) 'ENTRY_STORAGE_LIMIT'
    $receipt.initialRootBytes=$initialBytes; $receipt.initialFreeBytes=$drive.AvailableFreeSpace
    $receipt.totalReceivedChargeBytes=$networkPrecharge
    if($unlimitedMode){$receipt.knownReceivedBytesLowerBound=$networkPrecharge}
    Measure-Lr03ReceiveReceipt $receipt $networkState $networkPrecharge $unlimitedMode
    $savedTemp=[Environment]::GetEnvironmentVariable('TEMP','Process')
    $savedTmp=[Environment]::GetEnvironmentVariable('TMP','Process')
    try {
        [Environment]::SetEnvironmentVariable('TEMP',$temp,'Process')
        [Environment]::SetEnvironmentVariable('TMP',$temp,'Process')
        Add-Type -TypeDefinition ([IO.File]::ReadAllText($helper))
    } finally {
        [Environment]::SetEnvironmentVariable('TEMP',$savedTemp,'Process')
        [Environment]::SetEnvironmentVariable('TMP',$savedTmp,'Process')
    }
    [PlayIsolated.JobProcessRunner]::CheckSupport()
    $binding=Read-Lr03Json (Join-Path $control 'private-binding.json')
    $required=@('keystorePath','credentialPath','firebaseConfigFile')
    Assert-Lr03 ((@($binding.PSObject.Properties.Name | Sort-Object) -join ',') -ceq (($required | Sort-Object) -join ',')) 'PRIVATE_BINDING_SCHEMA'
    foreach ($key in $required) {
        $path=[string]$binding.$key
        Assert-Lr03 (![IO.Path]::GetFullPath($path).StartsWith($root+'\',[StringComparison]::OrdinalIgnoreCase)) 'PRIVATE_INPUT_OUTSIDE_CANDIDATE'
        $locks[$key]=Open-Lr03ReadLock $path; $before[$key]=Get-Lr03Hash $locks[$key]
    }
    # Direct executable invocation; private paths only, never password contents.
    $arguments = @('-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',(Quote-Lr03 $wrapper),
        '-Mode','Build','-InternalPlayCanary','-TransferWorkspace','-AccountVerificationClient','-AccountAiVerification','-AccountBilling',
        '-InternalVersionCode','88','-ReactNativeArchitectures','arm64-v8a','-NativeBuildStagingDirectory',(Quote-Lr03 $native),
        '-KeystorePath',(Quote-Lr03 ([string]$binding.keystorePath)),'-CredentialPath',(Quote-Lr03 ([string]$binding.credentialPath)),
        '-FirebaseConfigFile',(Quote-Lr03 ([string]$binding.firebaseConfigFile))) -join ' '
    $child=[Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($key in @('SystemRoot','WINDIR','ComSpec','PATHEXT')) { $child[$key]=[Environment]::GetEnvironmentVariable($key,'Process') }
    $child['PATH']=(Join-Path $Java21Home 'bin')+';'+(Split-Path -Parent $NodeExecutable)+';'+(Join-Path $env:SystemRoot 'System32')+';'+$env:SystemRoot
    $child['USERPROFILE']=$candidateHome; $child['HOME']=$candidateHome; $child['GRADLE_USER_HOME']=Join-Path $candidateHome '.gradle'
    $child['TEMP']=$temp; $child['TMP']=$temp; $child['JAVA_HOME']=$Java21Home
    $child['JAVA_TOOL_OPTIONS']='-Duser.home='+$candidateHome+' -Djava.io.tmpdir='+$temp
    $child['ANDROID_HOME']=$sdk; $child['ANDROID_SDK_ROOT']=$sdk
    $child['ANDROID_USER_HOME']=Join-Path $root 'android-user-home'
    $child['APPDATA']=Join-Path $candidateHome 'AppData\Roaming'; $child['LOCALAPPDATA']=Join-Path $candidateHome 'AppData\Local'
    $child['NPM_CONFIG_CACHE']=Join-Path $root 'npm-cache'; $child['METRO_CACHE_ROOT']=Join-Path $root 'metro-cache'
    $child['CI']='true'; $child['EXPO_NO_DOTENV']='1'; $child['EXPO_NO_TELEMETRY']='1'; $child['EXPO_OFFLINE']='1'
    $child['CMAKE_BUILD_PARALLEL_LEVEL']='2'
    foreach ($key in @('ANDROID_USER_HOME','APPDATA','LOCALAPPDATA','NPM_CONFIG_CACHE','METRO_CACHE_ROOT')) {
        Assert-Lr03 ([IO.Directory]::Exists($child[$key])) 'PREPARED_CHILD_DIRECTORY_REQUIRED'
    }
    $launchSeconds=[Math]::Max(1,1200-[int][Math]::Ceiling($clock.Elapsed.TotalSeconds))
    $receipt.limits.seconds=$launchSeconds
    $marker=@{sourceSha=$appSha;attemptId=$AttemptId;wrapperSha256=$contract.wrapperSha256;jobSha256=$jobSha;startedUtc=[DateTime]::UtcNow.ToString('o');maximumAttempts=1}
    $marker.authorizationSha256=$authorizationSha;$marker.batchId=$authorization.batchId
    if($unlimitedMode){$marker.unlimitedReceiveAuthorizationSha256=$UnlimitedReceiveAuthorizationSha256;$marker.receivePolicy='UNLIMITED_OWNER_APPROVED';$marker.originalContinuityUnknown=$true}
    Write-Lr03New (Join-Path $attemptControl 'signed-build-attempt.json') ($utf8.GetBytes(($marker | ConvertTo-Json)))
    $receipt.wrapperAttempts=1; $receipt.signedAabApprovalConsumed=$true
    $cts=[Threading.CancellationTokenSource]::new()
    # Each stream is limited to524288UTF16 characters, conservatively below4MiB total UTF8.
    $task=[PlayIsolated.JobProcessRunner]::Start($PowerShellExecutable,$arguments,$source,$child,($launchSeconds*1000),524288,$cts.Token)
    $receipt.status='RUNNING'; $lastStorage=-10.0
    while (!$task.IsCompleted) {
        Assert-Lr03 ($clock.Elapsed.TotalSeconds -lt 1200) 'ACTIVITY_TIMEOUT'
        Assert-Lr03 ($drive.AvailableFreeSpace -ge (8GB+128MB)) 'RUNTIME_FREE_SPACE'
        Measure-Lr03ReceiveReceipt $receipt $networkState $networkPrecharge $unlimitedMode
        if ($clock.Elapsed.TotalSeconds-$lastStorage -ge 5) {
            $bytes=Get-Lr03RootBytes $root; $lastStorage=$clock.Elapsed.TotalSeconds
            $receipt.sampledStoragePeakBytes=[Math]::Max([long]$receipt.sampledStoragePeakBytes,$bytes)
            Assert-Lr03 ($bytes -lt (10GB-640MB)) 'ROOT_STORAGE_LIMIT'
        }
        Start-Sleep -Milliseconds 500
    }
    $result=$task.GetAwaiter().GetResult()
    $receipt.exitCode=$result.ExitCode; $receipt.activeProcessesAfterStop=$result.ActiveProcessesAfterStop
    Assert-Lr03 ($result.ActiveProcessesAfterStop -eq 0) 'DESCENDANTS_REMAIN'
    $out=$utf8.GetBytes($result.Stdout); $err=$utf8.GetBytes($result.Stderr)
    Assert-Lr03 (($out.Length+$err.Length) -le 4MB) 'FINAL_OUTPUT_LIMIT'
    Write-Lr03New (Join-Path $attemptControl 'wrapper.stdout.local.log') $out
    Write-Lr03New (Join-Path $attemptControl 'wrapper.stderr.local.log') $err
    $receipt.stdoutSha256=(Get-FileHash -LiteralPath (Join-Path $attemptControl 'wrapper.stdout.local.log') -Algorithm SHA256).Hash.ToLowerInvariant()
    $receipt.stderrSha256=(Get-FileHash -LiteralPath (Join-Path $attemptControl 'wrapper.stderr.local.log') -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($result.ExitCode -eq 0) { $receipt.gradleInvocationCount=1; $receipt.status='WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED' }
    else { $receipt.status='WRAPPER_FAILED'; $failureCode='WRAPPER_NONZERO' }
} catch {
    $code=[string]$_.Exception.Message
    $failureCode=if ($code -cmatch '^[A-Z][A-Z0-9_]{2,100}$') { $code } else { 'LAUNCHER_FAILURE_DETAIL_RETAINED_LOCALLY_NOT_PUBLISHED' }
    $receipt.status='BLOCKED'
} finally {
    if ($null -ne $cts) { $cts.Cancel() }
    if ($null -ne $task) {
        try {
            if (!$task.IsCompleted) { [void]$task.Wait(15000) }
            if ($task.IsCompleted) {
                try { $final=$task.GetAwaiter().GetResult(); $receipt.activeProcessesAfterStop=$final.ActiveProcessesAfterStop }
                catch {
                    $exception=$_.Exception
                    while ($null -ne $exception.InnerException) { $exception=$exception.InnerException }
                    if ($exception -is [PlayIsolated.JobProcessException]) {
                        $receipt.jobFailureCode=$exception.Code; $receipt.activeProcessesAfterStop=$exception.ActiveProcessesAfterStop
                        $receipt.rootProcessExited=$exception.RootProcessExited
                    }
                }
            }
        } catch { $receipt.stopEvidenceUnavailable=$true }
        if ($receipt.activeProcessesAfterStop -ne 0) { $receipt.status='BLOCKED'; $failureCode='JOB_STOP_UNCONFIRMED' }
    }
    $unchanged=$true
    foreach ($key in $before.Keys) { try { if ((Get-Lr03Hash $locks[$key]) -cne $before[$key]) { $unchanged=$false } } catch { $unchanged=$false } }
    if ($before.Count -eq 3) { $receipt.privateInputsUnchanged=$unchanged; if (!$unchanged) { $receipt.status='BLOCKED';$failureCode='PRIVATE_INPUT_CHANGED' } }
    try {
        $bytes=Get-Lr03RootBytes $root; $receipt.sampledStoragePeakBytes=[Math]::Max([long]$receipt.sampledStoragePeakBytes,$bytes)
        $receipt.finalFreeBytes=$drive.AvailableFreeSpace
        Measure-Lr03ReceiveReceipt $receipt $networkState $networkPrecharge $unlimitedMode
        Assert-Lr03 ($bytes -lt (10GB-640MB) -and $drive.AvailableFreeSpace -ge (8GB+128MB) -and ($unlimitedMode -or $receipt.totalReceivedChargeBytes -lt (8GB-64MB))) 'FINAL_RESOURCE_LIMIT'
    } catch { $receipt.finalResourceCheck='FAILED_OR_UNAVAILABLE'; if ($receipt.wrapperAttempts -gt 0) { $receipt.status='BLOCKED';$failureCode='FINAL_RESOURCE_CHECK' } }
    foreach ($stream in $locks.Values) { $stream.Dispose() }
    if ($null -ne $cts) { $cts.Dispose() }
    $receipt.failureCode=$failureCode; $receipt.elapsedSeconds=[Math]::Round($clock.Elapsed.TotalSeconds,3)
    $receipt.completedUtc=[DateTime]::UtcNow.ToString('o'); $receipt.absoluteStoragePeakProven=$false
    try { Write-Lr03New (Join-Path $attemptControl 'local87-launch-receipt.json') ($utf8.GetBytes(($receipt | ConvertTo-Json -Depth 8))) }
    catch { Write-Output '{"status":"RECEIPT_WRITE_FAILED","rawOutputPublished":false}';exit 2 }
}
Write-Output ($receipt | ConvertTo-Json -Depth 8 -Compress)
if ($receipt.status -ne 'WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED') { exit 2 }
