import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

// Local integration: the caller explicitly supplies approved Gradle/JDK tools.
// CI without those tools must report this probe skipped, not a synthetic pass.
const localGroovyTest=process.env.TASK018_GROOVY_LIB && process.env.TASK018_JAVA ? test : test.skip;
localGroovyTest('production Groovy gate allows only the proven shared prebuild and retains negative policies',()=>{
 const root=fs.mkdtempSync(path.resolve('artifacts/task-018-guard-'));
 const blocked='LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK';
 const cases:any[]=[];
 const add=(name:string,requested:string[],tasks:string[],expected:string,properties:any={})=>cases.push({name,requested,tasks,properties,expected});
 const shared=['preBuild','preDevLocalBuild','configureCMakeDebug[arm64-v8a]','createBundleDebugJsAndAssets','bundleDebug'];
 add('pure qualified debug bundle shared CMake prebuild',[':app:bundleDebug'],shared,'ALLOW');
 add('pure unqualified debug bundle',['bundleDebug'],shared,'ALLOW');
 add('ordinary dev APK',[':app:assembleDevLocal'],['preDevLocalBuild','packageDevLocal','assembleDevLocal'],'ALLOW');
 add('normal debug without shared edge',[':app:bundleDebug'],['preDebugBuild','bundleDebug'],'ALLOW');
 add('explicit mixed lifecycle',[':app:assembleDevLocal',':app:bundleDebug'],shared.concat('assembleDevLocal'),blocked);
 add('mixed request even minimal graph',[':app:assembleDevLocal',':app:bundleDebug'],shared,blocked);
 add('devLocal bundle',[':app:bundleDevLocal'],['preDevLocalBuild','bundleDevLocal'],blocked);
 add('real devLocal packaging in debug graph',[':app:bundleDebug'],shared.concat('packageDevLocal'),blocked);
 add('unobserved devLocal task',[':app:bundleDebug'],shared.concat('compileDevLocalJavaWithJavac'),blocked);
 add('release mixed',[':app:assembleDevLocal',':app:bundleRelease'],['preDevLocalBuild','bundleRelease'],blocked);
 add('internal Play mixed',[':app:bundleInternalPlayRelease'],['preDevLocalBuild','bundleInternalPlayRelease'],blocked);
 add('release sneaks into pure request',[':app:bundleDebug'],shared.concat('packageInternalPlayRelease'),blocked);
 add('abbreviated task cannot use exception',[':app:bD'],shared,blocked);
 add('multiple requests cannot use exception',[':app:bundleDebug',':app:tasks'],shared,blocked);
 for(const name of ['veroryDevelopmentAccountAuth','veroryDevelopmentAccountCanary','veroryInternalPlayAccountCanary','veroryLocalLearningTransferPreview','veroryInternalPlayTransferWorkspace','veroryLocalLearningMetadataPreview','veroryInternalPlayAccountBilling','veroryInternalPlayAccountAiVerification','veroryInternalPlayAccountVerificationClient','veroryInternalPlayUnsignedPreview']){
  add('enabled '+name,[':app:bundleDebug'],shared,blocked,{[name]:'true'});
  add('invalid '+name,[':app:bundleDebug'],shared,blocked,{[name]:''});
 }
 add('Firebase supplied',[':app:bundleDebug'],shared,blocked,{veroryFirebaseConfigFile:'SYNTHETIC_ONLY'});
 add('explicit false flags',[':app:bundleDebug'],shared,'ALLOW',{veroryInternalPlayAccountBilling:'false'});
 const input=path.join(root,'cases.json');fs.writeFileSync(input,JSON.stringify(cases));
 const java=process.env.TASK018_JAVA!;
 const libs=process.env.TASK018_GROOVY_LIB!;
 const env={NODE_ENV:'test' as const,SystemRoot:process.env.SystemRoot,WINDIR:process.env.WINDIR,USERPROFILE:root,TEMP:root,TMP:root};
 const r=spawnSync(java,['-Duser.home='+root,'-cp',libs,'groovy.ui.GroovyMain',path.resolve('tests/helpers/task018GuardProbe.groovy'),path.resolve('android/app/local-fast-development.gradle'),input],{env,encoding:'utf8',windowsHide:true,timeout:60000});
 fs.writeFileSync(path.join(root,'stdout.json'),r.stdout||'');fs.writeFileSync(path.join(root,'stderr.log'),r.stderr||'');
 expect(r.error).toBeUndefined();expect(r.status).toBe(0);const results=JSON.parse(r.stdout);expect(results).toHaveLength(36);
 expect(results.every((x:any)=>x.result===x.expected)).toBe(true);
});
