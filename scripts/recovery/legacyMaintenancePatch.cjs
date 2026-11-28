'use strict';

// In-memory candidate generator only: no disk, network, runtime, DB or key access.
// Inputs are exact public legacy source blobs. Originals and deployed artifacts
// remain unchanged; this output is not a deployment or writer-coverage approval.
const {createHash} = require('node:crypto');
const {posix} = require('node:path');
const ts = require('typescript');
const ACCOUNT_SHA = '6065f6f70f7ed2fc2fa522e65d90dfdcb5315044';
const GATEWAY_SHA = '2c7e5c970cdf95a587178ed988dee1d6b2ada609';
const PINS = Object.freeze({
  account: Object.freeze({
    'src/server/runAccountVerification.ts': 'd63f78572c35c64f3822a1008f7cf010d59001022dce976950ddfae3327ec911',
    'src/server/accounts/accountVerificationServer.ts': '2a9b59e32238ab6a243fd19821e65314a5adea742def82e799705f9cc75c4d82',
    'src/server/accounts/accountAiResults.ts': 'f31a001f4f785757bc1b86a8c1b4889e7c3f0f4a8c5a989a85331b814357687e',
    'src/server/accounts/aiReports.ts': '36ad790fa345f9a18afbd074586d5e5431a02baa6db7ed525742e7409f21e1ac',
    'src/server/gatewayServer.ts': '24aaf8d56acdf4e430bc37ff0b8f18d15c89c5c5b20093418a3311618efaf5a5',
    'src/server/accounts/accountRoutes.ts': 'd58619bbc1fd03af8143c5c494e5110204e6031e36ea0b4fd45d489a3630e680',
    'src/server/accounts/accountAiRoutes.ts': 'c1cd83dfb5384a26a7ea9d40c2aa97103eb50a0cdb38ececbb448be004a01b2d',
    'src/server/billing/accountBillingRoutes.ts': '6c5a850aac5917a296322919eb927e25dae886a61c77a8b3bb3b96c87c906d93',
    'src/server/billing/billingLifecycle.ts': 'cb4aed893f7a9e5c3ee6d58d6d1896a58c6877d01b309a9c117a4f1ed0fba414',
    'src/server/billing/playPublisher.ts': 'cd4ba8e956f46babfaa0c36d97a5ea50083e3609eac29348c2fbe82c9f5a89c1',
  }),
  gateway: Object.freeze({
    'src/server/runGateway.ts': '3bf35f470c6c2e1650e1b9263755c464ae8c8fa3758781693027acae33ca15de',
    'src/server/gatewayServer.ts': '85c8d961fa0731f2230bc5f6a5e6a78509e6ec226f30adb6bd680b7be9132f19',
  }),
});
const RACES = Object.freeze({
  'src/server/accounts/accountRoutes.ts': 7,
  'src/server/accounts/accountAiRoutes.ts': 9,
  'src/server/billing/accountBillingRoutes.ts': 4,
  'src/server/billing/billingLifecycle.ts': 2,
  'src/server/billing/playPublisher.ts': 1,
});
const hash = source => createHash('sha256').update(source, 'utf8').digest('hex');
const fail = code => {throw Error('LEGACY_PATCH_' + code);};
function walk(node, fn) {fn(node); ts.forEachChild(node, child => walk(child, fn));}
function parse(file, source) {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  if (parsed.parseDiagnostics.length) fail('SYNTAX_INVALID');
  return parsed;
}
function patchFile(role, file, source) {
  const parsed = parse(file, source), edits = [], used = new Set();
  const counts = {trackAwait: 0, dispatch: 0, background: 0, boot: 0, close: 0, listen: 0};
  const insert = (at, text) => edits.push({start: at, end: at, text});
  const replace = (node, text) => edits.push({start: node.getStart(parsed), end: node.end, text});
  const alias = {trackAwait: 'legacyTrackAwait', dispatch: 'legacyDispatch', background: 'legacyBackground', boot: 'legacyBoot', close: 'legacyClose'};
  const use = name => {used.add(name); counts[name]++; return alias[name];};
  const wrapBackground = node => replace(node, `()=>{void ${use('background')}(${node.getText(parsed)}).catch(()=>{});}`);

  walk(parsed, node => {
    if (ts.isCallExpression(node) && node.expression.getText(parsed) === 'Promise.race') {
      const args = node.arguments[0];
      if (node.arguments.length !== 1 || !ts.isArrayLiteralExpression(args) || args.elements.length !== 2 || ts.isSpreadElement(args.elements[0])) fail('RACE_SHAPE');
      const first = args.elements[0]; replace(first, `${use('trackAwait')}(()=>${first.getText(parsed)})`);
    }
    if (file === 'src/server/gatewayServer.ts' && ts.isVoidExpression(node) && ts.isCallExpression(node.expression)
      && node.expression.expression.getText(parsed) === 'handle') {
      if (node.expression.arguments.map(a => a.getText(parsed)).join(',') !== 'req,res') fail('DISPATCH_SHAPE');
      replace(node.expression, `${use('dispatch')}(req,res,()=>handle(req,res))`);
    }
    if (file === 'src/server/gatewayServer.ts' && ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'server'
      && node.initializer && ts.isCallExpression(node.initializer) && node.initializer.expression.getText(parsed) === 'http.createServer') {
      insert(node.parent.parent.end, `\n  server.prependListener('close',${use('close')});server.prependListener('error',${use('close')});\n`);
    }
    if (['src/server/runAccountVerification.ts', 'src/server/runGateway.ts'].includes(file)) {
      if (ts.isCallExpression(node) && node.expression.getText(parsed) === 'createGatewayShutdown') {
        replace(node, `(()=>{const stop=${node.getText(parsed)};return ()=>{${use('close')}();stop();};})()`);
      }
      if (ts.isCatchClause(node) && (file === 'src/server/runAccountVerification.ts'
        || node.block.getText(parsed).includes('Beta store unavailable; AI routes disabled'))) {
        insert(node.block.getStart(parsed) + 1, `${use('close')}();`);
        insert(node.block.end - 1, "throw new Error('LEGACY_MAINTENANCE_STARTUP_FAILED');");
      }
      if (file === 'src/server/runGateway.ts' && ts.isBinaryExpression(node) && node.left.getText(parsed) === 'process.exitCode') {
        insert(node.parent.getStart(parsed), `${use('close')}();`);
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'listen') {
        const server = node.expression.expression.getText(parsed); counts.listen++;
        replace(node, `await new Promise<void>((resolve,reject)=>{
          let settled=false;
          const cleanup=()=>{clearTimeout(timer);${server}.off('listening',ready);${server}.off('error',failed);${server}.off('close',failed);};
          const failed=()=>{if(settled)return;settled=true;cleanup();${use('close')}();reject(new Error('LEGACY_MAINTENANCE_LISTEN_FAILED'));};
          const ready=()=>{if(settled)return;settled=true;cleanup();resolve();};
          const timer=setTimeout(failed,10000);
          ${server}.once('listening',ready);${server}.once('error',failed);${server}.once('close',failed);
          try{${node.getText(parsed)};}catch{failed();}
        })`);
      }
    }
    if (file === 'src/server/accounts/accountVerificationServer.ts' && ts.isVariableDeclaration(node)
      && ['tick', 'clean'].includes(node.name.getText(parsed))) {
      if (!node.initializer || !ts.isArrowFunction(node.initializer)) fail('BACKGROUND_SHAPE');
      wrapBackground(node.initializer);
    }
    if (file === 'src/server/accounts/accountAiResults.ts' && ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'run') {
      if (!node.initializer || !ts.isArrowFunction(node.initializer)) fail('BACKGROUND_SHAPE');
      wrapBackground(node.initializer);
    }
    if (['src/server/accounts/aiReports.ts', 'src/server/runGateway.ts'].includes(file)
      && ts.isCallExpression(node) && node.expression.getText(parsed) === 'setInterval') {
      if (node.arguments.length !== 2 || !ts.isArrowFunction(node.arguments[0])) fail('BACKGROUND_SHAPE');
      wrapBackground(node.arguments[0]);
    }
    if (file === 'src/server/runAccountVerification.ts' && ts.isFunctionDeclaration(node) && node.name?.text === 'runAccountVerification') {
      if (!node.body) fail('BOOT_SHAPE');
      insert(node.body.getStart(parsed) + 1, `\n return ${use('boot')}(async()=>{\n`);
      insert(node.body.end - 1, '\n });\n');
    }
  });
  if (file === 'src/server/runGateway.ts') {
    const original = 'store?.participation.purge();store?.quality.purge();';
    const at = source.indexOf(original);
    // The startup pair and the interval pair both exist; replace only the
    // top-level pair before the timer. The interval callback is already wrapped.
    if (at < 0 || at > source.indexOf('const retentionTimer=')) fail('STARTUP_PURGE_SHAPE');
    edits.push({start: at, end: at + original.length, text: `void ${use('background')}(()=>{${original}}).catch(()=>{});`});
    const first = parsed.statements.find(s => !ts.isImportDeclaration(s));
    if (!first) fail('BOOT_SHAPE');
    const afterStore = source.indexOf('  if (!Number.isInteger(port)');
    if (afterStore < 0) fail('STORE_GUARD_SHAPE');
    insert(afterStore, `  if(!safety||!store){${use('close')}();throw new Error('LEGACY_MAINTENANCE_STORE_UNAVAILABLE');}\n`);
    insert(first.getStart(parsed), `${use('boot')}(async()=>{\n`); insert(source.length, '\n});\n');
  }
  const expected = {trackAwait: file === 'src/server/gatewayServer.ts' ? (role === 'account' ? 2 : 1) : (RACES[file] || 0),
    dispatch: file === 'src/server/gatewayServer.ts' ? 2 : 0,
    background: file === 'src/server/accounts/accountVerificationServer.ts' || file === 'src/server/runGateway.ts' ? 2
      : ['src/server/accounts/accountAiResults.ts', 'src/server/accounts/aiReports.ts'].includes(file) ? 1 : 0,
    boot: ['src/server/runAccountVerification.ts', 'src/server/runGateway.ts'].includes(file) ? 1 : 0,
    close: file === 'src/server/gatewayServer.ts' ? 2 : file === 'src/server/runAccountVerification.ts' ? 3 : file === 'src/server/runGateway.ts' ? 7 : 0,
    listen: ['src/server/runAccountVerification.ts', 'src/server/runGateway.ts'].includes(file) ? 1 : 0};
  if (JSON.stringify(counts) !== JSON.stringify(expected)) fail('HOOK_COUNT');
  let importPath = posix.relative(posix.dirname(file), 'src/server/legacyMaintenanceGate');
  if (!importPath.startsWith('.')) importPath = './' + importPath;
  insert(0, `import {${[...used].sort().map(name => name + ' as ' + alias[name]).join(',')}} from '${importPath}';\n`);
  const ordered = edits.sort((a, b) => b.start - a.start || b.end - a.end);
  let last = source.length, result = source;
  for (const edit of ordered) {
    if (edit.end > last) fail('EDIT_OVERLAP');
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end); last = edit.start;
  }
  parse(file, result);
  return {source: result, counts};
}

