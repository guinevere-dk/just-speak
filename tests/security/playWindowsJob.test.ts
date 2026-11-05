import {join} from 'path';
import {JobCaseResult,JobFixture,jobCanary,prepareJobFixture} from '../helpers/playWindowsJobFixture';

const windows=process.platform==='win32'?describe:describe.skip;
jest.setTimeout(60000);
windows('Windows Job process containment with synthetic descendants',()=>{
  let fixture:JobFixture;
  beforeAll(()=>{fixture=prepareJobFixture(process.env.VERORY_TEST_POWERSHELL_EXE??join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe'));});
  afterAll(()=>{expect(fixture?.assertSourceUnchanged()).toBe(true);});
  const run=(scenario:string)=>{
    const execution=fixture.run(scenario);
    expect(execution.status).toBe(0);expect(execution.output).not.toContain(jobCanary);expect(execution.result).not.toBeNull();
    return execution.result!;
  };
  const noResidual=(result:JobCaseResult,expectChain=true,requireImmediate=true)=>{
    expect(result.EmergencyOwnedCleanup).toBe(0);if(requireImmediate)expect(result.AliveAtReturn).toBe(0);
    expect(result.AliveAfterGrace).toBe(0);expect(result.HeartbeatChanges).toBe(0);
    expect(result.FinalUnconfirmedProcesses).toBe(0);expect(result.UnobservedIdentities).toBe(0);
    if(expectChain){expect(result.Ready).toBe(true);expect(result.StartedCount).toBe(3);expect(result.IdentityFileCount).toBe(3);}
  };
  test('preflight checks the running shell ABI without launching any child',()=>{
    const result=run('support');expect(result.Code).toBe('SUPPORT_OK');expect([4,8]).toContain(result.PointerSize);
    expect(result.ActiveProcessesAfterStop).toBe(0);expect(result.StartedCount).toBe(0);
  });
  test('normal fake Gradle, Java and grandchild complete with an empty Job',()=>{
    const result=run('normal');expect(result.Code).toBe('COMPLETED');expect(result.ExitCode).toBe(0);
    expect(result.ActiveProcessesAfterStop).toBe(0);expect(result.CanaryCaptured).toBe(true);noResidual(result);
  });
  test.each([['timeout','PLAY_ISOLATED_CHILD_TIMEOUT'],['stdout','PLAY_ISOLATED_CHILD_OUTPUT_LIMIT'],['stderr','PLAY_ISOLATED_CHILD_OUTPUT_LIMIT'],['cancel','PLAY_ISOLATED_CHILD_CANCELLED']])('%s stops every owned descendant before returning', (scenario,code)=>{
    const result=run(scenario);expect(result.Code).toBe(code);expect(result.ActiveProcessesAfterStop).toBe(0);expect(result.RootProcessExited).toBe(true);noResidual(result);
  });
  test('normal direct-child exit terminates Java and grandchild holding inherited output pipes',()=>{
    const result=run('parent-exit');expect(result.Code).toBe('COMPLETED');expect(result.ExitCode).toBe(0);
    expect(result.ActiveProcessesAfterStop).toBe(0);noResidual(result);
  });
  test('stopping an actual production PowerShell pipeline cancels its worker while the host stays alive',()=>{
    const result=run('pipeline-stop');expect(result.Code).toBe('PIPELINE_STOPPED');noResidual(result);
    expect(result.ElapsedMilliseconds).toBeLessThan(20000);
  });
  test.each(['force-kill','crash'])('%s of the wrapper host closes its Job and boundedly stops descendants',scenario=>{
    const result=run(scenario);expect(result.Code).toBe('OWNER_EXITED');expect(result.RootProcessExited).toBe(true);noResidual(result,true,false);
  });
  test('an explicitly inheritable parent event is excluded from the child handle list',()=>{
    const result=run('handle');expect(result.Code).toBe('COMPLETED');expect(result.InheritanceAttempted).toBe(true);expect(result.InheritedEventSignaled).toBe(false);noResidual(result);
  });
  test('a child cannot use CREATE_BREAKAWAY_FROM_JOB to escape containment',()=>{
    const result=run('breakaway');expect(result.Code).toBe('COMPLETED');expect(result.BreakawayAttempted).toBe(true);expect(result.BreakawaySucceeded).toBe(false);noResidual(result);
  });
  test.each(['unsupported','create-failure'])('copied native %s boundary fails before any synthetic process starts',scenario=>{
    const result=run(scenario);expect(result.Code).toBe('PLAY_ISOLATED_JOB_UNSUPPORTED');expect(result.StartedCount).toBe(0);expect(result.IdentityFileCount).toBe(0);expect(result.Ready).toBe(false);noResidual(result,false);
  });
  test('compatible nesting retains containment inside an existing test-owned Job',()=>{
    const result=run('nested-compatible');expect(result.OuterJobConfigured).toBe(true);expect(result.Code).toBe('COMPLETED');expect(result.ActiveProcessesAfterStop).toBe(0);noResidual(result);
  });
  test('a restrictive outer Job rejects child creation without resuming a child',()=>{
    const result=run('nested-restrictive');expect(result.OuterJobConfigured).toBe(true);expect(result.Code).toBe('PLAY_ISOLATED_JOB_CREATE_FAILED');expect(result.StartedCount).toBe(0);expect(result.IdentityFileCount).toBe(0);noResidual(result,false);
  });
  test.each(['cleanup-query-failure','cleanup-terminate-failure'])('%s reports unconfirmed cleanup while Job close boundedly stops held descendants',scenario=>{
    const result=run(scenario);expect(result.Code).toBe('PLAY_ISOLATED_JOB_CLEANUP_FAILED');expect(result.ActiveProcessesAfterStop).toBe(-1);
    expect(result.Ready).toBe(true);expect(result.StartedCount).toBe(3);expect(result.IdentityFileCount).toBe(3);
    expect(result.AliveAfterGrace).toBe(0);expect(result.HeartbeatChanges).toBe(0);expect(result.EmergencyOwnedCleanup).toBe(0);
    expect(result.ElapsedMilliseconds).toBeLessThan(15000);
  });
  test('repeated executions close Job, process, thread and pipe handles',()=>{
    const result=run('leak');expect(result.Code).toBe('COMPLETED');expect(result.ActiveProcessesAfterStop).toBe(0);expect(result.HandleDelta).toBeLessThanOrEqual(2);
    expect(result.HandleWindowDeltas).toHaveLength(3);for(const delta of result.HandleWindowDeltas)expect(delta).toBeLessThanOrEqual(2);
    expect(result.HandleHighWaterDelta).toBeLessThanOrEqual(2);
  });
});
