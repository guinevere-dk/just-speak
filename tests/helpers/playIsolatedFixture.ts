import {createHash} from 'crypto';
import {existsSync,mkdtempSync,mkdirSync,readFileSync,writeFileSync} from 'fs';
import {dirname,join,resolve} from 'path';
import {spawnSync} from 'child_process';

// All fixture credentials/tool bytes are synthetic. This harness changes only
// copies of production scripts; production code has no test bypass or fixture flag.
export const fixtureSecret='synthetic-isolated-password-only';
export const fixtureToken='synthetic-token-DO-NOT-LOG';
export const fixtureSha='1111111111111111111111111111111111111111';
const baselineSha='0e632c59d775e072936044d5dce247ae74fb8cc2';
export const sha256=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const quote=(value:string)=>"'"+value.replace(/'/g,"''")+"'";
const write=(file:string,value:string|Buffer)=>{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,value);};
// Minimal stored ZIP, built locally from synthetic bytes: no archive/download tool.
function syntheticZip(files:Record<string,string>):Buffer {
  const local:Buffer[]=[],central:Buffer[]=[];let offset=0;
  for(const [path,content] of Object.entries(files)) {
    const name=Buffer.from(path),bytes=Buffer.from(content);let crc=0xffffffff;
    for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
    crc=(crc^0xffffffff)>>>0;
    const header=Buffer.alloc(30);header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);
    header.writeUInt32LE(crc,14);header.writeUInt32LE(bytes.length,18);header.writeUInt32LE(bytes.length,22);header.writeUInt16LE(name.length,26);
    local.push(header,name,bytes);
    const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);
    directory.writeUInt32LE(crc,16);directory.writeUInt32LE(bytes.length,20);directory.writeUInt32LE(bytes.length,24);directory.writeUInt16LE(name.length,28);directory.writeUInt32LE(offset,42);
    central.push(directory,name);offset+=header.length+name.length+bytes.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22),count=Object.keys(files).length;
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(count,8);end.writeUInt16LE(count,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,directory,end]);
}

export interface IsolatedFixture {
  root:string;repo:string;gradle:string;tools:string;key:string;credential:string;firebase:string;
  manifestPath:string;manifest:any;shell:string;environment:NodeJS.ProcessEnv;gitState:any;
  writeManifest:()=>void;writeGitState:()=>void;run:(options?:{args?:string[];environment?:NodeJS.ProcessEnv;omit?:string[]})=>ReturnType<typeof spawnSync>;
  protectedAccess:()=>string[];metadataAccess:()=>string[];gradleCalls:()=>string[];args:()=>string;childEnvironment:()=>string;log:()=>string;diagnostic:()=>string;
}

