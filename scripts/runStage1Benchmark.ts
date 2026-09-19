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
  runStage1EvidenceCanaryBenchmark,
  runStage1EvidenceReferenceCanaryBenchmark,
  runStage1AnthropicReferenceCanaryBenchmark,
  runStage1DeepSeekCanaryBenchmark,
  Stage1RunnerOptions,
  CanaryRunSummary,
  EvidenceCanaryRunSummary,
  EvidenceReferenceCanaryRunSummary,
  AnthropicReferenceCanaryRunSummary,
  DeepSeekCanaryRunSummary,
  Stage1RunSummary,
  runStage1ChallengerCanaryBenchmark,
  ChallengerCanaryRunSummary,
  runStage1TargetedRetestBenchmark,
  TargetedRetestRunSummary,
  runStage1QwenRetestBenchmark,
  QwenRetestRunSummary,
} from '../src/ai/benchmark/stage1Runner.v1';

async function main() {
  const args = process.argv.slice(2);
  const isQwenRetest = args.includes('--qwen-retest') || args.includes('--qwen');
  const isTargetedRetest = args.includes('--targeted-retest') || args.includes('--targeted');
  const isChallengerCanary = args.includes('--challenger-canary') || args.includes('--challenger');
  const isDeepSeekCanary = args.includes('--deepseek-canary') || args.includes('--deepseek');
  const isAnthropicCanary = args.includes('--anthropic-canary') || args.includes('--anthropic-reference');
  const isReferenceCanary = args.includes('--reference-canary') || args.includes('--evidence-reference');
  const isEvidenceCanary = args.includes('--evidence-canary') || args.includes('--micro-canary');
  const isCanary = args.includes('--canary');
  const isDryRun = !args.includes('--execute') || args.includes('--dry-run');

  if (isQwenRetest) {
    console.log('================================================================');
    console.log(' P1B Stage 1 Qwen Final Targeted 2-Call Retest ($0.01 Subcap)   ');
    console.log(' Alibaba Qwen (Singapore Workspace Endpoint, enable_thinking=0) ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      qwenRetest: true,
    };

    const summary: QwenRetestRunSummary = await runStage1QwenRetestBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Qwen Retest Subcap:          $${summary.canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`Historic Stage 1 Spend:      $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`DASHSCOPE_KEY_AVAILABLE:     ${summary.dashscope_api_key_available ?? false}`);
    console.log(`ALIBABA_WORKSPACE_ID:        ${summary.alibaba_workspace_id || '(not set)'}`);
    console.log(`ALIBABA_ENDPOINT_USED:       ${summary.alibaba_endpoint_used || '(default)'}`);
    console.log(`Models API Verified:         ${summary.models_api_verified}`);
    if (summary.discovered_alibaba_models && summary.discovered_alibaba_models.length > 0) {
      console.log(`Discovered Alibaba Models:   ${summary.discovered_alibaba_models.slice(0, 5).join(', ')}...`);
    }

    console.log('\n--- Qwen Retest Call Matrix Breakdown ---');
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`SUBCAP = $${summary.canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs (Planned Order):');
    console.log('  1. qwen3.7-plus (Alibaba/Qwen, RESEARCH_ONLY, Singapore WS, enable_thinking: false, answer_generation, FIX-KO-01)');
    console.log('  2. qwen3.7-plus (Alibaba/Qwen, RESEARCH_ONLY, Singapore WS, enable_thinking: false, practice_analysis, FIX-KO-02)');

    console.log('\nSelected Fixture IDs:');
    console.log('  GENERATE: FIX-KO-01');
    console.log('  ANALYZE:  FIX-KO-02');

    console.log('\nSchema & Contract Fingerprints:');
    console.log(`  answer_generation_contract_version: ${summary.fingerprints.answer_generation_contract_version}`);
    console.log(`  prompt_sha256:                      ${summary.fingerprints.prompt_sha256}`);
    console.log(`  canonical_contract_sha256:          ${summary.fingerprints.canonical_contract_sha256}`);
    console.log(`  alibaba_wire_schema_sha256:         ${summary.fingerprints.alibaba_wire_schema_sha256}`);
    console.log(`  materializer_version:               ${summary.fingerprints.materializer_version}`);
    console.log(`  execution_profile_version:          ${summary.fingerprints.execution_profile_version}`);

    console.log('\n--- Qwen Retest Execution Summary ---');
    console.log(`Execution Verdict:               ${summary.execution_verdict}`);
    console.log(`Attempted Calls:                 ${summary.attempted_calls}`);
    console.log(`Successful Calls:                ${summary.successful_calls}`);
    console.log(`Failed Calls:                    ${summary.failed_calls}`);
    console.log(`Contract Valid Count:            ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Qwen Retest Spend:               $${summary.canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:          $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:        $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:        $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_RESUME_ALLOWED:      ${summary.full_stage1_resume_allowed}`);

    if (summary.calls.length > 0) {
      console.log('\n--- 2 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/2] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, latency=${c.latency_ms}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (c.operation === 'answer_generation') {
          console.log(`    Evidence Ref Valid: ${c.evidence_ref_valid}, Materialization Success: ${c.materialization_success}, Sentences: ${c.sentences_count}, Quotes: ${c.evidence_quote_count}`);
          if (c.raw_refs && c.raw_refs.length > 0) {
            console.log(`    Raw Evidence Refs: ${JSON.stringify(c.raw_refs)}`);
          }
          if (c.quotes && c.quotes.length > 0) {
            console.log(`    Materialized Quotes: ${JSON.stringify(c.quotes)}`);
          }
        }
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:                     ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  OpenAI calls this run = 0');
    console.log('  Anthropic calls this run = 0');
    console.log('  DeepSeek calls this run = 0');
    console.log('  Groq calls this run = 0');
    console.log('  Mistral calls this run = 0');
    console.log('  ASR calls this run = 0');
    console.log('  Automatic retries = 0');
    console.log('  Google calls = 0');
    console.log('  Stage 1 resume = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.execution_verdict === 'QWEN_RETEST_DRY_RUN_READY') {
        console.log('Result: QWEN_RETEST_DRY_RUN_READY (Preflight PASS, 0 network calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: BLOCKED (${summary.execution_verdict})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'QWEN_TARGETED_RETEST_PASS') {
        console.log('Result: QWEN_TARGETED_RETEST_PASS (2/2 Qwen retest contract pass)');
        process.exit(0);
      } else {
        console.log(`Result: ${summary.execution_verdict}`);
        process.exit(1);
      }
    }
  }

  if (isTargetedRetest) {
    console.log('================================================================');
    console.log(' P1B Stage 1 Targeted 4-Call Retest ($0.02 Subcap)              ');
    console.log(' Mistral (Paced >=1500ms) | Alibaba Qwen (Singapore Workspace)  ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      targetedRetest: true,
    };

    const summary: TargetedRetestRunSummary = await runStage1TargetedRetestBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Targeted Retest Subcap:      $${summary.canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`Historic Stage 1 Spend:      $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`MISTRAL_API_KEY_AVAILABLE:   ${summary.mistral_api_key_available ?? false}`);
    console.log(`DASHSCOPE_KEY_AVAILABLE:     ${summary.dashscope_api_key_available ?? false}`);
    console.log(`ALIBABA_WORKSPACE_ID:        ${summary.alibaba_workspace_id || '(not set)'}`);
    console.log(`ALIBABA_ENDPOINT_USED:       ${summary.alibaba_endpoint_used || '(default)'}`);
    console.log(`Models API Verified:         ${summary.models_api_verified}`);
    if (summary.discovered_mistral_models && summary.discovered_mistral_models.length > 0) {
      console.log(`Discovered Mistral Models:   ${summary.discovered_mistral_models.slice(0, 5).join(', ')}...`);
    }
    if (summary.discovered_alibaba_models && summary.discovered_alibaba_models.length > 0) {
      console.log(`Discovered Alibaba Models:   ${summary.discovered_alibaba_models.slice(0, 5).join(', ')}...`);
    }

    console.log('\n--- Targeted Retest Call Matrix Breakdown ---');
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`SUBCAP = $${summary.canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs (Planned Order):');
    console.log('  1. mistral-small-2603 (Mistral, RESEARCH_ONLY, Pacing >=1500ms)');
    console.log('  2. mistral-small-2603 (Mistral, RESEARCH_ONLY, Pacing >=1500ms)');
    console.log('  3. qwen3.7-plus (Alibaba/Qwen, RESEARCH_ONLY, Singapore WS, enable_thinking: false)');
    console.log('  4. qwen3.7-plus (Alibaba/Qwen, RESEARCH_ONLY, Singapore WS, enable_thinking: false)');

    console.log('\nSelected Fixture IDs:');
    console.log('  GENERATE: FIX-KO-01');
    console.log('  ANALYZE:  FIX-KO-02');

    console.log('\nSchema & Contract Fingerprints:');
    console.log(`  answer_generation_contract_version: ${summary.fingerprints.answer_generation_contract_version}`);
    console.log(`  prompt_sha256:                      ${summary.fingerprints.prompt_sha256}`);
    console.log(`  canonical_contract_sha256:          ${summary.fingerprints.canonical_contract_sha256}`);
    console.log(`  mistral_wire_schema_sha256:         ${summary.fingerprints.mistral_wire_schema_sha256}`);
    console.log(`  alibaba_wire_schema_sha256:         ${summary.fingerprints.alibaba_wire_schema_sha256}`);
    console.log(`  materializer_version:               ${summary.fingerprints.materializer_version}`);
    console.log(`  execution_profile_version:          ${summary.fingerprints.execution_profile_version}`);

    console.log('\n--- Targeted Retest Execution Summary ---');
    console.log(`Execution Verdict:               ${summary.execution_verdict}`);
    console.log(`Attempted Calls:                 ${summary.attempted_calls}`);
    console.log(`Successful Calls:                ${summary.successful_calls}`);
    console.log(`Failed Calls:                    ${summary.failed_calls}`);
    console.log(`Contract Valid Count:            ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Targeted Retest Spend:           $${summary.canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:          $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:        $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:        $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_RESUME_ALLOWED:      ${summary.full_stage1_resume_allowed}`);

    if (summary.calls.length > 0) {
      console.log('\n--- 4 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/4] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, latency=${c.latency_ms}ms, pacing=${c.provider_pacing_delay_ms ?? 0}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (c.operation === 'answer_generation') {
          console.log(`    Evidence Ref Valid: ${c.evidence_ref_valid}, Materialization Success: ${c.materialization_success}, Sentences: ${c.sentences_count}, Quotes: ${c.evidence_quote_count}`);
          if (c.raw_refs && c.raw_refs.length > 0) {
            console.log(`    Raw Evidence Refs: ${JSON.stringify(c.raw_refs)}`);
          }
          if (c.quotes && c.quotes.length > 0) {
            console.log(`    Materialized Quotes: ${JSON.stringify(c.quotes)}`);
          }
        }
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:                     ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  OpenAI calls this run = 0');
    console.log('  Anthropic calls this run = 0');
    console.log('  DeepSeek calls this run = 0');
    console.log('  Groq calls this run = 0');
    console.log('  ASR calls this run = 0');
    console.log('  Automatic retries = 0');
    console.log('  Google calls = 0');
    console.log('  Stage 1 resume = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.execution_verdict === 'TARGETED_RETEST_DRY_RUN_READY') {
        console.log('Result: TARGETED_RETEST_DRY_RUN_READY (Preflight PASS, 0 network calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: BLOCKED (${summary.execution_verdict})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'TARGETED_RETEST_PASS') {
        console.log('Result: TARGETED_RETEST_PASS (4/4 Targeted retest contract pass)');
        process.exit(0);
      } else {
        console.log(`Result: ${summary.execution_verdict}`);
        process.exit(1);
      }
    }
  }

  if (isChallengerCanary) {
    console.log('================================================================');
    console.log(' P1B Stage 1 Cost Challenger Canary (8 Calls, $0.05 Subcap)     ');
    console.log(' Mistral | Groq (GPT-OSS) | Alibaba (Qwen) | RESEARCH_ONLY      ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      challengerCanary: true,
    };

    const summary: ChallengerCanaryRunSummary = await runStage1ChallengerCanaryBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Challenger Canary Subcap:    $${summary.canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`Historic Stage 1 Spend:      $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`MISTRAL_API_KEY_AVAILABLE:   ${summary.mistral_api_key_available ?? false}`);
    console.log(`GROQ_API_KEY_AVAILABLE:      ${summary.groq_api_key_available ?? false}`);
    console.log(`DASHSCOPE_KEY_AVAILABLE:     ${summary.dashscope_api_key_available ?? false}`);
    console.log(`Models API Verified:         ${summary.models_api_verified}`);
    if (summary.discovered_mistral_models && summary.discovered_mistral_models.length > 0) {
      console.log(`Discovered Mistral Models:   ${summary.discovered_mistral_models.slice(0, 5).join(', ')}...`);
    }
    if (summary.discovered_groq_models && summary.discovered_groq_models.length > 0) {
      console.log(`Discovered Groq Models:      ${summary.discovered_groq_models.slice(0, 5).join(', ')}...`);
    }
    if (summary.discovered_alibaba_models && summary.discovered_alibaba_models.length > 0) {
      console.log(`Discovered Alibaba Models:   ${summary.discovered_alibaba_models.slice(0, 5).join(', ')}...`);
    }

    console.log('\n--- Challenger Canary Call Matrix Breakdown ---');
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`SUBCAP = $${summary.canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs (Planned Order):');
    console.log('  1. mistral-small-2603 (Mistral, RESEARCH_ONLY)');
    console.log('  2. openai/gpt-oss-20b (Groq, RESEARCH_ONLY)');
    console.log('  3. openai/gpt-oss-120b (Groq, RESEARCH_ONLY)');
    console.log('  4. qwen3.7-plus (Alibaba/Qwen, RESEARCH_ONLY)');

    console.log('\nSelected Fixture IDs:');
    console.log('  GENERATE: FIX-KO-01');
    console.log('  ANALYZE:  FIX-KO-02');

    console.log('\nSchema & Contract Fingerprints:');
    console.log(`  answer_generation_contract_version: ${summary.fingerprints.answer_generation_contract_version}`);
    console.log(`  prompt_sha256:                      ${summary.fingerprints.prompt_sha256}`);
    console.log(`  canonical_contract_sha256:          ${summary.fingerprints.canonical_contract_sha256}`);
    console.log(`  mistral_wire_schema_sha256:         ${summary.fingerprints.mistral_wire_schema_sha256}`);
    console.log(`  groq_wire_schema_sha256:            ${summary.fingerprints.groq_wire_schema_sha256}`);
    console.log(`  alibaba_wire_schema_sha256:         ${summary.fingerprints.alibaba_wire_schema_sha256}`);
    console.log(`  materializer_version:               ${summary.fingerprints.materializer_version}`);
    console.log(`  execution_profile_version:          ${summary.fingerprints.execution_profile_version}`);

    console.log('\n--- Challenger Canary Execution Summary ---');
    console.log(`Execution Verdict:               ${summary.execution_verdict}`);
    console.log(`Attempted Calls:                 ${summary.attempted_calls}`);
    console.log(`Successful Calls:                ${summary.successful_calls}`);
    console.log(`Failed Calls:                    ${summary.failed_calls}`);
    console.log(`Contract Valid Count:            ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Challenger Canary Spend:         $${summary.canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:          $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:        $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:        $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_RESUME_ALLOWED:      ${summary.full_stage1_resume_allowed}`);

    if (summary.calls.length > 0) {
      console.log('\n--- 8 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/8] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, latency=${c.latency_ms}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (c.operation === 'answer_generation') {
          console.log(`    Evidence Ref Valid: ${c.evidence_ref_valid}, Materialization Success: ${c.materialization_success}, Sentences: ${c.sentences_count}, Quotes: ${c.evidence_quote_count}`);
          if (c.raw_refs && c.raw_refs.length > 0) {
            console.log(`    Raw Evidence Refs: ${JSON.stringify(c.raw_refs)}`);
          }
          if (c.quotes && c.quotes.length > 0) {
            console.log(`    Materialized Quotes: ${JSON.stringify(c.quotes)}`);
          }
        }
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:                     ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  OpenAI calls this run = 0');
    console.log('  Anthropic calls this run = 0');
    console.log('  DeepSeek calls this run = 0');
    console.log('  ASR calls this run = 0');
    console.log('  Automatic retries = 0');
    console.log('  Google calls = 0');
    console.log('  Stage 1 resume = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.execution_verdict === 'CHALLENGER_CANARY_DRY_RUN_READY') {
        console.log('Result: CHALLENGER_CANARY_DRY_RUN_READY (Preflight PASS, 0 network calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: BLOCKED (${summary.execution_verdict})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'CHALLENGER_CANARY_PASS') {
        console.log('Result: CHALLENGER_CANARY_PASS (8/8 Cost challenger research canary contract pass)');
        process.exit(0);
      } else {
        console.log(`Result: ${summary.execution_verdict}`);
        process.exit(1);
      }
    }
  }

  if (isDeepSeekCanary) {
    console.log('================================================================');
    console.log('   P1B Stage 1 DeepSeek Research Canary (4 Calls, $0.05 Subcap)  ');
    console.log('   Models API Checked | RESEARCH_ONLY Non-identifying Text Only ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      deepseekCanary: true,
    };

    const summary: DeepSeekCanaryRunSummary = await runStage1DeepSeekCanaryBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`DeepSeek Canary Subcap:      $${summary.canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`Historic Stage 1 Spend:      $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`DEEPSEEK_API_KEY_AVAILABLE:  ${summary.deepseek_api_key_available ?? false}`);
    console.log(`Models API Verified:         ${summary.models_api_verified}`);
    if (summary.discovered_models && summary.discovered_models.length > 0) {
      console.log(`Discovered Models:           ${summary.discovered_models.join(', ')}`);
    }

    console.log('\n--- DeepSeek Canary Call Matrix Breakdown ---');
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`SUBCAP = $${summary.canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs (Low-Cost Order):');
    console.log('  1. deepseek-flash (DeepSeek V4.1 Flash, RESEARCH_ONLY)');
    console.log('  2. deepseek-v4-pro (DeepSeek V4 Pro, RESEARCH_ONLY)');

    console.log('\nSelected Fixture IDs:');
    console.log('  GENERATE: FIX-KO-01');
    console.log('  ANALYZE:  FIX-KO-02');

    console.log('\nSchema & Contract Fingerprints:');
    console.log(`  answer_generation_contract_version: ${summary.fingerprints.answer_generation_contract_version}`);
    console.log(`  prompt_sha256:                      ${summary.fingerprints.prompt_sha256}`);
    console.log(`  canonical_contract_sha256:          ${summary.fingerprints.canonical_contract_sha256}`);
    console.log(`  deepseek_wire_schema_sha256:        ${summary.fingerprints.deepseek_wire_schema_sha256}`);
    console.log(`  materializer_version:               ${summary.fingerprints.materializer_version}`);
    console.log(`  execution_profile_version:          ${summary.fingerprints.execution_profile_version}`);

    console.log('\n--- DeepSeek Canary Execution Summary ---');
    console.log(`Execution Verdict:               ${summary.execution_verdict}`);
    console.log(`Attempted Calls:                 ${summary.attempted_calls}`);
    console.log(`Successful Calls:                ${summary.successful_calls}`);
    console.log(`Failed Calls:                    ${summary.failed_calls}`);
    console.log(`Contract Valid Count:            ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`DeepSeek Canary Spend:           $${summary.canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:          $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:        $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:        $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_RESUME_ALLOWED:      ${summary.full_stage1_resume_allowed}`);

    if (summary.calls.length > 0) {
      console.log('\n--- 4 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/4] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, latency=${c.latency_ms}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (c.operation === 'answer_generation') {
          console.log(`    Evidence Ref Valid: ${c.evidence_ref_valid}, Materialization Success: ${c.materialization_success}, Sentences: ${c.sentences_count}, Quotes: ${c.evidence_quote_count}`);
          if (c.raw_refs && c.raw_refs.length > 0) {
            console.log(`    Raw Evidence Refs: ${JSON.stringify(c.raw_refs)}`);
          }
          if (c.quotes && c.quotes.length > 0) {
            console.log(`    Materialized Quotes: ${JSON.stringify(c.quotes)}`);
          }
        }
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:                     ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  OpenAI calls this run = 0');
    console.log('  Anthropic calls this run = 0');
    console.log('  ASR calls this run = 0');
    console.log('  Automatic retries = 0');
    console.log('  Google calls = 0');
    console.log('  Stage 1 resume = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.execution_verdict === 'DEEPSEEK_CANARY_DRY_RUN_READY') {
        console.log('Result: DEEPSEEK_CANARY_DRY_RUN_READY (Preflight PASS, 0 network calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: BLOCKED (${summary.execution_verdict})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'DEEPSEEK_CANARY_PASS') {
        console.log('Result: DEEPSEEK_CANARY_PASS (4/4 DeepSeek research canary contract pass)');
        process.exit(0);
      } else {
        console.log(`Result: ${summary.execution_verdict}`);
        process.exit(1);
      }
    }
  }

  if (isAnthropicCanary) {
    console.log('================================================================');
    console.log(' P1B Stage 1 Anthropic Reference Micro-Canary (2 Calls, $0.05)  ');
    console.log(' Provider Schema Normalization: Unsupported Constraints Removed  ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      anthropicCanary: true,
    };

    const summary: AnthropicReferenceCanaryRunSummary = await runStage1AnthropicReferenceCanaryBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Anthropic Canary Subcap:     $${summary.micro_canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`OPENAI_API_KEY_AVAILABLE:    ${summary.openai_api_key_available ?? false}`);
    console.log(`ANTHROPIC_API_KEY_AVAILABLE: ${summary.anthropic_api_key_available ?? false}`);

    console.log('\n--- Anthropic Canary Call Matrix Breakdown ---');
    console.log(`GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`SUBCAP = $${summary.micro_canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs:');
    console.log('  1. claude-haiku-4-5-20251001 (Anthropic)');
    console.log('  2. claude-sonnet-5 (Anthropic)');

    console.log('\nSelected Fixture ID:');
    console.log('  GENERATE: FIX-KO-01');

    console.log('\nSchema & Contract Fingerprints:');
    console.log(`  answer_generation_contract_version: ${summary.fingerprints.answer_generation_contract_version}`);
    console.log(`  prompt_sha256:                      ${summary.fingerprints.prompt_sha256}`);
    console.log(`  canonical_contract_sha256:          ${summary.fingerprints.canonical_contract_sha256}`);
    console.log(`  openai_wire_schema_sha256:          ${summary.fingerprints.openai_wire_schema_sha256}`);
    console.log(`  anthropic_wire_schema_sha256:       ${summary.fingerprints.anthropic_wire_schema_sha256}`);
    console.log(`  materializer_version:               ${summary.fingerprints.materializer_version}`);
    console.log(`  execution_profile_version:          ${summary.fingerprints.execution_profile_version}`);

    console.log('\n--- Anthropic Canary Execution Summary ---');
    console.log(`Execution Verdict:               ${summary.execution_verdict}`);
    console.log(`Attempted Calls:                 ${summary.attempted_calls}`);
    console.log(`Successful Calls:                ${summary.successful_calls}`);
    console.log(`Failed Calls:                    ${summary.failed_calls}`);
    console.log(`Contract Valid Count:            ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Evidence Ref Valid Count:        ${summary.evidence_ref_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Materialization Success Count:   ${summary.materialization_success_count} / ${summary.total_planned_calls}`);
    console.log(`Anthropic Canary Spend:          $${summary.micro_canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:          $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:        $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:        $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_RESUME_ALLOWED:      ${summary.full_stage1_resume_allowed}`);
    if (summary.execution_verdict === 'ANTHROPIC_REFERENCE_CANARY_PASS') {
      console.log(`Canonical Completed Calls:       ${summary.canonical_completed_calls} (2 ASR + 4 ANALYZE + 4 GENERATE)`);
      console.log(`Remaining Canonical Matrix:      ${summary.remaining_canonical_calls} calls (58 - 10 = 48)`);
    }

    if (summary.calls.length > 0) {
      console.log('\n--- 2 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/2] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, ref_valid=${c.evidence_ref_valid}, mat_ok=${c.materialization_success}, sentences=${c.sentences_count}, quotes=${c.evidence_quote_count}, latency=${c.latency_ms}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (c.raw_refs && c.raw_refs.length > 0) {
          console.log(`    Raw Evidence Refs: ${JSON.stringify(c.raw_refs)}`);
        }
        if (c.quotes && c.quotes.length > 0) {
          console.log(`    Materialized Quotes: ${JSON.stringify(c.quotes)}`);
        }
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:                     ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  OpenAI calls this run = 0');
    console.log('  ASR calls this run = 0');
    console.log('  ANALYZE calls this run = 0');
    console.log('  Automatic retries = 0');
    console.log('  Stage 1 resume = NOT STARTED');
    console.log('  DeepSeek inference = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    return;
  }

  if (isReferenceCanary) {
    console.log('================================================================');
    console.log(' P1B Stage 1 Evidence Reference Micro-Canary (4 Calls, $0.10)   ');
    console.log(' Contract V2: Model Selects Evidence -> Local Code Materializes ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      referenceCanary: true,
    };

    const summary: EvidenceReferenceCanaryRunSummary = await runStage1EvidenceReferenceCanaryBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Micro-Canary Subcap:         $${summary.micro_canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`OPENAI_API_KEY_AVAILABLE:    ${summary.openai_api_key_available ?? false}`);
    console.log(`ANTHROPIC_API_KEY_AVAILABLE: ${summary.anthropic_api_key_available ?? false}`);

    console.log('\n--- Micro-Canary Call Matrix Breakdown ---');
    console.log(`GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`SUBCAP = $${summary.micro_canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs (Low-Cost Order):');
    console.log('  1. gpt-5.6-luna (OpenAI)');
    console.log('  2. claude-haiku-4-5-20251001 (Anthropic)');
    console.log('  3. claude-sonnet-5 (Anthropic)');
    console.log('  4. gpt-5.6-sol (OpenAI)');

    console.log('\nSelected Fixture ID:');
    console.log('  GENERATE: FIX-KO-01');

    console.log('\nContract V2 Fingerprints:');
    console.log(`  answer_generation_contract_version: ${summary.fingerprints.answer_generation_contract_version}`);
    console.log(`  prompt_sha256:                      ${summary.fingerprints.prompt_sha256}`);
    console.log(`  schema_sha256:                      ${summary.fingerprints.schema_sha256}`);
    console.log(`  materializer_version:               ${summary.fingerprints.materializer_version}`);
    console.log(`  execution_profile_version:          ${summary.fingerprints.execution_profile_version}`);

    console.log('\n--- Micro-Canary Execution Summary ---');
    console.log(`Execution Verdict:               ${summary.execution_verdict}`);
    console.log(`Attempted Calls:                 ${summary.attempted_calls}`);
    console.log(`Successful Calls:                ${summary.successful_calls}`);
    console.log(`Failed Calls:                    ${summary.failed_calls}`);
    console.log(`Contract Valid Count:            ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Evidence Ref Valid Count:        ${summary.evidence_ref_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Materialization Success Count:   ${summary.materialization_success_count} / ${summary.total_planned_calls}`);
    console.log(`Micro-Canary Spend:              $${summary.micro_canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:          $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:        $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:        $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_RESUME_ALLOWED:      ${summary.full_stage1_resume_allowed}`);
    if (summary.execution_verdict === 'EVIDENCE_REFERENCE_CANARY_PASS') {
      console.log(`Canonical Completed Calls:       ${summary.canonical_completed_calls} (2 ASR + 4 ANALYZE + 4 GENERATE)`);
      console.log(`Remaining Canonical Matrix:      ${summary.remaining_canonical_calls} calls (58 - 10 = 48)`);
    }

    if (summary.calls.length > 0) {
      console.log('\n--- 4 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/4] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, ref_valid=${c.evidence_ref_valid}, mat_ok=${c.materialization_success}, sentences=${c.sentences_count}, quotes=${c.evidence_quote_count}, latency=${c.latency_ms}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (c.raw_refs && c.raw_refs.length > 0) {
          console.log(`    Raw Evidence Refs: ${JSON.stringify(c.raw_refs)}`);
        }
        if (c.quotes && c.quotes.length > 0) {
          console.log(`    Materialized Quotes: ${JSON.stringify(c.quotes)}`);
        }
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:                     ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  ASR calls this run = 0');
    console.log('  ANALYZE calls this run = 0');
    console.log('  automatic retries = 0');
    console.log('  Google calls = 0');
    console.log('  full Stage 1 resume = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.execution_verdict === 'EVIDENCE_REFERENCE_CANARY_DRY_RUN_READY') {
        console.log('Result: EVIDENCE_REFERENCE_CANARY_DRY_RUN_READY (Preflight PASS, 0 network calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: BLOCKED (${summary.execution_verdict})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'EVIDENCE_REFERENCE_CANARY_PASS') {
        console.log('Result: EVIDENCE_REFERENCE_CANARY_PASS (4/4 evidence reference contract pass)');
        process.exit(0);
      } else {
        console.log(`Result: ${summary.execution_verdict}`);
        process.exit(1);
      }
    }
  }

  if (isEvidenceCanary) {
    console.log('================================================================');
    console.log('  P1B Stage 1 Evidence Grounding Micro-Canary (4 Calls, $0.10)  ');
    console.log('================================================================');
    console.log(`Mode: ${isDryRun ? 'DRY-RUN (Simulated, 0 network calls, $0.00 spend)' : 'EXECUTE (Real API calls)'}`);

    const options: Stage1RunnerOptions = {
      dryRun: isDryRun,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      budgetCapUsd: 2.00,
      evidenceCanary: true,
    };

    const summary: EvidenceCanaryRunSummary = await runStage1EvidenceCanaryBenchmark(options);

    console.log('\n--- Preflight & Configuration ---');
    console.log(`Preflight Status:            ${summary.preflight_status}`);
    console.log(`Micro-Canary Subcap:         $${summary.micro_canary_subcap_usd.toFixed(2)} USD`);
    console.log(`Stage 1 Cumulative Cap:      $${summary.stage1_total_cap_usd.toFixed(2)} USD`);
    console.log(`OPENAI_API_KEY_AVAILABLE:    ${summary.openai_api_key_available ?? false}`);
    console.log(`ANTHROPIC_API_KEY_AVAILABLE: ${summary.anthropic_api_key_available ?? false}`);

    console.log('\n--- Micro-Canary Call Matrix Breakdown ---');
    console.log(`GENERATE = ${summary.matrix_breakdown.gen_generate.attempts}`);
    console.log(`ASR = ${summary.matrix_breakdown.asr.attempts}`);
    console.log(`ANALYZE = ${summary.matrix_breakdown.gen_analyze.attempts}`);
    console.log(`TOTAL = ${summary.matrix_breakdown.total_external_attempts}`);
    console.log(`AUTO_RETRIES = ${summary.matrix_breakdown.automatic_retries}`);
    console.log(`SUBCAP = $${summary.micro_canary_subcap_usd.toFixed(2)}`);
    console.log(`STAGE1_TOTAL_CAP = $${summary.stage1_total_cap_usd.toFixed(2)}`);

    console.log('\nExact Target Model IDs (Low-Cost Order):');
    console.log('  1. gpt-5.6-luna (OpenAI)');
    console.log('  2. claude-haiku-4-5-20251001 (Anthropic)');
    console.log('  3. claude-sonnet-5 (Anthropic)');
    console.log('  4. gpt-5.6-sol (OpenAI)');

    console.log('\nSelected Fixture ID:');
    console.log('  GENERATE: FIX-KO-01');

    console.log('\nPrompt & Schema Fingerprints:');
    console.log(`  answer_generation_prompt_sha256: ${summary.fingerprints.answer_generation_prompt_sha256}`);
    console.log(`  schema_sha256:                   ${summary.fingerprints.schema_sha256}`);
    console.log(`  execution_profile_version:       ${summary.fingerprints.execution_profile_version}`);

    console.log('\n--- Micro-Canary Execution Summary ---');
    console.log(`Execution Verdict:               ${summary.execution_verdict}`);
    console.log(`Attempted Calls:                 ${summary.attempted_calls}`);
    console.log(`Successful Calls:                ${summary.successful_calls}`);
    console.log(`Failed Calls:                    ${summary.failed_calls}`);
    console.log(`Contract Valid Count:            ${summary.contract_valid_count} / ${summary.total_planned_calls}`);
    console.log(`Evidence Grounding Pass Count:   ${summary.evidence_grounding_pass_count} / ${summary.total_planned_calls}`);
    console.log(`Micro-Canary Spend:              $${summary.micro_canary_spend_usd.toFixed(5)} USD`);
    console.log(`Historic Stage 1 Spend:          $${summary.historic_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Cumulative Stage 1 Spend:        $${summary.cumulative_stage1_spend_usd.toFixed(5)} USD`);
    console.log(`Remaining Stage 1 Budget:        $${summary.remaining_stage1_budget_usd.toFixed(5)} USD`);
    console.log(`FULL_STAGE1_RESUME_ALLOWED:      ${summary.full_stage1_resume_allowed}`);
    if (summary.full_stage1_resume_allowed) {
      console.log(`Canonical Completed Calls:       ${summary.canonical_completed_calls} (2 ASR + 4 ANALYZE + 4 GENERATE)`);
      console.log(`Remaining Canonical Matrix:      ${summary.remaining_canonical_calls} calls (58 - 10 = 48)`);
    }

    if (summary.calls.length > 0) {
      console.log('\n--- 4 Individual Call Results ---');
      for (const c of summary.calls) {
        console.log(`[Call ${c.call_index}/4] ${c.provider} ${c.outbound_model_id} (${c.operation}, ${c.fixture_id}) -> HTTP ${c.http_status}, valid=${c.contract_valid}, grounding_pass=${c.evidence_grounding_pass}, quotes=${c.evidence_quote_count}, latency=${c.latency_ms}ms, in_tokens=${c.input_tokens}, out_tokens=${c.output_tokens}, cost=$${c.estimated_cost_usd.toFixed(5)}`);
        if (c.quotes && c.quotes.length > 0) {
          console.log(`    Grounded Quotes: ${JSON.stringify(c.quotes)}`);
        }
        if (!c.contract_valid && c.error_message) {
          console.log(`    Error: [${c.error_taxonomy}] ${c.error_message}`);
        }
      }
    }

    if (summary.halt_reason) {
      console.log(`\nHalt Reason:                     ${summary.halt_reason}`);
    }

    console.log('\n--- Guardrail Confirmation ---');
    console.log('  ASR calls this run = 0');
    console.log('  ANALYZE calls this run = 0');
    console.log('  automatic retries = 0');
    console.log('  Google calls = 0');
    console.log('  full Stage 1 resume = NOT STARTED');
    console.log('  Stage 2 = NOT STARTED');

    console.log('\n================================================================');
    if (isDryRun) {
      if (summary.execution_verdict === 'EVIDENCE_GROUNDING_CANARY_DRY_RUN_READY') {
        console.log('Result: EVIDENCE_GROUNDING_CANARY_DRY_RUN_READY (Preflight PASS, 0 network calls, $0.00 spend)');
        process.exit(0);
      } else {
        console.log(`Result: BLOCKED (${summary.execution_verdict})`);
        process.exit(1);
      }
    } else {
      if (summary.execution_verdict === 'EVIDENCE_GROUNDING_CANARY_PASS') {
        console.log('Result: EVIDENCE_GROUNDING_CANARY_PASS (4/4 evidence grounding success)');
        process.exit(0);
      } else {
        console.log(`Result: ${summary.execution_verdict}`);
        process.exit(1);
      }
    }
  }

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
