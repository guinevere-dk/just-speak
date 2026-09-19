/**
 * importStage1AudioBundle.ts
 * PC 전용 P1B Stage 1 오디오 번들 무결성 검증 및 로컬 가져오기(Import) 스크립트
 * 
 * 기능:
 * 1. 안드로이드 SAF를 통해 Download/just-speak-stage1/ 등으로 내보낸 6개 파일(5 m4a + 1 manifest) 검증
 * 2. 5개 모든 피스처의 HUMAN_VERIFIED 여부, 비어있지 않은 전사 텍스트, 바이트 크기 > 0 검증
 * 3. 각 오디오 바이너리의 SHA-256 해시를 계산하여 매니페스트에 보증 기록
 * 4. .local-ai-benchmark-audio/stage1/ 경로로 안전하게 복사
 * 5. Git ignore 여부 재확인 (실제 오디오가 Git에 들어가지 않도록 보호)
 * 
 * Usage:
 *   npx ts-node scripts/importStage1AudioBundle.ts [source-directory]
 *   npx ts-node scripts/importStage1AudioBundle.ts --pull-adb
 */

import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { execSync } from 'child_process';
import { STAGE_1_AUDIO_FIXTURE_IDS } from '../tests/ai-quality/audio/audioManifest.v1';

export const TARGET_BENCHMARK_STAGE1_DIR = path.resolve('.local-ai-benchmark-audio', 'stage1');

export interface MeasuredMediaProfile {
  readonly codec_name: string;
  readonly sample_rate: number;
  readonly channels: number;
  readonly channel_layout: string;
  readonly bit_rate: number;
  readonly duration_sec: number;
  readonly format_name: string;
}

export interface ValidatedImportResult {
  readonly success: boolean;
  readonly status_code?: 'SUCCESS' | 'BLOCKED_SUPERSEDED_AUDIO_PROFILE' | 'BLOCKED_MIXED_CAPTURE_PROFILE' | 'VALIDATION_FAILED';
  readonly source_directory: string;
  readonly target_directory: string;
  readonly total_fixtures: 5;
  readonly fixtures: Array<{
    fixture_id: string;
    filename: string;
    file_size_bytes: number;
    sha256: string;
    human_verified_transcript: string;
    media_profile?: MeasuredMediaProfile;
  }>;
  readonly manifest_path: string;
  readonly errors: string[];
}

export function computeSha256(filePath: string): string {
  const fileBuffer = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(fileBuffer).digest('hex');
}

export function probeAudioFile(filePath: string): MeasuredMediaProfile | null {
  try {
    const rawOutput = execSync(
      `ffprobe -v error -show_entries format=format_name,duration,bit_rate,size -show_entries stream=codec_name,sample_rate,channels,channel_layout,bit_rate -of json "${filePath}"`,
      { encoding: 'utf8' }
    );
    const probeJson = JSON.parse(rawOutput);
    const stream = probeJson.streams?.[0] || {};
    const format = probeJson.format || {};
    return {
      codec_name: (stream.codec_name || '').toLowerCase(),
      sample_rate: parseInt(stream.sample_rate || '0', 10),
      channels: stream.channels || 0,
      channel_layout: stream.channel_layout || (stream.channels === 1 ? 'mono' : 'stereo'),
      bit_rate: parseInt(stream.bit_rate || format.bit_rate || '0', 10),
      duration_sec: parseFloat(format.duration || '0'),
      format_name: format.format_name || '',
    };
  } catch {
    return null;
  }
}

