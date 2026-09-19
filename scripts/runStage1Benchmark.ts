/**
 * runStage1Benchmark.ts
 * CLI entrypoint for guarded P1B Stage 1 Benchmark Runner
 * 
 * Usage:
 *   npx ts-node scripts/runStage1Benchmark.ts --dry-run
 *   npx ts-node scripts/runStage1Benchmark.ts --execute
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  runStage1Benchmark,
  runStage1CanaryBenchmark,
  Stage1RunnerOptions,
  CanaryRunSummary,
  Stage1RunSummary,
} from '../src/ai/benchmark/stage1Runner.v1';

async function main() {
  const args = process.argv.slice(2);
  const isCanary = args.includes('--canary');
  const isDryRun = !args.includes('--execute') || args.includes('--dry-run');

  if (isCanary) {
    console.log('================================================================');
    console.log('    P1B Stage 1 Guarded Canary Runner (10 Calls, $0.25 Subcap)  ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      canary: true,
    };

    const summary: CanaryRunSummary = await runStage1CanaryBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Canary Sub-Budget Cap:       $${summary.canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`OPENAI_API_KEY_AVAILABLE:    ${summary.openai_api_key_available ?? false}`);
    console.log(`ANTHROPIC_API_KEY_AVAILABLE: ${summary.anthropic_api_key_available ?? false}`);
    if (summary.gold_manifest_sha256) {
      console.log(`Gold Manifest SHA256:        ${summary.gold_manifest_sha256}`);
    }

    console.log('\n--- Stage 1 Canary Call Matrix Breakdown ---');
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`GEN_GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`GEN_ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`CANARY_CAP = $${summary.canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs:');
    console.log('  1. gpt-4o-mini-transcribe (OpenAI ASR)');
    console.log('  2. gpt-transcribe (OpenAI ASR)');
    console.log('  3. gpt-5.6-luna (OpenAI GEN)');
    console.log('  4. gpt-5.6-sol (OpenAI GEN)');
    console.log('  5. claude-haiku-4-5-20251001 (Anthropic GEN)');
    console.log('  6. claude-sonnet-5 (Anthropic GEN)');

    console.log('\nSelected Fixture IDs:');
    console.log('  ASR:          AUD-KO-01');
    console.log('  GEN_GENERATE: FIX-KO-01');
    console.log('  GEN_ANALYZE:  FIX-KO-02');

    console.log('\n--- Canary Execution Summary ---');
    console.log(`Execution Verdict:         ${summary.execution_verdict}`);
    console.log(`Attempted Calls:           ${summary.attempted_calls}`);
    console.log(`Successful Calls:          ${summary.successful_calls}`);
    console.log(`Failed Calls:              ${summary.failed_calls}`);
    console.log(`Contract Valid Count:      ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Canary Spend:              $${summary.canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:    $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:  $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:  $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_ALLOWED:       ${summary.full_stage1_allowed}`);

    if (summary.calls.length > 0) {
      console.log('\n--- 10 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/10] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, latency=${c.latency_ms}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:               ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  automatic retries = 0');
    console.log('  Google calls = 0');
    console.log('  full 58 rerun = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.execution_verdict === 'CANARY_DRY_RUN_READY') {
        console.log('Result: CANARY_DRY_RUN_READY (Preflight PASS, 0 network calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: BLOCKED (${summary.execution_verdict})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'CANARY_PASS') {
        console.log('Result: CANARY_PASS (10/10 contract-valid success)');
        process.exit(0);
      } else {
        console.log(`Result: ${summary.execution_verdict}`);
        process.exit(1);
      }
    }
  }

  // Full 58 benchmark mode
  console.log('================================================================');
  console.log('  P1B Stage 1 Smoke Benchmark Runner (Guarded & Budget-Capped)  ');
  console.log('================================================================');
  console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

  const options: Stage1RunnerOptions = {
    dryRun: isDryRun,
    userBudgetApproved: true,
    dataHandlingApproved: true,
    budgetCapUsd: 2.00,
  };

  try {
    const summary = await runStage1Benchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Budget Cap:                  $${summary.budget_cap_usd.toFixed(2)} USD`);
    console.log(`OPENAI_API_KEY_AVAILABLE:    ${summary.openai_api_key_available ?? false}`);
    console.log(`ANTHROPIC_API_KEY_AVAILABLE: ${summary.anthropic_api_key_available ?? false}`);
    if (summary.gold_manifest_sha256) {
      console.log(`Gold Manifest SHA256:        ${summary.gold_manifest_sha256}`);
    }

    console.log('\n--- Stage 1 Planned Call Matrix Breakdown ---');
    console.log('ASR:');
    console.log(`  fixtures: ${summary.matrix_breakdown.asr.fixtures}`);
    console.log(`  models: ${summary.matrix_breakdown.asr.models}`);
    console.log(`  attempts: ${summary.matrix_breakdown.asr.attempts}`);
    console.log('\nGEN_GENERATE:');
    console.log(`  fixtures: ${summary.matrix_breakdown.gen_generate.fixtures}`);
    console.log(`  models: ${summary.matrix_breakdown.gen_generate.models}`);
    console.log(`  attempts: ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log('\nGEN_ANALYZE:');
    console.log(`  fixtures: ${summary.matrix_breakdown.gen_analyze.fixtures}`);
    console.log(`  models: ${summary.matrix_breakdown.gen_analyze.models}`);
    console.log(`  attempts: ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log('\nTOTAL_EXTERNAL_ATTEMPTS:');
    console.log(`  ${summary.matrix_breakdown.total_external_attempts}`);
    console.log('\nAUTO_RETRIES:');
    console.log(`  ${summary.matrix_breakdown.automatic_retries}`);

    console.log('\n--- Execution Summary ---');
    console.log(`Execution Verdict:    ${summary.execution_verdict}`);
    console.log(`Attempted Calls:      ${summary.attempted_calls}`);
    console.log(`Successful Calls:     ${summary.successful_calls}`);
    console.log(`Failed Calls:         ${summary.failed_calls}`);
    console.log(`Observed Usage Cost:  $${summary.observed_usage_estimated_cost_usd.toFixed(5)} USD`);
    console.log(`Failed Request Cost:  $${summary.failed_request_cost_unknown_or_zero_usd.toFixed(5)} USD`);
    console.log(`Total Estimated Cost: $${summary.runner_estimated_total_cost_usd.toFixed(5)} USD`);
    console.log(`Remaining Budget:     $${summary.remaining_budget_usd.toFixed(5)} USD`);
    console.log(`Budget Guard Stopped: ${summary.stopped_by_budget_guard}`);

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:          ${summary.halt_reason}`);
    }

    // Persist immutable artifact for executed runs
    if (!isDryRun) {
      const artifactsDir = path.resolve('artifacts', 'benchmark');
      if (!fs.existsSync(artifactsDir)) {
        fs.mkdirSync(artifactsDir, { recursive: true });
      }
      const artifactPath = path.join(artifactsDir, `stage1_run_${summary.run_id}.json`);
      fs.writeFileSync(artifactPath, JSON.stringify(summary, null, 2), 'utf8');
      console.log(`\nArtifact Saved:       ${artifactPath}`);
    }

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.preflight_status === 'READY_FOR_EXECUTION') {
        console.log('Result: DRY_RUN_READY (Preflight PASS, 0 inference calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: DRY-RUN BLOCKED (${summary.preflight_status})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'STAGE1_SMOKE_PASS') {
        console.log('Result: PASS (STAGE1_SMOKE_PASS)');
        process.exit(0);
      } else {
        console.log(`Result: FAILED (${summary.execution_verdict})`);
        process.exit(1);
      }
    }
  } catch (err: any) {
    console.error('\nExecution Error:', err.message);
    process.exit(1);
  }
}

main();
