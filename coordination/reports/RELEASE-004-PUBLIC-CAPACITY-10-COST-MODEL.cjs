// Planning only. No credentials/network. node <file> <new-output.json>
const fs=require('fs'),assert=require('assert/strict');
const a={approved:500,freePerMonth:3,audioSeconds:120,inputTokens:2000,outputTokens:1200,asrUsdPerMinute:.0045,inputUsdPerMillion:2.5,outputUsdPerMillion:12,extraAttempts:1.1,baseInfrastructureUsd:19.5,vatDivisor:1.1,refundAndFraudFraction:.03,egressPerAttemptBytes:1048576,includedEgressGB:5,egressUsdPerGB:.15,safety:1.25};
const unit={asr:a.audioSeconds/60*a.asrUsdPerMinute,generation:(a.inputTokens*a.inputUsdPerMillion+a.outputTokens*a.outputUsdPerMillion)/1e6};
unit.total=unit.asr+unit.generation;unit.withFailure=unit.total*a.extraAttempts;
const mixes=[{name:'5',credits:5,priceKrw:2900},{name:'15',credits:15,priceKrw:6900},{name:'30',credits:30,priceKrw:11900},{name:'equalExpectedMix',credits:50/3,priceKrw:21700/3}];
const rows=[];
for(const fx of [1400,1600])for(const fee of [.15,.30])for(const stress of [1,2,3])for(const conversion of [0,.01,.03,.05,.10])for(const mix of mixes){
 const buyers=500*conversion,paidCredits=buyers*mix.credits,freeCredits=1500,uses=freeCredits+paidCredits;
 const asrUsd=uses*unit.asr*a.extraAttempts*stress,generationUsd=uses*unit.generation*a.extraAttempts*stress;
 const egressUsd=Math.max(0,uses*a.extraAttempts*stress*a.egressPerAttemptBytes/1e9-a.includedEgressGB)*a.egressUsdPerGB;
 const grossKrw=buyers*mix.priceKrw,settledNetKrw=grossKrw/a.vatDivisor*(1-fee)*(1-a.refundAndFraudFraction);
 const totalUsd=asrUsd+generationUsd+egressUsd+a.baseInfrastructureUsd;
 const deferredLiabilityKrw=paidCredits*unit.withFailure*stress*1600*a.safety;
 const freeEgressUsd=Math.max(0,freeCredits*a.extraAttempts*stress*a.egressPerAttemptBytes/1e9-a.includedEgressGB)*a.egressUsdPerGB;
 const freeOnlyMonthKrw=(freeCredits*unit.withFailure*stress+a.baseInfrastructureUsd+freeEgressUsd)*fx;
 rows.push({fx,fee,stress,conversion,mix:mix.name,buyers,freeCredits,paidCredits,asrUsd,generationUsd,egressUsd,grossKrw,settledNetKrw,monthlyCostKrw:totalUsd*fx,monthlyProfitKrw:settledNetKrw-totalUsd*fx,reserve8GrossKrw:totalUsd*fx*8*a.safety,reserve8NetBurnKrw:Math.max(0,totalUsd*fx-settledNetKrw)*8*a.safety,deferredLiabilityKrw,oneCohortNetAfterEscrowKrw:settledNetKrw-deferredLiabilityKrw,expansionFundsAfterExistingFreeAndInfraKrw:settledNetKrw-deferredLiabilityKrw-freeOnlyMonthKrw,
 timing:{immediate:{month1CostKrw:totalUsd*fx,remainingPaidLiabilityAfterDeliveryKrw:0},sixMonthsLater:{month1CostKrw:freeOnlyMonthKrw,month1EscrowKrw:deferredLiabilityKrw,month7DeliveryCostKrw:totalUsd*fx,escrowOutstandingAfter8MonthlySaleCohortsKrw:6*deferredLiabilityKrw},unused:{month1CostKrw:freeOnlyMonthKrw,oneCohortEscrowKrw:deferredLiabilityKrw,escrowAfter8UnusedMonthlyCohortsKrw:8*deferredLiabilityKrw,expiryMonths:null}}});
}
const result={task:'RELEASE-004-PUBLIC-CAPACITY-10',kind:'ESTIMATED_NOT_INVOICE_OR_SUBSCRIPTION',assumptions:a,unit,mixes,rows,
 lifecycle:{monthlyRepurchaseIsAssumption:true,immediate:'monthlyCost includes purchased credits used immediately; reserve consumed as credits delivered',sixMonthsLater:'at month1 current provider cost is free1500 only; paid proceeds remain escrowed; at month7 add paid usage and release escrow on delivery',unused:'no expiry, no breakage revenue; each monthly sale cohort adds future liability; six deferred monthly cohorts multiply oneCohort liability by6',settlement:'gross is not cash received; use settled net after actual fee/VAT/refund/fraud and escrow, then fund recurring free commitments'},
 recommendation:{serverDailyUsd:6,serverMonthlyUsd:150,projectMonthlyUsd:165,organizationAppAllocationUsd:180,organizationTotal:'180 + separately approved other-project allocations; current enforced15 unchanged',reserve8CalculatedKrw:(165+30)*1600*8*1.25,reserve8RecommendedKrw:3200000,prepaidLiabilityAdditional:true},
 incremental100:{freeUsesMonthly:300,monthlyUsd:300*unit.withFailure,monthly3xKrw:300*unit.withFailure*3*1600,reserve8StressKrw:300*unit.withFailure*3*1600*8*1.25},
 infrastructureSensitivity:{oneAccountUpgradeDeltaUsd:18,twoServicesUpgradeDeltaUsd:36,proWorkspaceDeltaUsd:25,extraDiskPerGBUsd:.25,oneAccountUpgradeReserve8DeltaKrw:18*1600*8*1.25,proWorkspaceReserve8DeltaKrw:25*1600*8*1.25},
 sources:{asr:'https://developers.openai.com/api/docs/models/gpt-transcribe',gen:'https://developers.openai.com/api/docs/models/gpt-5.6-terra',render:'https://render.com/pricing',auth:'https://cloud.google.com/identity-platform/pricing',pubsub:'https://cloud.google.com/pubsub/pricing',play:'https://support.google.com/googleplay/android-developer/answer/112622'},unknown:['real length/token distributions','actual invoices','Play15percent eligibility','workspace plan','Firebase/RTDN other services usage','nonexpiring paid balance'],warnings:['all500 retain free3 even after purchase','one pack per converting buyer per modeled month; not automatic renewal','stress multiplies provider spend, not customer entitlement','budget cap can deny delivery: paid liability must be funded before sale']};
assert.equal(rows.length,240);assert.equal(unit.total,.0284);assert.equal(result.recommendation.reserve8CalculatedKrw,3120000);assert(rows.every(r=>r.freeCredits===1500));
if(require.main===module){fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({rows:rows.length,unit,reserve:result.recommendation,free:rows.filter(r=>r.fx===1600&&r.fee===.30&&r.conversion===0&&r.mix==='5').map(r=>({stress:r.stress,cost:r.monthlyCostKrw,reserve:r.reserve8GrossKrw}))}));}
module.exports=result;
