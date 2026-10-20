import {resolveInternalPlayAccountCanary} from './accountDevelopment';
export const ACCOUNT_VERIFICATION_ORIGIN='https://just-speak-account-verification.onrender.com';
export function resolveAccountVerificationClient(native:unknown){
 const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
 return value.accountVerificationClientEnabled===true&&value.transferWorkspaceEnabled===true&&resolveInternalPlayAccountCanary(value);
}
export function resolveAccountAiVerification(native:unknown){
 const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
 return resolveAccountVerificationClient(value)&&value.accountAiVerificationEnabled===true;
}
export function resolveAccountBilling(native:unknown){
 const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
 return resolveAccountVerificationClient(value)&&value.accountBillingEnabled===true;
}
export function getAccountBillingEnabled(){
 const rn=require('react-native') as typeof import('react-native');
 return rn.Platform?.OS==='android'&&resolveAccountBilling(rn.NativeModules?.AppBuildInfo);
}
export function getAccountAiVerificationEnabled(){
 const rn=require('react-native') as typeof import('react-native');
 return rn.Platform?.OS==='android'&&resolveAccountAiVerification(rn.NativeModules?.AppBuildInfo);
}
export function getAccountVerificationClientEnabled(){
 const rn=require('react-native') as typeof import('react-native');
 return rn.Platform?.OS==='android'&&resolveAccountVerificationClient(rn.NativeModules?.AppBuildInfo);
}
