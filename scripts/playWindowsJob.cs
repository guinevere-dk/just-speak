// Windows-only child lifetime boundary for the isolated Play runner.
// No ambient environment, inherited Job handle, breakaway flag, or uncontained fallback.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32.SafeHandles;

namespace PlayIsolated
{
    public sealed class JobProcessResult
    {
        public int ExitCode { get; private set; }
        public string Stdout { get; private set; }
        public string Stderr { get; private set; }
        public uint ActiveProcessesAfterStop { get; private set; }
        internal JobProcessResult(int code, string stdout, string stderr)
        { ExitCode = code; Stdout = stdout; Stderr = stderr; ActiveProcessesAfterStop = 0; }
    }

    public sealed class JobProcessException : Exception
    {
        public string Code { get; private set; }
        public int ActiveProcessesAfterStop { get; private set; }
        public bool RootProcessExited { get; private set; }
        internal JobProcessException(string code, int active, bool exited) : base(code)
        { Code = code; ActiveProcessesAfterStop = active; RootProcessExited = exited; }
    }

    public static class JobProcessRunner
    {
        private const int CleanupTimeoutMs = 5000;
        private const uint KillOnClose = 0x2000;
        private const uint WaitObject0 = 0;
        private const uint WaitTimeout = 258;

        private static JobProcessException Error(string code)
        { return new JobProcessException("PLAY_ISOLATED_" + code, -1, false); }

        // Called before protected inputs are read. It creates no process.
        public static void CheckSupport()
        {
            using (LaunchResources resources = new LaunchResources())
            {
                try { CheckAbi(); resources.Prepare(); }
                catch (JobProcessException) { throw; }
                catch (EntryPointNotFoundException) { throw Error("JOB_UNSUPPORTED"); }
                catch (DllNotFoundException) { throw Error("JOB_UNSUPPORTED"); }
                catch (Exception) { throw Error("JOB_SETUP_FAILED"); }
            }
        }

        // The PowerShell host polls this task so its pipeline remains cancellable.
        // The worker owns the Job until Run has confirmed cleanup.
        public static Task<JobProcessResult> Start(string executable, string arguments,
            string workingDirectory, IDictionary<string, string> environment,
            int timeoutMs, int outputLimitChars, CancellationToken cancellation)
        {
            return Task.Factory.StartNew(delegate
            {
                return Run(executable, arguments, workingDirectory, environment,
                    timeoutMs, outputLimitChars, cancellation);
            }, CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default);
        }

