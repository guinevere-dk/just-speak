import { writeFileSync, unlinkSync } from 'fs';
import { join } from 'path';
import { createStage1TestCorpus } from '../helpers/stage1Corpus';
import { checkStage1RunnerPreflight, runStage1Benchmark } from '../../src/ai/benchmark/stage1Runner.v1';

jest.mock('../../src/ai/benchmark/benchmarkEnv', () => ({ loadBenchmarkEnv: jest.fn() }));

test.each(['missing-binary','changed-binary','unverified-gold','missing-gold','mixed-profile'] as const)(
  'synthetic corpus cannot bypass the %s preflight gate', failure => {
    const fixture = createStage1TestCorpus();
    try {
      const item = fixture.manifest.fixtures[0], file = join(fixture.audioDir,item.local_filename);
      if (failure === 'missing-binary') unlinkSync(file);
      if (failure === 'changed-binary') writeFileSync(file,'TAMPERED UNIT TEST BYTES');
      if (failure === 'unverified-gold') item.gold_status = 'CAPTURED';
      if (failure === 'missing-gold') item.human_verified_transcript = '';
      if (failure === 'mixed-profile') item.measured_media_profile = { codec_name:'amr_nb',sample_rate:8000 };
      writeFileSync(fixture.manifestPath,JSON.stringify(fixture.manifest));
      const { preflight } = checkStage1RunnerPreflight({ audioDir:fixture.audioDir,
        dryRun:false,userBudgetApproved:true,dataHandlingApproved:true });
      expect(preflight.can_proceed).toBe(false);
      expect(preflight.status).toBe(failure === 'mixed-profile' ? 'BLOCKED_MIXED_CAPTURE_PROFILE' : 'BLOCKED_AUDIO_NOT_ACCESSIBLE');
    } finally { fixture.dispose(); }
  });

test('missing corpus retains blocked preflight and NOT_EXECUTED dry-run verdict without a personal-file fallback', async () => {
  const fixture = createStage1TestCorpus();
  try {
    const summary = await runStage1Benchmark({ audioDir:join(fixture.audioDir,'missing'),
      dryRun:true,userBudgetApproved:true,dataHandlingApproved:true,budgetCapUsd:2 });
    expect(summary.preflight_status).toBe('BLOCKED_AUDIO_NOT_ACCESSIBLE');
    expect(summary.execution_verdict).toBe('NOT_EXECUTED');
    expect(summary.attempted_calls).toBe(0);
    expect(summary.gold_manifest_sha256).toBeUndefined();
  } finally { fixture.dispose(); }
});
