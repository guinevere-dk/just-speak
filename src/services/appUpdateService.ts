import {AppUpdatePolicy,DEFAULT_UPDATE_POLICY,parseUpdatePolicy,APP_UPDATE_POLICY_PATH} from '../config/appUpdate';
import {ACCOUNT_VERIFICATION_ORIGIN} from '../config/accountVerificationClient';
import {getIosAppStoreUrl,getStorePlatformCopy,isIosPlatform} from '../config/storePlatformCopy';
import {getNativeBuildInfo} from '../config/platformBuildInfo';
export type PlayUpdateInfo={available:boolean;versionCode:number;priority:number;inProgress:boolean;downloaded:boolean;immediateAllowed:boolean};
export type UpdateState={phase:'idle'|'checking'|'ready'|'unavailable'|'error'|'updating';info:PlayUpdateInfo|null;important:boolean;notify:boolean;message:string|null;presentation:'required'|'notice'|null};
export interface PlayUpdatePort{check():Promise<unknown>;start():Promise<string>;complete():Promise<unknown>;openStore():Promise<unknown>}
export function parsePlayUpdateInfo(value:unknown):PlayUpdateInfo{
 const v=value as PlayUpdateInfo;
 if(!v||!Number.isSafeInteger(v.versionCode)||v.versionCode<0||!Number.isInteger(v.priority)||v.priority<0||v.priority>5||['available','inProgress','downloaded','immediateAllowed'].some(k=>typeof v[k as keyof PlayUpdateInfo]!=='boolean'))throw Error('PLAY_UPDATE_INVALID');
 return {available:v.available,versionCode:v.versionCode,priority:v.priority,inProgress:v.inProgress,downloaded:v.downloaded,immediateAllowed:v.immediateAllowed};
}
export function updateOffer(info:PlayUpdateInfo,installed:number,policy:AppUpdatePolicy){
 const available=info.available&&info.versionCode>installed;
 const offered=(info.available||info.inProgress||info.downloaded)&&info.versionCode>installed;
 const important=offered&&(info.priority>=4||(policy.importantVersionCode>installed&&policy.importantVersionCode<=info.versionCode));
 return {available,important,notify:info.inProgress||info.downloaded||(available&&(important||policy.notifyAll))};
}
export async function fetchUpdatePolicy():Promise<AppUpdatePolicy>{
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),1500);
 try{const response=await fetch(ACCOUNT_VERIFICATION_ORIGIN+APP_UPDATE_POLICY_PATH,{method:'GET',signal:abort.signal,redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('UPDATE_POLICY_UNAVAILABLE');const raw=await response.text();if(raw.length>1024)throw Error('UPDATE_POLICY_INVALID');return parseUpdatePolicy(JSON.parse(raw));
 }finally{clearTimeout(timer);}
}
/** Quiet, single-flight availability reads. No AI calls, authentication or quota refresh. */
export class AppUpdateService{
 private state:UpdateState={phase:'idle',info:null,important:false,notify:false,message:null,presentation:null};
 private listeners=new Set<()=>void>();private checkFlight:Promise<void>|null=null;private actionFlight:Promise<void>|null=null;
 private launchWindow=true;private launchCheckStarted=false;
 private lastPolicy:AppUpdatePolicy=DEFAULT_UPDATE_POLICY;
 private lastCheck=-Infinity;private closed=false;private generation=0;
 constructor(private port:PlayUpdatePort|null,private installed:number,private policy:()=>Promise<AppUpdatePolicy>=fetchUpdatePolicy,private now=Date.now){}
 snapshot=()=>this.state;
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn);};};
 private set(patch:Partial<UpdateState>){if(this.closed)return;this.state={...this.state,...patch};this.listeners.forEach(fn=>fn());}
 /** A late launch result must not interrupt a learner who already started using the app. */
 beginUse(){this.launchWindow=false;}
 private presentation(offer:{important:boolean;notify:boolean},atLaunch=false):UpdateState['presentation']{
  if(!offer.notify)return null;
  const desired=offer.important?'required':'notice';
  return atLaunch&&this.launchWindow?desired:this.state.presentation===desired?desired:null;
 }
 async check(manual=false):Promise<void>{
  if(this.closed||this.actionFlight)return;if(this.checkFlight)return this.checkFlight;
  if(!manual&&!this.state.important&&this.now()-this.lastCheck<10*60*1000)return;
  if(!this.port){this.set({phase:'unavailable',message:manual?getStorePlatformCopy().checkStoreLabel:null});return;}
  const atLaunch=!manual&&!this.launchCheckStarted;this.launchCheckStarted=true;
  this.lastCheck=this.now();const generation=this.generation;
  if(manual)this.set({phase:'checking',message:null});
  const work=(async()=>{try{
   const raw=await this.port!.check();
   if(this.closed||generation!==this.generation)return;
   const info=parsePlayUpdateInfo(raw);
   const hasCandidate=(info.available||info.inProgress||info.downloaded)&&info.versionCode>this.installed;
   const policy=hasCandidate?await this.policy().then(parseUpdatePolicy).catch(()=>this.lastPolicy):this.lastPolicy;
   if(this.closed||generation!==this.generation)return;
   const offer=updateOffer(info,this.installed,policy);this.lastPolicy=policy;
   this.set({phase:'ready',info,important:offer.important,notify:offer.notify,presentation:this.presentation(offer,atLaunch),message:manual&&!offer.available&&!info.inProgress&&!info.downloaded?'현재 이용 가능한 최신 버전이에요.':null});
  }catch{if(generation===this.generation)this.set(this.state.important?{phase:'error',message:'업데이트를 확인하지 못했어요. 다시 시도해 주세요.'}:{phase:'error',info:null,important:false,notify:false,presentation:null,message:manual?'업데이트를 확인하지 못했어요.':null});}})();
  this.checkFlight=work;try{await work;}finally{if(this.checkFlight===work)this.checkFlight=null;}
 }
 async update():Promise<void>{
  if(this.closed||this.actionFlight||this.checkFlight)return;
  if(!this.port)return;
  ++this.generation;this.set({phase:'updating',message:null});
  const work=(async()=>{try{
   // Refresh one-use Play data. Never restart from a stale availability response.
   const info=parsePlayUpdateInfo(await this.port!.check());if(this.closed)return;
   const offer=updateOffer(info,this.installed,this.lastPolicy);
   if(!(info.available||info.inProgress||info.downloaded)||info.versionCode<=this.installed){this.set({info,important:false,notify:false,presentation:null,message:'현재 이용 가능한 최신 버전이에요.'});return;}
   this.set({info,important:offer.important,notify:offer.notify,presentation:this.presentation(offer)});
   if(info.downloaded){await this.port!.complete();return;}
   if((info.available&&info.versionCode>this.installed||info.inProgress)&&info.immediateAllowed){
    const result=await this.port!.start();if(result==='cancelled')this.set({message:'업데이트를 취소했어요.'});
    else if(result!=='accepted')throw Error('PLAY_UPDATE_FAILED');
   }else await this.port!.openStore();
  }catch{this.set({message:getStorePlatformCopy().updateStartFailedLabel});}
   finally{if(!this.closed)this.set({phase:'ready'});}})();
  this.actionFlight=work;try{await work;}finally{if(this.actionFlight===work)this.actionFlight=null;}
 }
 async openStore(){try{await this.port?.openStore();}catch{this.set({message:getStorePlatformCopy().openStoreFailedLabel});}}
 close(){this.closed=true;++this.generation;this.listeners.clear();}
}
export function nativeAppUpdatePort():PlayUpdatePort|null{
 try{
  const {Platform,NativeModules,Linking}=require('react-native');
  if(isIosPlatform()){
   const ascAppId=typeof getNativeBuildInfo()?.ascAppId==='string'?String(getNativeBuildInfo()?.ascAppId):'';
   const url=getIosAppStoreUrl(ascAppId);
   return {
    check:async()=>({available:false,versionCode:0,priority:0,inProgress:false,downloaded:false,immediateAllowed:false}),
    start:async()=>'cancelled',
    complete:async()=>{},
    openStore:()=>Linking.openURL(url),
   };
  }
  const port=NativeModules.PlayUpdates;
  return Platform?.OS==='android'&&port&&['check','start','complete','openStore'].every(k=>typeof port[k]==='function')?port:null;
 }catch{return null;}
}
