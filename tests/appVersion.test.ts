import { readFileSync } from 'fs';
import { APP_VERSION, ANDROID_VERSION_CODE, resolveAppBuildInfo, formatAppBuildInfo } from '../src/config/appVersion';
test('source fallback agrees with the packaged Android and Expo versions',()=>{
  const app=JSON.parse(readFileSync('app.json','utf8')).expo;
  expect(APP_VERSION).toBe(app.version);expect(ANDROID_VERSION_CODE).toBe(app.android.versionCode);
  const gradle=readFileSync('android/app/build.gradle','utf8');
  expect(gradle).toContain(`versionName "${APP_VERSION}"`);expect(gradle).toContain(`versionCode ${ANDROID_VERSION_CODE}`);
});
test('installed metadata overrides JS fallback even for an older installed package',()=>{
  expect(resolveAppBuildInfo({versionName:'older-installed-version',versionCode:19})).toEqual({version:'older-installed-version',buildNumber:19,source:'native'});
});
test.each([null,{}, {versionName:'bad\nvalue',versionCode:24},{versionName:'v24',versionCode:0},{versionName:'v24',versionCode:'24'}])('invalid metadata has a coherent fallback: %p',value=>{
  expect(resolveAppBuildInfo(value)).toEqual({version:APP_VERSION,buildNumber:ANDROID_VERSION_CODE,source:'source'});
});

 test.each([['1.0.1',69,'1.0.1 · 빌드 69'],['1.0.0-beta.5-dev.canary.1.internal-play.canary',68,'1.0.0 · 빌드 68']])('installed version remains distinguishable: %s', (version,code,label)=>{expect(formatAppBuildInfo(resolveAppBuildInfo({versionName:version,versionCode:code}))).toBe(label);});
