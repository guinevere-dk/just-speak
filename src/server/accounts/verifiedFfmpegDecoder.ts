import {spawn} from 'child_process';
import {createHash} from 'crypto';
import {createReadStream, promises as fs} from 'fs';
import {tmpdir} from 'os';
import {isAbsolute, join, resolve} from 'path';
import {GatewayError} from '../../ai/contracts/gatewayError';
import {MAX_DECODED_RECORDING_SECONDS} from '../../config/recordingLimits';
import {inspectM4aContainer} from './m4aContainer';

const MAX_INPUT = 16 * 1024 * 1024;
const MAX_EXECUTABLE = 256 * 1024 * 1024;
const MAX_HEADER = 4096;
const MAX_STDERR = 16 * 1024;
const registered = new WeakSet<object>();
export type DecodedAudioEvidence = Readonly<{
  evidence: 'VERIFIED_DECODED'; seconds: number; decodedFrames: number;
  sampleRate: number; channels: number; decoderSha256: string;
  decodedPcmSha256: string; originalSha256: string;
}>;
export type VerifiedFfmpegDecoder = Readonly<{
  kind: 'VERIFIED_FFMPEG_DECODE'; timeoutMs: number;
  inspect(bytes: Buffer, signal: AbortSignal): Promise<DecodedAudioEvidence>;
}>;
export function isVerifiedFfmpegDecoder(value: unknown): value is VerifiedFfmpegDecoder {
  return typeof value === 'object' && value !== null && registered.has(value);
}
const failureStages = new WeakMap<Error, string>();
const SAFE_STAGE = /^[a-z0-9_]{1,64}$/;
export function tagServerFailureStage<T extends Error>(error: T, stage: string): T {
  if (SAFE_STAGE.test(stage)) failureStages.set(error, stage);
  return error;
}
export function getServerFailureStage(error: unknown): string | undefined {
  return error instanceof Error ? failureStages.get(error) : undefined;
}
function unsupported(stage?: string): never {
  const err = new GatewayError('UNSUPPORTED_MEDIA');
  throw stage ? tagServerFailureStage(err, stage) : err;
}
function unavailable(stage?: string): never {
  const err = new GatewayError('SERVICE_NOT_READY');
  throw stage ? tagServerFailureStage(err, stage) : err;
}
const digest = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

// Streamed WAV output supplies the decoder's actual format and samples. No PCM
// is retained and neither timestamp hints nor the container duration count it.
export class DecodedPcmCounter {
  private header = Buffer.alloc(0);
  private data = false;
  private bytes = 0;
  private rate = 0;
  private channels = 0;
  private hash = createHash('sha256');
  constructor(private readonly expectedRate: number) {}
  write(chunk: Buffer) {
    if (!this.data) {
      this.header = Buffer.concat([this.header, chunk]);
      if (this.header.length < 12) return;
      if (this.header.toString('ascii',0,4) !== 'RIFF' || this.header.toString('ascii',8,12) !== 'WAVE') unsupported();
      let offset = 12;
      while (offset + 8 <= this.header.length) {
        const type = this.header.toString('ascii',offset,offset+4), size = this.header.readUInt32LE(offset+4);
        if (type === 'data') {
          if (!this.rate || size !== 0xffffffff) unsupported();
          const pcm = this.header.subarray(offset+8);
          this.header = Buffer.alloc(0); this.data = true; this.write(pcm); return;
        }
        if (size > MAX_HEADER || offset + 8 + size > MAX_HEADER) unsupported();
        if (offset + 8 + size > this.header.length) break;
        if (type === 'fmt ') {
          if (this.rate || size !== 16) unsupported();
          const p = offset + 8;
          this.channels = this.header.readUInt16LE(p+2); this.rate = this.header.readUInt32LE(p+4);
          if (this.header.readUInt16LE(p) !== 1 || ![1,2].includes(this.channels)
            || this.rate !== this.expectedRate || this.header.readUInt16LE(p+14) !== 16
            || this.header.readUInt16LE(p+12) !== this.channels*2
            || this.header.readUInt32LE(p+8) !== this.rate*this.channels*2) unsupported();
        } else if (type !== 'LIST') unsupported();
        offset += 8 + size + (size % 2);
      }
      if (this.header.length > MAX_HEADER) unsupported();
      return;
    }
    this.bytes += chunk.length;
    if (this.bytes > MAX_DECODED_RECORDING_SECONDS*this.rate*this.channels*2) unsupported();
    this.hash.update(chunk);
  }
  finish() {
    const width = this.channels*2;
    if (!this.data || !this.bytes || this.bytes % width) unsupported();
    const decodedFrames = this.bytes/width;
    return {decodedFrames, sampleRate:this.rate, channels:this.channels,
      seconds:decodedFrames/this.rate, decodedPcmSha256:this.hash.digest('hex')};
  }
}

async function verifyExecutable(path: string, expected: string, signal:AbortSignal) {
  let stat: Awaited<ReturnType<typeof fs.lstat>>;
  try { stat = await fs.lstat(path); }
  catch (err: any) { unavailable(err?.code === 'ENOENT' ? 'asr_ffmpeg_missing' : 'asr_ffmpeg_stat_error'); }
  const normalize = (p:string) => process.platform==='win32'?resolve(p).toLowerCase():resolve(p);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > MAX_EXECUTABLE) unavailable('asr_ffmpeg_stat_invalid');
  if (normalize(await fs.realpath(path)) !== normalize(path)) unavailable('asr_ffmpeg_realpath_mismatch');
  const hash = createHash('sha256');
  let bytes=0;
  for await (const chunk of createReadStream(path,{signal})) {
    bytes+=Buffer.byteLength(chunk);if(bytes>MAX_EXECUTABLE)unavailable('asr_ffmpeg_size_mismatch');hash.update(chunk);
  }
  if (bytes!==stat.size) unavailable('asr_ffmpeg_size_mismatch');
  if (hash.digest('hex') !== expected) unavailable('asr_ffmpeg_sha_mismatch');
}

