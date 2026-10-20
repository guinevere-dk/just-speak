import type {StableAccount} from './contracts';
import {AccountAgeDeclaration,AccountAgeReceipt,eligibleAgeDeclaration,validAgeReceipt} from '../config/accountAge';
import {ACCOUNT_SERVICE_VERSION,AccountServiceView} from '../config/accountService';

export type SignupAgeIntent={id:string;version:number;age:AccountAgeDeclaration;attempted:boolean};
export type AccountOnboardingRecord={draft:SignupAgeIntent|null;confirmed:AccountAgeReceipt|null};
export interface OnboardingStorage{getItemAsync(key:string):Promise<string|null>;setItemAsync(key:string,value:string):Promise<void>}
/** Account-scoped coarse declarations only. A local record NEVER grants AI or billing authority. */
export class AccountOnboardingStore{
 private tail:Promise<unknown>=Promise.resolve();
 constructor(private readonly storage:OnboardingStorage,private readonly now=Date.now,private readonly nonce=()=>Math.random().toString(36).slice(2)){}
 private key(account:StableAccount){if(!account.issuer||!account.subject)throw Error('AUTH_REQUIRED');return 'maeil-opic:onboarding:v1:'+JSON.stringify([account.issuer,account.subject]);}
 private async read(account:StableAccount):Promise<AccountOnboardingRecord>{
  const raw=await this.storage.getItemAsync(this.key(account));if(!raw)return {draft:null,confirmed:null};
  let value:any;try{value=JSON.parse(raw);}catch{return {draft:null,confirmed:null};}
  const d=value?.draft,c=value?.confirmed;
  const draft=d&&typeof d.id==='string'&&d.id.length<=160&&d.version===ACCOUNT_SERVICE_VERSION&&typeof d.attempted==='boolean'&&eligibleAgeDeclaration(d.age)?{id:d.id,version:d.version,age:{...d.age},attempted:d.attempted}:null;
  return {draft,confirmed:value?.version===ACCOUNT_SERVICE_VERSION&&validAgeReceipt(c,this.now())?{...c}:null};
 }
 private run<T>(action:()=>Promise<T>){const work=this.tail.then(action);this.tail=work.catch(()=>{});return work;}
 load(account:StableAccount){return this.run(()=>this.read(account));}
 stage(account:StableAccount,age:AccountAgeDeclaration){const captured={...age};if(!eligibleAgeDeclaration(captured))return Promise.reject(Error('ACCOUNT_AGE_REQUIRED'));return this.run(async()=>{
  const draft={id:this.now().toString(36)+'_'+this.nonce(),version:ACCOUNT_SERVICE_VERSION,age:captured,attempted:false};
  await this.storage.setItemAsync(this.key(account),JSON.stringify({version:ACCOUNT_SERVICE_VERSION,draft,confirmed:null}));return draft;
 });}
 begin(account:StableAccount,id:string){return this.run(async()=>{const record=await this.read(account);if(!record.draft||record.draft.id!==id)throw Error('ONBOARDING_CHANGED');const draft={...record.draft,attempted:true};await this.storage.setItemAsync(this.key(account),JSON.stringify({version:ACCOUNT_SERVICE_VERSION,...record,draft}));return draft;});}
 remember(account:StableAccount,service:AccountServiceView){return this.run(async()=>{
  if(service.version!==ACCOUNT_SERVICE_VERSION||!service.accepted||!validAgeReceipt(service.ageDeclaration,this.now()))throw Error('ONBOARDING_UNCONFIRMED');
  await this.storage.setItemAsync(this.key(account),JSON.stringify({version:ACCOUNT_SERVICE_VERSION,draft:null,confirmed:{...service.ageDeclaration}}));
 });}
}
export function createNativeOnboardingStore(){
 const storage=()=>require('expo-sqlite/kv-store').default as OnboardingStorage;
 return new AccountOnboardingStore({getItemAsync:key=>storage().getItemAsync(key),setItemAsync:(key,value)=>storage().setItemAsync(key,value)});
}
