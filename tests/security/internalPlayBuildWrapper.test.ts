import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,existsSync,rmSync} from 'fs';
import {tmpdir} from 'os';import {join,resolve} from 'path';import {spawnSync} from 'child_process';

// Isolated Windows process tests: fake key bytes, mocked credential conversion,
// fake Gradle that rejects before any build. Never opens approved signing files
// or claims that the host can decrypt actual user-bound DPAPI credentials.
const windows=process.platform==='win32'?describe:describe.skip;
windows('existing Play signing wrapper internal variant arguments',()=>{
  let root:string,repo:string,key:string,credential:string,config:string,shell:string;
  const synthetic='synthetic-wrapper-test-only';
  beforeAll(()=>{
    root=mkdtempSync(join(tmpdir(),'verory-wrapper-'));repo=join(root,'repo');
    for(const dir of ['scripts','android'])mkdirSync(join(repo,dir),{recursive:true});
    const wrapper=readFileSync(resolve('scripts/buildAndroidPlayBundle.ps1'),'utf8');
    writeFileSync(join(repo,'scripts/buildAndroidPlayBundle.ps1'),wrapper.replace("$ErrorActionPreference = 'Stop'",
      "$ErrorActionPreference = 'Stop'\nfunction ConvertTo-SecureString { param([Parameter(ValueFromPipeline)][string]$InputObject) process { $fixture = New-Object System.Security.SecureString; '"+synthetic+"'.ToCharArray() | ForEach-Object { $fixture.AppendChar($_) }; return $fixture } }"));
    copyFileSync(resolve('android/play-upload-signing-policy.json'),join(repo,'android/play-upload-signing-policy.json'));
    key=join(root,'fake-key.p12');writeFileSync(key,'not-a-keystore');credential=join(root,'synthetic.password.dpapi');writeFileSync(credential,'synthetic-placeholder');
    config=join(root,'synthetic-client.json');writeFileSync(config,'{}');
    shell=process.env.VERORY_TEST_POWERSHELL_EXE??join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe');
    writeFileSync(join(repo,'android/gradlew.bat'),'@echo off\r\n> "%~dp0argv.txt" echo %*\r\necho %PLAY_UPLOAD_SIGNING_STORE_PASSWORD%\r\nexit /b 2\r\n');
  });
  afterAll(()=>{if(root&&resolve(root).startsWith(resolve(tmpdir())+require('path').sep))rmSync(root,{recursive:true,force:true});});
  beforeEach(()=>{rmSync(join(repo,'android/argv.txt'),{force:true});});
  const run=(extra:string[])=>spawnSync(shell,['-NoProfile','-NonInteractive','-File',join(repo,'scripts/buildAndroidPlayBundle.ps1'),
    '-KeystorePath',key,'-CredentialPath',credential,...extra],{encoding:'utf8',timeout:30000});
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
