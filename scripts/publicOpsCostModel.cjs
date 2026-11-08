// Planning model only: no provider calls, credentials or production telemetry.
// Prices read 2026-11-08; FX/tax/fees/utilization/failure mix are assumptions.
const fs=require('node:fs');
const assumptions=Object.freeze({asOf:'2026-11-08',krwPerUsd:1400,vatDivisor:1.1,playFee:.15,refundFraction:.02,
  fixedMonthlyUsd:19.5,freeUses:3,paidTotalUses:33,audioSeconds:120,inputTokens:2000,outputTokens:1200,
  asrPerMinuteUsd:.0045,terraInputPerMillionUsd:2.5,terraOutputPerMillionUsd:12,lunaInputPerMillionUsd:.25,lunaOutputPerMillionUsd:1.2,
  attemptMultiplier:1.1,egressBytesPerCoaching:1048576,includedEgressGB:5,egressUsdPerGB:.15,contingency:1.25});
function unitCost(a=assumptions){return {asr:a.audioSeconds/60*a.asrPerMinuteUsd,generation:(a.inputTokens*a.terraInputPerMillionUsd+a.outputTokens*a.terraOutputPerMillionUsd)/1e6,
  analysisIfEnabled:(a.inputTokens*a.lunaInputPerMillionUsd+a.outputTokens*a.lunaOutputPerMillionUsd)/1e6};}
function scenario(cohort,conversion,traffic,priceKrw,a=assumptions){
  if(!Number.isSafeInteger(cohort)||cohort<1||![0,.01,.03,.05].includes(conversion)||![1,2].includes(traffic)||![11900,12900].includes(priceKrw))throw Error('INVALID_SCENARIO');
  const paid=cohort*conversion,free=cohort-paid,coaching=free*a.freeUses+paid*a.paidTotalUses,u=unitCost(a);
  const providerAttempts=coaching*a.attemptMultiplier*traffic,aiUsd=providerAttempts*(u.asr+u.generation),egressGB=providerAttempts*a.egressBytesPerCoaching/1e9;
  const egressUsd=Math.max(0,egressGB-a.includedEgressGB)*a.egressUsdPerGB;
  const costsUsd=aiUsd+egressUsd+a.fixedMonthlyUsd,netRevenueKrw=paid*priceKrw/a.vatDivisor*(1-a.playFee)*(1-a.refundFraction),costsKrw=costsUsd*a.krwPerUsd;
  return {cohort,conversion,traffic,priceKrw,free,paid,coaching,providerAttempts,aiUsd,egressGB,egressUsd,fixedUsd:a.fixedMonthlyUsd,costsUsd,costsKrw,netRevenueKrw,profitKrw:netRevenueKrw-costsKrw,
    reserve8MonthsGrossKrw:costsKrw*8*a.contingency,reserve8MonthsNetBurnKrw:Math.max(0,costsKrw-netRevenueKrw)*8*a.contingency};
}
function model(){return {status:'ASSUMPTION_SCENARIOS_NOT_INVOICE',assumptions,units:unitCost(),sources:{asr:'https://developers.openai.com/api/docs/models/gpt-transcribe',terra:'https://developers.openai.com/api/docs/models/gpt-5.6-terra',luna:'https://developers.openai.com/api/docs/models/gpt-5.6-luna',render:'https://render.com/pricing',egress:'https://render.com/docs/outbound-bandwidth',auth:'https://cloud.google.com/identity-platform/pricing',play:'https://support.google.com/googleplay/android-developer/answer/112622?hl=en'},rows:[11900,12900].flatMap(price=>[1000,10000,50000].flatMap(n=>[0,.01,.03,.05].flatMap(p=>[1,2].map(t=>scenario(n,p,t,price)))))};}
if(require.main===module){const result=model();if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n',{flag:'wx'});else console.log(JSON.stringify(result,null,2));}
module.exports={assumptions,unitCost,scenario,model};
