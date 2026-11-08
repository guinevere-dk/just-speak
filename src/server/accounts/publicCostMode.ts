import {publicAiGatePolicyFromEnv} from './publicAiGate';
import {validatePublicCostPolicy} from './publicCostEnvelope';

export function publicCostMode(env:Readonly<Record<string,string|undefined>>):boolean {
  const mode=env.VERORY_PRODUCT_MODE;
  if(mode!==undefined&&!['CLOSED_TEST','PUBLIC'].includes(mode))throw Error('PUBLIC_MODE_INVALID');
  // A production deployment may not silently omit or downgrade the mode.
  if(env.BETA_ENV==='production'&&mode!=='PUBLIC')throw Error('PUBLIC_MODE_REQUIRED');
  return mode==='PUBLIC';
}
export function publicCostConfig(env:Readonly<Record<string,string|undefined>>) {
  if(!publicCostMode(env))return undefined;
  const gate=publicAiGatePolicyFromEnv(env);
  if(!gate||gate.currency!=='USD')throw Error('PUBLIC_BUDGET_REQUIRED');
  let raw:unknown;try{const json=env.VERORY_PUBLIC_COST_POLICY_JSON;if(!json||json.length>4096)throw Error();raw=JSON.parse(json);}catch{throw Error('PUBLIC_COST_POLICY_INVALID');}
  const meter=validatePublicCostPolicy(raw);
  if(meter.validUntilMs<gate.validUntilMs)throw Error('PUBLIC_TARIFF_WINDOW_INVALID');
  if(env.VERORY_BILLING_MODEL!=='subscription'||env.VERORY_PLAY_ALLOW_TEST_PURCHASES!=='0'
    ||env.VERORY_CREDIT_PACK_SALES_ENABLED==='1'||env.VERORY_CREDIT_PACK_EXPIRED_LEGACY_MIGRATION==='1'
    ||env.VERORY_SUBSCRIPTION_SALES_ENABLED!=='0')throw Error('PUBLIC_PRODUCT_CONFLICT');
  return {gate,meter}; // Does NOT enable sales or provision any resources.
}
/** Old executable must not possess an independent paid dispatch path. */
export function assertLegacyGatewayMode(mode:string){if(mode==='live')throw Error('LEGACY_PAID_AI_DISABLED');}
