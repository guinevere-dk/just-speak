/** Offline-only analysis of already collected P5-MVP-08H evidence. No network calls. */
import * as fs from 'fs';
import * as path from 'path';

type System = 'terra' | 'luna2' | 'luna1' | 'mini' | 'gemini';
type Usage = { input: number; cached: number; output: number; total: number };

const root = path.resolve(__dirname, '..');
const evidence = path.join(root, '.local-beta', 'model-comparison-08h');
const baseline = path.join(root, '.local-beta', 'feedback08g');
const map = JSON.parse(fs.readFileSync(path.join(evidence, 'blind-map.json'), 'utf8')) as Record<string, System>;
const fx = 1355.0469174778566; // ECB EUR cross-rate for 2026-09-25: 1545.16 KRW / 1.1403 USD.
const rates: Record<System, { input: number; cached: number; output: number } | null> = {
  terra: { input: 2, cached: 0.20, output: 12 },
  luna2: { input: 0.20, cached: 0.02, output: 1.20 },
  luna1: { input: 0.20, cached: 0.02, output: 1.20 },
  mini: { input: 0.75, cached: 0.075, output: 4.50 },
  gemini: { input: 0.75, cached: 0.075, output: 3.75 },
};
const validCounts: Record<System, number> = { terra: 5, luna2: 4, luna1: 4, mini: 1, gemini: 0 };
const labels = Object.fromEntries(Object.entries(map).map(([label, system]) => [system, label])) as Record<System, string>;

