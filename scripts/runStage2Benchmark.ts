/**
 * runStage2Benchmark.ts
 * CLI entrypoint for guarded P1B Stage 2 Screening Benchmark Runner
 * 
 * Usage:
 *   npx ts-node scripts/runStage2Benchmark.ts --dry-run
 *   npx ts-node scripts/runStage2Benchmark.ts --execute
 */

import {
  runStage2ScreeningBenchmark,
  createStage2RunManifest,
  createStage2CallPlan,
  createStage2BlindReviewMapping,
} from '../src/ai/benchmark/stage2Runner.v1';
import {
  STAGE2_DEFAULT_APPROVAL_GATE,
} from '../src/ai/benchmark/stage2Design.v1';

async function main() {
  const args = process.argv.slice(2);
  const isExecute = args.includes('--execute');
  const isDryRun = !isExecute || args.includes('--dry-run');

  console.log('================================================================');
  console.log(' P1B Stage 2 Screening Benchmark Runner (280 Calls Matrix)      ');
  console.log(' 6 GEN Models + 2 Cloud ASR Models ($2.50 Proposed Cap)         ');
  console.log('================================================================');
  console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Guarded Live Inference)'}`);

  const manifest = createStage2RunManifest();
  const callPlan = createStage2CallPlan(manifest.run_id, manifest);
  const blindMapping = createStage2BlindReviewMapping(callPlan);

  console.log('----------------------------------------------------------------');
  console.log(`Run ID:                 ${manifest.run_id}`);
  console.log(`Protocol Version:       ${manifest.stage2_protocol_version}`);
  console.log(`Manifest SHA-256:       ${manifest.manifest_sha256}`);
  console.log(`Call Plan SHA-256:      ${callPlan.call_plan_sha256}`);
  console.log(`Blind Mapping SHA-256:  ${blindMapping.mapping_sha256}`);
  console.log('----------------------------------------------------------------');
  console.log(`GEN_CALLS:              ${callPlan.gen_answer_calls + callPlan.gen_practice_calls} (${callPlan.gen_answer_calls} AnswerGen + ${callPlan.gen_practice_calls} PracticeAnalysis)`);
  console.log(`ASR_CALLS:              ${callPlan.asr_calls}`);
  console.log(`TOTAL:                  ${callPlan.total_planned_calls}`);
  console.log('----------------------------------------------------------------');
  console.log(`GEN_MODELS:             ${manifest.gen_model_ids.length} (${manifest.gen_model_ids.join(', ')})`);
  console.log(`ASR_MODELS:             ${manifest.asr_model_ids.length} (${manifest.asr_model_ids.join(', ')})`);
  console.log(`RESEARCH_ONLY_MODELS:   ${manifest.research_only_restrictions.models.length} (${manifest.research_only_restrictions.models.join(', ')})`);
  console.log(`AUTO_RETRIES:           0 (Strictly enforced)`);
  console.log('----------------------------------------------------------------');
  console.log(`STAGE2_BUDGET_APPROVED: ${STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved}`);
  console.log(`STAGE2_PROPOSED_CAP:    $${STAGE2_DEFAULT_APPROVAL_GATE.proposed_budget_cap_usd.toFixed(2)} USD`);
  console.log(`EXPECTED_COST:          ~$1.21201 USD (GEN $1.17901 + ASR $0.03300)`);
  console.log(`CONSERVATIVE:           ~$1.93592 USD`);
  console.log('----------------------------------------------------------------');

  if (isDryRun) {
    const summary = await runStage2ScreeningBenchmark({ dryRun: true });
    console.log('Dry-run preflight validation complete.');
    console.log('Network calls made:     0');
    console.log('Actual spend:           $0.00 USD');
    console.log('Stage 2 Status:         NOT_STARTED (Zero external inference executed)');
    console.log('================================================================');
    return;
  }

  // If --execute was specified, verify approval gates
  if (!STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved || !STAGE2_DEFAULT_APPROVAL_GATE.data_handling_approved) {
    console.error('\n[SAFETY GUARD ERROR] Stage 2 live execution blocked:');
    console.error('STAGE2_USER_BUDGET_APPROVED is false.');
    console.error('Explicit user budget ($2.50 cap) and data handling authorization required before executing live calls.');
    console.error('Network calls made: 0, Spend: $0.00 USD.');
    process.exit(1);
  }

  console.log('Starting Stage 2 screening execution...');
}

main().catch(err => {
  console.error('Stage 2 runner execution failed:', err);
  process.exit(1);
});
