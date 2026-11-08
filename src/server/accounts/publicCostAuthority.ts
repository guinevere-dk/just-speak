import {SqlitePublicAiGate} from './publicAiGate';
import type {AiDispatchEnvelope} from './accountAiBudget';

const paidDispatches=new WeakSet<AiDispatchEnvelope>();
/** Provider boundary: a callback merely returning is not an admission. */
export function consumeFencedDispatch(envelope:AiDispatchEnvelope){
  if(!paidDispatches.delete(envelope))throw Error('PUBLIC_DISPATCH_NOT_RESERVED');
}

export const PUBLIC_BUDGET_NAMESPACE='verory-all-paid-ai-v1';
/** Outside the restored service disk. Serializes ALL owners of this namespace;
 * reads the independently durable head, commits next before returning value.
 * Missing head, timeout, concurrent writer or lost acknowledgement must throw.
 * No production adapter is supplied: an in-memory fixture is NOT a witness. */
export interface IndependentBudgetWitness {
  transact<T>(namespace:string,update:(head:string)=>{next:string;value:T}):T;
}
export class FencedPublicCostAuthority {
  private poisoned=false;
  constructor(private gate:SqlitePublicAiGate,private witness:IndependentBudgetWitness) {
    if(!witness||typeof witness.transact!=='function')throw Error('PUBLIC_INDEPENDENT_WITNESS_REQUIRED');
    this.change(()=>undefined);
  }
  private change<T>(work:()=>T):T {
    if(this.poisoned)throw Error('PUBLIC_WITNESS_RECONCILIATION_REQUIRED');
    // Preserve durable changes made by a denial (cap/unknown pause) too.
    let caught:unknown,failed=false;
    let result:T|undefined,expected:T|undefined,calls=0,active=true,completed=false;
    try{result=this.witness.transact(PUBLIC_BUDGET_NAMESPACE,head=>{
      if(!active||++calls!==1)throw Error('PUBLIC_WITNESS_PROTOCOL_INVALID');
      if(!/^[a-f0-9]{64}$/.test(head)||head!==this.gate.stateDigest())throw Error('PUBLIC_STALE_OR_SPLIT_BUDGET');
      let value:T|undefined;
      try{value=work();}catch(e){caught=e;failed=true;}
      expected=value;completed=true;
      return {next:this.gate.stateDigest(),value};
    });active=false;if(!completed||calls!==1||result!==expected)throw Error('PUBLIC_WITNESS_PROTOCOL_INVALID');
    }catch{active=false;this.poisoned=true;throw Error('PUBLIC_WITNESS_RECONCILIATION_REQUIRED');}
    if(failed)throw caught;return result as T;
  }
  reserve(ref:string,amount:number){return this.change(()=>this.gate.reserve(ref,amount));}
  reserveEnvelope(ref:string,amount:number,envelope:AiDispatchEnvelope){
    const admitted=this.reserve(ref,amount);if(admitted)paidDispatches.add(envelope);return admitted;
  }
  finish(ref:string,outcome:unknown){return this.change(()=>this.gate.finish(ref,outcome));}
  halt(){return this.change(()=>this.gate.halt());}
  resume(revision:number,approvalId:string){return this.change(()=>this.gate.resume(revision,approvalId));}
  admitSignup(hour:number,day:number){return this.change(()=>this.gate.admitSignup(hour,day));}
  snapshot(){return this.change(()=>this.gate.snapshot());}
}