function readJson(file: string): any { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function baselineUsage(caseId: number): Usage {
  const d = readJson(path.join(baseline, `case-${caseId}`, 'diagnostic.json'));
  return { input: d.usage.input_tokens, cached: d.usage.cached_tokens || 0,
    output: d.usage.output_tokens, total: d.usage.input_tokens + d.usage.output_tokens };
}
function currentDiagnostic(system: Exclude<System, 'luna1'>, caseId: number): any {
  return readJson(path.join(evidence, `case-${caseId}`, labels[system], 'diagnostic.json'));
}
function currentUsage(system: Exclude<System, 'luna1'>, caseId: number): Usage | null {
  const u = currentDiagnostic(system, caseId).usage;
  return u && typeof u.inputTokens === 'number' && typeof u.outputTokens === 'number'
    ? { input: u.inputTokens, cached: u.cachedInputTokens || 0, output: u.outputTokens,
      total: u.totalTokens ?? u.inputTokens + u.outputTokens } : null;
}
function add(a: Usage, b: Usage): Usage {
  return { input: a.input + b.input, cached: a.cached + b.cached,
    output: a.output + b.output, total: a.total + b.total };
}
function cost(usage: Usage, system: System): number {
  const rate = rates[system]!;
  return ((usage.input - usage.cached) * rate.input + usage.cached * rate.cached + usage.output * rate.output) / 1_000_000;
}
function sumUsage(rows: Usage[]): Usage {
  return rows.reduce(add, { input: 0, cached: 0, output: 0, total: 0 });
}
function stats(values: number[]) {
  const sorted = [...values].sort((a,b) => a-b);
  const middle = Math.floor(sorted.length / 2);
  return { min: sorted[0], median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    mean: sorted.reduce((a,b) => a+b, 0) / sorted.length, max: sorted[sorted.length - 1] };
}

const systems: System[] = ['terra','luna2','luna1','mini','gemini'];
const analysis: Record<string, any> = {};
for (const system of systems) {
  let usages: Usage[] = [];
  let latency: ReturnType<typeof stats> | null = null;
  if (system === 'luna1') usages = [1,2,3,4,5].map(baselineUsage);
  else if (system === 'luna2') {
    usages = [1,2,3,4,5].map(id => add(baselineUsage(id), currentUsage('luna2', id)!));
    latency = stats([1,2,3,4,5].map(id => currentDiagnostic('luna2', id).latencyMs));
  } else if (system !== 'gemini') {
    usages = [1,2,3,4,5].map(id => currentUsage(system, id)!);
    latency = stats([1,2,3,4,5].map(id => currentDiagnostic(system, id).latencyMs));
  } else {
    latency = stats([1,2,3,4,5].map(id => currentDiagnostic('gemini', id).latencyMs));
  }
  const valid = validCounts[system];
  const totalUsage = usages.length ? sumUsage(usages) : null;
  const dispatchedCost = totalUsage ? (system === 'luna2'
    ? [1,2,3,4,5].reduce((sum, id) => sum + cost(baselineUsage(id), 'luna1') + cost(currentUsage('luna2', id)!, 'luna2'), 0)
    : usages.reduce((sum, usage) => sum + cost(usage, system), 0)) : null;
  const dispatchMean = dispatchedCost === null ? null : dispatchedCost / 5;
  const effective = dispatchedCost === null || valid === 0 ? null : dispatchedCost / valid;
  const full: Record<string, any> = {};
  if (effective !== null) for (const seconds of [60,90,120]) {
    const asr = seconds / 60 * 0.0045;
    full[String(seconds)] = { asrUsd: asr, generationEffectiveUsd: effective,
      totalUsd: asr + effective, totalKrw: (asr + effective) * fx };
  }
  const monthly: Record<string, any> = {};
  if (full['90']) for (const answers of [30,100,300]) {
    const baseKrw = full['90'].totalKrw * answers;
    monthly[String(answers)] = { baseKrw, bufferedKrw: baseKrw * 1.25 };
  }
  analysis[system] = {
    candidate: labels[system], valid, invalid: 5 - valid,
    latencyMs: system === 'luna1' ? null : latency,
    latencyScope: system === 'luna2' ? 'editor pass only' : system === 'gemini' ? 'HTTP 400 adapter rejection' : 'single pass',
    totalUsage,
    meanUsage: totalUsage ? { input: totalUsage.input / 5, cached: totalUsage.cached / 5,
      output: totalUsage.output / 5, total: totalUsage.total / 5 } : null,
    dispatchedCostUsd: dispatchedCost, meanDispatchedCostUsd: dispatchMean,
    meanDispatchedCostKrw: dispatchMean === null ? null : dispatchMean * fx,
    effectiveCostPerValidUsd: effective,
    effectiveCostPerValidKrw: effective === null ? null : effective * fx,
    fullPipeline: full, monthly90s: monthly,
  };
}

const subscriptionPrices = [4900,9900,14900,19900].map(gross => ({ gross, netAfter15PercentStoreFee: gross * 0.85 }));
const unitEconomics: Record<string, any> = {};
for (const system of systems) {
  const model = analysis[system];
  if (!model.monthly90s['100']) continue;
  unitEconomics[system] = {
    standard9900_100: { netAfterStoreFee: 9900 * 0.85,
      bufferedAiCost: model.monthly90s['100'].bufferedKrw,
      contributionBeforeFixedOtherCosts: 9900 * 0.85 - model.monthly90s['100'].bufferedKrw },
    intensive14900_300: { netAfterStoreFee: 14900 * 0.85,
      bufferedAiCost: model.monthly90s['300'].bufferedKrw,
      contributionBeforeFixedOtherCosts: 14900 * 0.85 - model.monthly90s['300'].bufferedKrw },
    intensive19900_300: { netAfterStoreFee: 19900 * 0.85,
      bufferedAiCost: model.monthly90s['300'].bufferedKrw,
      contributionBeforeFixedOtherCosts: 19900 * 0.85 - model.monthly90s['300'].bufferedKrw },
  };
}

const output = {
  task: 'P5-MVP-08I', generatedAt: new Date().toISOString(), realInferenceCalls: 0,
  fx: { date: '2026-09-25', source: 'ECB EUR reference cross', usdPerEur: 1.1403,
    krwPerEur: 1545.16, krwPerUsd: fx },
  pricingDate: '2026-09-27', pricingUsdPerMillion: rates,
  asr: { model: 'gpt-transcribe', usdPerMinute: 0.0045 },
  storeFeeAssumption: { rate: 0.15, scope: 'Korean auto-renewing subscription on 2026-09-27' },
  subscriptionPrices, systems: analysis, unitEconomics,
};
fs.writeFileSync(path.join(evidence, 'cost-analysis-08i.json'), JSON.stringify(output, null, 2));
process.stdout.write(JSON.stringify(output, null, 2));
