import {createHash} from 'crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'fs';
import {dirname,join,resolve} from 'path';
import {spawnSync} from 'child_process';

export const jobCanary='SYNTHETIC_JOB_CANARY_NO_REAL_CREDENTIAL';
const digest=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');

// A native .NET fixture avoids Node's implicit child Job. Every role expires on
// its own after 25 seconds; unexpected breakaway success is immediately stopped
// using the returned handle and still fails the test. No process-name/PID sweep.
const fakeChainSource=String.raw`
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
class FakeChain {
  static Timer watchdog,heartbeat;
  static string role,scenario,root,token;
  static string Q(string s) { return "\""+s+"\""; }
  static string Self { get { return Process.GetCurrentProcess().MainModule.FileName; } }
  static Process Child(string next) {
    return Process.Start(new ProcessStartInfo(Self,Q(next)+" "+Q(scenario)+" "+Q(root)+" "+Q(token)) { UseShellExecute=false,CreateNoWindow=true });
  }
  static void WriteOnce(string file,string text) {
    using(var stream=new FileStream(Path.Combine(root,file),FileMode.CreateNew,FileAccess.Write,FileShare.Read))
    using(var writer=new StreamWriter(stream)) writer.Write(text);
  }
  static bool Await(string file,int milliseconds) {
    var watch=Stopwatch.StartNew();while(watch.ElapsedMilliseconds<milliseconds){if(File.Exists(Path.Combine(root,file)))return true;Thread.Sleep(10);}return false;
  }
  static int Main(string[] args) {
    if(args.Length!=4)return 118;
    role=args[0];scenario=args[1];root=args[2];token=args[3];
    watchdog=new Timer(delegate { Environment.Exit(124); },null,25000,Timeout.Infinite);
    var current=Process.GetCurrentProcess();
    WriteOnce(role+".identity",current.Id+"|"+current.StartTime.ToUniversalTime().Ticks+"|"+token);
    heartbeat=new Timer(delegate { try { File.AppendAllText(Path.Combine(root,role+".beat"),token+"|"+Environment.GetEnvironmentVariable("SYNTHETIC_JOB_CANARY")+"\n"); } catch(IOException) {} },null,0,50);
    if(role=="leaf"){Console.WriteLine("synthetic-leaf");return 0;}
    Process child=null;if(role=="gradle")child=Child("java");else if(role=="java")child=Child("grandchild");
    if(!Await("observed",12000))return 119;
    if(role=="gradle"&&scenario=="handle"){
      long value;bool accepted=long.TryParse(Environment.GetEnvironmentVariable("SYNTHETIC_INHERIT_HANDLE"),out value)&&SetEvent(new IntPtr(value));
      WriteOnce("handle-result",accepted?"1":"0");
    }
    if(role=="gradle"&&scenario=="breakaway"){
      var startup=new STARTUPINFO();startup.cb=Marshal.SizeOf(typeof(STARTUPINFO));PROCESS_INFORMATION information;
      var command=new StringBuilder(Q(Self)+" "+Q("escaped")+" "+Q("hold")+" "+Q(root)+" "+Q(token));
      bool created=CreateProcessW(Self,command,IntPtr.Zero,IntPtr.Zero,false,0x01000000|0x08000000,IntPtr.Zero,root,ref startup,out information);
      WriteOnce("breakaway-result",created?"1":"0");
      if(created){TerminateProcess(information.hProcess,125);WaitForSingleObject(information.hProcess,2000);CloseHandle(information.hThread);CloseHandle(information.hProcess);}
    }
    if(role=="gradle"&&(scenario=="stdout"||scenario=="stderr")){
      var output=scenario=="stdout"?Console.Out:Console.Error;while(true)output.WriteLine(new string('x',8192)+Environment.GetEnvironmentVariable("SYNTHETIC_JOB_CANARY"));
    }
    if(scenario=="normal"||scenario=="handle"||scenario=="breakaway"){
      Console.WriteLine(Environment.GetEnvironmentVariable("SYNTHETIC_JOB_CANARY"));
      if(child!=null){if(!child.WaitForExit(5000))return 120;child.Dispose();}else Thread.Sleep(150);
      return 0;
    }
    if(role=="gradle"&&scenario=="parent-exit")return 0;
    while(true)Thread.Sleep(100);
  }
  [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct STARTUPINFO {
    public int cb;public string lpReserved,lpDesktop,lpTitle;public int dwX,dwY,dwXSize,dwYSize,dwXCountChars,dwYCountChars,dwFillAttribute,dwFlags;public short wShowWindow,cbReserved2;public IntPtr lpReserved2,hStdInput,hStdOutput,hStdError;
  }
  [StructLayout(LayoutKind.Sequential)] struct PROCESS_INFORMATION {public IntPtr hProcess,hThread;public uint dwProcessId,dwThreadId;}
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcessW(string application,StringBuilder command,IntPtr processAttributes,IntPtr threadAttributes,bool inherit,uint flags,IntPtr environment,string directory,ref STARTUPINFO startup,out PROCESS_INFORMATION information);
  [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetEvent(IntPtr handle);
  [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateProcess(IntPtr handle,uint code);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
}
`;

