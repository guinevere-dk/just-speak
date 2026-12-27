import {isIosPlatform} from './storePlatformCopy';
import {getNativeBuildInfo} from './platformBuildInfo';

/** Exact native variant opt-in. JS/env/config strings cannot activate ownership or Google. */
export function resolveConnectionCanaryBuild(native:unknown){
  const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
  return value.isDebugBuild===true&&value.developmentAccountCanaryEnabled===true||
    value.isDebugBuild===false&&value.internalPlayAccountCanaryEnabled===true;
}
export function getConnectionCanaryBuild(){
  const rn=require('react-native') as typeof import('react-native');
  return resolveConnectionCanaryBuild(rn.Platform?.OS==='android'?rn.NativeModules?.AppBuildInfo:null);
}
export function resolveInternalPlayAccountCanary(native: unknown){
  const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
  return value.isDebugBuild===false&&value.internalPlayAccountCanaryEnabled===true&&
    value.developmentAccountVaultEnabled===true&&value.developmentGoogleAuthEnabled===true;
}
export function resolveAccountDevelopmentFlags(native: unknown, ios: boolean = false) {
  const value = native && typeof native === 'object' ? native as Record<string, unknown> : {};
  if (ios) {
    const vaultEnabled = value.developmentAccountVaultEnabled === true;
    const googleEnabled = vaultEnabled && value.developmentGoogleAuthEnabled === true;
    const appleEnabled = vaultEnabled && value.developmentAppleAuthEnabled === true;
    return { vaultEnabled, googleEnabled, appleEnabled, canaryEnabled: false };
  }
  const internal=resolveInternalPlayAccountCanary(value);
  const vaultEnabled = (value.isDebugBuild === true || internal) && value.developmentAccountVaultEnabled === true;
  return { vaultEnabled, googleEnabled: vaultEnabled && value.developmentGoogleAuthEnabled === true,
    canaryEnabled:vaultEnabled&&(internal||value.isDebugBuild===true&&value.developmentAccountCanaryEnabled===true) };
}
export function getInternalPlayAccountCanaryEnabled(){
  const rn=require('react-native') as typeof import('react-native');
  return resolveInternalPlayAccountCanary(rn.Platform?.OS==='android'?rn.NativeModules?.AppBuildInfo:null);
}
export function getAccountDevelopmentFlags() {
  const ios = isIosPlatform();
  return resolveAccountDevelopmentFlags(getNativeBuildInfo(), ios);
}
