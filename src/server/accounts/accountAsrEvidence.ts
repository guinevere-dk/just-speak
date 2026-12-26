import {createHash} from 'crypto';
import {inspectM4aContainer} from './m4aContainer';
import type {M4aContainerInspection} from './m4aContainer';
import {PRODUCT_AI_MODELS} from '../../config/aiModels';
import {GatewayError} from '../../ai/contracts/gatewayError';
import type {TranscriptionRequest} from '../../ai/contracts';
import {upstreamDeadline} from '../upstreamDeadline';
import {trackMaintenanceWork} from './maintenanceWork';
import {MAX_DECODED_RECORDING_SECONDS} from '../../config/recordingLimits';
import {getServerFailureStage,isVerifiedFfmpegDecoder,tagServerFailureStage} from './verifiedFfmpegDecoder';
import type {VerifiedFfmpegDecoder,DecodedAudioEvidence} from './verifiedFfmpegDecoder';

export const MAX_ACCOUNT_ASR_SECONDS = MAX_DECODED_RECORDING_SECONDS;
const MAX_TABLE_ENTRIES = 65_536;
const MODEL = PRODUCT_AI_MODELS.transcription;

export type AccountAsrInput = TranscriptionRequest & {
  audioBuffer: Buffer;
  filename: string;
  model: typeof MODEL;
};

// An injected parser must account for the whole container, including every track
// and data reference. Mock evidence is never relabeled as real AAC.
export type MockM4aInspection = {
  evidence: 'MOCK_M4A_INSPECTION';
  selfContained: boolean;
  tracks: ReadonlyArray<{
    kind: string;
    codec: string;
    timescale: number;
    declaredTicks: number;
    timing: ReadonlyArray<{sampleCount: number; deltaTicks: number}>;
    chunks: ReadonlyArray<{offset: number; bytes: number; sampleCount: number}>;
  }>;
};
export type MockM4aParser = {
  inspect(bytes: Buffer, signal: AbortSignal): Promise<MockM4aInspection>;
  timeoutMs?: number;
};
export type ContainerM4aParser = {
  kind: 'M4A_CONTAINER';
  inspect(bytes: Buffer, signal: AbortSignal): Promise<M4aContainerInspection>;
  timeoutMs?: number;
};
export type AccountM4aParser = MockM4aParser | ContainerM4aParser | VerifiedFfmpegDecoder;
export const containerM4aParser: ContainerM4aParser = {
  kind: 'M4A_CONTAINER',
  inspect: async (bytes, signal) => inspectM4aContainer(bytes, signal),
};
function isContainer(parser: AccountM4aParser): parser is ContainerM4aParser {
  return 'kind' in parser && parser.kind === 'M4A_CONTAINER';
}
export type MockAsrMeasurement = Readonly<{
  evidence: 'MOCK_ASR_TIMELINE';
  complete: true;
  model: typeof MODEL;
  inputTokens: 0;
  outputTokens: 0;
  audioSeconds: number;
  sha256: string;
  bytes: number;
  // Untrusted UI/recorder hint, bound for request integrity, never cost or media authority.
  reportedMs: number;
}>;

export type ContainerAsrMeasurement = Omit<MockAsrMeasurement, 'evidence'> & {readonly evidence: 'M4A_CONTAINER_TIMELINE'};
export type VerifiedDecodedAsrMeasurement = Omit<MockAsrMeasurement, 'evidence'> &
  Omit<DecodedAudioEvidence, 'seconds' | 'originalSha256'>;
export type AccountAsrMeasurement = MockAsrMeasurement | ContainerAsrMeasurement | VerifiedDecodedAsrMeasurement;
const verifiedMeasurements = new WeakSet<object>();
export function isVerifiedDecodedAsrMeasurement(value: unknown): value is VerifiedDecodedAsrMeasurement {
  return typeof value === 'object' && value !== null && verifiedMeasurements.has(value);
}

function containerSeconds(inspection: M4aContainerInspection) {
  if (inspection.evidence !== 'M4A_CONTAINER_TIMELINE' || !positiveInteger(inspection.ticks)
    || !positiveInteger(inspection.timescale) || inspection.ticks > MAX_ACCOUNT_ASR_SECONDS * inspection.timescale
    || inspection.seconds !== inspection.ticks / inspection.timescale) invalidMedia();
  return inspection.seconds;
}

function invalidMedia(stage?: string): never {
  const err = new GatewayError('UNSUPPORTED_MEDIA');
  throw stage ? tagServerFailureStage(err, stage) : err;
}

function positiveInteger(value: number) {
  return Number.isSafeInteger(value) && value > 0;
}