// Compiled in the selected PowerShell runtime together with the real production
// helper. The observer accepts only identities with this case's random token and
// matching creation time, then retains process handles before allowing exit.
const probeSource=String.raw`
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using PlayIsolated;
namespace PlayJobTest {
  public sealed class Result {
    public string Code="",Runtime="";public int PointerSize,ExitCode=-1,StartedCount,IdentityFileCount,UnobservedIdentities,FinalUnconfirmedProcesses,AliveAtReturn,AliveAfterGrace,HeartbeatChanges,EmergencyOwnedCleanup,HandleDelta,HandleHighWaterDelta,ElapsedMilliseconds;
    public int[] HandleWindowDeltas=new int[0];
    public int ActiveProcessesAfterStop=-1;public bool Ready,RootProcessExited,InheritedEventSignaled,InheritanceAttempted,BreakawayAttempted,BreakawaySucceeded,CanaryCaptured,OuterJobConfigured;
  }
  public static class Probe {
    static readonly List<IntPtr> OuterJobs=new List<IntPtr>();
    static string Q(string value){return "\""+value+"\"";}
    static Dictionary<string,string> EnvironmentFor(string root,string canary){
      return new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase){
        {"SystemRoot",Environment.GetEnvironmentVariable("SystemRoot")},{"WINDIR",Environment.GetEnvironmentVariable("SystemRoot")},
        {"TEMP",root},{"TMP",root},{"SYNTHETIC_JOB_CANARY",canary}};
    }
    static string ErrorCode(Exception exception){var match=Regex.Match(exception.Message,"PLAY_ISOLATED_[A-Z_]+");return match.Success?match.Value:"TEST_UNEXPECTED_"+exception.GetType().Name;}
    public sealed class Observer:IDisposable {
      readonly string root,token;readonly Dictionary<string,Process> owned=new Dictionary<string,Process>();readonly Thread thread;
      volatile bool stop;public volatile bool Ready;
      public Observer(string directory,string identity){root=directory;token=identity;thread=new Thread(Watch);thread.IsBackground=true;thread.Start();}
      void Watch(){
        while(!stop){
          foreach(var role in new[]{"gradle","java","grandchild"}){
            lock(owned){if(owned.ContainsKey(role))continue;}
            var file=Path.Combine(root,role+".identity");if(!File.Exists(file))continue;
            Process process=null;
            try {var parts=File.ReadAllText(file).Split('|');int pid;long ticks;
              if(parts.Length!=3||parts[2]!=token||!int.TryParse(parts[0],out pid)||!long.TryParse(parts[1],out ticks))continue;
              process=Process.GetProcessById(pid);var handle=process.Handle;
              if(process.StartTime.ToUniversalTime().Ticks!=ticks){process.Dispose();continue;}
              lock(owned){owned.Add(role,process);}process=null;
            }catch(ArgumentException){}catch(InvalidOperationException){}catch(IOException){}catch(System.ComponentModel.Win32Exception){}
            finally{if(process!=null)process.Dispose();}
          }
          lock(owned){if(owned.Count==3&&!Ready){File.WriteAllText(Path.Combine(root,"observed"),token);Ready=true;}}
          Thread.Sleep(10);
        }
      }
      public bool WaitReady(int milliseconds){var watch=Stopwatch.StartNew();while(watch.ElapsedMilliseconds<milliseconds){if(Ready)return true;Thread.Sleep(10);}return false;}
      List<Process> Snapshot(){lock(owned)return new List<Process>(owned.Values);}
      Dictionary<string,long> Beats(){var result=new Dictionary<string,long>();foreach(var role in new[]{"gradle","java","grandchild"}){var file=Path.Combine(root,role+".beat");result[role]=File.Exists(file)?new FileInfo(file).Length:0;}return result;}
      public void Finish(Result result,bool ownerWasKilled){
        stop=true;thread.Join(1000);var processes=Snapshot();result.StartedCount=processes.Count;result.Ready=Ready;
        foreach(var role in new[]{"gradle","java","grandchild","escaped"})if(File.Exists(Path.Combine(root,role+".identity")))result.IdentityFileCount++;
        result.UnobservedIdentities=Math.Max(0,result.IdentityFileCount-processes.Count);
        foreach(var process in processes)if(!process.HasExited)result.AliveAtReturn++;
        var deadline=DateTime.UtcNow.AddMilliseconds(3000);
        foreach(var process in processes){var remaining=(int)Math.Max(0,(deadline-DateTime.UtcNow).TotalMilliseconds);if(!process.HasExited)process.WaitForExit(remaining);}
        foreach(var process in processes)if(!process.HasExited)result.AliveAfterGrace++;
        var before=Beats();Thread.Sleep(150);var after=Beats();foreach(var role in before.Keys)if(before[role]!=after[role])result.HeartbeatChanges++;
        // Only already-held handles for this case may be stopped on a FAILED
        // cleanup assertion. This count must be zero in every passing test.
        foreach(var process in processes)if(!process.HasExited){result.EmergencyOwnedCleanup++;TerminateProcess(process.Handle,126);process.WaitForExit(2000);}
        foreach(var process in processes)if(!process.HasExited)result.FinalUnconfirmedProcesses++;
        // Preserve the immediate observation even after abrupt owner death.
        // Such cases separately require absence within the bounded grace period.
      }
      public void Dispose(){stop=true;thread.Join(1000);foreach(var process in Snapshot())process.Dispose();}
    }
    public static Result Run(string scenario,string executable,string root,string token,string canary,string shell,string supervisor){
      var result=new Result{PointerSize=IntPtr.Size,Runtime=Environment.Version.ToString()};var watch=Stopwatch.StartNew();
      if(scenario=="support"){try{JobProcessRunner.CheckSupport();result.Code="SUPPORT_OK";result.ActiveProcessesAfterStop=0;result.RootProcessExited=true;}catch(Exception error){result.Code=ErrorCode(error);}return result;}
      if(scenario=="leak")return Leak(executable,root,token,canary);
      if(scenario=="force-kill"||scenario=="crash")return SupervisorCase(scenario,executable,root,token,canary,shell,supervisor);
      bool nested=scenario=="nested-compatible"||scenario=="nested-restrictive";
      if(nested){try{ConfigureOuterJob(scenario=="nested-restrictive");result.OuterJobConfigured=true;}catch(Exception error){result.Code=ErrorCode(error);return result;}}
      var environment=EnvironmentFor(root,canary);IntPtr inheritedEvent=IntPtr.Zero;
      if(scenario=="handle"){
        var attributes=new SECURITY_ATTRIBUTES{nLength=Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES)),bInheritHandle=true};
        inheritedEvent=CreateEvent(ref attributes,true,false,null);if(inheritedEvent==IntPtr.Zero){result.Code="TEST_EVENT_SETUP_FAILED";return result;}
        environment.Add("SYNTHETIC_INHERIT_HANDLE",inheritedEvent.ToInt64().ToString());
      }
      using(var cancellation=new CancellationTokenSource())
      using(var observer=new Observer(root,token)){
        Thread cancelThread=null;
        if(scenario=="cancel"){cancelThread=new Thread(delegate(){if(observer.WaitReady(8000)){Thread.Sleep(100);cancellation.Cancel();}});cancelThread.IsBackground=true;cancelThread.Start();}
        string childScenario=nested?"normal":scenario;
        if(scenario=="cleanup-query-failure"||scenario=="cleanup-terminate-failure")childScenario="parent-exit";
        if(scenario=="cancel"||scenario=="timeout"||scenario=="unsupported"||scenario=="create-failure")childScenario="hold";
        try{
          var completed=JobProcessRunner.Run(executable,Q("gradle")+" "+Q(childScenario)+" "+Q(root)+" "+Q(token),root,environment,scenario=="timeout"?2000:12000,4096,cancellation.Token);
          result.ExitCode=completed.ExitCode;result.ActiveProcessesAfterStop=(int)completed.ActiveProcessesAfterStop;result.RootProcessExited=true;result.Code="COMPLETED";
          result.CanaryCaptured=completed.Stdout.Contains(canary)||completed.Stderr.Contains(canary);
        }catch(JobProcessException error){result.Code=error.Code;result.ActiveProcessesAfterStop=error.ActiveProcessesAfterStop;result.RootProcessExited=error.RootProcessExited;}
        catch(Exception error){result.Code=ErrorCode(error);}
        if(cancelThread!=null){cancellation.Cancel();cancelThread.Join(500);}
        observer.Finish(result,false);
      }
      if(inheritedEvent!=IntPtr.Zero){result.InheritedEventSignaled=WaitForSingleObject(inheritedEvent,0)==0;CloseHandle(inheritedEvent);}
      result.InheritanceAttempted=File.Exists(Path.Combine(root,"handle-result"));
      var breakaway=Path.Combine(root,"breakaway-result");result.BreakawayAttempted=File.Exists(breakaway);result.BreakawaySucceeded=result.BreakawayAttempted&&File.ReadAllText(breakaway)=="1";
      result.ElapsedMilliseconds=(int)watch.ElapsedMilliseconds;return result;
    }
    public static void RunSupervisor(string scenario,string executable,string root,string token,string canary){
      if(scenario=="crash"){
        var crash=new Thread(delegate(){var watch=Stopwatch.StartNew();while(watch.ElapsedMilliseconds<15000){if(File.Exists(Path.Combine(root,"crash-now"))){TerminateProcess(new IntPtr(-1),91);return;}Thread.Sleep(10);}});
        crash.IsBackground=true;crash.Start();
      }
      try{JobProcessRunner.Run(executable,Q("gradle")+" "+Q("hold")+" "+Q(root)+" "+Q(token),root,EnvironmentFor(root,canary),20000,4096,CancellationToken.None);}catch{}
    }
    static Result SupervisorCase(string scenario,string executable,string root,string token,string canary,string shell,string script){
      var result=new Result{PointerSize=IntPtr.Size,Runtime=Environment.Version.ToString()};var watch=Stopwatch.StartNew();
      using(var observer=new Observer(root,token)){
        var start=new ProcessStartInfo(shell,"-NoProfile -NonInteractive -File "+Q(script)+" -Scenario "+Q(scenario)+" -Executable "+Q(executable)+" -Root "+Q(root)+" -Token "+Q(token)+" -Canary "+Q(canary)){UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
        using(var owner=Process.Start(start)){
          var stdout=owner.StandardOutput.ReadToEndAsync();var stderr=owner.StandardError.ReadToEndAsync();
          if(observer.WaitReady(12000)){
            if(scenario=="force-kill")TerminateProcess(owner.Handle,90);else File.WriteAllText(Path.Combine(root,"crash-now"),token);
            if(!owner.WaitForExit(5000)){result.Code="TEST_SUPERVISOR_EXIT_TIMEOUT";TerminateProcess(owner.Handle,92);owner.WaitForExit(2000);}else result.Code="OWNER_EXITED";
          }else{result.Code="TEST_CHAIN_NOT_READY";TerminateProcess(owner.Handle,93);owner.WaitForExit(2000);}
          result.RootProcessExited=owner.HasExited;observer.Finish(result,true);
          if(stdout.IsCompleted&&stderr.IsCompleted){result.CanaryCaptured=stdout.Result.Contains(canary)||stderr.Result.Contains(canary);}
        }
      }
      result.ElapsedMilliseconds=(int)watch.ElapsedMilliseconds;return result;
    }
    static Result Leak(string executable,string root,string token,string canary){
      var result=new Result{PointerSize=IntPtr.Size,Runtime=Environment.Version.ToString(),Code="COMPLETED",ActiveProcessesAfterStop=0,RootProcessExited=true};int iteration=0;
      Action run=delegate(){
        var directory=Path.Combine(root,"iteration-"+iteration++);Directory.CreateDirectory(directory);
        var completed=JobProcessRunner.Run(executable,Q("leaf")+" "+Q("normal")+" "+Q(directory)+" "+Q(token),directory,EnvironmentFor(directory,canary),5000,4096,CancellationToken.None);
        if(completed.ActiveProcessesAfterStop!=0||completed.ExitCode!=0)throw new Exception("TEST_LEAK_RUN_FAILED");
      };
      try{
        for(int index=0;index<3;index++)run();
        result.HandleWindowDeltas=new int[3];
        using(var current=Process.GetCurrentProcess()){
          StabilizeHandles();int initial=current.HandleCount;
          for(int window=0;window<3;window++){
            StabilizeHandles();int baseline=current.HandleCount;
            for(int index=0;index<6;index++){run();result.HandleHighWaterDelta=Math.Max(result.HandleHighWaterDelta,current.HandleCount-baseline);}
            StabilizeHandles();result.HandleWindowDeltas[window]=current.HandleCount-baseline;
          }
          StabilizeHandles();result.HandleDelta=current.HandleCount-initial;
        }
      }catch(Exception error){result.Code=ErrorCode(error);}
      return result;
    }
    static void StabilizeHandles(){GC.Collect();GC.WaitForPendingFinalizers();GC.Collect();Thread.Sleep(50);}
    static void ConfigureOuterJob(bool restrictive){
      var job=CreateJobObject(IntPtr.Zero,null);if(job==IntPtr.Zero)throw new Exception("TEST_OUTER_JOB_SETUP_FAILED");
      var limits=new EXTENDED_LIMIT_INFORMATION();limits.BasicLimitInformation.LimitFlags=0x2000|(restrictive?0x8u:0u);limits.BasicLimitInformation.ActiveProcessLimit=restrictive?1u:0u;
      if(!SetInformationJobObject(job,9,ref limits,(uint)Marshal.SizeOf(typeof(EXTENDED_LIMIT_INFORMATION)))||!AssignProcessToJobObject(job,new IntPtr(-1))){CloseHandle(job);throw new Exception("TEST_OUTER_JOB_SETUP_FAILED");}
      OuterJobs.Add(job); // OS closes this noninheritable handle when the test host exits.
    }
    [StructLayout(LayoutKind.Sequential)] struct SECURITY_ATTRIBUTES {public int nLength;public IntPtr lpSecurityDescriptor;[MarshalAs(UnmanagedType.Bool)]public bool bInheritHandle;}
    [StructLayout(LayoutKind.Sequential)] struct BASIC_LIMIT_INFORMATION {public long PerProcessUserTimeLimit,PerJobUserTimeLimit;public uint LimitFlags;public UIntPtr MinimumWorkingSetSize,MaximumWorkingSetSize;public uint ActiveProcessLimit;public UIntPtr Affinity;public uint PriorityClass,SchedulingClass;}
    [StructLayout(LayoutKind.Sequential)] struct IO_COUNTERS {public ulong ReadOperationCount,WriteOperationCount,OtherOperationCount,ReadTransferCount,WriteTransferCount,OtherTransferCount;}
    [StructLayout(LayoutKind.Sequential)] struct EXTENDED_LIMIT_INFORMATION {public BASIC_LIMIT_INFORMATION BasicLimitInformation;public IO_COUNTERS IoInfo;public UIntPtr ProcessMemoryLimit,JobMemoryLimit,PeakProcessMemoryUsed,PeakJobMemoryUsed;}
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern IntPtr CreateJobObject(IntPtr attributes,string name);
    [DllImport("kernel32.dll",SetLastError=true)]static extern bool SetInformationJobObject(IntPtr job,int informationClass,ref EXTENDED_LIMIT_INFORMATION information,uint length);
    [DllImport("kernel32.dll",SetLastError=true)]static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
    [DllImport("kernel32.dll",SetLastError=true)]static extern bool TerminateProcess(IntPtr process,uint exitCode);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]static extern IntPtr CreateEvent(ref SECURITY_ATTRIBUTES attributes,bool manualReset,bool initialState,string name);
    [DllImport("kernel32.dll")]static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
    [DllImport("kernel32.dll")]static extern bool CloseHandle(IntPtr handle);
  }
}
`;

