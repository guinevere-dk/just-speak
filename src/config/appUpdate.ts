export const APP_UPDATE_POLICY_PATH='/api/v1/app/update-policy';
export const SERVER_MIN_IMPORTANT_VERSION_CODE=101;
export type AppUpdatePolicy={version:1;importantVersionCode:number;notifyAll:boolean};
export const DEFAULT_UPDATE_POLICY:Readonly<AppUpdatePolicy>=Object.freeze({version:1,importantVersionCode:0,notifyAll:false});
export function parseUpdatePolicy(value:unknown):AppUpdatePolicy{
 const v=value as AppUpdatePolicy;
 if(!v||v.version!==1||!Number.isSafeInteger(v.importantVersionCode)||v.importantVersionCode<0||v.importantVersionCode>2100000000||typeof v.notifyAll!=='boolean')throw Error('UPDATE_POLICY_INVALID');
 return {version:1,importantVersionCode:v.importantVersionCode,notifyAll:v.notifyAll};
}
