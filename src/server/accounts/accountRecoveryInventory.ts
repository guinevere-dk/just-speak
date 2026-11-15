/** Metadata only: no environment, DB, keys or filesystem reads. A disabled
 * feature is not evidence that its old store is absent. Retained stores must be
 * explicitly inventoried before an operator can prepare a whole-server backup. */
export const ACCOUNT_RECOVERY_STORES = [
 'gateway','accounts','account-deletions','account-service','allowances','subscriptions',
 'credit-packs','subscription-sales','account-ai','ai-reports','operations','managed-ai-budget','legal-records',
] as const;
export type AccountRecoveryStore=typeof ACCOUNT_RECOVERY_STORES[number];
export type AccountRecoveryFeatures={phase:'bootstrap'|'billing-only'|'ai-approved';creditPacks:boolean;subscriptionSales:boolean;reports:boolean;operations:boolean;managedBudget:boolean};
export type AccountRecoveryInventoryEntry={scope:AccountRecoveryStore;file:string;role:'active'|'retained';keyFamily:'billing'|'results'|'reports'|'legal'|null};
const failure=():never=>{throw Error('ACCOUNT_RECOVERY_INVENTORY_INVALID');};
const keyFamily=(s:AccountRecoveryStore):AccountRecoveryInventoryEntry['keyFamily']=>
 ['credit-packs','subscriptions','subscription-sales'].includes(s)?'billing':s==='account-ai'?'results':s==='ai-reports'?'reports':s==='legal-records'?'legal':null;
export function accountRecoveryInventory(features:AccountRecoveryFeatures,retainedScopes:readonly AccountRecoveryStore[]=[]):readonly AccountRecoveryInventoryEntry[]{
 if(!features||Object.keys(features).sort().join(',')!=='creditPacks,managedBudget,operations,phase,reports,subscriptionSales'||!['bootstrap','billing-only','ai-approved'].includes(features.phase)
  ||['creditPacks','subscriptionSales','reports','operations','managedBudget'].some(k=>typeof features[k as keyof AccountRecoveryFeatures]!=='boolean')
  ||features.phase==='bootstrap'&&Object.entries(features).some(([k,v])=>k!=='phase'&&v!==false)
  ||features.managedBudget&&(features.phase!=='ai-approved'||!features.creditPacks||!features.operations)
  ||!Array.isArray(retainedScopes)||retainedScopes.length>ACCOUNT_RECOVERY_STORES.length
  ||new Set(retainedScopes).size!==retainedScopes.length||retainedScopes.some(s=>!ACCOUNT_RECOVERY_STORES.includes(s)))failure();
 const active:AccountRecoveryStore[]=['gateway'];
 if(features.phase!=='bootstrap')active.push('accounts','account-deletions','account-service','allowances','subscriptions');
 if(features.creditPacks)active.push('credit-packs');if(features.subscriptionSales)active.push('subscription-sales');
 if(features.phase==='ai-approved')active.push('account-ai');if(features.reports)active.push('ai-reports');
 if(features.operations)active.push('operations');if(features.managedBudget)active.push('managed-ai-budget');
 if(retainedScopes.some(s=>active.includes(s)))failure();
 return Object.freeze([...active.map(scope=>({scope,role:'active' as const})),...retainedScopes.map(scope=>({scope,role:'retained' as const}))]
  .sort((a,b)=>a.scope.localeCompare(b.scope)).map(s=>Object.freeze({...s,file:s.scope+'.sqlite',keyFamily:keyFamily(s.scope)})));
}
/** Accept an exact observed database set. Sidecars belong to listed databases;
 * unexpected SQLite files and missing active/retained files both block capture.
 * The caller must separately check links, ownership, schemas and writer drain. */
export function assertAccountRecoveryInventory(inventory:readonly AccountRecoveryInventoryEntry[],observedFiles:readonly string[]){
 if(!Array.isArray(inventory)||!inventory.length||inventory.length>ACCOUNT_RECOVERY_STORES.length||new Set(inventory.map(e=>e.scope)).size!==inventory.length
  ||inventory.some(e=>!ACCOUNT_RECOVERY_STORES.includes(e.scope)||e.file!==e.scope+'.sqlite'||!['active','retained'].includes(e.role)||e.keyFamily!==keyFamily(e.scope))
  ||!Array.isArray(observedFiles)||new Set(observedFiles).size!==observedFiles.length||observedFiles.length>inventory.length*4)failure();
 const expected=inventory.map(e=>e.file).sort();
 if(observedFiles.some(f=>typeof f!=='string'||!expected.some(e=>f===e||['-wal','-shm','-journal'].some(s=>f===e+s))))throw Error('ACCOUNT_RECOVERY_UNDECLARED_STORE');
 const actual=observedFiles.filter(f=>f.endsWith('.sqlite')).sort();
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('ACCOUNT_RECOVERY_MISSING_STORE');
 return Object.freeze({scopeCount:inventory.length,productionApproval:false as const});
}