        public static JobProcessResult Run(string executable, string arguments,
            string workingDirectory, IDictionary<string, string> environment,
            int timeoutMs, int outputLimitChars, CancellationToken cancellation)
        {
            string failure = null;
            int exitCode = -1;
            StopEvidence evidence = new StopEvidence();
            Capture stdout = null, stderr = null;
            using (LaunchResources resources = new LaunchResources())
            {
                try
                {
                    CheckAbi();
                    ValidateInputs(executable, arguments, workingDirectory, environment, timeoutMs, outputLimitChars);
                    if (cancellation.IsCancellationRequested) throw Error("CHILD_CANCELLED");
                    stdout = new Capture(outputLimitChars);
                    stderr = new Capture(outputLimitChars);
                    resources.Prepare();
                    resources.SetEnvironment(environment);
                    STARTUPINFOEX startup = new STARTUPINFOEX();
                    startup.StartupInfo.cb = (uint)Marshal.SizeOf(typeof(STARTUPINFOEX));
                    startup.StartupInfo.dwFlags = 0x100; // STARTF_USESTDHANDLES
                    startup.StartupInfo.hStdInput = resources.Input.DangerousGetHandle();
                    startup.StartupInfo.hStdOutput = resources.OutputWrite.DangerousGetHandle();
                    startup.StartupInfo.hStdError = resources.ErrorWrite.DangerousGetHandle();
                    startup.lpAttributeList = resources.Attributes;
                    StringBuilder command = new StringBuilder("\"" + executable + "\" " + arguments);
                    PROCESS_INFORMATION process;
                    bool created = Native.CreateProcessW(executable, command, IntPtr.Zero, IntPtr.Zero, true,
                        0x00080000 | 0x00000400 | 0x00000004 | 0x08000000, // EX, Unicode, suspended, no window
                        resources.EnvironmentBlock, workingDirectory, ref startup, out process);
                    resources.NativeCreated = created;
                    // Take ownership before any later operation can fail.
                    resources.OwnProcess(process);
                    resources.ReleaseLaunchMemory();
                    resources.CloseChildPipeCopies();
                    if (!created || resources.Process == null || resources.Thread == null)
                        throw Error("JOB_CREATE_FAILED");
                    bool member;
                    if (!Native.IsProcessInJob(resources.Process, resources.Job, out member) || !member)
                        throw Error("JOB_MEMBERSHIP");
                    if (cancellation.IsCancellationRequested) throw Error("CHILD_CANCELLED");
                    if (Native.ResumeThread(resources.Thread) != 1) throw Error("JOB_RESUME_FAILED");
                    resources.Resumed = true;
                    resources.Thread.Dispose();
                    resources.Thread = null;
                    Stopwatch clock = Stopwatch.StartNew();
                    while (true)
                    {
                        if (cancellation.IsCancellationRequested) throw Error("CHILD_CANCELLED");
                        if (clock.ElapsedMilliseconds >= timeoutMs) throw Error("CHILD_TIMEOUT");
                        uint wait = Native.WaitForSingleObject(resources.Process, 0);
                        if (wait == WaitObject0)
                        {
                            uint nativeExit;
                            if (!Native.GetExitCodeProcess(resources.Process, out nativeExit)) throw Error("JOB_FAILURE");
                            exitCode = unchecked((int)nativeExit);
                            break;
                        }
                        if (wait != WaitTimeout) throw Error("JOB_FAILURE");
                        bool readOut = stdout.ReadAvailable(resources.OutputRead);
                        bool readErr = stderr.ReadAvailable(resources.ErrorRead);
                        if (!readOut && !readErr) Thread.Sleep(2);
                    }
                }
                catch (JobProcessException ex) { failure = ex.Code; }
                catch (EntryPointNotFoundException) { failure = "PLAY_ISOLATED_JOB_UNSUPPORTED"; }
                catch (DllNotFoundException) { failure = "PLAY_ISOLATED_JOB_UNSUPPORTED"; }
                catch (Exception) { failure = "PLAY_ISOLATED_JOB_FAILURE"; }

                // Terminate descendants even when the direct child returned normally.
                // Never wait for pipe EOF while a descendant can still own a writer.
                if (resources.Process != null)
                {
                    evidence = Stop(resources);
                    if (!evidence.Confirmed) failure = "PLAY_ISOLATED_JOB_CLEANUP_FAILED";
                    if (failure == null)
                    {
                        try
                        {
                            Stopwatch drain = Stopwatch.StartNew();
                            while (true)
                            {
                                bool readOut = stdout.ReadAvailable(resources.OutputRead);
                                bool readErr = stderr.ReadAvailable(resources.ErrorRead);
                                if (!readOut && !readErr) break;
                                if (drain.ElapsedMilliseconds >= CleanupTimeoutMs) throw Error("JOB_PIPE_FAILED");
                            }
                            stdout.Finish();
                            stderr.Finish();
                        }
                        catch (JobProcessException ex) { failure = ex.Code; }
                        catch (Exception) { failure = "PLAY_ISOLATED_JOB_PIPE_FAILED"; }
                    }
                }
                else if (resources.NativeCreated)
                {
                    // Managed adoption failed after creation. Job close still kills the
                    // suspended child, but absence was not observed through a root handle.
                    evidence.Active = -1;
                    evidence.RootExited = false;
                    failure = "PLAY_ISOLATED_JOB_CLEANUP_FAILED";
                }
                else
                {
                    evidence.Active = 0;
                    evidence.RootExited = true;
                }
            }
            if (failure != null) throw new JobProcessException(failure, evidence.Active, evidence.RootExited);
            return new JobProcessResult(exitCode, stdout.Text, stderr.Text);
        }

        private static void ValidateInputs(string executable, string arguments, string cwd,
            IDictionary<string, string> environment, int timeout, int limit)
        {
            if (String.IsNullOrEmpty(executable) || String.IsNullOrEmpty(cwd) || arguments == null ||
                environment == null || timeout < 1 || timeout > 86400000 || limit < 1 || limit > 16777216 ||
                executable.IndexOfAny(new char[] { '\0', '"' }) >= 0 || cwd.IndexOf('\0') >= 0 ||
                arguments.IndexOf('\0') >= 0 || executable.Length + arguments.Length + 4 > 32767 ||
                !Path.IsPathRooted(executable) || !Path.IsPathRooted(cwd) ||
                executable.StartsWith(@"\\", StringComparison.Ordinal) || cwd.StartsWith(@"\\", StringComparison.Ordinal) ||
                executable.Length < 3 || cwd.Length < 3 || executable[1] != ':' || cwd[1] != ':' ||
                executable[2] != '\\' || cwd[2] != '\\')
                throw Error("JOB_INPUT");
        }

