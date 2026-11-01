const {publicPath,stageFixture} = require('../../scripts/androidPlayIsolatedStage.cjs');
const hermes='node_modules/hermes-compiler/hermesc/win64-bin/';
const rn='node_modules/@react-native/gradle-plugin/';
const sqlite='node_modules/expo-sqlite/local-maven-repo/host/exp/exponent/expo.modules.sqlite/';
const header='node_modules/react-native/ReactCommon/react/renderer/components/scrollview/platform/android/react/renderer/components/scrollview/AndroidHorizontalScrollContentViewComponentDescriptor.h';
const allow=(name:string)=>publicPath({path:name,kind:'dependency'});
test('only the four statically referenced Windows compiler files gain binary permission',()=>{
 for(const name of ['hermesc.exe','msvcp140.dll','vcruntime140.dll','vcruntime140_1.dll'])expect(()=>allow(hermes+name)).not.toThrow();
 for(const name of ['icudt64.dll','icuin64.dll','other.dll','other.exe','HERMESC.EXE'])expect(()=>allow(hermes+name)).toThrow();
 expect(()=>allow('node_modules/other/hermesc.exe')).toThrow();
});
test('six RN included build scripts only, no generic Kotlin Gradle extension relaxation',()=>{
 for(const name of ['build.gradle.kts','settings.gradle.kts','shared/build.gradle.kts','shared-testutil/build.gradle.kts','settings-plugin/build.gradle.kts','react-native-gradle-plugin/build.gradle.kts'])expect(()=>allow(rn+name)).not.toThrow();
 for(const name of [rn+'unknown/build.gradle.kts','node_modules/other/build.gradle.kts',rn+'build.gradle.kts.exe'])expect(()=>allow(name)).toThrow();
});
test('all 25 pinned SQLite publication entries accepted; other AAR and md5 rejected',()=>{
 let count=0;
 for(const stem of ['57.0.3/expo.modules.sqlite-57.0.3-sources.jar','57.0.3/expo.modules.sqlite-57.0.3.aar','57.0.3/expo.modules.sqlite-57.0.3.pom','57.0.3/expo.modules.sqlite-57.0.3.module','maven-metadata.xml'])
  for(const suffix of ['','.md5','.sha1','.sha256','.sha512']){expect(()=>allow(sqlite+stem+suffix)).not.toThrow();count++;}
 expect(count).toBe(25);
 expect(()=>allow('node_modules/expo-sqlite/android/shouldUsePublication.groovy')).not.toThrow();
 expect(()=>allow('node_modules/other/android/shouldUsePublication.groovy')).toThrow();
 for(const name of [sqlite+'58.0.0/expo.modules.sqlite-58.0.0.aar',sqlite+'57.0.3/other.aar','node_modules/other/file.aar','node_modules/other/file.md5'])expect(()=>allow(name)).toThrow();
});
test('one exact 184-character Android header only, ordinary 180-character limit stays',()=>{
 expect(header.length).toBe(184);expect(()=>allow(header)).not.toThrow();
 for(const name of [header+'x',header.replace('platform/android','platform/ios/extra'),header.replace('Descriptor.h','OtherDescriptor.h'),'node_modules/a/'+'x'.repeat(180)+'.h'])expect(()=>allow(name)).toThrow();
});
test.each(['hermesc.exe','msvcp140.dll','vcruntime140.dll','vcruntime140_1.dll'])('binary permission does not bypass 16MiB per-file cap: %s',(name)=>{
 const full=require('../../coordination/reports/TASK-019-PLAN.json');
 const keys=['mode','status','sourceSha','applicationId','versionName','versionCode','variant','abi','selectors','taskIntent','buildAllowed','signedBuildReady','signingWrapper'];
 const plan=Object.fromEntries(keys.map(key=>[key,full[key]]));
 const result=stageFixture({fixtureRoot:'NOT_QUERIED',plan,manifest:{sourceSha:plan.sourceSha,files:[{path:hermes+name,kind:'dependency',bytes:16*1024**2+1,sha256:'0'.repeat(64)}]},manifestSha256:'0'.repeat(64),limits:{maxFiles:1,maxBytes:1024**3,minFreeBytes:8*1024**3}},{});
 expect(result).toMatchObject({claimed:false,error:'MANIFEST_REJECTED'});
});
test.each(['../upload.dll','C:/upload.exe','node_modules/a/.env','node_modules/a/con.dll','android/google-services.json',sqlite+'../private.aar'])('private and unsafe patterns retain rejection: %s',(name)=>expect(()=>allow(name)).toThrow());
