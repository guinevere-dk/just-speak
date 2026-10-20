import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,existsSync,rmSync} from 'fs';
import {tmpdir} from 'os';import {join,resolve,dirname} from 'path';import {spawnSync} from 'child_process';

// Isolated Windows process tests: fake key bytes, mocked credential conversion,
// fake Gradle that rejects before any build. Never opens approved signing files
// or claims that the host can decrypt actual user-bound DPAPI credentials.
const windows=process.platform==='win32'?describe:describe.skip;
windows('existing Play signing wrapper internal variant arguments',()=>{
  let root:string,repo:string,key:string,credential:string,config:string,shell:string;
  let childEnvironment:NodeJS.ProcessEnv;
  const synthetic='synthetic-wrapper-test-only';
  beforeAll(()=>{
    root=mkdtempSync(join(tmpdir(),'verory-wrapper-'));repo=join(root,'repo');
    for(const dir of ['scripts','android/app','src/config'])mkdirSync(join(repo,dir),{recursive:true});
    const wrapper=readFileSync(resolve('scripts/buildAndroidPlayBundle.ps1'),'utf8');
    writeFileSync(join(repo,'scripts/buildAndroidPlayBundle.ps1'),wrapper.replace("$ErrorActionPreference = 'Stop'",
      "$ErrorActionPreference = 'Stop'\nfunction ConvertTo-SecureString { param([Parameter(ValueFromPipeline)][string]$InputObject) process { $fixture = New-Object System.Security.SecureString; '"+synthetic+"'.ToCharArray() | ForEach-Object { $fixture.AppendChar($_) }; return $fixture } }"));
    copyFileSync(resolve('android/play-upload-signing-policy.json'),join(repo,'android/play-upload-signing-policy.json'));
    writeFileSync(join(repo,'app.json'),JSON.stringify({expo:{version:'1.0.1',android:{versionCode:36}}}));
    writeFileSync(join(repo,'src/config/appVersion.ts'),"export const APP_VERSION = '1.0.1';\nexport const ANDROID_VERSION_CODE = 36;");
    writeFileSync(join(repo,'android/app/build.gradle'),'versionName "1.0.1"\nversionCode 36');
    key=join(root,'fake-key.p12');writeFileSync(key,'not-a-keystore');credential=join(root,'synthetic.password.dpapi');writeFileSync(credential,'synthetic-placeholder');
    config=join(root,'synthetic-client.json');writeFileSync(config,'{}');
    shell=process.env.VERORY_TEST_POWERSHELL_EXE??join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe');
    // Node does not apply pwsh's Windows PowerShell compatibility cleanup.
    // Inherited PS7 module roots can shadow PS5's built-ins (e.g. Get-FileHash).
    // Use the selected child's real built-ins, without changing the host env.
    childEnvironment={...process.env};
    for(const name of Object.keys(childEnvironment))if(name.toLowerCase()==='psmodulepath')delete childEnvironment[name];
    childEnvironment.PSModulePath=join(dirname(shell),'Modules');
    writeFileSync(join(repo,'android/gradlew.bat'),'@echo off\r\n> "%~dp0argv.txt" echo %*\r\necho %PLAY_UPLOAD_SIGNING_STORE_PASSWORD%\r\nexit /b 2\r\n');
  });
  afterAll(()=>{if(root&&resolve(root).startsWith(resolve(tmpdir())+require('path').sep))rmSync(root,{recursive:true,force:true});});
  beforeEach(()=>{rmSync(join(repo,'android/argv.txt'),{force:true});});
  const run=(extra:string[])=>spawnSync(shell,['-NoProfile','-NonInteractive','-File',join(repo,'scripts/buildAndroidPlayBundle.ps1'),
    '-KeystorePath',key,'-CredentialPath',credential,...extra],{encoding:'utf8',timeout:30000,env:childEnvironment});
  test('internal build selects exact task and separate typed flags, with redacted output',()=>{
    const result=run(['-InternalPlayCanary','-InternalVersionCode','33','-FirebaseConfigFile',config,'-ReactNativeArchitectures','arm64-v8a']);
    expect(result.status).toBe(1);expect(result.stdout+result.stderr).not.toContain(synthetic);
    const args=readFileSync(join(repo,'android/argv.txt'),'utf8');
    expect(args).toContain(':app:bundleInternalPlayRelease');expect(args).toContain('-PveroryInternalPlayAccountCanary=true');
    expect(args).toContain('-PveroryInternalPlayVersionCode=33');expect(args).toContain('-PveroryFirebaseConfigFile='+config);
    expect(args).toContain('-PreactNativeArchitectures=arm64-v8a');expect(args).not.toContain('System.Object[]');
    const log=readFileSync(join(repo,'.local-beta/internal-play-canary/signed/gradle-redacted.log'),'utf8');
    expect(log).toContain('[REDACTED]');expect(log).not.toContain(synthetic);
  });
  test('transfer workspace requires internal Build and separates arguments and logs',()=>{
    for(const flags of [['-TransferWorkspace'],['-TransferWorkspace','-InternalPlayCanary','-Mode','VerifyConfig']]){
      expect(run(flags).status).toBe(1);expect(existsSync(join(repo,'android/argv.txt'))).toBe(false);
    }
    const result=run(['-TransferWorkspace','-InternalPlayCanary','-InternalVersionCode','33','-FirebaseConfigFile',config]);
    expect(result.status).toBe(1);expect(result.stdout+result.stderr).not.toContain(synthetic);
    const args=readFileSync(join(repo,'android/argv.txt'),'utf8');
    expect(args).toContain(':app:bundleInternalPlayRelease');expect(args).toContain('-PveroryInternalPlayTransferWorkspace=true');
    expect(args).toContain('-PveroryInternalPlayVersionCode=33');expect(args).not.toContain('veroryDevelopmentAccount');
    const log=readFileSync(join(repo,'.local-beta/internal-play-transfer/signed/gradle-redacted.log'),'utf8');
    expect(log).toContain('[REDACTED]');expect(log).not.toContain(synthetic);
  });
  test('verification client requires both isolated flags and forwards only its dedicated opt-in',()=>{
    for(const flags of [['-AccountVerificationClient'],['-AccountVerificationClient','-InternalPlayCanary']]){
      expect(run(flags).status).toBe(1);expect(existsSync(join(repo,'android/argv.txt'))).toBe(false);
    }
    expect(run(['-AccountVerificationClient','-TransferWorkspace','-InternalPlayCanary','-InternalVersionCode','36','-FirebaseConfigFile',config]).status).toBe(1);
    const args=readFileSync(join(repo,'android/argv.txt'),'utf8');
    expect(args).toContain('-PveroryInternalPlayAccountVerificationClient=true');expect(args).toContain('-PveroryInternalPlayTransferWorkspace=true');
    const log=readFileSync(join(repo,'.local-beta/verification-client-20261017/signed/gradle-redacted.log'),'utf8');expect(log).not.toContain(synthetic);
  });
  test('a verification code override cannot ship stale metadata and never reaches Gradle',()=>{
    expect(run(['-AccountVerificationClient','-TransferWorkspace','-InternalPlayCanary','-InternalVersionCode','37','-FirebaseConfigFile',config]).status).toBe(1);
    expect(existsSync(join(repo,'android/argv.txt'))).toBe(false);
  });
  test('native stderr is captured and redacted before failure is judged on PowerShell 5',()=>{
    const bat=join(repo,'android/gradlew.bat'),prior=readFileSync(bat);
    try{writeFileSync(bat,'@echo off\r\n> "%~dp0argv.txt" echo %*\r\necho native-warning 1>&2\r\necho %PLAY_UPLOAD_SIGNING_STORE_PASSWORD% 1>&2\r\nexit /b 2\r\n');
      const result=run([]);expect(result.status).toBe(1);expect(result.stdout+result.stderr).not.toContain(synthetic);
      const log=readFileSync(join(repo,'.local-beta/09b-a/play-aab/gradle-redacted.log'),'utf8');expect(log).toContain('native-warning');expect(log).toContain('[REDACTED]');expect(log).not.toContain(synthetic);
    }finally{writeFileSync(bat,prior);}
  });
  test('ordinary wrapper retains bundlePlayRelease and no internal activation',()=>{
    expect(run([]).status).toBe(1);const args=readFileSync(join(repo,'android/argv.txt'),'utf8');
    expect(args).toContain(':app:bundlePlayRelease');expect(args).not.toContain('veroryInternalPlay');
  });
  test('missing confirmed version/config or ordinary use of internal options stops before Gradle',()=>{
    for(const flags of [['-InternalPlayCanary'],['-InternalPlayCanary','-InternalVersionCode','33'],['-InternalVersionCode','33']]){
      expect(run(flags).status).toBe(1);expect(existsSync(join(repo,'android/argv.txt'))).toBe(false);
    }
  });
});
