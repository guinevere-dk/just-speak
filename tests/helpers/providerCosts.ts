import type {ProviderCosts} from '../../src/config/adminMonitor';
/** Explicit synthetic supplier observation for local budget fixtures only. */
export function syntheticProviderCosts(now:number,total=0):ProviderCosts {
 const d=new Date(now),start=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1);
 return {status:'available',currency:'usd',periodStartMs:start,periodEndMs:now,syncedAtMs:now,total,
  days:total===0?[]:[{dateUtc:new Date(start).toISOString().slice(0,10),amount:total}]};
}