function patchLegacyMaintenance(input) {
  try {
    if (!input || !Object.hasOwn(PINS, input.role) || !input.files || typeof input.files !== 'object' || Array.isArray(input.files)) fail('INPUT_INVALID');
    const role = input.role, pins = PINS[role], sourceSha = role === 'account' ? ACCOUNT_SHA : GATEWAY_SHA;
    if (input.sourceSha !== sourceSha) fail('SOURCE_SHA');
    const names = Object.keys(pins).sort();
    if (Object.keys(input.files).sort().join('|') !== names.join('|')) fail('FILE_SET');
    // Validate the ENTIRE set before parsing or generating any candidate edits.
    const originals = {};
    for (const file of names) {
      const value = Object.getOwnPropertyDescriptor(input.files, file);
      if (!value || !Object.hasOwn(value, 'value') || typeof value.value !== 'string' || hash(value.value) !== pins[file]) fail('SOURCE_HASH');
      originals[file] = value.value;
    }
    const files = {}, receipts = [], totals = {trackAwait: 0, dispatch: 0, background: 0, boot: 0, close: 0, listen: 0};
    for (const file of names) {
      const patched = patchFile(role, file, originals[file]); files[file] = patched.source;
      for (const name of Object.keys(totals)) totals[name] += patched.counts[name];
      receipts.push({file, originalSha256: pins[file], patchedSha256: hash(patched.source), hooks: patched.counts});
    }
    return {files, manifest: {kind: 'legacy-maintenance-patch-v1', role, sourceSha,
      deployedBaselineSha: role === 'account' ? '4e1b54c6ebf53bd7ef6f347be3e65441c829563e' : GATEWAY_SHA,
      helperTarget: 'src/server/legacyMaintenanceGate.ts', helperIncluded: false,
      files: receipts, hookCounts: totals, productionApproval: false, runtimeCoverageVerified: false,
      deploymentExecuted: false, backupExecuted: false}};
  } catch (error) {
    if (error instanceof Error && /^LEGACY_PATCH_[A-Z_]+$/.test(error.message)) throw error;
    fail('INPUT_INVALID');
  }
}
module.exports = {patchLegacyMaintenance, PINS, ACCOUNT_SHA, GATEWAY_SHA};
