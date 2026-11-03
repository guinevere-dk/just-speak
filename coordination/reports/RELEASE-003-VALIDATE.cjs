// RELEASE-003 offline candidate check. Reads the already installed packages;
// never installs, links, builds native code, invokes CI or reads developer env.
// node <this-file> <candidate-root> <installed-package-root> typecheck|test [test paths...]
const fs = require('node:fs');
const path = require('node:path');
const [candidateArg, packagesArg, mode, ...tests] = process.argv.slice(2);
if (!candidateArg || !packagesArg || !['typecheck','test'].includes(mode)) throw Error('USAGE');
const root = path.resolve(candidateArg), packages = path.resolve(packagesArg);
if (!fs.existsSync(path.join(root,'tsconfig.json')) || !fs.existsSync(path.join(packages,'typescript/package.json'))) throw Error('INPUT_MISSING');
for (const key of Object.keys(process.env)) if (!/^(PATH|PATHEXT|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE)$/i.test(key)) delete process.env[key];
process.env.NODE_PATH = packages;
process.env.RUN_ONLINE_PROVIDER_CAPABILITY = '0';
require('node:module').Module._initPaths();
const originalRead = fs.readFileSync;
fs.readFileSync = function(file, options) {
  if (typeof file === 'string' && /^\.env(?:\..*)?$/.test(path.basename(file))) throw Error('ENV_FILE_READ_FORBIDDEN');
  return originalRead.apply(this, arguments);
};
const ts = require(path.join(packages,'typescript'));
const original = JSON.parse(fs.readFileSync(path.join(root,'tsconfig.json'),'utf8'));
const candidateConfig = {...original, extends:path.join(packages,'expo/tsconfig.base.json'), compilerOptions:{
  ...original.compilerOptions,
  typeRoots:[path.join(packages,'@types')],
  paths:{...original.compilerOptions.paths,
    react:[path.join(packages,'@types/react').replace(/\\/g,'/')],
    'react/*':[path.join(packages,'@types/react/*').replace(/\\/g,'/')],
    'better-sqlite3':[path.join(packages,'@types/better-sqlite3').replace(/\\/g,'/')],
    '*':[path.join(packages,'*').replace(/\\/g,'/')]}
}};
const parsed = ts.parseJsonConfigFileContent(candidateConfig,ts.sys,root);
const guardedRead = fs.readFileSync;
fs.readFileSync = function(file, options) {
  if (typeof file === 'string' && path.resolve(file).toLowerCase() === path.join(root,'tsconfig.json').toLowerCase()) {
    const text = JSON.stringify(candidateConfig);
    return typeof options === 'string' || options?.encoding ? text : Buffer.from(text);
  }
  return guardedRead.apply(this,arguments);
};
function publicDiagnostic(d) {
  return {code:d.code, message:ts.flattenDiagnosticMessageText(d.messageText,'\n').split(root).join('<CANDIDATE>').split(packages).join('<INSTALLED_PACKAGES>'),
    ...(d.file ? {file:path.relative(root,d.file.fileName).replace(/\\/g,'/'),line:d.file.getLineAndCharacterOfPosition(d.start||0).line+1}: {})};
}
async function main() {
  if(mode==='typecheck') {
    const program = ts.createProgram(parsed.fileNames,parsed.options);
    const diagnostics = [...parsed.errors,...ts.getPreEmitDiagnostics(program)];
    console.log(JSON.stringify({mode,files:parsed.fileNames.length,diagnostics:diagnostics.map(publicDiagnostic)},null,2));
    process.exitCode = diagnostics.length ? 1 : 0;
    return;
  }
  if(!tests.length || tests.some(t=>path.isAbsolute(t)||t.includes('..')||!/^tests\/.+\.test\.ts$/.test(t))) throw Error('EXPLICIT_TEST_PATHS_REQUIRED');
  // The canonical guard is immutable test infrastructure, not product source.
  const canonical = path.resolve(packages,'..');
  const config = {
    rootDir:root, roots:[path.join(root,'tests')], testEnvironment:path.join(packages,'jest-environment-node'),
    moduleDirectories:['node_modules',packages], cache:false,
    testRegex:['\\.test\\.ts$'],
    setupFilesAfterEnv:[path.join(canonical,'coordination/reports/RELEASE-003-OFFLINE-GUARD.cjs'),path.join(canonical,'tests/helpers/offlineValidation.cjs')],
    transform:{'^.+\\.tsx?$':[path.join(packages,'ts-jest'),{tsconfig:path.join(root,'tsconfig.json')}]},
    moduleNameMapper:{'\\.png$':path.join(canonical,'tests/helpers/assetMock.cjs')},
    moduleFileExtensions:['ts','tsx','js','jsx','json','node']
  };
  const {results} = await require(path.join(packages,'jest')).runCLI({config:JSON.stringify(config),runInBand:true,runTestsByPath:true,cache:false,silent:true,_:tests.map(t=>path.join(root,t)),$0:'RELEASE-003'},[root]);
  console.log(JSON.stringify({mode,success:results.success,suites:results.numTotalTestSuites,passedSuites:results.numPassedTestSuites,failedSuites:results.numFailedTestSuites,tests:results.numTotalTests,passed:results.numPassedTests,failed:results.numFailedTests,pending:results.numPendingTests,
    files:results.testResults.map(r=>({file:path.relative(root,r.testFilePath).replace(/\\/g,'/'),passed:r.numPassingTests,failed:r.numFailingTests,pending:r.numPendingTests,
      failures:r.testResults.filter(t=>t.status==='failed').map(t=>({name:t.fullName,messages:t.failureMessages.map(m=>m.split(root).join('<CANDIDATE>').split(packages).join('<INSTALLED_PACKAGES>'))}))}))},null,2));
  process.exitCode = results.success ? 0 : 1;
}
main().catch(e=>{console.error(String(e).split(root).join('<CANDIDATE>').split(packages).join('<INSTALLED_PACKAGES>'));process.exitCode=1;});
