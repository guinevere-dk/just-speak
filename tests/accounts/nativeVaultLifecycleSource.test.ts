import { readFileSync } from 'fs';
import { resolve } from 'path';

// Source contract only. This does not replace Kotlin compilation or device background/microphone checks.
const source=readFileSync(resolve(__dirname,'../../android/app/src/main/java/com/justspeak/app/AccountVaultModule.kt'),'utf8')
  .replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'');
const between=(start:string,end:string)=>{
  const from=source.indexOf(start),to=source.indexOf(end,from+start.length);
  expect(from).toBeGreaterThanOrEqual(0);expect(to).toBeGreaterThan(from);return source.slice(from,to);
};
it('registers and removes lifecycle listener, guards start/resume and retains owned bytes on background',()=>{
  expect(source).toContain('LifecycleEventListener');
  expect(source).toContain('context.addLifecycleEventListener(this)');
  expect(source).toContain('context.removeLifecycleEventListener(this)');
  for(const body of [between('fun startRecording(', 'private fun owned('),between('fun resumeRecording(', 'private fun release(')])
    expect(body).toContain('if (!foreground || context.lifecycleState != LifecycleState.RESUMED) fail("VAULT_RECORDER_BACKGROUND")');
  const pause=between('override fun onHostPause()', 'override fun onHostResume()');
  expect(pause).toContain('foreground = false');expect(pause).toContain('val record = active');
  expect(pause).toContain('record.recorder.pause()');expect(pause).toContain('release(record)');
  expect(pause).not.toMatch(/allocations\.(clear|values)|\.delete\(/);
  const resume=between('override fun onHostResume()', 'override fun onHostDestroy()');
  expect(resume).toContain('foreground = true');expect(resume).not.toMatch(/recorder\.resume\(/);
});
