const {unitCost,scenario,model}=require('../../scripts/publicOpsCostModel.cjs');
test('cost model keeps ASR, generation and inactive analysis separate',()=>{
 const u=unitCost();expect(u.asr).toBeCloseTo(.009);expect(u.generation).toBeCloseTo(.0194);expect(u.analysisIfEnabled).toBeCloseTo(.00194);
});
test('3/33 is total not additive; conversion preserves cohort and revenue is net',()=>{
 const r=scenario(1000,.03,1,12900);expect(r.free).toBe(970);expect(r.paid).toBe(30);expect(r.coaching).toBe(3900);expect(r.netRevenueKrw).toBeCloseTo(30*12900/1.1*.85*.98);
});
test('2x request stress does not invent additional revenue; reserves distinguish gross from burn',()=>{
 const a=scenario(1000,.05,1,11900),b=scenario(1000,.05,2,11900);expect(b.aiUsd).toBe(a.aiUsd*2);expect(b.netRevenueKrw).toBe(a.netRevenueKrw);expect(b.reserve8MonthsGrossKrw).toBeCloseTo(b.costsKrw*10);expect(b.reserve8MonthsNetBurnKrw).toBeGreaterThanOrEqual(0);
});
test('48 scenarios, zero-conversion loss, and invalid input rejection',()=>{
 expect(model().rows).toHaveLength(48);expect(scenario(50000,0,2,11900).profitKrw).toBeLessThan(0);expect(()=>scenario(-1,0,1,11900)).toThrow();
});
