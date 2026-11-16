$ErrorActionPreference='Stop'
# Exercise the actual bounded reader from the wrapper without running restore,
# opening a key/DB, creating files, or starting a network process.
$source=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'invokeWindowsPrivateRestore.ps1'))
$match=[regex]::Match($source,"(?s)Add-Type -TypeDefinition @'\r?\n(.*?)\r?\n'@")
if(-not $match.Success -or -not $match.Groups[1].Value.Contains('class RestoreBoundedReadV1')){throw 'READER_SOURCE_NOT_FOUND'}
Add-Type -TypeDefinition $match.Groups[1].Value
$checks=[Collections.Generic.List[string]]::new()
function Check([bool]$Condition,[string]$Name){if(-not $Condition){throw ('TEST_FAILED_'+$Name)};$checks.Add($Name)}
foreach($case in @(@(4096,4096,$true,'StdoutAtLimit'),@(4097,4096,$false,'StdoutOverflowRejected'),@(1024,1024,$true,'StderrAtLimit'),@(1025,1024,$false,'StderrOverflowRejected'))) {
    $memory=[IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes(('x'*$case[0])))
    $reader=[IO.StreamReader]::new($memory)
    try {
        $task=[MyOPIc.RestoreBoundedReadV1]::Read($reader,$case[1]);$succeeded=$false;$overflow=$false
        try {$result=$task.GetAwaiter().GetResult();$succeeded=($result.Length -eq $case[0])}
        catch {$overflow=$_.Exception.ToString().Contains('RESTORE_OUTPUT_LIMIT')}
        Check (($case[2] -and $succeeded) -or (-not $case[2] -and $overflow)) $case[3]
    } finally {$reader.Dispose();$memory.Dispose()}
}
$writer=[IO.Pipes.AnonymousPipeServerStream]::new([IO.Pipes.PipeDirection]::Out,[IO.HandleInheritability]::None)
$pipe=[IO.Pipes.AnonymousPipeClientStream]::new([IO.Pipes.PipeDirection]::In,$writer.ClientSafePipeHandle)
$reader=[IO.StreamReader]::new($pipe)
try {
    $task=[MyOPIc.RestoreBoundedReadV1]::Read($reader,4096)
    Check (-not [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($task),30)) 'OpenPipeDrainReturnsAtDeadline'
    $writer.Dispose()
    Check ([Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($task),1000) -and $task.GetAwaiter().GetResult() -ceq '') 'ClosedPipeFinishesDrain'
} finally {$reader.Dispose();$pipe.Dispose();$writer.Dispose()}
[ordered]@{status='PASS';checks=$checks.Count;names=@($checks);actualKeysRead=$false;dbOpened=$false;restoreExecuted=$false;networkCalls=0;filesCreated=0}|ConvertTo-Json -Compress