// A deliberately narrow envelope. Unknown, extended, zero-size and repeated
// boxes are rejected rather than assuming their payload has no extra audio.
function mediaRange(bytes: Buffer) {
  const seen = new Set<string>();
  let media: {start: number; end: number} | undefined;
  for (let offset = 0; offset < bytes.length;) {
    if (bytes.length - offset < 8) invalidMedia();
    const size = bytes.readUInt32BE(offset);
    const kind = bytes.toString('latin1', offset + 4, offset + 8);
    if (!['ftyp', 'moov', 'mdat'].includes(kind) || seen.has(kind)) invalidMedia();
    if (offset === 0 && kind !== 'ftyp') invalidMedia();
    const end = offset + size;
    if (size <= 8 || end > bytes.length) invalidMedia();
    if (kind === 'ftyp' && (size < 16 || size % 4 !== 0)) invalidMedia();
    if (kind === 'mdat') media = {start: offset + 8, end};
    seen.add(kind);
    offset = end;
  }
  if (!media || !seen.has('moov')) invalidMedia();
  return media;
}

function validatedSeconds(inspection: MockM4aInspection, media: ReturnType<typeof mediaRange>) {
  if (inspection?.evidence !== 'MOCK_M4A_INSPECTION' || inspection.selfContained !== true || inspection.tracks?.length !== 1) invalidMedia();
  const track = inspection.tracks[0];
  if (track?.kind !== 'audio' || track.codec !== 'mp4a' || !positiveInteger(track.timescale) || track.timescale > 0xffffffff) invalidMedia();
  const {timing, chunks} = track;
  if (!Array.isArray(timing) || !timing.length || timing.length > MAX_TABLE_ENTRIES
    || !Array.isArray(chunks) || !chunks.length || chunks.length > MAX_TABLE_ENTRIES) invalidMedia();

  let ticks = 0n;
  let timedSamples = 0n;
  const timescale = BigInt(track.timescale);
  const maxTicks = timescale * BigInt(MAX_ACCOUNT_ASR_SECONDS);
  for (const run of timing) {
    if (!run || !positiveInteger(run.sampleCount) || !positiveInteger(run.deltaTicks)) invalidMedia();
    ticks += BigInt(run.sampleCount) * BigInt(run.deltaTicks);
    if (ticks > maxTicks) invalidMedia();
    timedSamples += BigInt(run.sampleCount);
  }
  if (!positiveInteger(track.declaredTicks) || ticks !== BigInt(track.declaredTicks)) invalidMedia();

  let end = media.start;
  let mappedSamples = 0n;
  for (const chunk of chunks) {
    if (!chunk || chunk.offset !== end || !positiveInteger(chunk.bytes)
      || chunk.bytes > media.end - end || !positiveInteger(chunk.sampleCount)
      || chunk.sampleCount > chunk.bytes) invalidMedia();
    end += chunk.bytes;
    mappedSamples += BigInt(chunk.sampleCount);
  }
  if (end !== media.end || mappedSamples !== timedSamples) invalidMedia();
  return Number(ticks) / track.timescale;
}

const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export function assertAccountAsrBinding(input: AccountAsrInput, measured: AccountAsrMeasurement) {
  if (!Buffer.isBuffer(input.audioBuffer) || input.audioBuffer.length !== measured.bytes
    || input.audioAsset?.file_size_bytes !== measured.bytes || input.audioAsset.duration_ms !== measured.reportedMs
    || input.audioAsset.uri !== '' || input.audioAsset.mime_type !== 'audio/m4a'
    || input.filename !== 'recording.m4a' || input.model !== MODEL || measured.model !== MODEL
    || sha256(input.audioBuffer) !== measured.sha256) throw new GatewayError('SERVICE_NOT_READY');
}

