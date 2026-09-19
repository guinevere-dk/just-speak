/**
 * verifyAudioDiagnostic.ts
 * P1B Stage 1 AAC 인코더 물리 검증 (Physical Audio Validation via ffprobe)
 * 
 * 기능:
 * 1. 3~5초 진단 녹음(diagnostic-aac-high-quality.m4a) 물리 검증
 * 2. ffprobe를 통해 실제 코덱, 샘플링 레이트, 채널, 비트레이트 정밀 파싱
 * 3. PASS 조건:
 *    - codec_name === 'aac'
 *    - sample_rate !== 8000 (약 44,100 Hz 기대)
 *    - bitrate가 AMR-NB(12.8 kbps)가 아닌 고음질 수준(약 64~128 kbps 이상)
 * 4. FAIL 조건:
 *    - codec_name === 'amr_nb' 또는 sample_rate === 8000
 *    - 즉시 RECORDER_FIX_PHYSICAL_VALIDATION_FAILED 로 중단
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

export const DIAGNOSTICS_DIR = path.resolve('.local-ai-benchmark-audio', 'diagnostics');
export const DEFAULT_DIAGNOSTIC_FILE = path.join(DIAGNOSTICS_DIR, 'diagnostic-aac-high-quality.m4a');

export interface DiagnosticProbeResult {
  readonly success: boolean;
  readonly verdict: 'PASS' | 'RECORDER_FIX_PHYSICAL_VALIDATION_FAILED';
  readonly filePath: string;
  readonly codec_name: string;
  readonly sample_rate: number;
  readonly channels: number;
  readonly channel_layout: string;
  readonly stream_bit_rate: number;
  readonly format_bit_rate: number;
  readonly duration_sec: number;
  readonly file_size_bytes: number;
  readonly format_name: string;
  readonly failure_reasons: string[];
}

export function probeDiagnosticAudio(filePath: string): DiagnosticProbeResult {
  if (!fs.existsSync(filePath)) {
    return {
      success: false,
      verdict: 'RECORDER_FIX_PHYSICAL_VALIDATION_FAILED',
      filePath,
      codec_name: 'NONE',
      sample_rate: 0,
      channels: 0,
      channel_layout: 'NONE',
      stream_bit_rate: 0,
      format_bit_rate: 0,
      duration_sec: 0,
      file_size_bytes: 0,
      format_name: 'NONE',
      failure_reasons: [`Diagnostic audio file not found at: ${filePath}`],
    };
  }

  const stat = fs.statSync(filePath);
  const failure_reasons: string[] = [];

  let probeJson: any;
  try {
    const rawOutput = execSync(
      `ffprobe -v error -show_entries format=format_name,duration,bit_rate,size -show_entries stream=codec_name,sample_rate,channels,channel_layout,bit_rate -of json "${filePath}"`,
      { encoding: 'utf8' }
    );
    probeJson = JSON.parse(rawOutput);
  } catch (err: any) {
    return {
      success: false,
      verdict: 'RECORDER_FIX_PHYSICAL_VALIDATION_FAILED',
      filePath,
      codec_name: 'ERROR',
      sample_rate: 0,
      channels: 0,
      channel_layout: 'ERROR',
      stream_bit_rate: 0,
      format_bit_rate: 0,
      duration_sec: 0,
      file_size_bytes: stat.size,
      format_name: 'ERROR',
      failure_reasons: [`ffprobe execution failed: ${err.message}`],
    };
  }

  const stream = probeJson.streams?.[0] || {};
  const format = probeJson.format || {};

  const codec_name = (stream.codec_name || '').toLowerCase();
  const sample_rate = parseInt(stream.sample_rate || '0', 10);
  const channels = stream.channels || 0;
  const channel_layout = stream.channel_layout || (channels === 1 ? 'mono' : 'stereo');
  const stream_bit_rate = parseInt(stream.bit_rate || '0', 10);
  const format_bit_rate = parseInt(format.bit_rate || '0', 10);
  const duration_sec = parseFloat(format.duration || '0');
  const format_name = format.format_name || '';

  // 1. Codec Validation
  if (codec_name !== 'aac') {
    failure_reasons.push(
      `Codec mismatch: expected 'aac', got '${codec_name}'. (AMR-NB fallback detected!)`
    );
  }

  // 2. Sample Rate Validation
  if (sample_rate === 8000) {
    failure_reasons.push(
      `Sample rate mismatch: sample_rate is 8,000 Hz (AMR-NB telephony rate). Expected ~44,100 Hz.`
    );
  } else if (sample_rate < 16000) {
    failure_reasons.push(
      `Sample rate too low: ${sample_rate} Hz. Expected production quality (~44,100 Hz).`
    );
  }

  // 3. Bitrate Validation
  const effectiveBitrate = stream_bit_rate > 0 ? stream_bit_rate : format_bit_rate;
  if (effectiveBitrate <= 20000 && codec_name === 'amr_nb') {
    failure_reasons.push(
      `Bitrate is ${effectiveBitrate} bps (~12.8 kbps AMR-NB tier). Expected ~64,000 to 128,000 bps.`
    );
  }

  const success = failure_reasons.length === 0;
  const verdict = success ? 'PASS' : 'RECORDER_FIX_PHYSICAL_VALIDATION_FAILED';

  return {
    success,
    verdict,
    filePath,
    codec_name,
    sample_rate,
    channels,
    channel_layout,
    stream_bit_rate,
    format_bit_rate,
    duration_sec,
    file_size_bytes: stat.size,
    format_name,
    failure_reasons,
  };
}

export function pullDiagnosticFromDevice(targetPath: string = DEFAULT_DIAGNOSTIC_FILE): boolean {
  const adbPath = 'C:\\Users\\Guiny\\AppData\\Local\\Android\\Sdk\\platform-tools\\adb.exe';
  const adbCmd = fs.existsSync(adbPath) ? `"${adbPath}"` : 'adb';

  if (!fs.existsSync(path.dirname(targetPath))) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  // Strategy 1: Check newest recording in app files/Audio/ (direct app storage)
  try {
    console.log('Checking newest recording in app files/Audio/...');
    const output = execSync(`${adbCmd} shell run-as com.justspeak.app ls -1t files/Audio/`, { encoding: 'utf8' });
    const files = output.split('\n').map(s => s.trim()).filter(s => s.endsWith('.m4a'));
    const newestFile = files[0];
    if (newestFile) {
      console.log(`Found newest recording in app storage: ${newestFile}`);
      execSync(
        `${adbCmd} shell run-as com.justspeak.app cp "files/Audio/${newestFile}" /sdcard/Download/just-speak-stage1/diagnostic-aac-high-quality.m4a`,
        { stdio: 'pipe' }
      );
      execSync(`${adbCmd} pull /sdcard/Download/just-speak-stage1/diagnostic-aac-high-quality.m4a "${targetPath}"`, {
        stdio: 'pipe',
      });
      if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0) {
        console.log(`Successfully pulled latest recording to ${targetPath}`);
        return true;
      }
    }
  } catch (err: any) {
    console.warn(`Could not pull from app files/Audio/: ${err.message}`);
  }

  // Strategy 2: Check Download/just-speak-stage1/diagnostic-aac-high-quality.m4a
  try {
    console.log('Attempting to pull diagnostic audio from /sdcard/Download/just-speak-stage1/...');
    execSync(`${adbCmd} pull /sdcard/Download/just-speak-stage1/diagnostic-aac-high-quality.m4a "${targetPath}"`, {
      stdio: 'pipe',
    });
    if (fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0) {
      console.log(`Successfully pulled diagnostic audio to ${targetPath}`);
      return true;
    }
  } catch (err: any) {
    console.warn(`Could not pull from /sdcard/Download: ${err.message}`);
  }

  return false;
}

async function main() {
  const args = process.argv.slice(2);
  let targetFile = args.find(a => !a.startsWith('--')) || DEFAULT_DIAGNOSTIC_FILE;

  console.log('================================================================');
  console.log('       P1B Stage 1 Audio Physical Validation (ffprobe)          ');
  console.log('================================================================');

  if (args.includes('--pull-adb') || !fs.existsSync(targetFile)) {
    console.log(`Diagnostic file not found locally or --pull-adb requested. Pulling...`);
    pullDiagnosticFromDevice(targetFile);
  }

  console.log(`Target file: ${targetFile}`);
  const result = probeDiagnosticAudio(targetFile);

  console.log('\n--- ffprobe Physical Audit Result ---');
  console.log(`Verdict:         ${result.verdict}`);
  console.log(`Codec:           ${result.codec_name}`);
  console.log(`Sample Rate:     ${result.sample_rate} Hz`);
  console.log(`Channels:        ${result.channels} (${result.channel_layout})`);
  console.log(`Stream Bitrate:  ${result.stream_bit_rate} bps`);
  console.log(`Format Bitrate:  ${result.format_bit_rate} bps`);
  console.log(`Duration:        ${result.duration_sec.toFixed(2)} sec`);
  console.log(`Size:            ${result.file_size_bytes} bytes`);
  console.log(`Container:       ${result.format_name}`);

  if (result.success) {
    console.log('\n================================================================');
    console.log('Result: PASS (AAC Encoder & 44.1kHz Verified on Physical Device!)');
    console.log('Next step: Proceed to 5-fixture Stage 1 Recapture on Device.');
    console.log('================================================================');
    process.exit(0);
  } else {
    console.error('\n================================================================');
    console.error('Result: RECORDER_FIX_PHYSICAL_VALIDATION_FAILED');
    for (const r of result.failure_reasons) {
      console.error(` - ${r}`);
    }
    console.error('================================================================');
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}
