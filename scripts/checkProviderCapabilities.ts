/**
 * checkProviderCapabilities.ts
 * CLI runner for provider capability detection (0 inference calls, $0.00 spend)
 * 
 * Usage:
 *   npx ts-node scripts/checkProviderCapabilities.ts
 */

import { checkProviderCapabilities, saveProviderCapabilitySnapshot } from '../src/ai/benchmark/providerCapability';

async function main() {
  console.log('================================================================');
  console.log('  Provider Capability & Model Availability Detector (Metadata)  ');
  console.log('================================================================');
  console.log('Mode: READ-ONLY METADATA QUERY (0 inference calls, $0.00 spend)\n');

  try {
    const snapshot = await checkProviderCapabilities();

    console.log('--- OpenAI Capability Audit ---');
    console.log(`Credential Available:  ${snapshot.openai.credential_available}`);
    console.log(`HTTP Status:           ${snapshot.openai.http_status ?? 'N/A'}`);
    console.log(`Total Models Visible:  ${snapshot.openai.total_models_visible}`);
    if (snapshot.openai.error_message) {
      console.log(`Error:                 ${snapshot.openai.error_message}`);
    }
    console.log('Target Models:');
    for (const r of snapshot.openai.target_results) {
      console.log(`  - ${r.requested_model_id.padEnd(26)} : ${r.status} (visible: ${r.visible_to_credential})`);
    }

    console.log('\n--- Anthropic Capability Audit ---');
    console.log(`Credential Available:  ${snapshot.anthropic.credential_available}`);
    console.log(`HTTP Status:           ${snapshot.anthropic.http_status ?? 'N/A'}`);
    console.log(`Total Models Visible:  ${snapshot.anthropic.total_models_visible}`);
    if (snapshot.anthropic.error_message) {
      console.log(`Error:                 ${snapshot.anthropic.error_message}`);
    }
    console.log('Target Models:');
    for (const r of snapshot.anthropic.target_results) {
      console.log(`  - ${r.requested_model_id.padEnd(26)} : ${r.status} (visible: ${r.visible_to_credential})`);
    }

    const savedPath = saveProviderCapabilitySnapshot(snapshot);
    console.log('\n--- Snapshot Persistence ---');
    console.log(`Saved Snapshot:        ${savedPath}`);
    console.log(`All Targets Accessible: ${snapshot.all_target_models_accessible}`);
    console.log('================================================================\n');

    process.exit(0);
  } catch (err: any) {
    console.error('Capability Check Failed:', err.message);
    process.exit(1);
  }
}

main();