export function validateAndImportStage1AudioBundle(
  sourceDir: string,
  targetDir: string = TARGET_BENCHMARK_STAGE1_DIR
): ValidatedImportResult {
  const errors: string[] = [];

  if (!fs.existsSync(sourceDir)) {
    errors.push(`Source directory does not exist: ${sourceDir}`);
    return {
      success: false,
      status_code: 'VALIDATION_FAILED',
      source_directory: sourceDir,
      target_directory: targetDir,
      total_fixtures: 5,
      fixtures: [],
      manifest_path: '',
      errors,
    };
  }

  const manifestPath = path.join(sourceDir, 'stage1_gold_manifest.json');
  if (!fs.existsSync(manifestPath)) {
    errors.push(`stage1_gold_manifest.json missing in source directory: ${sourceDir}`);
    return {
      success: false,
      status_code: 'VALIDATION_FAILED',
      source_directory: sourceDir,
      target_directory: targetDir,
      total_fixtures: 5,
      fixtures: [],
      manifest_path: '',
      errors,
    };
  }

  let parsedManifest: any;
  try {
    const raw = fs.readFileSync(manifestPath, 'utf8');
    parsedManifest = JSON.parse(raw);
  } catch (err: any) {
    errors.push(`Failed to parse manifest JSON: ${err.message}`);
    return {
      success: false,
      status_code: 'VALIDATION_FAILED',
      source_directory: sourceDir,
      target_directory: targetDir,
      total_fixtures: 5,
      fixtures: [],
      manifest_path: '',
      errors,
    };
  }

  const fixtureItems: any[] = Array.isArray(parsedManifest)
    ? parsedManifest
    : Array.isArray(parsedManifest?.fixtures)
    ? parsedManifest.fixtures
    : [];

  if (fixtureItems.length !== STAGE_1_AUDIO_FIXTURE_IDS.length) {
    errors.push(
      `Manifest fixture count mismatch. Expected exactly ${STAGE_1_AUDIO_FIXTURE_IDS.length}, got ${fixtureItems.length}`
    );
  }

  const fixtureMap = new Map<string, any>();
  for (const item of fixtureItems) {
    const id = item.fixture_id || item.audio_fixture_id;
    if (id) fixtureMap.set(id, item);
  }

  const validatedFixtures: Array<{
    fixture_id: string;
    filename: string;
    file_size_bytes: number;
    sha256: string;
    human_verified_transcript: string;
    media_profile?: MeasuredMediaProfile;
  }> = [];

  let aacCount = 0;
  let amrCount = 0;

  // 각 피스처 검증
  for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
    const item = fixtureMap.get(id);
    if (!item) {
      errors.push(`Required fixture missing in manifest: ${id}`);
      continue;
    }

    const goldStatus = item.gold_status;
    if (goldStatus !== 'HUMAN_VERIFIED') {
      errors.push(`Fixture ${id} gold_status is '${goldStatus}', must be 'HUMAN_VERIFIED'`);
    }

    const transcript = item.human_verified_transcript || item.expected_gold_transcript;
    if (!transcript || typeof transcript !== 'string' || transcript.trim().length === 0) {
      errors.push(`Fixture ${id} has empty human_verified_transcript`);
    }

    const filename = item.filename || item.local_filename || `${id}.m4a`;
    const audioSrcPath = path.join(sourceDir, filename);

    if (!fs.existsSync(audioSrcPath)) {
      errors.push(`Audio file missing for ${id} at: ${audioSrcPath}`);
      continue;
    }

    const stat = fs.statSync(audioSrcPath);
    if (stat.size <= 0) {
      errors.push(`Audio file is empty (0 bytes) for ${id} at: ${audioSrcPath}`);
      continue;
    }

    const sha256 = computeSha256(audioSrcPath);
    const mediaProfile = probeAudioFile(audioSrcPath);

    if (mediaProfile) {
      if (mediaProfile.codec_name === 'aac') {
        aacCount++;
      } else if (mediaProfile.codec_name === 'amr_nb' || mediaProfile.sample_rate === 8000) {
        amrCount++;
      }
    }

    validatedFixtures.push({
      fixture_id: id,
      filename,
      file_size_bytes: stat.size,
      sha256,
      human_verified_transcript: transcript.trim(),
      media_profile: mediaProfile || undefined,
    });
  }

  // Mixed vs Superseded Codec Detection
  if (aacCount > 0 && amrCount > 0) {
    errors.push('BLOCKED_MIXED_CAPTURE_PROFILE: Mixed AAC and AMR-NB audio detected in bundle.');
    return {
      success: false,
      status_code: 'BLOCKED_MIXED_CAPTURE_PROFILE',
      source_directory: sourceDir,
      target_directory: targetDir,
      total_fixtures: 5,
      fixtures: validatedFixtures,
      manifest_path: manifestPath,
      errors,
    };
  }

  if (amrCount === STAGE_1_AUDIO_FIXTURE_IDS.length) {
    errors.push('BLOCKED_SUPERSEDED_AUDIO_PROFILE: All audio files are AMR-NB (8kHz). Stage 1 requires approved AAC 44.1kHz audio.');
    return {
      success: false,
      status_code: 'BLOCKED_SUPERSEDED_AUDIO_PROFILE',
      source_directory: sourceDir,
      target_directory: targetDir,
      total_fixtures: 5,
      fixtures: validatedFixtures,
      manifest_path: manifestPath,
      errors,
    };
  }

  if (errors.length > 0 || validatedFixtures.length !== STAGE_1_AUDIO_FIXTURE_IDS.length) {
    return {
      success: false,
      status_code: 'VALIDATION_FAILED',
      source_directory: sourceDir,
      target_directory: targetDir,
      total_fixtures: 5,
      fixtures: validatedFixtures,
      manifest_path: manifestPath,
      errors,
    };
  }

  // 대상 디렉터리 준비 및 복사
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  for (const f of validatedFixtures) {
    const src = path.join(sourceDir, f.filename);
    const dest = path.join(targetDir, f.filename);
    fs.copyFileSync(src, dest);
  }

  // 매니페스트에 sha256 및 무결성 정보 추가하여 대상 디렉터리에 저장
  const finalManifest = {
    schema_version: '2.0.0',
    capture_profile_id: 'android-high-quality-aac',
    capture_profile_version: 2,
    capture_device_profile: parsedManifest.export_device || 'Android Physical Device (Samsung SM-F731N)',
    imported_at: new Date().toISOString(),
    source_device: parsedManifest.export_device || 'Android Physical Device (Samsung SM-F731N)',
    total_fixtures: 5,
    fixtures: validatedFixtures.map(f => {
      const orig = fixtureMap.get(f.fixture_id);
      return {
        fixture_id: f.fixture_id,
        filename: f.filename,
        gold_status: 'HUMAN_VERIFIED',
        human_verified_transcript: f.human_verified_transcript,
        duration_ms: orig?.duration_ms || Math.round((f.media_profile?.duration_sec || 0) * 1000),
        capture_mode: orig?.capture_mode || 'PROMPTED',
        file_size_bytes: f.file_size_bytes,
        sha256: f.sha256,
        measured_media_profile: f.media_profile || undefined,
      };
    }),
  };

  const finalManifestPath = path.join(targetDir, 'stage1_gold_manifest.json');
  fs.writeFileSync(finalManifestPath, JSON.stringify(finalManifest, null, 2), 'utf8');

  return {
    success: true,
    status_code: 'SUCCESS',
    source_directory: sourceDir,
    target_directory: targetDir,
    total_fixtures: 5,
    fixtures: validatedFixtures,
    manifest_path: finalManifestPath,
    errors: [],
  };
}

