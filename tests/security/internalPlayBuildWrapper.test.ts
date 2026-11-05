import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,existsSync,appendFileSync} from 'fs';
import {join,resolve,dirname} from 'path';import {spawnSync} from 'child_process';
import {createIsolatedFixture,IsolatedFixture,fixtureSecret,fixtureToken,sha256} from '../helpers/playIsolatedFixture';

// Isolated Windows process tests: fake key bytes, mocked credential conversion,
// fake Gradle that rejects before any build. Never opens approved signing files
// or claims that the host can decrypt actual user-bound DPAPI credentials.
const windows=process.platform==='win32'?describe:describe.skip;
const availableShells=[
  process.env.SystemRoot?join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'):'',
  process.env.ProgramFiles?join(process.env.ProgramFiles,'PowerShell/7/pwsh.exe'):'',
  process.env.VERORY_TEST_POWERSHELL_EXE??'',
].filter((shell,index,all)=>shell&&existsSync(shell)&&all.indexOf(shell)===index);
windows('Play wrapper PowerShell parser compatibility',()=>{
  test.each(availableShells.map(shell=>[dirname(shell).endsWith('v1.0')?'Windows PowerShell 5':'PowerShell 7',shell]))('%s parses wrapper and public preflight without executing either',(_label,shell)=>{
    const paths=['scripts/buildAndroidPlayBundle.ps1','scripts/playIsolatedPreflight.ps1'];
    const command=paths.map(path=>{
      const quoted=resolve(path).replace(/'/g,"''");
      return `$tokens=$null;$errors=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${quoted}',[ref]$tokens,[ref]$errors);if($errors.Count -ne 0){exit 1}`;
    }).join(';')+';Write-Output PARSE_OK';
    const result=spawnSync(shell,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],{encoding:'utf8',timeout:30000});
    expect(result.status).toBe(0);expect(result.stdout.trim()).toBe('PARSE_OK');
  });
});
windows('explicit isolated Play runner pre-secret boundary',()=>{
  let shell:string;
  beforeAll(()=>{shell=process.env.VERORY_TEST_POWERSHELL_EXE??join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe');});
  const output=(result:ReturnType<IsolatedFixture['run']>)=>String(result.stdout??'')+String(result.stderr??'');
  const assertDenied=(fixture:IsolatedFixture,result:ReturnType<IsolatedFixture['run']>,allowProtectedMetadata=false,expectedCode='')=>{
    expect(result.status).toBe(1);
    expect(output(result)).toMatch(/PLAY_ISOLATED_[A-Z_]+/);
    if(expectedCode)expect(output(result).trim()).toBe('PLAY_ISOLATED_'+expectedCode);
    expect(fixture.protectedAccess()).toEqual([]);expect(fixture.gradleCalls()).toEqual([]);
    if(!allowProtectedMetadata)expect(fixture.metadataAccess()).toEqual([]);
    for(const privateValue of [fixtureSecret,fixtureToken,fixture.root,fixture.key,fixture.firebase,'private@example.invalid'])expect(output(result)).not.toContain(privateValue);
    expect(fixture.log()).toBe('');
  };
  const mockItem=(fixture:IsolatedFixture,path:string,linkType:string,reparse=false)=>{
    appendFileSync(join(fixture.repo,'scripts/playIsolatedPreflight.ps1'),`
# Copy-only metadata interception: no junction, symlink or hardlink is created.
function Get-Item {
    [CmdletBinding()] param([object]$LiteralPath,[switch]$Force)
    $item=Microsoft.PowerShell.Management\\Get-Item @PSBoundParameters
    if($LiteralPath -ieq '${path.replace(/'/g,"''")}') {
        return [pscustomobject]@{Attributes=($item.Attributes -bor ${reparse?'[IO.FileAttributes]::ReparsePoint':'0'});LinkType='${linkType}';FullName=$item.FullName;PSIsContainer=$item.PSIsContainer;Length=$item.Length}
    }
    return $item
}
`);
  };
  test.each(['-IsolatedGradleUserHome','-PublicDependencyManifest','-ExpectedSourceSha','-ExpectedManifestSha256'])('missing opt-in field %s fails without protected reads',name=>{
    const fixture=createIsolatedFixture(shell);assertDenied(fixture,fixture.run({omit:[name]}),false,'INPUT');
  });
  test.each(['-IsolatedGradleUserHome','-PublicDependencyManifest','-ExpectedSourceSha','-ExpectedManifestSha256'])('explicit empty %s never falls back to legacy signing',name=>{
    const fixture=createIsolatedFixture(shell);assertDenied(fixture,fixture.run({omit:['-IsolatedGradleUserHome','-PublicDependencyManifest','-ExpectedSourceSha','-ExpectedManifestSha256'],args:[name,'']}),false,'INPUT');
  });
  test.each([
    ['relative home','relative/gradle'],['traversal home','PLACEHOLDER'],['UNC home','\\\\synthetic.invalid\\share\\gradle'],
    ['outside home','OUTSIDE'],['missing home','MISSING'],['owner standard home','OWNER'],
  ])('%s is rejected before protected reads',(_label,value)=>{
    const fixture=createIsolatedFixture(shell);
    const path=value==='PLACEHOLDER'?join(fixture.gradle,'..','gradle')+'\\..\\gradle':value==='OUTSIDE'?fixture.root:value==='MISSING'?join(fixture.gradle,'missing'):value==='OWNER'?join(process.env.USERPROFILE!,'.gradle'):value;
    assertDenied(fixture,fixture.run({args:['-IsolatedGradleUserHome',path]}),false,'PATH');
  });
  test.each(['-InternalPlayCanary','-TransferWorkspace','-AccountVerificationClient','-AccountAiVerification','-AccountBilling'])('all five internal selectors are required: %s',name=>{
    const fixture=createIsolatedFixture(shell);assertDenied(fixture,fixture.run({omit:[name]}),false,'INPUT');
  });
  test.each([
    ['wrong source SHA',['-ExpectedSourceSha','2222222222222222222222222222222222222222']],
    ['invalid source SHA',['-ExpectedSourceSha','not-a-sha']],
    ['wrong manifest digest',['-ExpectedManifestSha256','0'.repeat(64)]],
    ['wrong version',['-InternalVersionCode','89']],
    ['wrong architecture',['-ReactNativeArchitectures','armeabi-v7a,arm64-v8a,x86,x86_64']],
    ['verification mode',['-Mode','VerifyConfig']],
  ])('%s fails before protected access',(_label,args)=>{
    const fixture=createIsolatedFixture(shell);assertDenied(fixture,fixture.run({args:args as string[]}),false,['wrong source SHA','wrong manifest digest'].includes(_label as string)?'MANIFEST':'INPUT');
  });
  test.each([
    ['unreviewed manifest',(f:IsolatedFixture)=>{f.manifest.review='UNREVIEWED';}],
    ['wrong Gradle version',(f:IsolatedFixture)=>{f.manifest.gradleVersion='9.3.0';}],
    ['wrong bootstrap cache slot',(f:IsolatedFixture)=>{f.manifest.bootstrap=f.manifest.bootstrap.replace('23ovyewtku6u96viwx3xl3oks','wrongslot');}],
    ['wrong baseline',(f:IsolatedFixture)=>{f.manifest.baselineSha='0'.repeat(40);}],
    ['manifest source mismatch',(f:IsolatedFixture)=>{f.manifest.sourceSha='0'.repeat(40);}],
    ['untrusted provenance',(f:IsolatedFixture)=>{f.manifest.files[0].origin='https://example.invalid/untrusted';}],
    ['credential-bearing provenance',(f:IsolatedFixture)=>{f.manifest.files[0].origin='https://registry.npmjs.org/file?token='+fixtureToken;}],
    ['escaping file path',(f:IsolatedFixture)=>{f.manifest.files[0].path='../outside';}],
    ['file digest mismatch',(f:IsolatedFixture)=>{f.manifest.files[0].sha256='0'.repeat(64);}],
    ['missing Node inventory',(f:IsolatedFixture)=>{f.manifest.node.pop();}],
    ['missing Maven closure',(f:IsolatedFixture)=>{f.manifest.maven.pop();}],
    ['missing bootstrap marker',(f:IsolatedFixture)=>{f.manifest.files=f.manifest.files.filter((entry:any)=>!entry.path.endsWith('.zip.ok'));}],
    ['unlisted init script',(f:IsolatedFixture)=>{mkdirSync(join(f.gradle,'init.d'),{recursive:true});writeFileSync(join(f.gradle,'init.d/unlisted.gradle'),'synthetic');}],
    ['unexpected tool file',(f:IsolatedFixture)=>{writeFileSync(join(f.tools,'unlisted.exe'),'synthetic');}],
    ['dirty source',(f:IsolatedFixture)=>{f.gitState.status=' M App.tsx';}],
    ['wrong branch',(f:IsolatedFixture)=>{f.gitState.branch='release/minimal-88-20261103';}],
    ['wrong HEAD',(f:IsolatedFixture)=>{f.gitState.sourceSha='2'.repeat(40);}],
    ['hidden tracked source',(f:IsolatedFixture)=>{f.gitState.indexFlags='S App.tsx';}],
    ['local Git worktree configuration',(f:IsolatedFixture)=>{f.gitState.config='extensions.worktreeconfig';}],
    ['local Git content filter',(f:IsolatedFixture)=>{f.gitState.config='filter.synthetic.clean';}],
    ['local Git include',(f:IsolatedFixture)=>{f.gitState.config='include.path';}],
    ['modified product blob',(f:IsolatedFixture)=>{f.gitState.changedPaths='App.tsx';}],
    ['colliding build output',(f:IsolatedFixture)=>{mkdirSync(join(f.repo,'android/app/build'),{recursive:true});writeFileSync(join(f.repo,'android/app/build/existing.txt'),'retained evidence');}],
    ['colliding log output',(f:IsolatedFixture)=>{mkdirSync(join(f.repo,'.local-beta/release-004-isolated/signed'),{recursive:true});writeFileSync(join(f.repo,'.local-beta/release-004-isolated/signed/existing.txt'),'retained evidence');}],
  ] as Array<[string,(fixture:IsolatedFixture)=>void]>)('%s fails closed with zero secret and Gradle calls',(_label,change)=>{
    const codes:Record<string,string>={
      'unreviewed manifest':'MANIFEST','wrong Gradle version':'MANIFEST','wrong bootstrap cache slot':'BOOTSTRAP','wrong baseline':'MANIFEST','manifest source mismatch':'MANIFEST',
      'untrusted provenance':'ORIGIN','credential-bearing provenance':'ORIGIN','escaping file path':'PATH','file digest mismatch':'HASH',
      'missing Node inventory':'NODE_CLOSURE','missing Maven closure':'MAVEN_CLOSURE','missing bootstrap marker':'INVENTORY','unlisted init script':'INVENTORY','unexpected tool file':'INVENTORY',
      'dirty source':'SOURCE','wrong branch':'SOURCE','wrong HEAD':'SOURCE','hidden tracked source':'SOURCE','local Git worktree configuration':'SOURCE_CONFIG','local Git content filter':'SOURCE_CONFIG','local Git include':'SOURCE_CONFIG',
      'modified product blob':'PRODUCT_DRIFT','colliding build output':'OUTPUT_COLLISION','colliding log output':'OUTPUT_COLLISION'};
    const fixture=createIsolatedFixture(shell);change(fixture);assertDenied(fixture,fixture.run(),false,codes[_label]);
  });
  test.each([['root',''],['transitive','node_modules/react-native']])('unresolved Node %s edge rejects an otherwise matching lock and inventory',(_label,location)=>{
    const fixture=createIsolatedFixture(shell),lockPath=join(fixture.repo,'package-lock.json');
    const lock=JSON.parse(readFileSync(lockPath,'utf8'));lock.packages[location].dependencies={'missing-public-package':'1.0.0'};
    writeFileSync(lockPath,JSON.stringify(lock));fixture.manifest.lockSha256=sha256(readFileSync(lockPath));
    assertDenied(fixture,fixture.run(),false,'NODE_CLOSURE');
  });
  test('bootstrap archive and extracted files must agree even when manifest file hashes agree',()=>{
    const fixture=createIsolatedFixture(shell),path=fixture.manifest.bootstrap+'/lib/gradle-launcher-9.3.1.jar';
    const altered='synthetic tampered launcher';writeFileSync(join(fixture.gradle,path),altered);
    Object.assign(fixture.manifest.files.find((entry:any)=>entry.root==='gradle'&&entry.path===path),{size:Buffer.byteLength(altered),sha256:sha256(altered)});
    assertDenied(fixture,fixture.run(),false,'BOOTSTRAP');
  });
  test('ancestor reparse metadata is rejected without creating any link or probing protected files',()=>{
    const fixture=createIsolatedFixture(shell);mockItem(fixture,dirname(fixture.gradle),'Junction',true);
    assertDenied(fixture,fixture.run(),false,'LINK');
  });
  test('staged tool hardlinks remain rejected despite the narrow OS cmd exception',()=>{
    const fixture=createIsolatedFixture(shell);mockItem(fixture,join(fixture.tools,'node/node.exe'),'HardLink');
    assertDenied(fixture,fixture.run(),false,'LINK');
  });
  test.each([['SymbolicLink',true],['UnknownLink',false]] as Array<[string,boolean]>)('fixed OS cmd rejects %s metadata', (linkType,reparse)=>{
    const fixture=createIsolatedFixture(shell);mockItem(fixture,join(process.env.SystemRoot!,'System32/cmd.exe'),linkType,reparse);
    assertDenied(fixture,fixture.run(),false,'TOOLCHAIN');
  });
  test('unresolved Maven transitive edge rejects an otherwise matching POM hash',()=>{
    const fixture=createIsolatedFixture(shell),record=fixture.manifest.maven[0];
    const path=join(fixture.gradle,record.pom),pom=readFileSync(path,'utf8').replace('</project>','<dependencies><dependency><groupId>missing.public</groupId><artifactId>edge</artifactId><version>1.0.0</version></dependency></dependencies></project>');
    writeFileSync(path,pom);record.dependencies=['missing.public:edge:1.0.0'];
    Object.assign(fixture.manifest.files.find((entry:any)=>entry.root==='gradle'&&entry.path===record.pom),{size:Buffer.byteLength(pom),sha256:sha256(pom)});
    assertDenied(fixture,fixture.run(),false,'MAVEN_CLOSURE');
  });
  test.each(['NODE_OPTIONS','NODE_PATH','JAVA_TOOL_OPTIONS','_JAVA_OPTIONS','GRADLE_OPTS','CLASSPATH','GIT_CONFIG_COUNT','GIT_SSH_COMMAND','NPM_CONFIG_PREFIX'])('rejects inherited %s injection without using protected inputs',name=>{
    const fixture=createIsolatedFixture(shell);assertDenied(fixture,fixture.run({environment:{[name]:'synthetic-injection-'+fixtureToken}}),false,'ENVIRONMENT');
  });
  test('PowerShell module-path injection is rejected before public tools can auto-load',()=>{
    const fixture=createIsolatedFixture(shell),result=fixture.run({environment:{PSModulePath:join(fixture.root,'untrusted-modules')}});
    assertDenied(fixture,result,false,'ENVIRONMENT');
  });
  test('ambiguous Firebase/key binding and external native output fail before protected reads',()=>{
    for(const kind of ['firebase','native']){
      const fixture=createIsolatedFixture(shell);
      assertDenied(fixture,fixture.run({args:kind==='firebase'?['-FirebaseConfigFile',fixture.key]:['-NativeBuildStagingDirectory',fixture.root]}),kind==='firebase',kind==='firebase'?'PROTECTED_PATH':'PATH');
    }
  });
  test('synthetic valid preflight binds isolated home and exact flags while suppressing both raw child streams',()=>{
    const fixture=createIsolatedFixture(shell);mockItem(fixture,join(process.env.SystemRoot!,'System32/cmd.exe'),'HardLink');const result=fixture.run();
    expect(result.status).toBe(1);expect(output(result).trim()).toBe('PLAY_ISOLATED_FAILED');
    expect({calls:fixture.gradleCalls(),diagnostic:fixture.diagnostic()}).toMatchObject({calls:['invoked']});
    expect(fixture.protectedAccess()).toEqual(['hash','hash','content','decrypt']);
    const args=fixture.args();
    for(const expected of [':app:bundleInternalPlayRelease','--offline','--no-daemon','--no-configuration-cache','--console=plain',
      '-PveroryInternalPlayAccountCanary=true','-PveroryInternalPlayTransferWorkspace=true','-PveroryInternalPlayAccountVerificationClient=true',
      '-PveroryInternalPlayAccountAiVerification=true','-PveroryInternalPlayAccountBilling=true','-PveroryInternalPlayVersionCode=88',
      '-PreactNativeArchitectures=arm64-v8a','-PveroryFirebaseConfigFile='+fixture.firebase])expect(args).toContain(expected);
    expect(args).not.toContain('System.Object[]');expect(args.match(/-PveroryInternalPlay(?:AccountCanary|TransferWorkspace|AccountVerificationClient|AccountAiVerification|AccountBilling)=true/g)).toHaveLength(5);
    const environment=fixture.childEnvironment();expect(environment).toContain('GRADLE_USER_HOME='+fixture.gradle);
    expect(environment).toContain('JAVA_HOME='+join(fixture.tools,'jdk'));
    expect(environment).toContain('EXPO_NO_DOTENV=1');expect(environment).toContain('EXPO_OFFLINE=1');expect(environment).toContain('EXPO_NO_TELEMETRY=1');
    expect(environment).toMatch(/NODE_OPTIONS=\r?\n/);expect(environment).toMatch(/JAVA_TOOL_OPTIONS=\r?\n/);
    expect(fixture.log().trim()).toBe('PLAY_ISOLATED_CHILD_EXIT=2');
    for(const unsafe of [fixtureSecret,fixtureToken,fixture.root,'private@example.invalid','git-private-ref','stderr-private-warning']){
      expect(output(result)).not.toContain(unsafe);expect(fixture.log()).not.toContain(unsafe);
    }
  });
  test('oversized synthetic child stdout stops at the capture bound without emitting raw output',()=>{
    const fixture=createIsolatedFixture(shell);
    writeFileSync(join(fixture.repo,'android/gradlew.bat'),'@echo off\r\n>> "%~dp0gradle-calls.txt" echo invoked\r\nfor /L %%i in (1,1,20000) do echo '+fixtureToken+'-'+('x'.repeat(64))+'\r\nexit /b 2\r\n');
    const result=fixture.run();expect(result.status).toBe(1);expect(output(result).trim()).toBe('PLAY_ISOLATED_CHILD_OUTPUT_LIMIT');
    expect(fixture.gradleCalls()).toEqual(['invoked']);expect(fixture.protectedAccess()).toEqual(['hash','hash','content','decrypt']);
    expect(fixture.log()).toBe('');expect(output(result)).not.toContain(fixtureToken);expect(output(result)).not.toContain(fixtureSecret);expect(output(result)).not.toContain(fixture.root);
  });
  const editLock=(fixture:IsolatedFixture,change:(lock:any)=>void)=>{
    const path=join(fixture.repo,'package-lock.json'),lock=JSON.parse(readFileSync(path,'utf8'));change(lock);
    writeFileSync(path,JSON.stringify(lock));fixture.manifest.lockSha256=sha256(readFileSync(path));
  };
  const replacePublic=(fixture:IsolatedFixture,root:string,path:string,value:string)=>{
    const base=root==='node'?join(fixture.repo,'node_modules'):root==='tools'?fixture.tools:fixture.gradle;
    writeFileSync(join(base,path),value);const item=fixture.manifest.files.find((entry:any)=>entry.root===root&&entry.path===path);
    item.size=Buffer.byteLength(value);item.sha256=sha256(value);
  };
  test('absent boolean-optional peers pass while installed optional peers still satisfy npm semver',()=>{
    const fixture=createIsolatedFixture(shell);
    editLock(fixture,lock=>{lock.packages[''].peerDependencies={'missing-optional':'^1.0.0','react-native':'^0.86.0'};
      lock.packages[''].peerDependenciesMeta={'missing-optional':{optional:true},'react-native':{optional:true}};});
    const result=fixture.run();expect(output(result).trim()).toBe('PLAY_ISOLATED_FAILED');
    expect({calls:fixture.gradleCalls(),diagnostic:fixture.diagnostic()}).toMatchObject({calls:['invoked']});
  });
  test.each([
    ['required peer',false],['string optional flag','true'],['numeric optional flag',1],['null optional flag',null],
  ])('missing %s never acquires the absent-optional-peer exception',(_label,optional)=>{
    const fixture=createIsolatedFixture(shell);
    editLock(fixture,lock=>{lock.packages[''].peerDependencies={'missing-peer':'*'};lock.packages[''].peerDependenciesMeta={'missing-peer':{optional}};});
    assertDenied(fixture,fixture.run(),false,'NODE_CLOSURE');
  });
  test('optional peer metadata cannot excuse a missing required dependency edge',()=>{
    const fixture=createIsolatedFixture(shell);
    editLock(fixture,lock=>{lock.packages[''].dependencies={'missing-peer':'^1.0.0'};lock.packages[''].peerDependencies={'missing-peer':'*'};
      lock.packages[''].peerDependenciesMeta={'missing-peer':{optional:true}};});
    assertDenied(fixture,fixture.run(),false,'NODE_CLOSURE');
  });
  test.each(['^0.85.0','not-a-version-range','0.86.3-beta.1'])('installed optional peer rejects incompatible or invalid range %s',range=>{
    const fixture=createIsolatedFixture(shell);
    editLock(fixture,lock=>{lock.packages[''].peerDependencies={'react-native':range};lock.packages[''].peerDependenciesMeta={'react-native':{optional:true}};});
    assertDenied(fixture,fixture.run(),false,'NODE_RANGE');
  });
  test('installed required edge also rejects an incompatible semver range',()=>{
    const fixture=createIsolatedFixture(shell);editLock(fixture,lock=>{lock.packages[''].dependencies={'react-native':'^0.85.0'};});
    assertDenied(fixture,fixture.run(),false,'NODE_RANGE');
  });
  test('npm alias range requires the installed target identity as well as a compatible version',()=>{
    const fixture=createIsolatedFixture(shell);editLock(fixture,lock=>{lock.packages[''].dependencies={'lodash.throttle':'npm:lodash.throttle@^4.1.0'};});
    const result=fixture.run();expect(output(result).trim()).toBe('PLAY_ISOLATED_FAILED');expect(fixture.gradleCalls()).toEqual(['invoked']);
  });
  test('npm alias cannot substitute another target with a superficially compatible version',()=>{
    const fixture=createIsolatedFixture(shell);editLock(fixture,lock=>{lock.packages[''].dependencies={'lodash.throttle':'npm:lodash.debounce@^4.1.0'};});
    assertDenied(fixture,fixture.run(),false,'NODE_RANGE');
  });
  test('installed optional peer cannot evade inventory integrity checks',()=>{
    const fixture=createIsolatedFixture(shell);editLock(fixture,lock=>{lock.packages[''].peerDependencies={'react-native':'*'};lock.packages[''].peerDependenciesMeta={'react-native':{optional:true}};});
    fixture.manifest.node.find((item:any)=>item.path==='node_modules/react-native').integrity='sha512-'+Buffer.alloc(64).toString('base64');
    assertDenied(fixture,fixture.run(),false,'NODE_CLOSURE');
  });
  test('legacy Hermes coordinate is rejected even when supplied as a manifest root',()=>{
    const fixture=createIsolatedFixture(shell),current='com.facebook.hermes:hermes-android:250829098.0.17';
    fixture.manifest.mavenRoots=fixture.manifest.mavenRoots.map((entry:string)=>entry===current?'com.facebook.react:hermes-android:0.86.3':entry);
    assertDenied(fixture,fixture.run(),false,'MAVEN_CLOSURE');
  });
  test('rehashed but nonofficial Hermes selection metadata fails its independent source pin',()=>{
    const fixture=createIsolatedFixture(shell);
    replacePublic(fixture,'node','react-native/sdks/hermes-engine/version.properties','HERMES_V1_VERSION_NAME=0.86.3');
    assertDenied(fixture,fixture.run(),false,'RN_CONTRACT');
  });
  test('a Hermes v1 override is rejected instead of silently switching the fixed candidate',()=>{
    const fixture=createIsolatedFixture(shell);appendFileSync(join(fixture.repo,'android/gradle.properties'),'\nhermesV1Enabled=false\n');
    assertDenied(fixture,fixture.run(),false,'RN_CONTRACT');
  });
  test.each(['22.11.0','24.2.0'])('source-incompatible Node %s fails despite self-consistent tool metadata',version=>{
    const fixture=createIsolatedFixture(shell),parts=version.split('.');fixture.manifest.toolchain.nodeVersion=version;
    replacePublic(fixture,'tools','node/include/node/node_version.h',`#define NODE_MAJOR_VERSION ${parts[0]}\n#define NODE_MINOR_VERSION ${parts[1]}\n#define NODE_PATCH_VERSION ${parts[2]}\n`);
    assertDenied(fixture,fixture.run(),false,'NODE_RANGE');
  });
  test('unverified C# helper bytes fail before compilation or protected reads',()=>{
    const fixture=createIsolatedFixture(shell);appendFileSync(join(fixture.repo,'scripts/playWindowsJob.cs'),'\n// unapproved change\n');
    assertDenied(fixture,fixture.run(),false,'JOB_SOURCE');
  });
});
windows('existing Play signing wrapper internal variant arguments',()=>{
  let root:string,repo:string,key:string,credential:string,config:string,shell:string;
  let childEnvironment:NodeJS.ProcessEnv;
  const synthetic='synthetic-wrapper-test-only';
  beforeAll(()=>{
    shell=process.env.VERORY_TEST_POWERSHELL_EXE??join(process.env.SystemRoot!,'System32/WindowsPowerShell/v1.0/powershell.exe');
    // Node does not apply pwsh's Windows PowerShell compatibility cleanup.
    // Inherited PS7 module roots can shadow PS5's built-ins (e.g. Get-FileHash).
    // Use the selected child's real built-ins, without changing the host env.
    childEnvironment={...process.env};
    for(const name of Object.keys(childEnvironment))if(name.toLowerCase()==='psmodulepath')delete childEnvironment[name];
    childEnvironment.PSModulePath=join(dirname(shell),'Modules');
  });
  beforeEach(()=>{
    // Retain each case as task evidence. Never delete existing fixtures or reuse
    // an argv/log file left by another invocation to establish a zero-call result.
    const evidence=resolve('artifacts/release004-unblock-20261105/fx');
    mkdirSync(evidence,{recursive:true});
    root=mkdtempSync(join(evidence,'legacy-'));repo=join(root,'repo');
    for(const dir of ['scripts','android/app','src/config'])mkdirSync(join(repo,dir),{recursive:true});
    const wrapper=readFileSync(resolve('scripts/buildAndroidPlayBundle.ps1'),'utf8');
    writeFileSync(join(repo,'scripts/buildAndroidPlayBundle.ps1'),wrapper.replace("$ErrorActionPreference = 'Stop'",
      "$ErrorActionPreference = 'Stop'\nfunction ConvertTo-SecureString { param([Parameter(ValueFromPipeline)][string]$InputObject) process { $fixture = New-Object System.Security.SecureString; '"+synthetic+"'.ToCharArray() | ForEach-Object { $fixture.AppendChar($_) }; return $fixture } }"));
    copyFileSync(resolve('scripts/playIsolatedPreflight.ps1'),join(repo,'scripts/playIsolatedPreflight.ps1'));
    copyFileSync(resolve('android/play-upload-signing-policy.json'),join(repo,'android/play-upload-signing-policy.json'));
    writeFileSync(join(repo,'app.json'),JSON.stringify({expo:{version:'1.0.1',android:{versionCode:36}}}));
    writeFileSync(join(repo,'src/config/appVersion.ts'),"export const APP_VERSION = '1.0.1';\nexport const ANDROID_VERSION_CODE = 36;");
    writeFileSync(join(repo,'android/app/build.gradle'),'versionName "1.0.1"\nversionCode 36');
    key=join(root,'fake-key.p12');writeFileSync(key,'not-a-keystore');credential=join(root,'synthetic.password.dpapi');writeFileSync(credential,'synthetic-placeholder');
    config=join(root,'synthetic-client.json');writeFileSync(config,'{}');
    writeFileSync(join(repo,'android/gradlew.bat'),'@echo off\r\n> "%~dp0argv.txt" echo %*\r\n> "%~dp0gradle-home.txt" echo %GRADLE_USER_HOME%\r\necho %PLAY_UPLOAD_SIGNING_STORE_PASSWORD%\r\nexit /b 2\r\n');
  });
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
    for(const flag of ['--offline','--no-daemon','--no-configuration-cache'])expect(args).toContain(flag);
    expect(readFileSync(join(repo,'android/gradle-home.txt'),'utf8').trim()).toBe(join(childEnvironment.USERPROFILE!,'.gradle'));
  });
  test('missing confirmed version/config or ordinary use of internal options stops before Gradle',()=>{
    for(const flags of [['-InternalPlayCanary'],['-InternalPlayCanary','-InternalVersionCode','33'],['-InternalVersionCode','33']]){
      expect(run(flags).status).toBe(1);expect(existsSync(join(repo,'android/argv.txt'))).toBe(false);
    }
  });
});