        private static void CheckAbi()
        {
            bool x64 = IntPtr.Size == 8;
            if (Environment.OSVersion.Platform != PlatformID.Win32NT || (IntPtr.Size != 4 && !x64) ||
                Marshal.SizeOf(typeof(STARTUPINFOEX)) != (x64 ? 112 : 72) ||
                Marshal.SizeOf(typeof(JOBOBJECT_BASIC_LIMIT_INFORMATION)) != (x64 ? 64 : 48) ||
                Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION)) != (x64 ? 144 : 112) ||
                Marshal.SizeOf(typeof(JOBOBJECT_BASIC_ACCOUNTING_INFORMATION)) != 48 ||
                Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES)) != (x64 ? 24 : 12))
                throw Error("JOB_UNSUPPORTED");
        }

        private struct StopEvidence
        {
            public bool Confirmed, RootExited;
            public int Active;
        }

        private static StopEvidence Stop(LaunchResources resources)
        {
            StopEvidence evidence = new StopEvidence();
            evidence.Active = -1;
            Stopwatch clock = Stopwatch.StartNew();
            bool terminationAccepted = false;
            try
            {
                terminationAccepted = Native.TerminateJobObject(resources.Job, 1);
                // A failed membership/resume check can leave an owned, suspended root outside
                // the Job. It has never run; dispose that exact process, never a discovered PID.
                if (!resources.Resumed) Native.TerminateProcess(resources.Process, 1);
                while (clock.ElapsedMilliseconds < CleanupTimeoutMs)
                {
                    JOBOBJECT_BASIC_ACCOUNTING_INFORMATION accounting;
                    uint returned;
                    bool queried = Native.QueryAccounting(resources.Job, 1, out accounting,
                        (uint)Marshal.SizeOf(typeof(JOBOBJECT_BASIC_ACCOUNTING_INFORMATION)), out returned);
                    if (queried) evidence.Active = checked((int)accounting.ActiveProcesses);
                    uint wait = Native.WaitForSingleObject(resources.Process, 0);
                    evidence.RootExited = wait == WaitObject0;
                    if (queried && returned == Marshal.SizeOf(typeof(JOBOBJECT_BASIC_ACCOUNTING_INFORMATION)) &&
                        evidence.Active == 0 && evidence.RootExited)
                    {
                        evidence.Confirmed = terminationAccepted;
                        return evidence;
                    }
                    if (wait != WaitObject0 && wait != WaitTimeout) break;
                    Thread.Sleep(5);
                }
            }
            catch (Exception) { evidence.Confirmed = false; }
            // Disposal closes the sole Job handle even if OS confirmation failed.
            return evidence;
        }

        private sealed class Capture
        {
            private readonly int limit;
            private readonly StringBuilder text = new StringBuilder();
            private readonly Decoder decoder = new UTF8Encoding(false, false).GetDecoder();
            private readonly byte[] bytes = new byte[4096];
            private readonly char[] chars = new char[4098];
            private bool ended;
            public Capture(int cap) { limit = cap; }
            public string Text { get { return text.ToString(); } }
            public bool ReadAvailable(SafeFileHandle pipe)
            {
                if (ended) return false;
                uint available, read;
                if (!Native.PeekNamedPipe(pipe, IntPtr.Zero, 0, IntPtr.Zero, out available, IntPtr.Zero))
                {
                    int error = Marshal.GetLastWin32Error();
                    if (error == 109 || error == 232) { Finish(); return false; }
                    throw Error("JOB_PIPE_FAILED");
                }
                if (available == 0) return false;
                if (!Native.ReadFile(pipe, bytes, Math.Min(available, (uint)bytes.Length), out read, IntPtr.Zero))
                {
                    int error = Marshal.GetLastWin32Error();
                    if (error == 109 || error == 232) { Finish(); return false; }
                    throw Error("JOB_PIPE_FAILED");
                }
                if (read == 0) return false;
                Append(decoder.GetChars(bytes, 0, (int)read, chars, 0, false));
                Array.Clear(bytes, 0, (int)read);
                return true;
            }
            private void Append(int count)
            {
                if (count > limit - text.Length) throw Error("CHILD_OUTPUT_LIMIT");
                text.Append(chars, 0, count);
                Array.Clear(chars, 0, count);
            }
            public void Finish()
            {
                if (ended) return;
                Append(decoder.GetChars(bytes, 0, 0, chars, 0, true));
                ended = true;
            }
        }

        private sealed class LaunchResources : IDisposable
        {
            public SafeFileHandle Job, Input, OutputRead, OutputWrite, ErrorRead, ErrorWrite, Process, Thread;
            public IntPtr Attributes, EnvironmentBlock;
            private IntPtr jobValue, handleValues;
            private int environmentBytes;
            private bool attributesInitialized;
            public bool Resumed, NativeCreated;

            public void Prepare()
            {
                Job = Native.CreateJobObjectW(IntPtr.Zero, null);
                if (Job.IsInvalid) throw Error("JOB_SETUP_FAILED");
                SetInheritance(Job, false);
                JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
                limits.BasicLimitInformation.LimitFlags = KillOnClose;
                uint size = (uint)Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
                if (!Native.SetInformationJobObject(Job, 9, ref limits, size)) throw Error("JOB_SETUP_FAILED");
                uint returned;
                if (!Native.QueryLimits(Job, 9, out limits, size, out returned) || returned != size ||
                    limits.BasicLimitInformation.LimitFlags != KillOnClose) throw Error("JOB_SETUP_FAILED");

                SECURITY_ATTRIBUTES security = new SECURITY_ATTRIBUTES();
                security.nLength = Marshal.SizeOf(typeof(SECURITY_ATTRIBUTES));
                security.bInheritHandle = true;
                Input = Native.CreateFileW("NUL", 0x80000000, 3, ref security, 3, 0x80, IntPtr.Zero);
                if (Input.IsInvalid) throw Error("JOB_SETUP_FAILED");
                if (!Native.CreatePipe(out OutputRead, out OutputWrite, ref security, 4096) ||
                    !Native.CreatePipe(out ErrorRead, out ErrorWrite, ref security, 4096)) throw Error("JOB_SETUP_FAILED");
                SetInheritance(Input, true);
                SetInheritance(OutputWrite, true);
                SetInheritance(ErrorWrite, true);
                SetInheritance(OutputRead, false);
                SetInheritance(ErrorRead, false);

                UIntPtr bytes = UIntPtr.Zero;
                bool unexpected = Native.InitializeProcThreadAttributeList(IntPtr.Zero, 2, 0, ref bytes);
                if (unexpected || Marshal.GetLastWin32Error() != 122 || bytes.ToUInt64() == 0 || bytes.ToUInt64() > 65536)
                    throw Error("JOB_UNSUPPORTED");
                Attributes = Marshal.AllocHGlobal((int)bytes.ToUInt64());
                if (!Native.InitializeProcThreadAttributeList(Attributes, 2, 0, ref bytes)) throw Error("JOB_UNSUPPORTED");
                attributesInitialized = true;
                jobValue = Marshal.AllocHGlobal(IntPtr.Size);
                Marshal.WriteIntPtr(jobValue, Job.DangerousGetHandle());
                handleValues = Marshal.AllocHGlobal(3 * IntPtr.Size);
                Marshal.WriteIntPtr(handleValues, 0, Input.DangerousGetHandle());
                Marshal.WriteIntPtr(handleValues, IntPtr.Size, OutputWrite.DangerousGetHandle());
                Marshal.WriteIntPtr(handleValues, 2 * IntPtr.Size, ErrorWrite.DangerousGetHandle());
                if (!Native.UpdateProcThreadAttribute(Attributes, 0, new UIntPtr(0x0002000D), jobValue,
                    new UIntPtr((uint)IntPtr.Size), IntPtr.Zero, IntPtr.Zero) ||
                    !Native.UpdateProcThreadAttribute(Attributes, 0, new UIntPtr(0x00020002), handleValues,
                    new UIntPtr((uint)(3 * IntPtr.Size)), IntPtr.Zero, IntPtr.Zero)) throw Error("JOB_UNSUPPORTED");
            }

            private static void SetInheritance(SafeFileHandle handle, bool inherit)
            {
                uint flags;
                if (!Native.SetHandleInformation(handle, 1, inherit ? 1U : 0U) ||
                    !Native.GetHandleInformation(handle, out flags) || ((flags & 1) != 0) != inherit)
                    throw Error("JOB_SETUP_FAILED");
            }

            public void SetEnvironment(IDictionary<string, string> source)
            {
                SortedDictionary<string, string> sorted = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                int length = 1;
                foreach (KeyValuePair<string, string> pair in source)
                {
                    if (String.IsNullOrEmpty(pair.Key) || pair.Value == null ||
                        pair.Key.IndexOfAny(new char[] { '=', '\0' }) >= 0 || pair.Value.IndexOf('\0') >= 0 ||
                        sorted.ContainsKey(pair.Key)) throw Error("JOB_INPUT");
                    length = checked(length + pair.Key.Length + pair.Value.Length + 2);
                    if (length > 32767) throw Error("JOB_INPUT");
                    sorted.Add(pair.Key, pair.Value);
                }
                char[] block = new char[Math.Max(2, length)];
                try
                {
                    int position = 0;
                    foreach (KeyValuePair<string, string> pair in sorted)
                    {
                        pair.Key.CopyTo(0, block, position, pair.Key.Length); position += pair.Key.Length;
                        block[position++] = '=';
                        pair.Value.CopyTo(0, block, position, pair.Value.Length); position += pair.Value.Length;
                        block[position++] = '\0';
                    }
                    environmentBytes = checked(block.Length * 2);
                    EnvironmentBlock = Marshal.AllocHGlobal(environmentBytes);
                    Marshal.Copy(block, 0, EnvironmentBlock, block.Length);
                }
                finally { Array.Clear(block, 0, block.Length); sorted.Clear(); }
            }

            public void OwnProcess(PROCESS_INFORMATION process)
            {
                try
                {
                    if (process.hProcess != IntPtr.Zero)
                    {
                        Process = new SafeFileHandle(process.hProcess, true);
                        process.hProcess = IntPtr.Zero;
                    }
                    if (process.hThread != IntPtr.Zero)
                    {
                        Thread = new SafeFileHandle(process.hThread, true);
                        process.hThread = IntPtr.Zero;
                    }
                }
                finally
                {
                    // Allocation failure must not leak the unwrapped native handles.
                    if (process.hThread != IntPtr.Zero) Native.CloseHandle(process.hThread);
                    if (process.hProcess != IntPtr.Zero) Native.CloseHandle(process.hProcess);
                }
            }

            public void CloseChildPipeCopies()
            {
                Close(ref Input); Close(ref OutputWrite); Close(ref ErrorWrite);
            }

            public void ReleaseLaunchMemory()
            {
                if (Attributes != IntPtr.Zero)
                {
                    if (attributesInitialized) Native.DeleteProcThreadAttributeList(Attributes);
                    Marshal.FreeHGlobal(Attributes); Attributes = IntPtr.Zero; attributesInitialized = false;
                }
                if (jobValue != IntPtr.Zero) { Marshal.FreeHGlobal(jobValue); jobValue = IntPtr.Zero; }
                if (handleValues != IntPtr.Zero) { Marshal.FreeHGlobal(handleValues); handleValues = IntPtr.Zero; }
                if (EnvironmentBlock != IntPtr.Zero)
                {
                    for (int i = 0; i < environmentBytes; i++) Marshal.WriteByte(EnvironmentBlock, i, 0);
                    Marshal.FreeHGlobal(EnvironmentBlock); EnvironmentBlock = IntPtr.Zero;
                }
            }

            private static void Close(ref SafeFileHandle handle)
            { if (handle != null) { handle.Dispose(); handle = null; } }

            public void Dispose()
            {
                try { ReleaseLaunchMemory(); }
                catch (Exception) { throw Error("JOB_CLEANUP_FAILED"); }
                finally
                {
                    // Sole Job handle: owner crash/disposal kills every assigned descendant.
                    Close(ref Job);
                    Close(ref Thread); Close(ref Process);
                    CloseChildPipeCopies(); Close(ref OutputRead); Close(ref ErrorRead);
                }
            }
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct SECURITY_ATTRIBUTES
        { public int nLength; public IntPtr lpSecurityDescriptor; [MarshalAs(UnmanagedType.Bool)] public bool bInheritHandle; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct STARTUPINFO
        {
            public uint cb; public IntPtr lpReserved, lpDesktop, lpTitle;
            public uint dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public ushort wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct STARTUPINFOEX { public STARTUPINFO StartupInfo; public IntPtr lpAttributeList; }
        [StructLayout(LayoutKind.Sequential)]
        private struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public uint dwProcessId, dwThreadId; }
        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_LIMIT_INFORMATION
        {
            public long PerProcessUserTimeLimit, PerJobUserTimeLimit; public uint LimitFlags;
            public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize; public uint ActiveProcessLimit;
            public UIntPtr Affinity; public uint PriorityClass, SchedulingClass;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct IO_COUNTERS
        { public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount, ReadTransferCount, WriteTransferCount, OtherTransferCount; }
        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
        {
            public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation; public IO_COUNTERS IoInfo;
            public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct JOBOBJECT_BASIC_ACCOUNTING_INFORMATION
        {
            public long TotalUserTime, TotalKernelTime, ThisPeriodTotalUserTime, ThisPeriodTotalKernelTime;
            public uint TotalPageFaultCount, TotalProcesses, ActiveProcesses, TotalTerminatedProcesses;
        }

        private static class Native
        {
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool CloseHandle(IntPtr handle);
            [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
            internal static extern SafeFileHandle CreateJobObjectW(IntPtr attributes, string name);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool SetInformationJobObject(SafeFileHandle job, int infoClass, ref JOBOBJECT_EXTENDED_LIMIT_INFORMATION info, uint size);
            [DllImport("kernel32.dll", EntryPoint = "QueryInformationJobObject", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool QueryLimits(SafeFileHandle job, int infoClass, out JOBOBJECT_EXTENDED_LIMIT_INFORMATION info, uint size, out uint returned);
            [DllImport("kernel32.dll", EntryPoint = "QueryInformationJobObject", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool QueryAccounting(SafeFileHandle job, int infoClass, out JOBOBJECT_BASIC_ACCOUNTING_INFORMATION info, uint size, out uint returned);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool TerminateJobObject(SafeFileHandle job, uint code);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool IsProcessInJob(SafeFileHandle process, SafeFileHandle job, [MarshalAs(UnmanagedType.Bool)] out bool member);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool SetHandleInformation(SafeFileHandle handle, uint mask, uint flags);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool GetHandleInformation(SafeFileHandle handle, out uint flags);
            [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
            internal static extern SafeFileHandle CreateFileW(string path, uint access, uint share, ref SECURITY_ATTRIBUTES security, uint creation, uint flags, IntPtr template);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool CreatePipe(out SafeFileHandle read, out SafeFileHandle write, ref SECURITY_ATTRIBUTES security, uint size);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool InitializeProcThreadAttributeList(IntPtr list, uint count, uint flags, ref UIntPtr bytes);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, UIntPtr attribute, IntPtr value, UIntPtr bytes, IntPtr previous, IntPtr returned);
            [DllImport("kernel32.dll")]
            internal static extern void DeleteProcThreadAttributeList(IntPtr list);
            [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool CreateProcessW(string application, StringBuilder command, IntPtr processAttributes, IntPtr threadAttributes,
                [MarshalAs(UnmanagedType.Bool)] bool inherit, uint flags, IntPtr environment, string directory, ref STARTUPINFOEX startup, out PROCESS_INFORMATION process);
            [DllImport("kernel32.dll", SetLastError = true)]
            internal static extern uint ResumeThread(SafeFileHandle thread);
            [DllImport("kernel32.dll", SetLastError = true)]
            internal static extern uint WaitForSingleObject(SafeFileHandle handle, uint milliseconds);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool GetExitCodeProcess(SafeFileHandle process, out uint code);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool TerminateProcess(SafeFileHandle process, uint code);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool PeekNamedPipe(SafeFileHandle pipe, IntPtr buffer, uint size, IntPtr read, out uint available, IntPtr left);
            [DllImport("kernel32.dll", SetLastError = true)] [return: MarshalAs(UnmanagedType.Bool)]
            internal static extern bool ReadFile(SafeFileHandle pipe, byte[] buffer, uint size, out uint read, IntPtr overlapped);
        }
    }
}
