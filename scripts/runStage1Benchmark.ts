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
import { runStage1Benchmark, Stage1RunnerOptions } from '../src/ai/benchmark/stage1Runner.v1';

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = !args.includes('--execute');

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
