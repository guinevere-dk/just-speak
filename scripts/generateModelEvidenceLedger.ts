/**
 * generateModelEvidenceLedger.ts
 * 
 * Generates the canonical P1B Model Evidence Ledger by reading existing
 * raw run snapshots from artifacts/benchmark/. Zero inference calls.
 * 
 * Usage:
 *   npx ts-node scripts/generateModelEvidenceLedger.ts
 */

import { writeCanonicalModelEvidenceLedger } from '../src/ai/benchmark/modelEvidenceLedger.v1';

function main() {
  console.log('================================================================');
  console.log('   P1B Stage 1 Model Evidence Ledger Consolidation & Report     ');
  console.log('   Deriving Canonical Evidence Strictly from Run Artifacts      ');
  console.log('================================================================');

  const { filePath, snapshot } = writeCanonicalModelEvidenceLedger();

  console.log(`\nLedger Path:               ${filePath}`);
  console.log(`Generated At:              ${snapshot.generated_at}`);
  console.log(`Total Extracted Entries:   ${snapshot.total_entries}`);
  console.log(`Cumulative Spend:          $${snapshot.cumulative_observed_spend_usd.toFixed(5)} USD`);
  console.log(`Stage 1 Hard Cap:          $${snapshot.stage1_hard_cap_usd.toFixed(2)} USD`);
  console.log(`Remaining Budget:          $${snapshot.remaining_budget_usd.toFixed(5)} USD`);

  console.log('\n--- Canonical Comparable Models (Contract V2 & Analysis) ---');
  console.log('Model ID                      | Status                       | V2 Gen Status (n, Latency, Cost)    | Practice Analysis (n, Latency, Cost)');
  console.log('------------------------------+------------------------------+-------------------------------------+-------------------------------------');

  for (const [modelId, summary] of Object.entries(snapshot.candidate_summary_v2)) {
    const v2Gen = summary.contract_v2_answer_generation;
    const analyze = summary.practice_analysis;

    const v2Str = v2Gen.tested
      ? `${v2Gen.last_status} (n=${v2Gen.sample_count}, ${v2Gen.observed_latencies_ms[0] ?? 0}ms, $${(v2Gen.observed_costs_usd[0] ?? 0).toFixed(5)})`
      : 'NOT_TESTED';

    const analyzeStr = analyze.tested
      ? `${analyze.last_status} (n=${analyze.sample_count}, ${analyze.observed_latencies_ms[0] ?? 0}ms, $${(analyze.observed_costs_usd[0] ?? 0).toFixed(5)})`
      : 'NOT_TESTED';

    const paddedModel = modelId.padEnd(29, ' ');
    const paddedStatus = summary.status_classification.padEnd(28, ' ');
    const paddedV2 = v2Str.padEnd(35, ' ');

    console.log(`${paddedModel} | ${paddedStatus} | ${paddedV2} | ${analyzeStr}`);
  }

  console.log('\n================================================================');
  console.log('Status: SUCCESS (Ledger saved without inference calls, $0 spend)');
}

main();
