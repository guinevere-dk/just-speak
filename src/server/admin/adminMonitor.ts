import {createHash} from 'crypto';
import type {ServerAccountPrincipal} from '../accounts/contracts';
import {captureAdminMonitor} from '../../config/adminMonitor';
import {OpenAiCosts} from './openAiCosts';
import {OperationsStore} from './operationsStore';
export class AdminMonitor{
 private readonly identities:ReadonlySet<string>;
 constructor(identities:readonly string[],readonly store:OperationsStore,private readonly costs:OpenAiCosts,private readonly now=Date.now){
  if(identities.length<1||identities.length>4||new Set(identities).size!==identities.length||identities.some(v=>!/^[a-f0-9]{64}$/.test(v)))throw Error('OPERATIONS_ADMIN_CONFIG_INVALID');this.identities=new Set(identities);
 }
 isAdmin(principal:ServerAccountPrincipal){const i=principal.account.identity;return i.provider==='firebase'&&i.issuer==='https://securetoken.google.com/verory'&&this.identities.has(createHash('sha256').update(JSON.stringify([i.issuer,i.subject])).digest('hex'));}
 async read(){const costs=await this.costs.read();return captureAdminMonitor({version:1,generatedAtMs:this.now(),...this.store.read(),costs});}
}
export function operationsConfiguration(env:Readonly<Record<string,string|undefined>>){
 if(env.VERORY_OPERATIONS_ENABLED===undefined||env.VERORY_OPERATIONS_ENABLED==='0')return null;
 if(env.VERORY_OPERATIONS_ENABLED!=='1')throw Error('OPERATIONS_CONFIG_INVALID');
 let identities:unknown;try{identities=JSON.parse(env.VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON??'[]');}catch{throw Error('OPERATIONS_CONFIG_INVALID');}
 if(!Array.isArray(identities)||identities.length<1||identities.length>4||new Set(identities).size!==identities.length||identities.some(v=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v)))throw Error('OPERATIONS_CONFIG_INVALID');
 const key=env.OPENAI_COSTS_ADMIN_KEY,projectId=env.OPENAI_COSTS_PROJECT_ID;
 if(!!key!==!!projectId||key&&(!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(key)||!/^proj_[A-Za-z0-9_-]{1,128}$/.test(projectId!)))throw Error('OPERATIONS_CONFIG_INVALID');
 return {identities:identities as string[],costs:key?{key,projectId:projectId!}:null};
}