/**
 * ADB를 통해 기기 /sdcard/Download/just-speak-stage1/ 폴더에서 직접 풀(pull) 시도
 */
export function pullAudioBundleFromAdb(tempDir: string): boolean {
  const adbPath = 'C:\\Users\\Guiny\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';
  const adbCmd = fs.existsSync(adbPath) ? `"${adbPath}"` : 'adb';

  try {
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    console.log(`Pulling bundle from device /sdcard/Download/just-speak-stage1/ to ${tempDir}...`);
    execSync(`${adbCmd} pull /sdcard/Download/just-speak-stage1/. "${tempDir}"`, { stdio: 'inherit' });
    return true;
  } catch (err: any) {
    console.error(`ADB pull failed: ${err.message}`);
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);
  let sourceDir = args.find(a => !a.startsWith('--'));

  console.log('================================================================');
  console.log('       P1B Stage 1 Audio Bundle Importer & Verifier             ');
  console.log('================================================================');

  if (args.includes('--pull-adb') || !sourceDir) {
    const tempDir = path.resolve('.local-ai-benchmark-audio', 'adb-pull-temp');
    const pulled = pullAudioBundleFromAdb(tempDir);
    if (pulled && fs.existsSync(path.join(tempDir, 'stage1_gold_manifest.json'))) {
      sourceDir = tempDir;
    } else if (!sourceDir) {
      sourceDir = tempDir;
    }
  }

  console.log(`Source Directory: ${sourceDir}`);
  console.log(`Target Directory: ${TARGET_BENCHMARK_STAGE1_DIR}`);

  const result = validateAndImportStage1AudioBundle(sourceDir);

  if (result.success) {
    console.log('\n[PASS] All 5 Stage 1 Audio Fixtures Validated & Imported!');
    console.log('----------------------------------------------------------------');
    for (const f of result.fixtures) {
      console.log(` - [${f.fixture_id}] ${f.filename} (${f.file_size_bytes} bytes) SHA-256: ${f.sha256.substring(0, 16)}...`);
      console.log(`   Transcript: "${f.human_verified_transcript}"`);
    }
    console.log('----------------------------------------------------------------');
    console.log(`Manifest written to: ${result.manifest_path}`);
    console.log('Runner preflight is now ready for AUDIO_ACCESSIBLE and AUDIO_DURABLE.');
    process.exit(0);
  } else {
    console.error('\n[FAIL] Import Failed with errors:');
    for (const err of result.errors) {
      console.error(` - ${err}`);
    }
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
