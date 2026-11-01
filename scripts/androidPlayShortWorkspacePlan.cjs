'use strict';
// String-only destination policy. Never stat, resolve realpath, reserve or write
// a proposed destination. Trusted clean process required BEFORE Node startup.
const path = require('node:path');
const source = require('./androidPlayIsolatedWorkspace.cjs');
function reject() { throw new Error('SHORT_PLAN_ARGUMENT_REJECTED'); }
function pathModel(candidate) {
  if (typeof candidate !== 'string' || candidate.length > 80 || !/^[A-Z]:\\[a-z0-9_-]+(?:\\[a-z0-9_-]+)*$/.test(candidate) ||
      candidate.split('\\').slice(1).some(p => /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(p)) ||
      path.win32.normalize(candidate) !== candidate) reject();
  const prefix = path.win32.join(candidate, 'node_modules').length;
  const limit = 240 - prefix - 1;
  return {candidatePath: candidate, syntacticallyCanonicalOnly: true, existence: 'NOT_CHECKED',
    aliasesLinksJunctionsAcl: 'NOT_VERIFIED', ownerApproval: 'NOT_GRANTED',
    nodeModulesPrefixLength: prefix, relativeLengthLimit: limit, historicalPrefixLength: 127,
    savedCharacters: 127 - prefix, historicalLongPaths: 603,
    historicalSource: 'TASK-014 metadata; TASK-015-PATH-MODEL.json',
    remainingLongPaths: limit >= 240 ? {min: 0, max: 0} : limit >= 180 ? {min: 0, max: 3} : {min: 0, max: 33733},
    scope: 'Historical observed entries only; new native paths and excluded boundaries UNKNOWN'};
}
function base() { return {mode: 'DRY_RUN_ONLY', sourceSha: null, applicationId: null, versionCode: null,
  candidatePathCreated: false, candidateReserved: false, fileCopyCount: 0, inputManifestStatus: 'INCOMPLETE',
  dependencyStage: 'NOT_EXECUTED', nativeBuild: 'NOT_EXECUTED', buildAllowed: false,
  SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false}; }
function parseArgs(args) {
  if (args.length === 0) return 'C:\\b\\t16';
  if (args.length !== 2 || args[0] !== '--candidate') reject();
  pathModel(args[1]); return args[1];
}
function plan(candidate, repository = path.resolve(__dirname, '..')) {
  const model = pathModel(candidate);
  // Repo descendants/ancestors are not independent short-root proposals.
  const a = repository.toLowerCase().replace(/\//g, '\\'), b = candidate.toLowerCase();
  if (a === b || a.startsWith(b + '\\') || b.startsWith(a + '\\')) reject();
  return {...base(), ...source.inspectPublicSource(repository), status: 'PLAN_ONLY_NOT_APPROVED', path: model,
    variant: 'internalPlayRelease', abi: 'arm64-v8a',
    requiredFlags: ['InternalPlayCanary', 'TransferWorkspace', 'AccountVerificationClient', 'AccountAiVerification', 'AccountBilling'],
    signingWrapper: 'NO_GO_SIGNING_WRAPPER', dependencyIsolation: 'BLOCKED_DEPENDENCY_ISOLATION', nativeIsolation: 'BLOCKED_NATIVE_ISOLATION'};
}
function main(args) {
  try { const result = plan(parseArgs(args)); process.stdout.write(JSON.stringify(result, null, 2) + '\n'); return 0; }
  catch { process.stdout.write(JSON.stringify({...base(), status: 'FAIL_CLOSED', error: 'SHORT_PLAN_REJECTED', assetClosure: 'ASSET_CLOSURE_NOT_VERIFIED'}) + '\n'); return 1; }
}
module.exports = {pathModel, parseArgs, plan, base};
if (require.main === module) process.exitCode = main(process.argv.slice(2));
