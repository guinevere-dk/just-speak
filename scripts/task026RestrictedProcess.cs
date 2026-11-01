// Native write-restricted token and job. No elevation, logon or privilege enabling.
// https://learn.microsoft.com/windows/win32/api/securitybaseapi/nf-securitybaseapi-createrestrictedtoken
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Collections.Generic;
public sealed class Task026RestrictedProcess : IDisposable {
  [StructLayout(LayoutKind.Sequential)] struct SA { public IntPtr Sid; public uint Attributes; }
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct SI {
    public int cb; public string reserved, desktop, title; public uint x,y,xs,ys,xc,yc,fill,flags;
    public ushort show, reserved2; public IntPtr reservedPtr, input, output, error;
  }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr process, thread; public uint pid, tid; }
  [StructLayout(LayoutKind.Sequential)] struct FILEINFO {
    public uint attributes; public System.Runtime.InteropServices.ComTypes.FILETIME creation,access,write;
    public uint volume, sizeHigh,sizeLow,links,indexHigh,indexLow;
  }
  [DllImport("advapi32",SetLastError=true)] static extern bool OpenProcessToken(IntPtr p,uint rights,out IntPtr t);
  [DllImport("advapi32",SetLastError=true)] static extern bool CreateRestrictedToken(IntPtr t,uint flags,uint dc,IntPtr ds,uint pc,IntPtr ps,uint sc,ref SA sid,out IntPtr r);
  [DllImport("advapi32",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool ConvertStringSidToSid(string s,out IntPtr p);
  [DllImport("advapi32",SetLastError=true)] static extern bool ImpersonateLoggedOnUser(IntPtr t);
  [DllImport("advapi32",SetLastError=true)] static extern bool RevertToSelf();
  [DllImport("advapi32",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcessAsUser(IntPtr t,string app,StringBuilder cmd,IntPtr pa,IntPtr ta,bool inherit,uint flags,IntPtr env,string cwd,ref SI si,out PI pi);
  [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32",SetLastError=true)] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32")] static extern IntPtr LocalFree(IntPtr h);
  [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateFile(string f,uint access,uint share,IntPtr sa,uint creation,uint flags,IntPtr template);
  [DllImport("kernel32",SetLastError=true)] static extern bool GetFileInformationByHandle(IntPtr h,out FILEINFO i);
  [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr a,string n);
  [DllImport("kernel32",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr j,int kind,IntPtr p,uint size);
  [DllImport("kernel32",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr j,IntPtr p);
  [DllImport("kernel32",SetLastError=true)] static extern uint ResumeThread(IntPtr t);
  [DllImport("kernel32",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr h,uint ms);
  [DllImport("kernel32",SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr p,out uint exit);
  [DllImport("kernel32",SetLastError=true)] static extern bool TerminateProcess(IntPtr p,uint exit);
  [DllImport("kernel32",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateDirectory(string p,IntPtr security);
  IntPtr token, sid;
  public string Phase { get; private set; }
  public int? LastExitCode { get; private set; }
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
  public int Run(string executable,string arguments,string cwd,string[] environment,int timeoutMs) {
    IntPtr job=IntPtr.Zero, limits=IntPtr.Zero, ui=IntPtr.Zero, env=IntPtr.Zero;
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
      SI si=new SI(); si.cb=Marshal.SizeOf(typeof(SI));
      Phase="RESTRICTED_PROCESS_CREATE";
      Check(CreateProcessAsUser(token,executable,new StringBuilder("\""+executable+"\" "+arguments),IntPtr.Zero,IntPtr.Zero,false,0x08000404,env,cwd,ref si,out pi));
      started=true; Check(AssignProcessToJobObject(job,pi.process));
      Phase="RESTRICTED_PROCESS_RESUME";
      if(ResumeThread(pi.thread)==0xffffffff) throw new Win32Exception(Marshal.GetLastWin32Error());
      uint wait=WaitForSingleObject(pi.process,(uint)timeoutMs);
      if(wait!=0) throw new InvalidOperationException("CHILD_TIMEOUT_OR_WAIT_FAILED");
      uint result; Check(GetExitCodeProcess(pi.process,out result)); LastExitCode=(int)result; Phase="CHILD_EXIT"; return (int)result;
    } finally {
      // Closing job kills descendants on timeout/failure; never repeat launch.
      if(started && pi.process!=IntPtr.Zero) { uint result; if(GetExitCodeProcess(pi.process,out result)&&result==259) TerminateProcess(pi.process,125); }
      if(pi.thread!=IntPtr.Zero) CloseHandle(pi.thread); if(pi.process!=IntPtr.Zero) CloseHandle(pi.process);
      if(job!=IntPtr.Zero) CloseHandle(job); if(limits!=IntPtr.Zero) Marshal.FreeHGlobal(limits);
      if(ui!=IntPtr.Zero) Marshal.FreeHGlobal(ui); if(env!=IntPtr.Zero) Marshal.FreeHGlobal(env);
    }
  }
  public void Dispose() { foreach(IntPtr h in leases) CloseHandle(h); leases.Clear(); if(token!=IntPtr.Zero) {CloseHandle(token);token=IntPtr.Zero;} if(sid!=IntPtr.Zero){LocalFree(sid);sid=IntPtr.Zero;} }
}
