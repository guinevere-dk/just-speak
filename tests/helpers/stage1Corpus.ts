import { createHash } from 'crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { isStrictDescendant } from './tempPath';

// Unit-test input only. Bytes are synthetic, not decodable recordings or human verification evidence.
// Manifest status/profile fields simulate the trusted input contract, never a live corpus approval.
export const STAGE1_TEST_TRANSCRIPTS = {
  'AUD-KO-01': '작년 여름휴가는 제주도로 3박 4일 여행을 갔다. 렌터카를 빌려서 서귀포 쪽으로 드라이브를 했다.',
  'AUD-EN-01': 'It was raining heavily in this morning. So I took the subway instead of riding my bicycle.',
  'AUD-MIX-01': 'I went to the Starbucks in Gangnam station. because I had client meeting. I ordered iced americano and 1시간 talk했습니다.',
  'AUD-MIX-02': 'This sprint was backend API deployment. server crash 없이 smoothly 진행됐어요.',
  'AUD-HARD-01': 'I went to Italy... 아니, 가려고 했는데 코로나 때문에 못 갔어요. 그래서 대신 제주도로 갔습니다.',
} as const;

export function createStage1TestCorpus() {
  const audioDir = mkdtempSync(join(tmpdir(),'verory-stage1-unit-'));
  const fixtures = Object.entries(STAGE1_TEST_TRANSCRIPTS).map(([id,transcript]) => {
    const bytes = Buffer.from('SYNTHETIC UNIT TEST BYTES: ' + id), filename = id + '.m4a';
    writeFileSync(join(audioDir,filename),bytes);
    return { audio_fixture_id:id, local_filename:filename, gold_status:'HUMAN_VERIFIED',
      human_verified_transcript:String(transcript), sha256:createHash('sha256').update(bytes).digest('hex'),
      measured_media_profile:{ codec_name:'aac',sample_rate:48000 } };
  });
  const manifest = { capture_profile_id:'android-high-quality-aac',capture_profile_version:2,
    fixture_origin:'SYNTHETIC_UNIT_TEST_ONLY',fixtures };
  const raw = JSON.stringify(manifest,null,2), manifestPath = join(audioDir,'stage1_gold_manifest.json');
  writeFileSync(manifestPath,raw);
  return { audioDir,manifestPath,manifest,manifestSha256:createHash('sha256').update(raw).digest('hex'),
    dispose() {
      if (!isStrictDescendant(tmpdir(),audioDir)) throw Error('TEST_TEMP_PATH_OUTSIDE_TMPDIR');
      rmSync(audioDir,{ recursive:true,force:true });
    } };
}
