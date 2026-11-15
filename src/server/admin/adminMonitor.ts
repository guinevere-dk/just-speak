import {createHash} from 'crypto';
import type {ServerAccountPrincipal} from '../accounts/contracts';
import {captureAdminMonitor,captureAdminMonitorV2,captureAdminBudgetSnapshot,AdminBudgetSnapshot,AdminBudgetPolicyChange,AdminAiControlChange,AdminBudgetTrialChange} from '../../config/adminMonitor';
import {OpenAiCosts} from './openAiCosts';
import {OperationsStore} from './operationsStore';
export type AdminBudgetActor={identitySha256:string;accountId?:string;authenticatedAtMs:number;signal:AbortSignal;assertCurrent():void};
/** Mutations must call actor.assertCurrent immediately before their durable write. */
export interface AdminBudgetController{
 snapshot():AdminBudgetSnapshot|Promise<AdminBudgetSnapshot>;
 updatePolicy(change:AdminBudgetPolicyChange,actor:AdminBudgetActor):AdminBudgetSnapshot|Promise<AdminBudgetSnapshot>;
 control(change:AdminAiControlChange,actor:AdminBudgetActor):AdminBudgetSnapshot|Promise<AdminBudgetSnapshot>;
 trial?(change:AdminBudgetTrialChange,actor:AdminBudgetActor):AdminBudgetSnapshot|Promise<AdminBudgetSnapshot>;
}
export class AdminBudgetCommandError extends Error{
 constructor(readonly code:'OPERATIONS_CONFLICT'|'OPERATIONS_UNAVAILABLE'){super(code);}
}
export const adminIdentityHash=(principal:ServerAccountPrincipal)=>{
 const i=principal?.account?.identity;
 return i?.provider==='firebase'&&i.issuer==='https://securetoken.google.com/verory'&&typeof i.subject==='string'&&i.subject.length>0
  ?createHash('sha256').update(JSON.stringify([i.issuer,i.subject])).digest('hex'):null;
};
export class AdminMonitor{
 private readonly identities:ReadonlySet<string>;
 constructor(identities:readonly string[],readonly store:OperationsStore,private readonly costs:OpenAiCosts,private readonly now=Date.now,private readonly budget?:AdminBudgetController,private readonly ownerIdentitySha256?:string){
  if(identities.length<1||identities.length>4||new Set(identities).size!==identities.length||identities.some(v=>!/^[a-f0-9]{64}$/.test(v)))throw Error('OPERATIONS_ADMIN_CONFIG_INVALID');this.identities=new Set(identities);
  if(ownerIdentitySha256!==undefined&&(!/^[a-f0-9]{64}$/.test(ownerIdentitySha256)||identities.length!==1||identities[0]!==ownerIdentitySha256)||budget&&!ownerIdentitySha256)throw Error('OPERATIONS_OWNER_CONFIG_INVALID');
 }
 isAdmin(principal:ServerAccountPrincipal){const hash=adminIdentityHash(principal);return hash!==null&&this.identities.has(hash);}
 isOwner(principal:ServerAccountPrincipal){return !!this.budget&&!!this.ownerIdentitySha256&&adminIdentityHash(principal)===this.ownerIdentitySha256;}
 async read(){const costs=await this.costs.read();return captureAdminMonitor({version:1,generatedAtMs:this.now(),...this.store.read(),costs});}
 async readV2(snapshot?:AdminBudgetSnapshot){if(!this.budget)throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE');const [view,budget]=await Promise.all([this.read(),snapshot??this.budget.snapshot()]);return captureAdminMonitorV2({...view,version:2,generatedAtMs:this.now(),budget});}
 async updatePolicy(change:AdminBudgetPolicyChange,actor:AdminBudgetActor){if(!this.budget||actor.identitySha256!==this.ownerIdentitySha256)throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE');actor.assertCurrent();return captureAdminBudgetSnapshot(await this.budget.updatePolicy(change,actor),this.now());}
 async control(change:AdminAiControlChange,actor:AdminBudgetActor){if(!this.budget||actor.identitySha256!==this.ownerIdentitySha256)throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE');actor.assertCurrent();return captureAdminBudgetSnapshot(await this.budget.control(change,actor),this.now());}
 async trial(change:AdminBudgetTrialChange,actor:AdminBudgetActor){
  if(!this.budget?.trial||actor.identitySha256!==this.ownerIdentitySha256||typeof actor.accountId!=='string'||!/^[A-Za-z0-9_:-]{1,160}$/.test(actor.accountId))throw new AdminBudgetCommandError('OPERATIONS_UNAVAILABLE');
  actor.assertCurrent();return captureAdminBudgetSnapshot(await this.budget.trial(change,actor),this.now());
 }
}
export function operationsConfiguration(env:Readonly<Record<string,string|undefined>>){
 if(env.VERORY_OPERATIONS_ENABLED===undefined||env.VERORY_OPERATIONS_ENABLED==='0')return null;
 if(env.VERORY_OPERATIONS_ENABLED!=='1')throw Error('OPERATIONS_CONFIG_INVALID');
 let identities:unknown;try{identities=JSON.parse(env.VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON??'[]');}catch{throw Error('OPERATIONS_CONFIG_INVALID');}
 if(!Array.isArray(identities)||identities.length<1||identities.length>4||new Set(identities).size!==identities.length||identities.some(v=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v)))throw Error('OPERATIONS_CONFIG_INVALID');
 const ownerIdentitySha256=env.VERORY_OPERATIONS_OWNER_IDENTITY_SHA256;
 if(ownerIdentitySha256!==undefined&&(!/^[a-f0-9]{64}$/.test(ownerIdentitySha256)||identities.length!==1||identities[0]!==ownerIdentitySha256))throw Error('OPERATIONS_CONFIG_INVALID');
 const key=env.OPENAI_COSTS_ADMIN_KEY,projectId=env.OPENAI_COSTS_PROJECT_ID;
 if(!!key!==!!projectId||key&&(!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(key)||!/^proj_[A-Za-z0-9_-]{1,128}$/.test(projectId!)))throw Error('OPERATIONS_CONFIG_INVALID');
 return {identities:identities as string[],costs:key?{key,projectId:projectId!}:null,...(ownerIdentitySha256?{ownerIdentitySha256}:{})};
}
