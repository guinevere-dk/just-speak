$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'rework-budget.ps1')
$testRoot=Join-Path (Split-Path (Split-Path $PSScriptRoot)) 'artifacts\qa-autonomous-06\rework-tests-2'
if(Test-Path -LiteralPath $testRoot){throw 'TEST_FIXTURE_EXISTS'}
[IO.Directory]::CreateDirectory($testRoot)|Out-Null
$testCount=0
function New-ReceiptFixture([string]$Name) {
    $dest=Join-Path $testRoot $Name
    [IO.Directory]::CreateDirectory($dest)|Out-Null
    foreach($file in @('build-receipt-1.json','gradle-attempt-1.json')) {[IO.File]::Copy((Join-Path 'C:\b\q06-99bc944' $file),(Join-Path $dest $file))}
    return $dest
}
function Expect-Rejected([scriptblock]$Action) {
    $rejected=$false
    try{[void](& $Action)}catch{$rejected=$true}
    if(!$rejected){throw 'EXPECTED_REJECTION'}
    $script:testCount++
}
$valid=New-ReceiptFixture 'valid'
$b=Get-QaReworkBudget $valid 2
if($b.received -ne 2269203209 -or $b.seconds -ne 239.9406551 -or $b.timeoutMs -ne 1800000){throw 'BASELINE_LOST'}
$testCount++
Expect-Rejected {Get-QaReworkBudget $valid 1}
Expect-Rejected {Get-QaReworkBudget $valid 4}
Expect-Rejected {Get-QaReworkBudget $valid 3}
$tamper=New-ReceiptFixture 'tampered';[IO.File]::AppendAllText((Join-Path $tamper 'build-receipt-1.json'),' ')
Expect-Rejected {Get-QaReworkBudget $tamper 2}
$existing=New-ReceiptFixture 'existing';[IO.File]::WriteAllText((Join-Path $existing 'gradle-attempt-2.json'),'{}')
Expect-Rejected {Get-QaReworkBudget $existing 2}
$future=New-ReceiptFixture 'future';[IO.File]::WriteAllText((Join-Path $future 'gradle-attempt-3.json'),'{}')
Expect-Rejected {Get-QaReworkBudget $future 2}
foreach($case in @('valid2','abort','failure','active','success','nullExit','wrongCumulative','tampered2')) {
    $dest=New-ReceiptFixture $case
    $r=@{attempt=2;gradleLaunchRequests=1;abort=$null;failure=$null;activeDescendantsAfterStop=0;exitCode=1;elapsedSeconds=30.0;hostReceiveDeltaBytes=100; cumulativeSeconds=269.9406551;cumulativeReceiveBytes=2269203309}
    switch($case){'abort'{$r.abort='NETWORK_RECEIVE_GOAL'} 'failure'{$r.failure='UNEXPECTED'} 'active'{$r.activeDescendantsAfterStop=1} 'success'{$r.exitCode=0} 'nullExit'{$r.exitCode=$null} 'wrongCumulative'{$r.cumulativeReceiveBytes=0}}
    [IO.File]::WriteAllText((Join-Path $dest 'build-receipt-2.json'),($r|ConvertTo-Json))
    [IO.File]::WriteAllText((Join-Path $dest 'gradle-attempt-2.json'),'{}')
    $pins=@{};foreach($name in @('build-receipt-2.json','gradle-attempt-2.json')){$pins[$name]=(Get-FileHash -LiteralPath (Join-Path $dest $name)).Hash.ToLower()}
    [IO.File]::WriteAllText((Join-Path $dest 'attempt-2-integrity.json'),($pins|ConvertTo-Json))
    if($case -eq 'tampered2'){[IO.File]::AppendAllText((Join-Path $dest 'build-receipt-2.json'),' ')}
    if($case -eq 'valid2'){$b=Get-QaReworkBudget $dest 3;if($b.received -ne 2269203309){throw 'SECOND_NOT_ACCUMULATED'};$testCount++}
    else{Expect-Rejected {Get-QaReworkBudget $dest 3}}
}
Assert-QaResourceBudget 3599 (8GB-1) (10GB-1) 8GB;$testCount++
Expect-Rejected {Assert-QaResourceBudget 3600 0 0 8GB}
Expect-Rejected {Assert-QaResourceBudget 0 8GB 0 8GB}
Expect-Rejected {Assert-QaResourceBudget 0 0 10GB 8GB}
Expect-Rejected {Assert-QaResourceBudget 0 0 0 (8GB-1)}
$tokens=$null;$errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot 'run-attempt.ps1'),[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'RUNNER_PARSE'}
$fn=$ast.Find({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Get-QaReceiveDelta'},$true)
. ([scriptblock]::Create($fn.Extent.Text))
if((Get-QaReceiveDelta @{a=10L} @{a=20L}) -ne 10){throw 'DELTA'};$testCount++
Expect-Rejected {Get-QaReceiveDelta @{a=10L} @{b=20L}}
Expect-Rejected {Get-QaReceiveDelta @{a=10L} @{a=9L}}
Expect-Rejected {Get-QaReceiveDelta @{a=10L} @{a=20L;b=1L}}
# Actual cmd/Node redirection under the UNCHANGED Job helper; no Gradle.
$helper='C:\b\q06-99bc944\qa-control\playWindowsJob.cs'
if((Get-FileHash -LiteralPath $helper).Hash.ToLower() -ne '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'){throw 'HELPER_HASH'}
$env:TEMP=$testRoot;$env:TMP=$testRoot;Add-Type -Path $helper
$childEnv=[Collections.Generic.Dictionary[string,string]]::new()
$childEnv.Add('SystemRoot',$env:SystemRoot);$childEnv.Add('PATH',"C:\Program Files\nodejs;$env:SystemRoot\System32")
$childEnv.Add('TEMP',$testRoot);$childEnv.Add('TMP',$testRoot)
$stub=Join-Path $testRoot 'output-fixture.cjs'
[IO.File]::WriteAllText($stub,"console.log('PUBLIC_STDOUT');console.error('PUBLIC_STDERR');if(process.argv[2]==='hang')setInterval(()=>{},1000);")
foreach($mode in @('normal','hang')) {
    $out=Join-Path $testRoot ($mode+'.stdout.log');$err=Join-Path $testRoot ($mode+'.stderr.log')
    $args='/d /c node "'+$stub+'" '+$mode+' 1>"'+$out+'" 2>"'+$err+'"'
    $failed=$false
    try{$r=[PlayIsolated.JobProcessRunner]::Run("$env:SystemRoot\System32\cmd.exe",$args,$testRoot,$childEnv,1500,65536,[Threading.CancellationToken]::None);if($r.ExitCode -ne 0 -or $r.ActiveProcessesAfterStop -ne 0){throw 'JOB_RESULT'}}
    catch{$failed=$true;$e=$_.Exception;while($e.InnerException){$e=$e.InnerException};if($mode -ne 'hang' -or $e.Code -ne 'PLAY_ISOLATED_CHILD_TIMEOUT' -or $e.ActiveProcessesAfterStop -ne 0){throw}}
    if(($mode -eq 'hang') -ne $failed){throw 'TIMEOUT_EXPECTED'}
    if([IO.File]::ReadAllText($out).Trim() -ne 'PUBLIC_STDOUT' -or [IO.File]::ReadAllText($err).Trim() -ne 'PUBLIC_STDERR'){throw 'STREAM_CAPTURE_FAILED'}
    $testCount++
}
[IO.File]::WriteAllText((Join-Path $testRoot 'result.json'),(@{passed=$testCount;gradleCalls=0;streamTests=2;childDescendantsAfterStop=0}|ConvertTo-Json))
Write-Output ('REWORK_TESTS_PASS='+$testCount)
