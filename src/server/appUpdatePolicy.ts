import {AppUpdatePolicy,parseUpdatePolicy} from '../config/appUpdate';
/** Public release metadata only. Does not assert that a track/device can install it. */
export function appUpdatePolicy(env:Readonly<Record<string,string|undefined>>):AppUpdatePolicy{
 const code=env.VERORY_UPDATE_IMPORTANT_VERSION_CODE??'0',all=env.VERORY_UPDATE_NOTIFY_ALL??'0';
 if(!/^(0|[1-9][0-9]{0,9})$/.test(code)||!['0','1'].includes(all))throw Error('UPDATE_POLICY_CONFIGURATION_INVALID');
 return parseUpdatePolicy({version:1,importantVersionCode:Number(code),notifyAll:all==='1'});
}
