$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'preparePcRecoveryKeys.ps1')
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'));$pwsh=(Get-Process -Id $PID).Path
$generation='pc-20261116t020530-451a828b';$names=@('account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions')|ForEach-Object {$_+'.sqlite'}
$results=@()
function HashFile([string]$file){(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()}
function WriteNew([string]$file,[byte[]]$bytes){$s=[IO.FileStream]::new($file,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None);try{$s.Write($bytes,0,$bytes.Length)}finally{$s.Dispose()}}
function JsonNew([string]$file,$value){WriteNew $file ([Text.UTF8Encoding]::new($false).GetBytes(($value|ConvertTo-Json -Depth 12 -Compress)))}
$fake=@'
"use strict";
const fs=require("fs"),path=require("path"),crypto=require("crypto");
exports.run=()=>{
 if(ACTION==="stdin-stall"){setInterval(()=>{},1000);return;}
 const chunks=[];let count=0;
 process.stdin.on("data",b=>{count+=b.length;if(count>262144)throw Error("FRAME");chunks.push(b);});
 process.stdin.on("end",()=>{try{
  const data=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const fields=["version","mode","sourceGeneration","attemptDirectory","metadataBase64","publicReceiptBase64","restoreCompleteBase64","nowMs","cutoverAtMs","keyDocumentBase64","powershell","helperSha256","gitExecutable","syntheticRoot"].sort();
  if(Object.keys(data).sort().join("|")!==fields.join("|")||data.mode!=="synthetic-only"||data.cutoverAtMs!==1796050800000)throw Error("FRAME_FIELDS");
  const key=JSON.parse(Buffer.from(data.keyDocumentBase64,"base64").toString("utf8"));
  if(process.argv.join(" ").includes(key.snapshotKeyBase64)||JSON.stringify(process.env).includes(key.snapshotKeyBase64)||process.env.NODE_OPTIONS)throw Error("KEY_CHANNEL");
  const metadata=JSON.parse(Buffer.from(data.metadataBase64,"base64").toString("utf8"));
  const original=path.join(data.syntheticRoot,"restore",data.sourceGeneration,"account","data");
  for(const file of metadata.baseline.files){
   let blocked=false;try{const fd=fs.openSync(path.join(original,file.file),"r+");fs.closeSync(fd);}catch{blocked=true;}if(!blocked)throw Error("SOURCE_NOT_LOCKED");
   for(const side of ["reference","candidate"]){const b=fs.readFileSync(path.join(data.attemptDirectory,side,file.file));if(b.length!==file.bytes||crypto.createHash("sha256").update(b).digest("hex")!==file.sha256)throw Error("COPY_HASH");}
  }
  if(ACTION==="stderr"){process.stderr.write(data.keyDocumentBase64);process.exitCode=1;return;}
  if(ACTION==="stdout-limit"){process.stdout.write("x".repeat(40000));setInterval(()=>{},1000);return;}
  if(ACTION==="late-source-entry")fs.writeFileSync(path.join(original,"unexpected.txt"),"SYNTHETIC_ONLY",{flag:"wx"});
  const result={status:"RESTORED_ACCOUNT_MIGRATION_VERIFIED",sourceFiles:11,candidateFiles:11,newManagedBudgetCreated:false,migrationOnly:true,networkRequests:ACTION==="bad-result"?1:0,applicationStarted:false,oldRollbackRejected:true,keyCount:3};
  Object.assign(result,{sourceCommit:"4e1b54c6ebf53bd7ef6f347be3e65441c829563e",targetCommit:"e070fde59ba363937a70cf569260d6bdb8c0f016",targetSourceCommit:"6c3a100f5460327df8eea21f5003dc516e63fe90",targetArtifactSha256:"322c1a7a43ec380010a7f5478d5e20269d62f510a149ae96f3058ed0a8457177",generation:data.sourceGeneration,nowMs:data.nowMs,cutoverAtMs:data.cutoverAtMs,
   versionsBefore:{"credit-packs":1,"account-ai":2,"account-deletions":1,subscriptions:1},versionsAfter:{"credit-packs":3,"account-ai":3,"account-deletions":3,subscriptions:2},originalTablesMatchOldAtSameTime:true,creditAndPurchaseRowsPreserved:true,ttlComparedWithOld:true,pendingAndReceiptsPreserved:true,nonMigratingFilesUnchanged:true,restartVerified:true,osIsolation:false,networkOsEnforced:false,productionApproval:false});
  if(ACTION==="result-type")result.applicationStarted="False";
  if(ACTION==="extra-result")result.privateValue="PRIVATE_SYNTHETIC_EXTRA_MUST_NOT_ESCAPE";
  process.stdout.write(JSON.stringify(result)+"\n");
 }catch{process.stdout.write('{"status":"STOP","code":"SYNTHETIC_CHILD_REJECTED"}\n');process.exitCode=1;}});
};
'@
foreach($case in @('good','receipt-pin','metadata-pin','restore-pin','source-hash','source-extra','existing-output','bad-key','source-acl','bad-result','result-type','extra-result','stderr','stdout-limit','stdin-stall','late-source-entry','production-override','invalid-attempt','invalid-clock')){
    $area=Join-Path $workspace ('artifacts/account-migration-test-'+[Guid]::NewGuid().ToString('N'));New-RecoveryPrivateDirectory $area
    foreach($relative in @('restore',('restore/'+$generation),('restore/'+$generation+'/account'),('restore/'+$generation+'/account/data'),'server',('server/'+$generation),('server/'+$generation+'/account'))){New-RecoveryPrivateDirectory (Join-Path $area $relative)}
    $source=Join-Path $area ('restore/'+$generation+'/account/data');$files=@()
    foreach($name in $names){$b=[Text.Encoding]::UTF8.GetBytes(('SYNTHETIC_NOT_SQLITE_'+$name+'|')*20);$file=Join-Path $source $name;WriteNew $file $b;$files+=@{file=$name;bytes=$b.Length;sha256=(HashFile $file)}}
    $metadata=@{version=1;role='account';generation=$generation;sourceSha='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';baseline=@{version=1;generation=$generation;sourceSha='4e1b54c6ebf53bd7ef6f347be3e65441c829563e';files=$files}}
    if($case -ceq 'stdin-stall'){$metadata.padding='x'*100000}
    $metadataFile=Join-Path $area ('server/'+$generation+'/account/metadata.json');JsonNew $metadataFile $metadata
    $receipt=Join-Path $area 'public-server-receipt.json';JsonNew $receipt @{status='SYNTHETIC_PUBLIC_RECEIPT'}
    $restore=Join-Path $area ('restore/'+$generation+'/account/restore-complete.json');JsonNew $restore @{status='SYNTHETIC_RESTORE_RECEIPT'}
    JsonNew (Join-Path $area 'fixture-pins.json') @{receiptSha256=(HashFile $receipt);metadataSha256=(HashFile $metadataFile);restoreSha256=(HashFile $restore)}
    $key=New-PcRecoveryKeyMaterial -Root (Join-Path $area 'keys') -Generation $generation -Mode synthetic-only -SyntheticSnapshotKey ([byte[]](@(17)*32)) -SyntheticWrappingKey ([byte[]](@(34)*32))
    $child=Join-Path $area 'child.cjs';WriteNew $child ([Text.Encoding]::UTF8.GetBytes(('const ACTION='+($case|ConvertTo-Json -Compress)+';'+$fake)))
    $attemptId=[Guid]::NewGuid().ToString('N');$attempt=Join-Path $area ('restore/account-migration-e070fde-'+$attemptId)
    if($case -ceq 'receipt-pin'){[IO.File]::AppendAllText($receipt,' ')}
    if($case -ceq 'metadata-pin'){[IO.File]::AppendAllText($metadataFile,' ')}
    if($case -ceq 'restore-pin'){[IO.File]::AppendAllText($restore,' ')}
    if($case -ceq 'source-hash'){[IO.File]::AppendAllText((Join-Path $source $names[0]),'changed')}
    if($case -ceq 'source-extra'){WriteNew (Join-Path $source 'accounts.sqlite-wal') ([byte[]]@(1))}
    if($case -ceq 'existing-output'){New-RecoveryPrivateDirectory $attempt;WriteNew (Join-Path $attempt 'retained.txt') ([byte[]]@(9,8,7))}
    if($case -ceq 'bad-key'){[IO.File]::WriteAllText((Join-Path $area ('keys/'+$generation+'/recovery-keys.json')),'{"invalid":"SYNTHETIC_ONLY"}')}
    if($case -ceq 'source-acl'){
        $file=Join-Path $source $names[0];$acl=Get-Acl -LiteralPath $file;$acl.SetAccessRuleProtection($true,$true);Set-Acl -LiteralPath $file -AclObject $acl
        # Some managed sandboxes restore the inherited ACL despite Set-Acl.
        # Do not count an unapplied mutation as a negative boundary test.
        if(-not (Get-Acl -LiteralPath $file).AreAccessRulesProtected){$results+=@{case=$case;skipped=$true;reason='SANDBOX_DID_NOT_APPLY_SYNTHETIC_ACL_CHANGE'};continue}
    }
    $before=@{};foreach($name in $names){$before[$name]=HashFile (Join-Path $source $name)}
    $mode=if($case -ceq 'production-override'){'windows-private'}else{'synthetic-only'}
    $id=if($case -ceq 'invalid-attempt'){'../not-an-attempt'}else{$attemptId}
    $now=if($case -ceq 'invalid-clock'){1796050800000}else{1794873600000}
    $deadline=if($case -in @('stdin-stall','stdout-limit')){500}else{360000}
    $timer=[Diagnostics.Stopwatch]::StartNew()
    $text=& $pwsh -NoProfile -NonInteractive -File (Join-Path $PSScriptRoot 'invokeWindowsAccountMigration.ps1') -ExecutionMode $mode -AttemptId $id -NowMs $now -SyntheticArea $area -SyntheticChildFile $child -SyntheticChildSha256 (HashFile $child) -SyntheticDeadlineMs $deadline
    $code=$LASTEXITCODE;$result=$text|ConvertFrom-Json
    if($result -is [array] -or $result -isnot [pscustomobject] -or ($text|Out-String).Contains([Convert]::ToBase64String([byte[]](@(17)*32))) -or ($text|Out-String).Contains('PRIVATE_SYNTHETIC_EXTRA_MUST_NOT_ESCAPE')){throw ('UNSAFE_RESULT_'+$case)}
    if($case -ceq 'good'){
        if($code -ne 0 -or $result.status -cne 'RESTORED_ACCOUNT_MIGRATION_VERIFIED' -or -not $result.originalUnchanged -or $result.originalFilesLocked -ne 11){throw ('GOOD_FAILED_'+$result.phase)}
        foreach($d in @($attempt,(Join-Path $attempt 'reference'),(Join-Path $attempt 'candidate'))){Assert-RecoveryPrivateDirectory $d}
    }else{
        if($code -ne 1 -or $result.status -cne 'STOP'){throw ('NEGATIVE_FAILED_'+$case)}
        $expected=if($case -in @('production-override','invalid-attempt','invalid-clock')){'INPUT'}elseif($case -in @('receipt-pin','metadata-pin','restore-pin','existing-output')){'PUBLIC_BINDING'}elseif($case -in @('source-hash','source-extra','source-acl')){'SOURCE_LOCKS'}elseif($case -ceq 'bad-key'){'KEY_VALIDATION'}elseif($case -ceq 'late-source-entry'){'SOURCE_RECHECK'}else{'CHILD'}
        if($result.phase -cne $expected){throw ('WRONG_PHASE_'+$case+'_'+$result.phase)}
        if($expected -in @('INPUT','PUBLIC_BINDING','SOURCE_LOCKS','KEY_VALIDATION') -and $case -cne 'existing-output' -and (Test-Path -LiteralPath $attempt)){throw 'EARLY_OUTPUT'}
    }
    foreach($name in $names){if((HashFile (Join-Path $source $name)) -cne $before[$name]){throw ('ORIGINAL_CHANGED_'+$case)}}
    if($case -ceq 'existing-output' -and [Convert]::ToHexString([IO.File]::ReadAllBytes((Join-Path $attempt 'retained.txt'))) -cne '090807'){throw 'PRIOR_OUTPUT_CHANGED'}
    if($case -in @('stdin-stall','stdout-limit') -and $timer.ElapsedMilliseconds -gt 15000){throw 'DEADLINE_NOT_BOUNDED'}
    $results+=@{case=$case;pass=$true;phase=$result.phase;elapsedMs=$timer.ElapsedMilliseconds}
}
@{status='WINDOWS_ACCOUNT_MIGRATION_WRAPPER_TEST_PASS';passCount=@($results|Where-Object pass -EQ $true).Count;skipCount=@($results|Where-Object skipped -EQ $true).Count;cases=$results;syntheticOnly=$true;actualKeyReads=0;actualDatabaseReads=0;nativeSqliteCalls=0;fixturesPreserved=$true}|ConvertTo-Json -Depth 5 -Compress
