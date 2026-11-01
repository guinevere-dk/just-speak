'use strict';
// This prerequisite is not a copier or a child-process write sandbox.
const path = require('node:path');
const {spawnSync} = require('node:child_process');
function evaluate(m) {
  const keys = ['schema','parentPresent','ownerMatches','reparse','leafPresent','unsafeWrite','measured'];
  if (!m || Object.keys(m).length !== keys.length || keys.some(k => !Object.hasOwn(m,k)) ||
      m.schema !== 1 || keys.slice(1).some(k => typeof m[k] !== 'boolean')) return 'NATIVE_MEASUREMENT_INVALID';
  if (!m.measured) return 'NATIVE_MEASUREMENT_FAILED';
  if (!m.parentPresent) return 'APPROVED_PARENT_MISSING';
  if (m.reparse) return 'PARENT_REPARSE';
  if (m.leafPresent) return 'APPROVED_ROOT_EXISTS';
  if (!m.ownerMatches) return 'PARENT_OWNER_REVIEW_REQUIRED';
  if (m.unsafeWrite) return 'PARENT_UNTRUSTED_WRITE_ACL';
  return 'PARENT_GATE_PASS_ONLY';
}
function measure(args) {
  if (args.length) return {reason:'ARGUMENT_REJECTED',rootCreated:false};
  if (process.platform !== 'win32') return {reason:'WINDOWS_REQUIRED',rootCreated:false};
  const systemRoot = process.env.SystemRoot;
  if (!systemRoot || !path.win32.isAbsolute(systemRoot)) return {reason:'WINDOWS_REQUIRED',rootCreated:false};
  const result = spawnSync(path.join(systemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoLogo','-NoProfile','-NonInteractive','-File',path.join(__dirname,'task026NativeRootGate.ps1')],
    {encoding:'utf8',windowsHide:true,timeout:30000,env:{SystemRoot:systemRoot},maxBuffer:16384});
  let measurement;
  try { if (result.status !== 0 || result.error) throw Error(); measurement = JSON.parse(result.stdout); }
  catch { return {reason:'NATIVE_MEASUREMENT_FAILED',rootCreated:false}; }
  return {reason:evaluate(measurement),measurement,rootCreated:false,physicalStageInvocations:0,gradleInvocations:0};
}
module.exports={evaluate,measure};
if(require.main===module) process.stdout.write(JSON.stringify(measure(process.argv.slice(2)))+'\n');
