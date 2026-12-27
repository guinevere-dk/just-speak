import {resolveInternalPlayAccountCanary} from './accountDevelopment';
import {isIosPlatform} from './storePlatformCopy';
import {getNativeBuildInfo} from './platformBuildInfo';
export const ACCOUNT_VERIFICATION_ORIGIN='https://just-speak-account-verification.onrender.com';
export function resolveAccountVerificationClient(native:unknown, ios:boolean=false){
 const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
 if(ios)return value.accountVerificationClientEnabled===true&&value.developmentAccountVaultEnabled===true;
 return value.accountVerificationClientEnabled===true&&value.transferWorkspaceEnabled===true&&resolveInternalPlayAccountCanary(value);
}
export function resolveAccountAiVerification(native:unknown, ios:boolean=false){
 const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
 return resolveAccountVerificationClient(value,ios)&&value.accountAiVerificationEnabled===true;
}
export function resolveAccountBilling(native:unknown, ios:boolean=false){
 const value=native&&typeof native==='object'?native as Record<string,unknown>:{};
 return resolveAccountVerificationClient(value,ios)&&value.accountBillingEnabled===true;
}
export function getAccountBillingEnabled(){
 const ios=isIosPlatform();
 const rn=require('react-native') as typeof import('react-native');
 return (rn.Platform?.OS==='android'||ios)&&resolveAccountBilling(getNativeBuildInfo(),ios);
}
export function getAccountAiVerificationEnabled(){
 const ios=isIosPlatform();
 const rn=require('react-native') as typeof import('react-native');
 return (rn.Platform?.OS==='android'||ios)&&resolveAccountAiVerification(getNativeBuildInfo(),ios);
}
export function getAccountVerificationClientEnabled(){
 const ios=isIosPlatform();
 const rn=require('react-native') as typeof import('react-native');
 return (rn.Platform?.OS==='android'||ios)&&resolveAccountVerificationClient(getNativeBuildInfo(),ios);
}
