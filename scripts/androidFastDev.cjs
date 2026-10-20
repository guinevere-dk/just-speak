'use strict';
// Local-only Windows workflow. Every device mutation has an explicit emulator serial.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const dir=path.join(root,'.local-beta','fast-dev');
const sdk=process.env.ANDROID_HOME||path.join(process.env.LOCALAPPDATA,'Android','Sdk');
const adb=path.join(sdk,'platform-tools','adb.exe');
const serial='emulator-5556',avd='JustSpeakQa07D',app='com.justspeak.app.dev',port=8088;
const apk=path.join(root,'android','app','build','outputs','apk','devLocal','app-devLocal.apk');
const args=new Set(process.argv.slice(2));
if([...args].some(a=>!['--rebuild','--headless'].includes(a)))throw Error('Use --rebuild or --headless only.');
fs.mkdirSync(dir,{recursive:true});
const stateFile=path.join(dir,'state.json');
let state=fs.existsSync(stateFile)?JSON.parse(fs.readFileSync(stateFile,'utf8')):{};
const env={...process.env,EXPO_NO_DOTENV:'1',EXPO_OFFLINE:'1',EXPO_NO_TELEMETRY:'1'};
// CI disables Metro file watching, so the interactive development server must omit it.
delete env.CI;
function run(file,args,options={}){
  const result=spawnSync(file,args,{cwd:root,env,encoding:'utf8',windowsHide:true,...options});
  if(result.error||result.status!==0)throw Error(`Command failed: ${path.basename(file)} ${(args[0]||'')}; ${result.stderr||result.error||''}`);
  return (result.stdout||'').trim();
}
function device(...a){return run(adb,['-s',serial,...a]);}
function psQuote(value){return "'"+value.replaceAll("'","''")+"'";}
function runBatch(file,a,options={}){
  return run('powershell.exe',['-NoProfile','-NonInteractive','-Command','& '+[file,...a].map(psQuote).join(' ')+'; exit $LASTEXITCODE'],options);
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function nativeHash(){
  const hash=crypto.createHash('sha256');
  function visit(folder){
    for(const entry of fs.readdirSync(folder,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      if(['build','.gradle','.cxx'].includes(entry.name))continue;
      const file=path.join(folder,entry.name);
      if(entry.isDirectory())visit(file);
      else if(/\.(gradle|properties|kt|java|xml|cpp|h|json)$/.test(file)&&entry.name!=='local.properties'){
        hash.update(path.relative(root,file));hash.update(fs.readFileSync(file));
      }
    }
  }
  visit(path.join(root,'android'));
  hash.update(fs.readFileSync(path.join(root,'package-lock.json')));
  return hash.digest('hex');
}
async function status(){try{return await (await fetch(`http://127.0.0.1:${port}/status`,{signal:AbortSignal.timeout(1500)})).text();}catch{return null;}}
async function main(){
  const devices=run(adb,['devices']);
  if(!devices.split(/\r?\n/).some(line=>line.startsWith(serial+'\t'))){
    console.log('Starting local Android emulator (first boot can take a minute)...');
    const emulatorArgs=['-avd',avd,'-port','5556','-no-boot-anim','-no-snapshot-load','-no-snapshot-save','-gpu','swiftshader'];
    if(args.has('--headless'))emulatorArgs.push('-no-window');
    const log=fs.openSync(path.join(dir,'emulator.log'),'a');
    const child=spawn(path.join(sdk,'emulator','emulator.exe'),emulatorArgs,{detached:true,windowsHide:true,stdio:['ignore',log,log]});
    child.unref();fs.closeSync(log);
    let ready=false;
    for(let i=0;i<120;i++){
      await sleep(1000);
      try{if(device('shell','getprop','sys.boot_completed')==='1'){ready=true;break;}}catch{}
    }
    if(!ready)throw Error('Emulator boot incomplete; see .local-beta/fast-dev/emulator.log.');
  }
  if(device('shell','getprop','ro.kernel.qemu')!=='1'||!device('emu','avd','name').split(/\r?\n/).map(line=>line.trim()).includes(avd))
    throw Error('Expected local emulator is not available. No installation performed.');
  if(device('shell','getprop','ro.product.cpu.abi')!=='x86_64')throw Error('Expected x86_64 emulator.');
  const fingerprint=nativeHash();
  const apkHash=()=>crypto.createHash('sha256').update(fs.readFileSync(apk)).digest('hex');
  if(args.has('--rebuild')||!fs.existsSync(apk)||state.nativeHash!==fingerprint||state.apkSha256!==apkHash()){
    console.log('Building devLocal APK locally; subsequent JS edits skip this step...');
    const log=fs.openSync(path.join(dir,'build.log'),'w');
    try{runBatch(path.join(root,'android','gradlew.bat'),['-p',path.join(root,'android'),':app:assembleDevLocal','--offline','--console=plain','--no-configuration-cache',
      '-PveroryDebugKeystoreFile='+path.join(process.env.USERPROFILE,'.android','debug.keystore'),'-PreactNativeArchitectures=x86_64','-PreactNativeDevServerPort='+port,'-PveroryNativeBuildStagingDirectory=C:/Temp/verory-fast-dev-native'],{stdio:['ignore',log,log]});}
    finally{fs.closeSync(log);}
    state.nativeHash=fingerprint;state.apkSha256=apkHash();state.installedSha256=null;
    fs.writeFileSync(stateFile,JSON.stringify(state,null,2)+'\n');
  }
  const tools=fs.readdirSync(path.join(sdk,'build-tools')).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).at(-1);
  const badging=run(path.join(sdk,'build-tools',tools,'aapt.exe'),['dump','badging',apk]);
  if(!badging.includes("package: name='"+app+"'")||!badging.includes('application-debuggable'))throw Error('Unexpected APK identity or non-debug build.');
  const probe=spawnSync(adb,['-s',serial,'shell','pm','path',app],{encoding:'utf8',windowsHide:true});
  if(probe.error||probe.stderr?.trim()||![0,1].includes(probe.status))throw Error('Cannot inspect local development app installation.');
  const installed=(probe.stdout||'').startsWith('package:');
  if(!installed||state.installedSha256!==state.apkSha256){
    console.log('Installing separate VERORY DEV on emulator only...');
    if(!device('install','-r',apk).includes('Success'))throw Error('Dev APK installation failed.');
    state.installedSha256=state.apkSha256;
    fs.writeFileSync(stateFile,JSON.stringify(state,null,2)+'\n');
  }
  const server=await status();
  if(server){
    let alive=false;try{process.kill(state.metroPid,0);alive=true;}catch{}
    if(!alive||state.root!==root||server!=='packager-status:running')throw Error('Port 8088 is already occupied. Existing server was left untouched.');
  }else{
    const log=fs.openSync(path.join(dir,'metro.log'),'a');
    const cli=require.resolve('expo/bin/cli');
    const child=spawn(process.execPath,['--dns-result-order=ipv4first',cli,'start','--localhost','--port',String(port)],{cwd:root,env,detached:true,windowsHide:true,stdio:['ignore',log,log]});
    let exited=false;child.once('exit',()=>{exited=true;});
    child.unref();fs.closeSync(log);state.metroPid=child.pid;
    let ready=false;
    for(let i=0;i<60;i++){await sleep(1000);if(exited)throw Error('Metro exited; see .local-beta/fast-dev/metro.log.');if(await status()==='packager-status:running'){ready=true;break;}}
    if(!ready)throw Error('Metro did not start; see .local-beta/fast-dev/metro.log.');
  }
  state.root=root;state.serial=serial;state.package=app;state.port=port;
  fs.writeFileSync(stateFile,JSON.stringify(state,null,2)+'\n');
  device('reverse','tcp:'+port,'tcp:'+port);
  device('shell','am','start','-n',app+'/com.justspeak.app.MainActivity');
  console.log('READY: VERORY DEV / '+serial+' / localhost:'+port);
  console.log('Edit JS/TS/TSX and save to use Fast Refresh. No Play upload needed.');
  console.log('Native changes: npm run dev:android:rebuild');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});