export interface JobCaseResult {
  Code:string;Runtime:string;PointerSize:number;ExitCode:number;StartedCount:number;IdentityFileCount:number;UnobservedIdentities:number;FinalUnconfirmedProcesses:number;
  AliveAtReturn:number;AliveAfterGrace:number;HeartbeatChanges:number;EmergencyOwnedCleanup:number;
  ActiveProcessesAfterStop:number;RootProcessExited:boolean;Ready:boolean;InheritedEventSignaled:boolean;InheritanceAttempted:boolean;
  BreakawayAttempted:boolean;BreakawaySucceeded:boolean;CanaryCaptured:boolean;OuterJobConfigured:boolean;HandleDelta:number;HandleHighWaterDelta:number;HandleWindowDeltas:number[];ElapsedMilliseconds:number;
}
export interface JobFixture {
  shell:string;sourceSha256:string;run:(scenario:string)=>{status:number|null;output:string;result:JobCaseResult|null;caseRoot:string};
  assertSourceUnchanged:()=>boolean;
}

export function prepareJobFixture(shell:string):JobFixture {
  const taskRoot=resolve('artifacts/release004-unblock-20261105/job-tests');mkdirSync(taskRoot,{recursive:true});
  const suiteRoot=mkdtempSync(join(taskRoot,'run-'));const temp=join(suiteRoot,'temp');mkdirSync(temp);
  const productionPath=resolve('scripts/playWindowsJob.cs');const source=readFileSync(productionPath,'utf8');const sourceSha256=digest(source);
  const productionPsPath=resolve('scripts/playIsolatedPreflight.ps1'),productionPsSha256=digest(readFileSync(productionPsPath));
  const compiler=join(process.env.SystemRoot!,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  if(!existsSync(compiler))throw new Error('SYNTHETIC_CSHARP_COMPILER_UNAVAILABLE');
  const framework=dirname(compiler),chainPath=join(suiteRoot,'FakeChain.cs'),executable=join(suiteRoot,'FakeChain.exe');
  writeFileSync(chainPath,fakeChainSource);writeFileSync(join(suiteRoot,'Probe.cs'),probeSource);
  // The real PowerShell initializer rejects preloaded runner types. Its pipeline
  // test therefore loads only the observer; production loads its own pinned C#.
  const runnerStart=probeSource.indexOf('    public static Result Run('),runnerEnd=probeSource.indexOf('    static void ConfigureOuterJob(');
  if(runnerStart<0||runnerEnd<runnerStart)throw new Error('SYNTHETIC_MONITOR_BOUNDARY_INVALID');
  writeFileSync(join(suiteRoot,'Monitor.cs'),(probeSource.slice(0,runnerStart)+probeSource.slice(runnerEnd)).replace('using PlayIsolated;',''));
  const environment:NodeJS.ProcessEnv={SystemRoot:process.env.SystemRoot,WINDIR:process.env.SystemRoot,USERPROFILE:process.env.USERPROFILE,
    ComSpec:join(process.env.SystemRoot!,'System32/cmd.exe'),PATH:join(process.env.SystemRoot!,'System32'),TEMP:temp,TMP:temp,
    PSModulePath:join(dirname(shell),'Modules'),PSModuleAnalysisCachePath:join(temp,'module-analysis.cache'),POWERSHELL_TELEMETRY_OPTOUT:'1'};
  const compiled=spawnSync(compiler,['/nologo','/noconfig','/nostdlib+','/target:exe','/optimize+','/debug-',
    '/reference:'+join(framework,'mscorlib.dll'),'/reference:'+join(framework,'System.dll'),'/reference:'+join(framework,'System.Core.dll'),
    '/out:'+executable,chainPath],{encoding:'utf8',timeout:30000,env:environment,cwd:suiteRoot});
  writeFileSync(join(suiteRoot,'compile-diagnostic.txt'),String(compiled.stdout??'')+String(compiled.stderr??''));
  if(compiled.status!==0)throw new Error('SYNTHETIC_CSHARP_COMPILE_FAILED');
  let stopped=false;
  return {shell,sourceSha256,assertSourceUnchanged:()=>digest(readFileSync(productionPath,'utf8'))===sourceSha256&&digest(readFileSync(productionPsPath))===productionPsSha256,
    run:(scenario:string)=>{
      if(stopped)throw new Error('SYNTHETIC_SUITE_STOPPED_UNCONFIRMED_PROCESS_STATE');
      const caseRoot=mkdtempSync(join(suiteRoot,'case-')),token=digest(caseRoot).slice(0,32);
      let underTest=source;
      // Native entrypoint failure injection exists only in this fresh test copy.
      if(scenario==='unsupported')underTest=underTest.replace(/\bUpdateProcThreadAttribute\b/g,'SyntheticMissingUpdateProcThreadAttribute');
      if(scenario==='create-failure')underTest=underTest.replace(/\bCreateProcessW\b/g,'SyntheticMissingCreateProcessW');
      if(scenario==='cleanup-terminate-failure')underTest=underTest.replace(/\bTerminateJobObject\b/g,'SyntheticMissingTerminateJobObject');
      if(scenario==='cleanup-query-failure'){
        const accounting=/\[DllImport\("kernel32\.dll", EntryPoint = "QueryInformationJobObject", SetLastError = true\)\] \[return: MarshalAs\(UnmanagedType\.Bool\)\]\s+internal static extern bool QueryAccounting/g;
        const matches=underTest.match(accounting);if(matches?.length!==1)throw new Error('SYNTHETIC_QUERY_BOUNDARY_NOT_UNIQUE');
        underTest=underTest.replace(accounting,match=>match.replace('EntryPoint = "QueryInformationJobObject"','EntryPoint = "SyntheticMissingQueryAccounting"'));
      }
      const sourcePath=join(caseRoot,'JobUnderTest.cs');writeFileSync(sourcePath,underTest);
      const quote=(value:string)=>"'"+value.replace(/'/g,"''")+"'";
      const load=`$ErrorActionPreference='Stop'\n$env:PSModulePath=Join-Path $PSHOME 'Modules'\nAdd-Type -Path @(${quote(sourcePath)},${quote(join(suiteRoot,'Probe.cs'))})\n`;
      const supervisor=join(caseRoot,'supervisor.ps1');
      writeFileSync(supervisor,"param([string]$Scenario,[string]$Executable,[string]$Root,[string]$Token,[string]$Canary)\n"+load+"[PlayJobTest.Probe]::RunSupervisor($Scenario,$Executable,$Root,$Token,$Canary)\n");
      const driver=join(caseRoot,'driver.ps1');
      if(scenario==='pipeline-stop'){
        const fakeRepo=join(caseRoot,'repo');mkdirSync(join(fakeRepo,'android'),{recursive:true});
        const pipeline=join(caseRoot,'pipeline.ps1');
        writeFileSync(pipeline,`$ErrorActionPreference='Stop'\n. ${quote(productionPsPath)}\n$context=@{RepoRoot=${quote(fakeRepo)};Cmd=$env:ComSpec;Environment=@{SystemRoot=$env:SystemRoot;WINDIR=$env:SystemRoot;TEMP=${quote(caseRoot)};TMP=${quote(caseRoot)};SYNTHETIC_JOB_CANARY=${quote(jobCanary)}}}\nInvoke-PlayIsolatedProcess $context ${quote(executable)} @('gradle','hold',${quote(caseRoot)},${quote(token)}) @{} 20000\n`);
        writeFileSync(driver,`$ErrorActionPreference='Stop'
$env:PSModulePath=Join-Path $PSHOME 'Modules'
Add-Type -Path ${quote(join(suiteRoot,'Monitor.cs'))}
$observer=[PlayJobTest.Probe+Observer]::new(${quote(caseRoot)},${quote(token)})
$result=New-Object PlayJobTest.Result
$result.PointerSize=[IntPtr]::Size; $result.Runtime=[Environment]::Version.ToString()
$watch=[Diagnostics.Stopwatch]::StartNew()
$pipeline=[PowerShell]::Create()
$null=$pipeline.AddScript(${quote('& '+quote(pipeline))})
$invocation=$pipeline.BeginInvoke()
$stopComplete=$false
try {
  if (!$observer.WaitReady(12000)) { $result.Code='TEST_PIPELINE_CHAIN_NOT_READY' }
  else {
    $stopping=$pipeline.BeginStop($null,$null)
    if ($stopping.AsyncWaitHandle.WaitOne(8000)) {
      $pipeline.EndStop($stopping); $stopComplete=$true
      if ($pipeline.InvocationStateInfo.State.ToString() -eq 'Stopped') { $result.Code='PIPELINE_STOPPED' } else { $result.Code='TEST_PIPELINE_NOT_STOPPED' }
    } else { $result.Code='TEST_PIPELINE_STOP_TIMEOUT' }
  }
} catch { $result.Code='TEST_PIPELINE_STOP_FAILED' }
finally {
  $observer.Finish($result,$false)
  $observer.Dispose()
  if ($stopComplete -or $invocation.IsCompleted) { $pipeline.Dispose() }
}
$result.ElapsedMilliseconds=[int]$watch.ElapsedMilliseconds
$result | ConvertTo-Json -Compress
`);
      }else writeFileSync(driver,load+`$result=[PlayJobTest.Probe]::Run(${quote(scenario)},${quote(executable)},${quote(caseRoot)},${quote(token)},${quote(jobCanary)},${quote(shell)},${quote(supervisor)})\n$result | ConvertTo-Json -Compress\n`);
      const child=spawnSync(shell,['-NoProfile','-NonInteractive','-File',driver],{encoding:'utf8',timeout:45000,env:{...environment,TEMP:caseRoot,TMP:caseRoot,PSModuleAnalysisCachePath:join(caseRoot,'module-analysis.cache')},cwd:caseRoot});
      const output=String(child.stdout??'')+String(child.stderr??'');writeFileSync(join(caseRoot,'host-output.txt'),output);
      let result:JobCaseResult|null=null;try{result=JSON.parse(String(child.stdout).trim());}catch{}
      if(child.status!==0||!result||result.FinalUnconfirmedProcesses>0||result.UnobservedIdentities>0||result.EmergencyOwnedCleanup>0||result.Code.startsWith('TEST_'))stopped=true;
      if(result)writeFileSync(join(caseRoot,'result.json'),JSON.stringify({scenario,sourceSha256,result},null,2)+'\n');
      return {status:child.status,output,result,caseRoot};
    }};
}
