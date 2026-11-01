// Native write-restricted token and job. No elevation, logon or privilege enabling.
// https://learn.microsoft.com/windows/win32/api/securitybaseapi/nf-securitybaseapi-createrestrictedtoken
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using Microsoft.Win32.SafeHandles;
public sealed class Task026RestrictedProcess : IDisposable {
  [StructLayout(LayoutKind.Sequential)] struct SA { public IntPtr Sid; public uint Attributes; }
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct SI {
    public int cb; public string reserved, desktop, title; public uint x,y,xs,ys,xc,yc,fill,flags;
    public ushort show, reserved2; public IntPtr reservedPtr, input, output, error;
  }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr process, thread; public uint pid, tid; }
  [StructLayout(LayoutKind.Sequential)] struct SIX { public SI startup; public IntPtr attributes; }
  [StructLayout(LayoutKind.Sequential)] struct SecurityAttributes { public int length; public IntPtr descriptor; [MarshalAs(UnmanagedType.Bool)] public bool inherit; }
  [StructLayout(LayoutKind.Sequential)] struct FILEINFO {
    public uint attributes; public System.Runtime.InteropServices.ComTypes.FILETIME creation,access,write;
    public uint volume, sizeHigh,sizeLow,links,indexHigh,indexLow;
  }
  [DllImport("advapi32",SetLastError=true)] static extern bool OpenProcessToken(IntPtr p,uint rights,out IntPtr t);
  [DllImport("advapi32",SetLastError=true)] static extern bool CreateRestrictedToken(IntPtr t,uint flags,uint dc,IntPtr ds,uint pc,IntPtr ps,uint sc,ref SA sid,out IntPtr r);
  [DllImport("advapi32",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool ConvertStringSidToSid(string s,out IntPtr p);
  [DllImport("advapi32",SetLastError=true)] static extern bool ImpersonateLoggedOnUser(IntPtr t);
  [DllImport("advapi32",SetLastError=true)] static extern bool RevertToSelf();
  [DllImport("advapi32",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcessAsUser(IntPtr t,string app,StringBuilder cmd,IntPtr pa,IntPtr ta,bool inherit,uint flags,IntPtr env,string cwd,ref SIX si,out PI pi);
  [DllImport("kernel32",SetLastError=true)] static extern bool CreatePipe(out IntPtr read,out IntPtr write,ref SecurityAttributes sa,uint size);
  [DllImport("kernel32",SetLastError=true)] static extern bool SetHandleInformation(IntPtr h,uint mask,uint flags);
  [DllImport("kernel32",SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,uint flags,ref IntPtr size);
  [DllImport("kernel32",SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr attribute,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
  [DllImport("kernel32")] static extern void DeleteProcThreadAttributeList(IntPtr list);
  [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true,EntryPoint="CreateFileW")] static extern IntPtr CreateInputFile(string f,uint access,uint share,ref SecurityAttributes sa,uint creation,uint flags,IntPtr template);
  [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32",SetLastError=true)] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32")] static extern IntPtr LocalFree(IntPtr h);
  [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateFile(string f,uint access,uint share,IntPtr sa,uint creation,uint flags,IntPtr template);
  [DllImport("kernel32",SetLastError=true)] static extern bool GetFileInformationByHandle(IntPtr h,out FILEINFO i);
  [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr a,string n);
  [DllImport("kernel32",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr j,int kind,IntPtr p,uint size);
  [DllImport("kernel32",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr j,IntPtr p);
  [DllImport("kernel32",SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr j,int kind,IntPtr p,uint size,IntPtr returned);
  [DllImport("kernel32",SetLastError=true)] static extern IntPtr OpenProcess(uint access,bool inherit,uint pid);
  [DllImport("kernel32",SetLastError=true)] static extern bool IsProcessInJob(IntPtr process,IntPtr job,out bool member);
  [DllImport("kernel32",SetLastError=true)] static extern uint ResumeThread(IntPtr t);
  [DllImport("kernel32",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr h,uint ms);
  [DllImport("kernel32",SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr p,out uint exit);
  [DllImport("kernel32",SetLastError=true)] static extern bool TerminateProcess(IntPtr p,uint exit);
  [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateDirectory(string p,IntPtr security);
  IntPtr token, sid;
  public string Phase { get; private set; }
  public int? LastExitCode { get; private set; }
  public string LastExitHex { get { return LastExitCode.HasValue ? "0x"+unchecked((uint)LastExitCode.Value).ToString("X8") : null; } }
  public uint? WaitResult { get; private set; }
  public int? LastWin32Error { get; private set; }
  public bool JobAssigned { get; private set; }
  public bool JobClosed { get; private set; }
  public string Stdout { get; private set; }
  public string Stderr { get; private set; }
  public long StdoutBytes { get; private set; }
  public long StderrBytes { get; private set; }
  public bool CaptureComplete { get; private set; }
  public int ObservedDescendants { get; private set; }
  public bool DescendantsTerminated { get; private set; }
  // One-factor diagnostic: inherit the parent's console instead of CREATE_NO_WINDOW.
  // Suspended creation, Unicode environment and STARTUPINFOEX remain unchanged.
  public const uint CreationFlags = 0x00080404;
  sealed class Capture {
    public Thread Worker; public long Count; public string Text=""; public bool Complete;
    public Capture(IntPtr handle) {
      Worker=new Thread(()=>{
        try {using(var stream=new FileStream(new SafeFileHandle(handle,true),FileAccess.Read))using(var kept=new MemoryStream()) {
          byte[] buffer=new byte[4096];int n;
          while((n=stream.Read(buffer,0,buffer.Length))>0){Count+=n;int take=Math.Min(n,16384-(int)kept.Length);if(take>0)kept.Write(buffer,0,take);}
          Text=Encoding.UTF8.GetString(kept.ToArray());Complete=true;
        }}catch {Complete=false;}
      });Worker.IsBackground=true;Worker.Start();
    }
  }
  List<IntPtr> leases = new List<IntPtr>();
  static void Check(bool value) { if(!value) throw new Win32Exception(Marshal.GetLastWin32Error()); }
  public Task026RestrictedProcess(string restrictingSid) {
    IntPtr original=IntPtr.Zero;
    try {
      Check(ConvertStringSidToSid(restrictingSid,out sid));
      Check(OpenProcessToken(GetCurrentProcess(),0x000B,out original)); // query, duplicate, assign-primary
      SA s=new SA {Sid=sid,Attributes=0};
      Check(CreateRestrictedToken(original,0x9,0,IntPtr.Zero,0,IntPtr.Zero,1,ref s,out token)); // disable max privilege + WRITE_RESTRICTED
    } catch { Dispose(); throw; }
    finally { if(original!=IntPtr.Zero) CloseHandle(original); }
  }
  public void HoldDirectory(string path) {
    IntPtr h=CreateFile(path,0x80,3,IntPtr.Zero,3,0x02200000,IntPtr.Zero); // attributes, backup + open reparse, no delete share
    Check(h!=new IntPtr(-1));
    FILEINFO i;
    if(!GetFileInformationByHandle(h,out i) || (i.attributes & 0x400)!=0 || (i.attributes & 0x10)==0) { CloseHandle(h); throw new InvalidOperationException("DIRECTORY_REPARSE_OR_TYPE"); }
    leases.Add(h);
  }
  public void HoldSource(string path) {
    IntPtr h=CreateFile(path,0x80000080,1,IntPtr.Zero,3,0x00200000,IntPtr.Zero);
    Check(h!=new IntPtr(-1)); FILEINFO i;
    if(!GetFileInformationByHandle(h,out i) || (i.attributes & 0x410)!=0 || i.links!=1) {CloseHandle(h);throw new InvalidOperationException("SOURCE_REPARSE_TYPE_OR_HARDLINK");}
    leases.Add(h);
  }
  public static void ClaimDirectory(string path) { Check(CreateDirectory(path,IntPtr.Zero)); }
  public bool DeniesWrite(string existing,bool directory) {
    Check(ImpersonateLoggedOnUser(token));
    IntPtr h=IntPtr.Zero; int error=0;
    try { h=CreateFile(existing,2,7,IntPtr.Zero,3,directory?0x02200000u:0x00200000u,IntPtr.Zero); error=Marshal.GetLastWin32Error(); }
    finally { if(h!=IntPtr.Zero && h!=new IntPtr(-1)) CloseHandle(h); Check(RevertToSelf()); }
    // ERROR_ACCESS_DENIED only. Missing path/sharing failures do not prove a fence.
    return h==new IntPtr(-1) && error==5;
  }
  public static void ValidateEnvironment(string[] environment) {
    if(environment==null)throw new InvalidOperationException("CHILD_ENVIRONMENT_INVALID");
    var entries=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    foreach(string item in environment){
      if(item==null||item.IndexOf('\0')>=0)throw new InvalidOperationException("CHILD_ENVIRONMENT_INVALID");
      int split=item.IndexOf('=');if(split<=0)throw new InvalidOperationException("CHILD_ENVIRONMENT_INVALID");
      string name=item.Substring(0,split);if(entries.ContainsKey(name))throw new InvalidOperationException("CHILD_ENVIRONMENT_DUPLICATE");entries.Add(name,item.Substring(split+1));
    }
    string systemRoot,windir,search;
    if(!entries.TryGetValue("SystemRoot",out systemRoot)||!entries.TryGetValue("windir",out windir)||!entries.TryGetValue("PATH",out search)||String.IsNullOrEmpty(search)||
       !String.Equals(systemRoot,windir,StringComparison.OrdinalIgnoreCase)||!String.Equals(systemRoot,Environment.GetEnvironmentVariable("SystemRoot"),StringComparison.OrdinalIgnoreCase)||!Directory.Exists(systemRoot))
      throw new InvalidOperationException("CHILD_ENVIRONMENT_INVALID");
  }
  public int Run(string executable,string arguments,string cwd,string[] environment,int timeoutMs) {
    ValidateEnvironment(environment);
    IntPtr job=IntPtr.Zero, limits=IntPtr.Zero, ui=IntPtr.Zero, env=IntPtr.Zero;
    IntPtr stdoutRead=IntPtr.Zero, stdoutWrite=IntPtr.Zero, stderrRead=IntPtr.Zero, stderrWrite=IntPtr.Zero, input=IntPtr.Zero, attributes=IntPtr.Zero, handleList=IntPtr.Zero;
    Capture outputCapture=null,errorCapture=null;bool attributesReady=false;
    var descendants=new List<IntPtr>();
    PI pi=new PI(); bool started=false;
    try {
      Phase="JOB_CREATE";
      job=CreateJobObject(IntPtr.Zero,null); Check(job!=IntPtr.Zero);
      // JOBOBJECT_EXTENDED_LIMIT_INFORMATION is 144 bytes on x64, 112 on x86.
      int size=IntPtr.Size==8?144:112; limits=Marshal.AllocHGlobal(size);
      for(int i=0;i<size;i++) Marshal.WriteByte(limits,i,0);
      Marshal.WriteInt32(limits,16,0x2000); // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
      Check(SetInformationJobObject(job,9,limits,(uint)size));
      ui=Marshal.AllocHGlobal(4); Marshal.WriteInt32(ui,0xff); Check(SetInformationJobObject(job,4,ui,4));
      Array.Sort(environment,StringComparer.OrdinalIgnoreCase);
      env=Marshal.StringToHGlobalUni(String.Join("\0",environment)+"\0\0");
      Phase="STD_HANDLE_SETUP";
      SecurityAttributes security=new SecurityAttributes {length=Marshal.SizeOf(typeof(SecurityAttributes)),inherit=true};
      Check(CreatePipe(out stdoutRead,out stdoutWrite,ref security,0));Check(SetHandleInformation(stdoutRead,1,0));
      Check(CreatePipe(out stderrRead,out stderrWrite,ref security,0));Check(SetHandleInformation(stderrRead,1,0));
      input=CreateInputFile("NUL",0x80000000,3,ref security,3,0,IntPtr.Zero);Check(input!=new IntPtr(-1));
      IntPtr attributeBytes=IntPtr.Zero;InitializeProcThreadAttributeList(IntPtr.Zero,1,0,ref attributeBytes);
      if(attributeBytes==IntPtr.Zero)throw new Win32Exception(Marshal.GetLastWin32Error());
      attributes=Marshal.AllocHGlobal(attributeBytes);Check(InitializeProcThreadAttributeList(attributes,1,0,ref attributeBytes));attributesReady=true;
      handleList=Marshal.AllocHGlobal(3*IntPtr.Size);Marshal.WriteIntPtr(handleList,0,input);Marshal.WriteIntPtr(handleList,IntPtr.Size,stdoutWrite);Marshal.WriteIntPtr(handleList,2*IntPtr.Size,stderrWrite);
      Check(UpdateProcThreadAttribute(attributes,0,new IntPtr(0x20002),handleList,new IntPtr(3*IntPtr.Size),IntPtr.Zero,IntPtr.Zero));
      SIX si=new SIX();si.startup.cb=Marshal.SizeOf(typeof(SIX));si.startup.flags=0x100;si.startup.input=input;si.startup.output=stdoutWrite;si.startup.error=stderrWrite;si.attributes=attributes;
      outputCapture=new Capture(stdoutRead);stdoutRead=IntPtr.Zero;errorCapture=new Capture(stderrRead);stderrRead=IntPtr.Zero;
      Phase="RESTRICTED_PROCESS_CREATE";
      Check(CreateProcessAsUser(token,executable,new StringBuilder("\""+executable+"\" "+arguments),IntPtr.Zero,IntPtr.Zero,true,CreationFlags,env,cwd,ref si,out pi));
      started=true;Phase="JOB_ASSIGN";Check(AssignProcessToJobObject(job,pi.process));JobAssigned=true;
      Phase="RESTRICTED_PROCESS_RESUME";
      if(ResumeThread(pi.thread)==0xffffffff) throw new Win32Exception(Marshal.GetLastWin32Error());
      uint wait=WaitForSingleObject(pi.process,(uint)timeoutMs);
      WaitResult=wait;
      if(wait==0xffffffff)throw new Win32Exception(Marshal.GetLastWin32Error());
      if(wait==258)throw new InvalidOperationException("CHILD_TIMEOUT");
      if(wait!=0)throw new InvalidOperationException("CHILD_WAIT_UNEXPECTED");
      uint result; Check(GetExitCodeProcess(pi.process,out result)); LastExitCode=(int)result; Phase="CHILD_EXIT"; return (int)result;
    } catch(Win32Exception e) {LastWin32Error=e.NativeErrorCode;throw;} finally {
      // Closing job kills descendants on timeout/failure; never repeat launch.
      if(started && pi.process!=IntPtr.Zero) { uint result; if(GetExitCodeProcess(pi.process,out result)&&result==259) TerminateProcess(pi.process,125); }
      if(JobAssigned) {
        IntPtr ids=Marshal.AllocHGlobal(8+64*IntPtr.Size);
        try {if(QueryInformationJobObject(job,3,ids,(uint)(8+64*IntPtr.Size),IntPtr.Zero)){
          int count=Marshal.ReadInt32(ids,4);
          for(int i=0;i<Math.Min(count,64);i++){
            uint pid=unchecked((uint)Marshal.ReadIntPtr(ids,8+i*IntPtr.Size).ToInt64());if(pid==pi.pid)continue;
            IntPtr h=OpenProcess(0x101000,false,pid);bool member;
            if(h!=IntPtr.Zero){if(IsProcessInJob(h,job,out member)&&member)descendants.Add(h);else CloseHandle(h);}
          }
        }}finally{Marshal.FreeHGlobal(ids);}
      }
      ObservedDescendants=descendants.Count;
      if(pi.thread!=IntPtr.Zero) CloseHandle(pi.thread); if(pi.process!=IntPtr.Zero) CloseHandle(pi.process);
      if(job!=IntPtr.Zero) JobClosed=CloseHandle(job); if(limits!=IntPtr.Zero) Marshal.FreeHGlobal(limits);
      DescendantsTerminated=descendants.Count>0&&JobClosed;
      foreach(IntPtr h in descendants){if(WaitForSingleObject(h,5000)!=0)DescendantsTerminated=false;CloseHandle(h);}
      if(ui!=IntPtr.Zero) Marshal.FreeHGlobal(ui); if(env!=IntPtr.Zero) Marshal.FreeHGlobal(env);
      foreach(IntPtr h in new[]{stdoutWrite,stderrWrite,input,stdoutRead,stderrRead})if(h!=IntPtr.Zero&&h!=new IntPtr(-1))CloseHandle(h);
      if(attributesReady)DeleteProcThreadAttributeList(attributes);if(attributes!=IntPtr.Zero)Marshal.FreeHGlobal(attributes);if(handleList!=IntPtr.Zero)Marshal.FreeHGlobal(handleList);
      bool outDone=outputCapture==null||outputCapture.Worker.Join(5000),errDone=errorCapture==null||errorCapture.Worker.Join(5000);
      Stdout=outputCapture==null?"":outputCapture.Text;Stderr=errorCapture==null?"":errorCapture.Text;
      StdoutBytes=outputCapture==null?0:outputCapture.Count;StderrBytes=errorCapture==null?0:errorCapture.Count;
      CaptureComplete=outDone&&errDone&&outputCapture!=null&&errorCapture!=null&&outputCapture.Complete&&errorCapture.Complete;
    }
  }
  public void Dispose() { foreach(IntPtr h in leases) CloseHandle(h); leases.Clear(); if(token!=IntPtr.Zero) {CloseHandle(token);token=IntPtr.Zero;} if(sid!=IntPtr.Zero){LocalFree(sid);sid=IntPtr.Zero;} }
}
