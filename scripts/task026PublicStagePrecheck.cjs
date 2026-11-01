'use strict';
// TASK-026 prerequisite observer only. No copy/build/key or write capability.
// A missing approved parent is a mandatory STOP, not permission to create it.
const fs = require('node:fs');
const {validateEnvironmentNames} = require('./androidPlayPreflight.cjs');
const PARENT = 'C:\\b';
const ROOT = 'C:\\b\\t025-a217d7f-f240a08d';
const base = () => ({task:'TASK-026',status:'BLOCKED_PRECHECK',approvedRoot:ROOT,
  rootCreated:false,physicalStageInvocations:0,copiedFiles:0,copiedBytes:0,
  gradleInvocations:0,debugKeyCreated:false,sourceBytesValidation:'NOT_RUN',
  aclVerification:'NOT_VERIFIED',allReparseTags:'NOT_VERIFIED',sourceWriteIsolation:'NOT_VERIFIED',
  offlineToolsAndDependencies:'NOT_RUN',externalStageAllowed:false,buildAllowed:false,
  SIGNED_PLAY_AAB:false,PLAY_UPLOAD:false,PRODUCTION_GO:false,signingWrapper:'NO_GO_SIGNING_WRAPPER'});
function inspectRoot(io = fs) {
  const result = base(); let parent;
  try { parent = io.lstatSync(PARENT); }
  catch(error) { return {...result,reason:error.code==='ENOENT'?'APPROVED_PARENT_MISSING':'APPROVED_PARENT_UNREADABLE'}; }
  if (!parent.isDirectory() || parent.isSymbolicLink()) return {...result,reason:'APPROVED_PARENT_UNSAFE'};
  try {
    if(io.realpathSync.native(PARENT)!==PARENT)return {...result,reason:'APPROVED_PARENT_ALIAS'};
    try { io.lstatSync(ROOT); return {...result,reason:'APPROVED_ROOT_EXISTS'}; }
    catch(error) { if(error.code!=='ENOENT')return {...result,reason:'APPROVED_ROOT_UNREADABLE'}; }
  } catch { return {...result,reason:'APPROVED_PARENT_UNREADABLE'}; }
  // Metadata-only Node checks are NOT an ACL/reparse/source-write fence.
  // No accept/override option: do not pretend the actual runner is complete.
  return {...result,reason:'NATIVE_ACL_REPARSE_SOURCE_FENCE_NOT_VERIFIED'};
}
function precheck(args, environment = process.env, io = fs) {
  if(!Array.isArray(args) || !(args.length===0 || args.length===1&&args[0]==='--precheck'))
    return {...base(),reason:'ARGUMENT_REJECTED'};
  try { validateEnvironmentNames(environment); }
  catch { return {...base(),reason:'ENVIRONMENT_REJECTED'}; }
  return inspectRoot(io);
}
module.exports={precheck,inspectRoot};
if(require.main===module){process.stdout.write(JSON.stringify(precheck(process.argv.slice(2)),null,2)+'\n');process.exitCode=1;}