export function createVerifiedFfmpegDecoder(config: {
  executablePath: string; executableSha256: string; timeoutMs?: number;
}): VerifiedFfmpegDecoder {
  const {executablePath,executableSha256} = config, timeoutMs = config.timeoutMs ?? 15_000;
  if (!isAbsolute(executablePath) || !/^[a-f0-9]{64}$/.test(executableSha256)
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000) unavailable('asr_decoder_config_invalid');
  let busy = false;
  const adapter: VerifiedFfmpegDecoder = Object.freeze({kind:'VERIFIED_FFMPEG_DECODE',timeoutMs,
    async inspect(bytes: Buffer, signal: AbortSignal): Promise<DecodedAudioEvidence> {
      if (busy) unavailable('asr_ffmpeg_busy'); // Bound concurrent native processes per adapter.
      busy = true;
      let directory: string | undefined;
      try {
        if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_INPUT) unsupported('asr_buffer_invalid');
        if (signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
        let structure: ReturnType<typeof inspectM4aContainer>;
        let m4aStage: string | undefined;
        try { structure = inspectM4aContainer(bytes,signal,stage => { m4aStage = stage; }); }
        catch (error) {
          if (error instanceof GatewayError && error.code === 'UNSUPPORTED_MEDIA' && !getServerFailureStage(error)) {
            tagServerFailureStage(error, m4aStage ?? 'asr_m4a_container');
          }
          throw error;
        }
        const originalSha256 = digest(bytes);
        await verifyExecutable(executablePath,executableSha256,signal);
        if (signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
        directory = await fs.mkdtemp(join(tmpdir(),'account-asr-'));
        const input = join(directory,'original.m4a');
        await fs.writeFile(input,bytes,{flag:'wx',mode:0o600});
        const counter = new DecodedPcmCounter(structure.timescale);
        await new Promise<void>((accept,reject) => {
          // No shell, filters, seeking, duration cap, resampling, or network protocols.
          const child = spawn(executablePath,['-hide_banner','-loglevel','error','-nostdin','-xerror',
            '-err_detect','explode','-threads','1','-protocol_whitelist','file,pipe','-f','mov','-i',input,
            '-map','0:a:0','-vn','-sn','-dn','-threads','1','-c:a','pcm_s16le',
            '-fflags','+bitexact','-flags:a','+bitexact','-f','wav','pipe:1'],
          {shell:false,windowsHide:true,stdio:['ignore','pipe','pipe'],
            // Expo's ambient ProcessEnv requires NODE_ENV; this native process
            // deliberately receives no inherited application environment.
            env:{} as NodeJS.ProcessEnv});
          let failure: GatewayError | undefined, stderrBytes = 0;
          const fail = (code: 'UNSUPPORTED_MEDIA'|'UPSTREAM_TIMEOUT'|'SERVICE_NOT_READY', stage?: string) => {
            if (!failure) {
              failure = new GatewayError(code);
              if (stage) tagServerFailureStage(failure, stage);
            }
            // FFmpeg runs directly and creates no children. SIGKILL maps to
            // TerminateProcess on Windows; close is awaited before returning.
            child.kill('SIGKILL');
          };
          const abort = () => fail('UPSTREAM_TIMEOUT', 'asr_ffmpeg_timeout');
          const timer = setTimeout(abort,timeoutMs);
          signal.addEventListener('abort',abort,{once:true});
          child.stdout.on('data',(chunk:Buffer) => {if (!failure) {try {counter.write(chunk);} catch {fail('UNSUPPORTED_MEDIA','asr_pcm_header_or_limit');}}});
          child.stderr.on('data',(chunk:Buffer) => {stderrBytes += chunk.length;if(stderrBytes>MAX_STDERR) fail('UNSUPPORTED_MEDIA','asr_ffmpeg_stderr_limit');});
          child.on('error',()=>{failure ??= tagServerFailureStage(new GatewayError('SERVICE_NOT_READY'),'asr_ffmpeg_spawn_error');});
          child.on('close',(code,termination) => {
            clearTimeout(timer);signal.removeEventListener('abort',abort);
            if (failure) reject(failure);
            else if(code!==0 || termination || stderrBytes) reject(tagServerFailureStage(new GatewayError('UNSUPPORTED_MEDIA'),'asr_ffmpeg_decode_failed'));
            else accept();
          });
          if(signal.aborted) abort();
        });
        let decoded: ReturnType<DecodedPcmCounter['finish']>;
        try { decoded = counter.finish(); }
        catch (error) {
          if (error instanceof GatewayError && !getServerFailureStage(error)) tagServerFailureStage(error,'asr_pcm_finish_invalid');
          throw error;
        }
        await verifyExecutable(executablePath,executableSha256,signal);
        if (digest(bytes)!==originalSha256 || digest(await fs.readFile(input))!==originalSha256) unavailable('asr_input_mutated');
        if (signal.aborted) throw new GatewayError('UPSTREAM_TIMEOUT');
        return Object.freeze({evidence:'VERIFIED_DECODED',...decoded,originalSha256,decoderSha256:executableSha256});
      } catch (error) {
        if(error instanceof GatewayError) throw error;
        throw tagServerFailureStage(new GatewayError('SERVICE_NOT_READY'), getServerFailureStage(error) ?? 'asr_decoder_error');
      } finally {
        try {
          if(directory) {
            await fs.rm(join(directory,'original.m4a'),{force:true});
            await fs.rmdir(directory);
          }
        } finally {busy=false;}
      }
    }});
  registered.add(adapter); return adapter;
}