export function createIsolatedFixture(shell:string):IsolatedFixture {
  const evidence=resolve('artifacts/release004-unblock-20261105/fx');
  mkdirSync(evidence,{recursive:true});
  const root=mkdtempSync(join(evidence,'isolated-')),repo=join(root,'repo');
  const isolated=join(repo,'artifacts/release-004-isolated');
  const gradle=join(isolated,'gradle'),tools=join(isolated,'tools');
  const key=join(root,'synthetic-upload.p12'),credential=join(root,'synthetic.password.dpapi'),firebase=join(root,'synthetic-firebase.json');
  const accessFile=join(root,'protected-access.txt'),gitFile=join(root,'git-state.json');
  const manifestPath=join(isolated,'public-dependencies.json');
  const state={sourceSha:fixtureSha,branch:'release/isolated-play-signing-20261104',root:repo,status:'',indexFlags:'',changedPaths:'',config:''};
  for(const dir of [repo,gradle,tools,join(repo,'scripts'),join(repo,'android/app'),join(repo,'src/config')])mkdirSync(dir,{recursive:true});
  write(key,'THIS IS NOT A KEYSTORE');write(credential,'THIS IS NOT DPAPI');write(firebase,'{}');
  const protectedPaths=[key,credential,firebase].map(quote).join(',');
  const instrumentation=`
$script:FixtureProtectedPaths=@(${protectedPaths})
function Add-FixtureProtectedAccess([string]$Kind,[object]$Candidate) {
    foreach($value in @($Candidate)) {
        if($value -and $script:FixtureProtectedPaths -contains [string]$value) {
            [IO.File]::AppendAllText(${quote(accessFile)},$Kind+[Environment]::NewLine)
        }
    }
}
function Get-Content {
    [CmdletBinding()] param([object]$LiteralPath,[object]$Path,[switch]$Raw,[string]$Encoding)
    Add-FixtureProtectedAccess 'content' $LiteralPath; Add-FixtureProtectedAccess 'content' $Path
    Microsoft.PowerShell.Management\\Get-Content @PSBoundParameters
}
function Get-FixtureFileHash {
    [CmdletBinding()] param([object]$LiteralPath,[object]$Path,[string]$Algorithm='SHA256')
    Add-FixtureProtectedAccess 'hash' $LiteralPath; Add-FixtureProtectedAccess 'hash' $Path
    Microsoft.PowerShell.Utility\\Get-FileHash @PSBoundParameters
}
function Test-Path {
    [CmdletBinding()] param([object]$LiteralPath,[object]$Path,[string]$PathType)
    Add-FixtureProtectedAccess 'metadata' $LiteralPath; Add-FixtureProtectedAccess 'metadata' $Path
    Microsoft.PowerShell.Management\\Test-Path @PSBoundParameters
}
function ConvertTo-SecureString {
    param([Parameter(ValueFromPipeline)][string]$InputObject)
    process {
        [IO.File]::AppendAllText(${quote(accessFile)},'decrypt'+[Environment]::NewLine)
        $fixture=New-Object System.Security.SecureString
        ${quote(fixtureSecret)}.ToCharArray() | ForEach-Object {$fixture.AppendChar($_)}
        return $fixture
    }
}
`;
  // Windows PowerShell module autoload can replace a same-named mock function.
  // Redirect only copied production callsites before adding this instrumentation.
  const wrapper=readFileSync(resolve('scripts/buildAndroidPlayBundle.ps1'),'utf8').replace(/\bGet-FileHash\b/g,'Get-FixtureFileHash');
  const instrumented=wrapper.replace("$ErrorActionPreference = 'Stop'","$ErrorActionPreference = 'Stop'\n"+instrumentation)
    .replace(/\} catch \{\r?\n    if \(\$isolatedMode\)/,()=>` } catch {
    # Synthetic diagnostic only; redact fixture/user locations and fake secrets.
    $fixtureMessage=$_.Exception.Message.Replace(${quote(root)},'[FIXTURE]').Replace([Environment]::GetFolderPath('UserProfile'),'[USER]').Replace(${quote(fixtureSecret)},'[SECRET]').Replace(${quote(fixtureToken)},'[TOKEN]')
    $fixtureDiagnostic=$_.Exception.GetType().Name+':'+[IO.Path]::GetFileName($_.InvocationInfo.ScriptName)+':'+[string]$_.InvocationInfo.ScriptLineNumber+':'+$fixtureMessage
    foreach($frame in ($_.ScriptStackTrace -split '\\r?\\n')) {
        if($frame -match '^at ([A-Za-z0-9_-]+),.*: line ([0-9]+)$'){$fixtureDiagnostic+=';'+$Matches[1]+':'+$Matches[2]}
    }
    [IO.File]::WriteAllText(${quote(join(root,'diagnostic.txt'))},$fixtureDiagnostic)
    if ($isolatedMode)`);
  write(join(repo,'scripts/buildAndroidPlayBundle.ps1'),instrumented);
  write(join(repo,'scripts/playWindowsJob.cs'),readFileSync(resolve('scripts/playWindowsJob.cs')));
  const fakeZip=syntheticZip({'gradle-9.3.1/bin/gradle.bat':'synthetic bootstrap only','gradle-9.3.1/lib/gradle-launcher-9.3.1.jar':'synthetic launcher only'});
  let helper=readFileSync(resolve('scripts/playIsolatedPreflight.ps1'),'utf8').replace(/\bGet-FileHash\b/g,'Get-FixtureFileHash');
  // The official distribution pin remains in production. A synthetic byte file
  // cannot share its hash; replace that constant only in this copied test helper.
  helper=helper.replace(/b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06/gi,sha256(fakeZip));
  // Test-copy-only Node/tool boundary: real test-host Node and locked semver do
  // pure range evaluation; no dependency copy/download or package scripts run.
  if(require('semver/package.json').version!=='7.8.5')throw new Error('TEST_SEMVER_VERSION');
  helper=helper.replace("$nodeExecutable = Join-PlayPublicPath $Context.Roots.tools 'node/node.exe'",'$nodeExecutable = '+quote(process.execPath))
    .replace("$semverModule = Join-PlayPublicPath $Context.Roots.node 'semver/index.js'",'$semverModule = '+quote(require.resolve('semver')));
  helper+=`
# Test-copy-only native Git boundary. All source assertions remain production code.
function Invoke-PlayIsolatedGit($Context,[string[]]$GitArguments) {
    $fixtureState=[IO.File]::ReadAllText(${quote(gitFile)}) | ConvertFrom-Json
    switch($GitArguments[0]) {
        'symbolic-ref' { return [string]$fixtureState.branch }
        'rev-parse' { if($GitArguments -contains '--show-toplevel'){return [string]$fixtureState.root};return [string]$fixtureState.sourceSha }
        'status' { return [string]$fixtureState.status }
        'ls-files' { return [string]$fixtureState.indexFlags }
        'diff' { return [string]$fixtureState.changedPaths }
        'config' { return [string]$fixtureState.config }
        default { throw 'Unexpected synthetic Git query' }
    }
}
`;
  write(join(repo,'scripts/playIsolatedPreflight.ps1'),helper);
  write(join(repo,'android/play-upload-signing-policy.json'),readFileSync(resolve('android/play-upload-signing-policy.json'),'utf8'));
  write(join(repo,'app.json'),JSON.stringify({expo:{version:'1.1.9',android:{package:'com.justspeak.app',versionCode:88}}}));
  write(join(repo,'src/config/appVersion.ts'),"export const APP_VERSION = '1.1.9';\nexport const ANDROID_VERSION_CODE = 88;");
  write(join(repo,'android/app/build.gradle'),'applicationId "com.justspeak.app"\nversionName "1.1.9"\nversionCode 88');
  write(join(repo,'android/gradle/wrapper/gradle-wrapper.properties'),readFileSync(resolve('android/gradle/wrapper/gradle-wrapper.properties'),'utf8'));
  write(join(repo,'android/settings.gradle'),readFileSync(resolve('android/settings.gradle'),'utf8'));
  write(join(repo,'android/gradle.properties'),readFileSync(resolve('android/gradle.properties'),'utf8'));
  const manifest:any={schemaVersion:1,review:'REVIEWED_OFFLINE_CLOSURE',sourceSha:fixtureSha,baselineSha,
    branch:state.branch,gradleVersion:'9.3.1',files:[],node:[],maven:[],mavenRoots:[],
    toolchain:{javaVersion:'17.0.1',nodeVersion:'22.13.0',compileSdk:'36',buildTools:'36.0.0',ndk:'27.1.12297006',cmake:'3.22.1'},
    bootstrap:'wrapper/dists/gradle-9.3.1-bin/23ovyewtku6u96viwx3xl3oks/gradle-9.3.1',
    distributionZip:'wrapper/dists/gradle-9.3.1-bin/23ovyewtku6u96viwx3xl3oks/gradle-9.3.1-bin.zip'};
  const roots:Record<string,string>={node:join(repo,'node_modules'),gradle,tools};
  const add=(rootName:string,path:string,content:string|Buffer,origin='https://registry.npmjs.org/synthetic/-/synthetic-1.0.0.tgz')=>{
    write(join(roots[rootName],path),content);
    manifest.files.push({root:rootName,path,size:Buffer.byteLength(content),sha256:sha256(content),origin});
  };
  const packages:any={'':{name:'synthetic-fixture',version:'1.0.0'}};
  for(const [name,version] of [['react-native','0.86.3'],['@react-native/gradle-plugin','0.86.3'],['semver','7.8.5'],['lodash.debounce','4.0.8'],['lodash.throttle','4.1.1']]) {
    const resolved='https://registry.npmjs.org/'+name+'/-/'+name.split('/').pop()+'-'+version+'.tgz';
    const integrity='sha512-'+createHash('sha512').update('synthetic integrity '+name).digest('base64');
    packages['node_modules/'+name]={version,resolved,integrity};
    manifest.node.push({path:'node_modules/'+name,version,resolved,integrity});
    const engines=['react-native','@react-native/gradle-plugin'].includes(name)?{node:'^20.19.4 || ^22.13.0 || ^24.3.0 || >= 25.0.0'}:undefined;
    add('node',name+'/package.json',JSON.stringify({name,version,engines}),resolved);
  }
  const semverOrigin=packages['node_modules/semver'].resolved;
  add('node','semver/index.js','synthetic nonexecuted semver inventory',semverOrigin);
  // Actual official metadata pins remain in production. Synthetic metadata is
  // bound only in this test copy, just like the synthetic Gradle ZIP above.
  const contract=helper.slice(helper.indexOf('function Assert-PlayReactNativeContract'),helper.indexOf('function Assert-PlayMavenClosure'));
  for(const [,relative,digest]of contract.matchAll(/'([^']+)'='([a-f0-9]{64})'/g)) {
    let entry=manifest.files.find((item:any)=>item.root==='node'&&item.path===relative);
    if(!entry){const owner=relative.startsWith('@react-native/')?'@react-native/gradle-plugin':'react-native';
      add('node',relative,'synthetic pinned metadata '+relative,packages['node_modules/'+owner].resolved);
      entry=manifest.files[manifest.files.length-1];}
    helper=helper.replace(digest,entry.sha256);
  }
  write(join(repo,'scripts/playIsolatedPreflight.ps1'),helper);
  write(join(repo,'package-lock.json'),JSON.stringify({name:'synthetic-fixture',version:'1.0.0',lockfileVersion:3,packages}));
  write(join(repo,'package.json'),JSON.stringify({name:'synthetic-fixture',dependencies:{'react-native':'0.86.3','lodash.debounce':'4.0.8','lodash.throttle':'4.1.1'}}));
  manifest.lockSha256=sha256(readFileSync(join(repo,'package-lock.json')));
  add('gradle',manifest.distributionZip,fakeZip,'https://services.gradle.org/distributions/gradle-9.3.1-bin.zip');
  add('gradle',manifest.bootstrap+'/bin/gradle.bat','synthetic bootstrap only','https://services.gradle.org/distributions/gradle-9.3.1-bin.zip');
  add('gradle',manifest.bootstrap+'/lib/gradle-launcher-9.3.1.jar','synthetic launcher only','https://services.gradle.org/distributions/gradle-9.3.1-bin.zip');
  add('gradle',manifest.distributionZip+'.ok','','https://services.gradle.org/distributions/gradle-9.3.1-bin.zip');
  for(const coordinate of ['com.facebook.react:react-android:0.86.3','com.facebook.hermes:hermes-android:250829098.0.17','org.gradle.toolchains.foojay-resolver-convention:org.gradle.toolchains.foojay-resolver-convention.gradle.plugin:1.0.0']) {
    const [group,artifact,version]=coordinate.split(':');
    const base='caches/modules-2/files-2.1/'+group+'/'+artifact+'/'+version+'/synthetic/';
    const pom=base+artifact+'-'+version+'.pom',binary=base+artifact+'-'+version+'.jar';
    const origin='https://repo.maven.apache.org/maven2/'+group.replace(/\./g,'/')+'/'+artifact+'/'+version+'/';
    add('gradle',pom,`<project><modelVersion>4.0.0</modelVersion><groupId>${group}</groupId><artifactId>${artifact}</artifactId><version>${version}</version></project>`,origin+artifact+'-'+version+'.pom');
    add('gradle',binary,'synthetic Maven artifact',origin+artifact+'-'+version+'.jar');
    manifest.maven.push({coordinate,pom,artifacts:[binary],dependencies:[]});manifest.mavenRoots.push(coordinate);
  }
  const toolOrigin='https://github.com/synthetic/public-tool';
  for(const path of ['git/cmd/git.exe','node/node.exe','jdk/bin/java.exe','jdk/bin/keytool.exe','jdk/bin/jarsigner.exe','android-sdk/platform-tools/adb.exe'])add('tools',path,'synthetic nonexecutable tool '+path,toolOrigin);
  add('tools','jdk/release','JAVA_VERSION="17.0.1"',toolOrigin);
  add('tools','node/include/node/node_version.h','#define NODE_MAJOR_VERSION 22\n#define NODE_MINOR_VERSION 13\n#define NODE_PATCH_VERSION 0\n',toolOrigin);
  add('tools','android-sdk/platforms/android-36/source.properties','AndroidVersion.ApiLevel=36',toolOrigin);
  for(const [path,version] of [['build-tools','36.0.0'],['ndk','27.1.12297006'],['cmake','3.22.1']])add('tools',`android-sdk/${path}/${version}/source.properties`,'Pkg.Revision='+version,toolOrigin);
  const systemRoot=process.env.SystemRoot!;
  const systemCmd=join(systemRoot,'System32/cmd.exe');
  manifest.systemCmdSha256=sha256(readFileSync(systemCmd));
  const environment:NodeJS.ProcessEnv={SystemRoot:systemRoot,WINDIR:systemRoot,ComSpec:systemCmd,
    USERPROFILE:process.env.USERPROFILE,HOMEDRIVE:process.env.HOMEDRIVE,HOMEPATH:process.env.HOMEPATH,
    TEMP:join(root,'shell-temp'),TMP:join(root,'shell-temp'),PATHEXT:'.COM;.EXE;.BAT;.CMD',
    PATH:join(systemRoot,'System32'),PSModulePath:join(dirname(shell),'Modules')};
  mkdirSync(environment.TEMP!,{recursive:true});
  write(join(repo,'android/gradlew.bat'),`@echo off\r\n>> "%~dp0gradle-calls.txt" echo invoked\r\n> "%~dp0argv.txt" echo %*\r\n> "%~dp0child-env.txt" (\r\necho GRADLE_USER_HOME=%GRADLE_USER_HOME%\r\necho JAVA_HOME=%JAVA_HOME%\r\necho ANDROID_HOME=%ANDROID_HOME%\r\necho TEMP=%TEMP%\r\necho TMP=%TMP%\r\necho PATH=%PATH%\r\necho USERPROFILE=%USERPROFILE%\r\necho EXPO_NO_DOTENV=%EXPO_NO_DOTENV%\r\necho EXPO_OFFLINE=%EXPO_OFFLINE%\r\necho EXPO_NO_TELEMETRY=%EXPO_NO_TELEMETRY%\r\necho NODE_OPTIONS=%NODE_OPTIONS%\r\necho JAVA_TOOL_OPTIONS=%JAVA_TOOL_OPTIONS%\r\n)\r\necho %PLAY_UPLOAD_SIGNING_STORE_PASSWORD%\r\necho ${fixtureToken} ${root} private@example.invalid https://example.invalid/token\r\necho git-private-ref stderr-private-warning 1>&2\r\nexit /b 2\r\n`);
  const text=(file:string)=>existsSync(file)?readFileSync(file,'utf8'):'';
  const fixture:IsolatedFixture={root,repo,gradle,tools,key,credential,firebase,manifestPath,manifest,shell,environment,gitState:state,
    writeManifest:()=>write(manifestPath,JSON.stringify(manifest)),writeGitState:()=>write(gitFile,JSON.stringify(state)),
    run:(options={})=>{
      fixture.writeManifest();fixture.writeGitState();
      const pairs=[['-KeystorePath',key],['-CredentialPath',credential],['-IsolatedGradleUserHome',gradle],
        ['-PublicDependencyManifest',manifestPath],['-ExpectedSourceSha',fixtureSha],['-ExpectedManifestSha256',sha256(readFileSync(manifestPath))],
        ['-InternalVersionCode','88'],['-FirebaseConfigFile',firebase],['-ReactNativeArchitectures','arm64-v8a'],['-NativeBuildStagingDirectory',join(isolated,'native')]];
      const switches=['-InternalPlayCanary','-TransferWorkspace','-AccountVerificationClient','-AccountAiVerification','-AccountBilling'];
      const extra=options.args??[],overridden=new Set(extra.filter(value=>value.startsWith('-')));
      const omitted=new Set(options.omit??[]);
      const args=pairs.filter(([name])=>!overridden.has(name)&&!omitted.has(name)).flat().concat(switches.filter(name=>!overridden.has(name)&&!omitted.has(name)),extra);
      return spawnSync(shell,['-NoProfile','-NonInteractive','-File',join(repo,'scripts/buildAndroidPlayBundle.ps1'),...args],
        {encoding:'utf8',timeout:30000,env:{...environment,...options.environment}});
    },
    protectedAccess:()=>text(accessFile).trim().split(/\r?\n/).filter(value=>value&&value!=='metadata'),
    metadataAccess:()=>text(accessFile).trim().split(/\r?\n/).filter(value=>value==='metadata'),
    gradleCalls:()=>text(join(repo,'android/gradle-calls.txt')).trim().split(/\r?\n/).filter(Boolean),
    args:()=>text(join(repo,'android/argv.txt')),childEnvironment:()=>text(join(repo,'android/child-env.txt')),
    log:()=>text(join(repo,'.local-beta/release-004-isolated/signed/gradle-redacted.log')),diagnostic:()=>text(join(root,'diagnostic.txt'))};
  fixture.writeManifest();fixture.writeGitState();return fixture;
}
