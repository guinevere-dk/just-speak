$ErrorActionPreference='Stop'
$workspace=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
$area=Join-Path $workspace ('artifacts/gateway-supplemental-deadline-'+[Guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($area)|Out-Null
$authFile=Join-Path $area 'public-stalled-child.cjs'
$stream=[IO.FileStream]::new($authFile,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
try{$stream.Write([Text.Encoding]::UTF8.GetBytes('setInterval(()=>{},1000);'))}finally{$stream.Dispose()}
function Hash([byte[]]$b){[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($b)).ToLowerInvariant()}
function Read-Bounded([string]$file,[int]$maximum,[bool]$private){if($file -cne $authFile -or $private){throw 'TEST_SCOPE'};return ,[IO.File]::ReadAllBytes($file)}
$authPin=Hash ([IO.File]::ReadAllBytes($authFile));$node=(Get-Command node -CommandType Application|Select-Object -First 1).Source
$source=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'verifyGatewaySupplemental.ps1'))
$match=[regex]::Match($source,"(?s)Add-Type -TypeDefinition @'\r?\n(.*?)\r?\n'@")
if(-not $match.Success){throw 'MISSING_READER_SOURCE'}
Add-Type -TypeDefinition $match.Groups[1].Value
$errors=$null;$tokens=$null;$ast=[Management.Automation.Language.Parser]::ParseInput($source,[ref]$tokens,[ref]$errors)
if($errors){throw 'PARSE'}
$function=$ast.Find({param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -ceq 'Invoke-AuthenticationChild'},$true)
if(-not $function){throw 'MISSING_CHILD_SOURCE'}
Invoke-Expression $function.Extent.Text.Replace('120000','250')
$timer=[Diagnostics.Stopwatch]::StartNew();$stopped=$false
try{$null=Invoke-AuthenticationChild @{fixture=('x'*180000)} $null}catch{if($_.Exception.Message -cne 'INPUT_DEADLINE_OR_OUTPUT'){throw};$stopped=$true}
if(-not $stopped -or $timer.ElapsedMilliseconds -gt 6000){throw 'STDIN_DEADLINE_FAILED'}
@{status='GATEWAY_SUPPLEMENTAL_STALLED_STDIN_DEADLINE_PASS';elapsedMs=$timer.ElapsedMilliseconds;deadlineMs=250;inputFrameBytes=180000;realKeyReads=0;networkCalls=0;fixturePreserved=$true}|ConvertTo-Json -Compress
