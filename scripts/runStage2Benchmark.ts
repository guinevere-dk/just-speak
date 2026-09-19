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
  getStage2TrackReadiness,
} from '../src/ai/benchmark/stage2Runner.v1';
import {
  STAGE2_TRACK_APPROVAL_GATE,
  STAGE2_DEFAULT_APPROVAL_GATE,
} from '../src/ai/benchmark/stage2Design.v1';

async function main() {
  const args = process.argv.slice(2);
  const isExecute = args.includes('--execute');
  const isDryRun = !isExecute || args.includes('--dry-run');

  const readiness = getStage2TrackReadiness();
  const manifest = createStage2RunManifest();
  const callPlan = createStage2CallPlan(manifest.run_id, manifest);
  const blindMapping = createStage2BlindReviewMapping(callPlan);

  console.log('================================================================');
  console.log(' P1B Stage 2 Screening Benchmark Runner (280 Calls Matrix)      ');
  console.log(' Two-Track Decoupled Execution: STAGE2_GEN vs STAGE2_ASR        ');
  console.log('================================================================');
  console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Guarded Live Inference)'}`);
  console.log('----------------------------------------------------------------');
  console.log(`Run ID:                 ${manifest.run_id}`);
  console.log(`Protocol Version:       ${manifest.stage2_protocol_version}`);
  console.log(`Manifest SHA-256:       ${manifest.manifest_sha256}`);
  console.log(`Call Plan SHA-256:      ${callPlan.call_plan_sha256}`);
  console.log(`Blind Mapping SHA-256:  ${blindMapping.mapping_sha256}`);
  console.log('----------------------------------------------------------------');

  console.log('TRACK 1: STAGE2_GEN');
  console.log(`  CALLS:                ${readiness.gen_track.calls_count} (192 AnswerGen + 48 PracticeAnalysis)`);
  console.log(`  FIXTURES (32 IDs):    ${readiness.gen_track.text_fixture_ids.join(', ')}`);
  console.log(`  PRACTICE_FIXTURES(8): ${readiness.gen_track.practice_fixture_ids.join(', ')}`);
  console.log(`  MODELS (6):           ${readiness.gen_track.models.join(', ')}`);
  console.log(`  READY:                ${readiness.gen_track.ready}`);
  console.log(`  STATUS:               ${readiness.gen_track.status}`);
  console.log(`  BUDGET_APPROVED:      ${STAGE2_TRACK_APPROVAL_GATE.stage2_gen_budget_approved}`);
  console.log(`  DATA_APPROVED:        ${STAGE2_TRACK_APPROVAL_GATE.stage2_gen_data_approved}`);
  console.log('----------------------------------------------------------------');

  console.log('TRACK 2: STAGE2_ASR');
  console.log(`  CALLS PLANNED:        ${readiness.asr_track.calls_count} (20 clips * 2 models)`);
  console.log(`  HUMAN_VERIFIED_AUDIO: ${readiness.asr_track.verified_human_audio_count} / ${readiness.asr_track.required_human_audio_count}`);
  console.log(`  MISSING_AUDIO:        ${readiness.asr_track.missing_audio_count}`);
  console.log(`  MODELS (2):           ${readiness.asr_track.models.join(', ')}`);
  console.log(`  READY:                ${readiness.asr_track.ready}`);
  console.log(`  STATUS:               ${readiness.asr_track.status}`);
  console.log(`  BUDGET_APPROVED:      ${STAGE2_TRACK_APPROVAL_GATE.stage2_asr_budget_approved}`);
  console.log(`  AUDIO_DATA_APPROVED:  ${STAGE2_TRACK_APPROVAL_GATE.stage2_asr_audio_data_approved}`);
  console.log('----------------------------------------------------------------');

  console.log('OVERALL:');
  console.log(`  TOTAL_CALLS:          ${readiness.overall.total_planned_calls}`);
  console.log(`  AUTO_RETRIES:         0 (Strictly enforced)`);
  console.log(`  STAGE2_PROPOSED_CAP:  $${readiness.overall.stage2_proposed_cap_usd.toFixed(2)} USD`);
  console.log(`  EXPECTED_COST:        ~$${readiness.overall.expected_cost_usd.toFixed(5)} USD (GEN $1.17901 + ASR $0.03300)`);
  console.log(`  CONSERVATIVE:         ~$${readiness.overall.conservative_cost_usd.toFixed(5)} USD`);
  console.log(`  STAGE2_USER_BUDGET_APPROVED:    ${STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved}`);
  console.log(`  STAGE2_DATA_HANDLING_APPROVED:  ${STAGE2_DEFAULT_APPROVAL_GATE.data_handling_approved}`);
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

  // Parse optional --receipt and --run-id flags
  const receiptIndex = args.indexOf('--receipt');
  const receiptPath = receiptIndex !== -1 ? args[receiptIndex + 1] : undefined;
  const runIdIndex = args.indexOf('--run-id');
  const explicitRunId = runIdIndex !== -1 ? args[runIdIndex + 1] : undefined;

  // If --execute was specified, verify canonical track approval gates or valid receipt
  const budgetCapUsd = STAGE2_TRACK_APPROVAL_GATE.proposed_gen_budget_cap_usd ?? 2.25;
  const isBudgetApproved = STAGE2_TRACK_APPROVAL_GATE.stage2_gen_budget_approved || STAGE2_DEFAULT_APPROVAL_GATE.user_budget_approved || Boolean(receiptPath);
  const isDataApproved = STAGE2_TRACK_APPROVAL_GATE.stage2_gen_data_approved || STAGE2_DEFAULT_APPROVAL_GATE.data_handling_approved || Boolean(receiptPath);

  if (!isBudgetApproved || !isDataApproved) {
    console.error('\n[SAFETY GUARD ERROR] Stage 2 live execution blocked:');
    console.error(`STAGE2_GEN_BUDGET_APPROVED (${STAGE2_TRACK_APPROVAL_GATE.stage2_gen_budget_approved}) or STAGE2_GEN_DATA_APPROVED (${STAGE2_TRACK_APPROVAL_GATE.stage2_gen_data_approved}) is false.`);
    console.error('Explicit user budget ($2.25 cap) or valid run-scoped approval receipt required before executing live calls.');
    console.error('Network calls made: 0, Spend: $0.00 USD.');
    process.exit(1);
  }

  console.log('\nStarting Stage 2 GEN screening execution (240 calls)...');
  console.log(`Budget Cap: $${budgetCapUsd.toFixed(2)} USD | Auto Retries: 0 | ASR: EXCLUDED (0 calls)`);
  console.log('----------------------------------------------------------------');

  const liveSummary = await runStage2ScreeningBenchmark({
    dryRun: false,
    userBudgetApproved: isBudgetApproved,
    dataHandlingApproved: isDataApproved,
    genBudgetApproved: STAGE2_TRACK_APPROVAL_GATE.stage2_gen_budget_approved,
    genDataApproved: STAGE2_TRACK_APPROVAL_GATE.stage2_gen_data_approved,
    budgetCapUsd,
    runId: explicitRunId,
    receiptPath,

    onCallProgress: (info) => {
      const padOrdinal = `[${String(info.ordinal).padStart(3, '0')}/240]`;
      const padId = info.callId.padEnd(9);
      const padModel = info.modelId.padEnd(26);
      const padOp = info.operation === 'answer_generation' ? 'AnswerGen' : 'Practice ';
      const statusIcon = info.status === 'COMMITTED' ? 'OK' : (info.status === 'IN_FLIGHT' ? '..' : 'FAIL');
      console.log(`${padOrdinal} ${padId} | ${padModel} | ${padOp} | ${info.fixtureId.padEnd(10)} | ${statusIcon.padEnd(4)} | ${info.latencyMs}ms | $${info.spendUsd.toFixed(5)} | Total: $${info.cumulativeSpendUsd.toFixed(5)}`);
    },
  });

  if ('error' in liveSummary || liveSummary.is_dry_run) {
    if ('error' in liveSummary) {
      console.error('\n[EXECUTION HALTED/ERROR]', liveSummary.error);
    }
    process.exit(1);
  }

  console.log('\n================================================================');
  console.log(' Stage 2 GEN Screening Execution Complete!                      ');
  console.log('================================================================');
  console.log(`Run ID:                   ${liveSummary.run_id}`);
  console.log(`Artifacts Directory:      ${liveSummary.artifacts_dir}`);
  console.log(`Status:                   ${liveSummary.status}`);
  console.log(`Attempted Calls:          ${liveSummary.attempted_calls} / 240`);
  console.log(`Successful Calls:         ${liveSummary.successful_calls}`);
  console.log(`Failed Calls:             ${liveSummary.failed_calls}`);
  console.log(`Skipped (Circuit Breaker):${liveSummary.skipped_circuit_breaker_calls}`);
  console.log(`Unknown Outcome:          ${liveSummary.unknown_outcome_calls}`);
  console.log(`Cumulative Spend:         $${liveSummary.cumulative_spend_usd.toFixed(5)} USD (Cap: $${liveSummary.budget_cap_usd.toFixed(2)})`);
  console.log(`Blind Packets Generated:  ${liveSummary.blind_review_packets_count} (120 unique outputs)`);
  console.log(`Repeat Packets Generated: ${liveSummary.repeat_review_packets_count} (12 reliability passes)`);
  console.log('----------------------------------------------------------------');
  console.log('Model Performance Summary:');
  for (const [modelId, m] of Object.entries(liveSummary.per_model_metrics)) {
    console.log(`  - ${modelId.padEnd(26)} : ${m.successful}/${m.attempted} pass | Schema: ${m.schema_valid} | Contract: ${m.contract_valid} | Latency: ${m.avg_latency_ms}ms | Spend: $${m.spend_usd.toFixed(5)}`);
  }
  console.log('================================================================');

}

main().catch(err => {
  console.error('Stage 2 runner execution failed:', err);
  process.exit(1);
});