export async function measureAccountAsr(input: AccountAsrInput, parser: AccountM4aParser | undefined, signal: AbortSignal): Promise<AccountAsrMeasurement> {
  const verified = isVerifiedFfmpegDecoder(parser);
  if ((!verified && process.env.NODE_ENV !== 'test') || typeof parser?.inspect !== 'function'
    || ('kind' in parser && parser.kind === 'VERIFIED_FFMPEG_DECODE' && !verified)) throw tagServerFailureStage(new GatewayError('SERVICE_NOT_READY'), 'asr_parser_unverified');
  const timeoutMs = parser.timeoutMs ?? 2000;
  if (!positiveInteger(timeoutMs) || timeoutMs > (verified ? 30_000 : 5000)) throw tagServerFailureStage(new GatewayError('SERVICE_NOT_READY'), 'asr_parser_timeout_config');
  // Whole, positive, safely represented milliseconds are required as telemetry.
  // No comparison to the file timeline: priming/padding can exceed the UI clock.
  // Even 1 or MAX_SAFE_INTEGER cannot alter the decoder cap or the 185s reserve.
  if (!positiveInteger(input.audioAsset?.duration_ms)) throw tagServerFailureStage(new GatewayError('INVALID_REQUEST'), 'asr_duration_invalid');
  if (!Buffer.isBuffer(input.audioBuffer) || !input.audioBuffer.length || input.audioBuffer.length > 16*1024*1024) invalidMedia('asr_buffer_invalid');
  const media = isContainer(parser) || verified ? undefined : mediaRange(input.audioBuffer);
  const digest = sha256(input.audioBuffer);
  const reportedMs = input.audioAsset.duration_ms;
  const copy = Buffer.from(input.audioBuffer);
  const deadline = upstreamDeadline(timeoutMs, signal);
  let abort: (() => void) | undefined;
  try {
    if (deadline.signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
    if (isVerifiedFfmpegDecoder(parser)) {
      // Await process close and temporary-copy cleanup even on cancellation.
      const decoded = await trackMaintenanceWork(() => parser.inspect(copy,deadline.signal));
      if (deadline.signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
      if (decoded.evidence !== 'VERIFIED_DECODED' || decoded.originalSha256 !== digest || sha256(copy) !== digest
        || !positiveInteger(decoded.decodedFrames) || !positiveInteger(decoded.sampleRate)
        || decoded.decodedFrames > MAX_ACCOUNT_ASR_SECONDS*decoded.sampleRate
        || decoded.seconds !== decoded.decodedFrames/decoded.sampleRate) invalidMedia();
      const {seconds,originalSha256,...proof} = decoded;
      const measured: VerifiedDecodedAsrMeasurement = Object.freeze({...proof,complete:true,model:MODEL,
        inputTokens:0,outputTokens:0,audioSeconds:seconds,sha256:originalSha256,bytes:copy.length,reportedMs});
      assertAccountAsrBinding(input,measured); verifiedMeasurements.add(measured); return measured;
    }
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(new GatewayError('UPSTREAM_TIMEOUT'));
      deadline.signal.addEventListener('abort', abort, {once: true});
    });
    const timeline = await Promise.race([
      cancelled,
      trackMaintenanceWork(async () => {
        if (isContainer(parser)) {
          const inspection = await parser.inspect(copy, deadline.signal);
          return {evidence: 'M4A_CONTAINER_TIMELINE' as const, seconds: containerSeconds(inspection)};
        }
        if (!media) invalidMedia();
        const inspection = await (parser as MockM4aParser).inspect(copy, deadline.signal);
        return {evidence: 'MOCK_ASR_TIMELINE' as const, seconds: validatedSeconds(inspection, media)};
      }),
    ]);
    if (deadline.signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
    if (sha256(copy) !== digest) throw new GatewayError('SERVICE_NOT_READY');
    const measured: AccountAsrMeasurement = Object.freeze({
      evidence: timeline.evidence, complete: true, model: MODEL, inputTokens: 0, outputTokens: 0,
      audioSeconds: timeline.seconds,
      sha256: digest, bytes: copy.length, reportedMs,
    });
    assertAccountAsrBinding(input, measured);
    return measured;
  } catch (error) {
    const stage = getServerFailureStage(error);
    if (deadline.signal.aborted) {
      const err = new GatewayError('UPSTREAM_TIMEOUT');
      throw stage ? tagServerFailureStage(err, stage) : err;
    }
    // Only relay the allowlisted local gate codes, never parser details.
    if (error instanceof GatewayError && ['UNSUPPORTED_MEDIA', 'INVALID_REQUEST'].includes(error.code)) {
      const err = new GatewayError(error.code);
      throw stage ? tagServerFailureStage(err, stage) : err;
    }
    const err = new GatewayError('SERVICE_NOT_READY');
    throw stage ? tagServerFailureStage(err, stage) : err;
  } finally {
    if (abort) deadline.signal.removeEventListener('abort', abort);
    deadline.dispose();
  }
}

// A server-side symbol keeps the mock receipt out of the client contract and
// retained JSON. Provider responses have no way to create this evidence.
export const MOCK_ASR_USAGE = Symbol('mock ASR usage receipt');
export type MockAsrUsageStatistic = {evidence: 'MOCK_ASR_USAGE'; model: typeof MODEL} & (
  {status: 'MATCHED'; seconds: number} | {status: 'MISSING' | 'INCONSISTENT'}
);

export function compareMockAsrUsage(receipt: any, measured: AccountAsrMeasurement): MockAsrUsageStatistic {
  const evidence = {evidence: 'MOCK_ASR_USAGE', model: MODEL} as const;
  if (receipt === undefined) return {...evidence, status: 'MISSING'};
  if (receipt?.evidence !== evidence.evidence || receipt.model !== measured.model) return {...evidence, status: 'INCONSISTENT'};
  if (receipt.usage === undefined) return {...evidence, status: 'MISSING'};
  const {type, seconds} = receipt.usage ?? {};
  if (type !== 'duration' || !Number.isFinite(seconds) || seconds <= 0
    || seconds > MAX_ACCOUNT_ASR_SECONDS || seconds !== measured.audioSeconds) return {...evidence, status: 'INCONSISTENT'};
  return {...evidence, status: 'MATCHED', seconds};
}
