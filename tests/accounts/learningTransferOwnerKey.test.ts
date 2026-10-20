import {execFileSync} from 'child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {ownerKey} from '../../src/accounts/contracts';

test('real Android JSON escaping agrees with JS registry owners while different accounts and noncanonical keys remain rejected',()=>{
  const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||join(process.env.LOCALAPPDATA||join(process.env.USERPROFILE||'','AppData','Local'),'Android','Sdk');
  const sourceRoot=join(sdk,'sources');
  const candidates=readdirSync(sourceRoot).filter(n=>/^android-\d+$/.test(n)).sort((a,b)=>Number(b.slice(8))-Number(a.slice(8)));
  const platform=candidates.find(n=>existsSync(join(sourceRoot,n,'org','json','JSONStringer.java')));
  if(!platform)throw Error('ANDROID_SDK_JSON_SOURCES_REQUIRED');
  const jsonRoot=join(sourceRoot,platform,'org','json');
  // Assert the platform implementation, not the desktop org.json dependency.
  expect(readFileSync(join(jsonRoot,'JSONStringer.java'),'utf8')).toContain("case '/':");
  const out=mkdtempSync(join(tmpdir(),'verory-android-owner-'));
  try {
    const annotations=[
      ['android/compat/annotation/UnsupportedAppUsage.java','package android.compat.annotation; public @interface UnsupportedAppUsage { }'],
      ['android/annotation/SystemApi.java','package android.annotation; public @interface SystemApi { public enum Client { MODULE_LIBRARIES }; Client client(); }'],
      ['libcore/util/NonNull.java','package libcore.util; @java.lang.annotation.Target({java.lang.annotation.ElementType.TYPE_USE}) public @interface NonNull { }'],
      ['libcore/util/Nullable.java','package libcore.util; @java.lang.annotation.Target({java.lang.annotation.ElementType.TYPE_USE}) public @interface Nullable { }'],
    ];
    const stubPaths=annotations.map(([name,text])=>{const file=join(out,name);mkdirSync(resolve(file,'..'),{recursive:true});writeFileSync(file,text);return file;});
    const jsonSources=readdirSync(jsonRoot).filter(n=>n.endsWith('.java')).map(n=>join(jsonRoot,n));
    execFileSync('javac',['-encoding','UTF-8','-d',out,...stubPaths,...jsonSources,
      'android/app/src/main/java/com/justspeak/app/LearningTransferOwnerKey.java','tests/native/LearningTransferOwnerKeyCheck.java'],{timeout:30000,stdio:['ignore','pipe','pipe']});
    const subjects=['synthetic-owner','path/owner','slash\\/owner','quotes"and\\owner','unicode-합성-😀','<script>/synthetic','ctrl\n\t\b\f\r\u0001end','separator\u2028\u2029end'];
    const fixtures=join(out,'synthetic-owners.tsv');
    writeFileSync(fixtures,subjects.map(subject=>[subject,ownerKey({kind:'account',account:{issuer:'https://securetoken.google.com/verory',subject}})].map(v=>Buffer.from(v,'utf8').toString('base64')).join('\t')).join('\n'));
    const result=JSON.parse(execFileSync('java',['-cp',out,'com.justspeak.app.LearningTransferOwnerKeyCheck',fixtures],{encoding:'utf8',timeout:30000}));
    expect(result).toEqual({passed:26,preFixCanonicalOwnerRejected:8,actualFirebase:false,personalDataRead:false});
  } finally {
    const absolute=realpathSync(out),tempRoot=realpathSync(tmpdir());
    if(absolute!==resolve(out)||!absolute.startsWith(tempRoot+sep)||!absolute.split(sep).pop()!.startsWith('verory-android-owner-'))throw Error('TEST_TEMP_PATH_OUTSIDE_EXPECTED_ROOT');
    rmSync(absolute,{recursive:true,force:true});
  }
},60000);