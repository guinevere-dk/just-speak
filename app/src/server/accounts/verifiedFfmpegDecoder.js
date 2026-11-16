"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DecodedPcmCounter = void 0;
exports.isVerifiedFfmpegDecoder = isVerifiedFfmpegDecoder;
exports.createVerifiedFfmpegDecoder = createVerifiedFfmpegDecoder;
const child_process_1 = require("child_process");
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const recordingLimits_1 = require("../../config/recordingLimits");
const m4aContainer_1 = require("./m4aContainer");
const MAX_INPUT = 16 * 1024 * 1024;
const MAX_EXECUTABLE = 256 * 1024 * 1024;
const MAX_HEADER = 4096;
const MAX_STDERR = 16 * 1024;
const registered = new WeakSet();
function isVerifiedFfmpegDecoder(value) {
    return typeof value === 'object' && value !== null && registered.has(value);
}
function unsupported() { throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA'); }
function unavailable() { throw new gatewayError_1.GatewayError('SERVICE_NOT_READY'); }
const digest = (bytes) => (0, crypto_1.createHash)('sha256').update(bytes).digest('hex');
// Streamed WAV output supplies the decoder's actual format and samples. No PCM
// is retained and neither timestamp hints nor the container duration count it.
class DecodedPcmCounter {
    expectedRate;
    header = Buffer.alloc(0);
    data = false;
    bytes = 0;
    rate = 0;
    channels = 0;
    hash = (0, crypto_1.createHash)('sha256');
    constructor(expectedRate) {
        this.expectedRate = expectedRate;
    }
    write(chunk) {
        if (!this.data) {
            this.header = Buffer.concat([this.header, chunk]);
            if (this.header.length < 12)
                return;
            if (this.header.toString('ascii', 0, 4) !== 'RIFF' || this.header.toString('ascii', 8, 12) !== 'WAVE')
                unsupported();
            let offset = 12;
            while (offset + 8 <= this.header.length) {
                const type = this.header.toString('ascii', offset, offset + 4), size = this.header.readUInt32LE(offset + 4);
                if (type === 'data') {
                    if (!this.rate || size !== 0xffffffff)
                        unsupported();
                    const pcm = this.header.subarray(offset + 8);
                    this.header = Buffer.alloc(0);
                    this.data = true;
                    this.write(pcm);
                    return;
                }
                if (size > MAX_HEADER || offset + 8 + size > MAX_HEADER)
                    unsupported();
                if (offset + 8 + size > this.header.length)
                    break;
                if (type === 'fmt ') {
                    if (this.rate || size !== 16)
                        unsupported();
                    const p = offset + 8;
                    this.channels = this.header.readUInt16LE(p + 2);
                    this.rate = this.header.readUInt32LE(p + 4);
                    if (this.header.readUInt16LE(p) !== 1 || ![1, 2].includes(this.channels)
                        || this.rate !== this.expectedRate || this.header.readUInt16LE(p + 14) !== 16
                        || this.header.readUInt16LE(p + 12) !== this.channels * 2
                        || this.header.readUInt32LE(p + 8) !== this.rate * this.channels * 2)
                        unsupported();
                }
                else if (type !== 'LIST')
                    unsupported();
                offset += 8 + size + (size % 2);
            }
            if (this.header.length > MAX_HEADER)
                unsupported();
            return;
        }
        this.bytes += chunk.length;
        if (this.bytes > recordingLimits_1.MAX_DECODED_RECORDING_SECONDS * this.rate * this.channels * 2)
            unsupported();
        this.hash.update(chunk);
    }
    finish() {
        const width = this.channels * 2;
        if (!this.data || !this.bytes || this.bytes % width)
            unsupported();
        const decodedFrames = this.bytes / width;
        return { decodedFrames, sampleRate: this.rate, channels: this.channels,
            seconds: decodedFrames / this.rate, decodedPcmSha256: this.hash.digest('hex') };
    }
}
exports.DecodedPcmCounter = DecodedPcmCounter;
async function verifyExecutable(path, expected, signal) {
    const stat = await fs_1.promises.lstat(path);
    const normalize = (p) => process.platform === 'win32' ? (0, path_1.resolve)(p).toLowerCase() : (0, path_1.resolve)(p);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > MAX_EXECUTABLE
        || normalize(await fs_1.promises.realpath(path)) !== normalize(path))
        unavailable();
    const hash = (0, crypto_1.createHash)('sha256');
    let bytes = 0;
    for await (const chunk of (0, fs_1.createReadStream)(path, { signal })) {
        bytes += Buffer.byteLength(chunk);
        if (bytes > MAX_EXECUTABLE)
            unavailable();
        hash.update(chunk);
    }
    if (bytes !== stat.size || hash.digest('hex') !== expected)
        unavailable();
}
function createVerifiedFfmpegDecoder(config) {
    const { executablePath, executableSha256 } = config, timeoutMs = config.timeoutMs ?? 15_000;
    if (!(0, path_1.isAbsolute)(executablePath) || !/^[a-f0-9]{64}$/.test(executableSha256)
        || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000)
        unavailable();
    let busy = false;
    const adapter = Object.freeze({ kind: 'VERIFIED_FFMPEG_DECODE', timeoutMs,
        async inspect(bytes, signal) {
            if (busy)
                unavailable(); // Bound concurrent native processes per adapter.
            busy = true;
            let directory;
            try {
                if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_INPUT)
                    unsupported();
                if (signal.aborted)
                    throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
                const structure = (0, m4aContainer_1.inspectM4aContainer)(bytes, signal), originalSha256 = digest(bytes);
                await verifyExecutable(executablePath, executableSha256, signal);
                if (signal.aborted)
                    throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
                directory = await fs_1.promises.mkdtemp((0, path_1.join)((0, os_1.tmpdir)(), 'account-asr-'));
                const input = (0, path_1.join)(directory, 'original.m4a');
                await fs_1.promises.writeFile(input, bytes, { flag: 'wx', mode: 0o600 });
                const counter = new DecodedPcmCounter(structure.timescale);
                await new Promise((accept, reject) => {
                    // No shell, filters, seeking, duration cap, resampling, or network protocols.
                    const child = (0, child_process_1.spawn)(executablePath, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-xerror',
                        '-err_detect', 'explode', '-threads', '1', '-protocol_whitelist', 'file,pipe', '-f', 'mov', '-i', input,
                        '-map', '0:a:0', '-vn', '-sn', '-dn', '-threads', '1', '-c:a', 'pcm_s16le',
                        '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'wav', 'pipe:1'], { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
                        // Expo's ambient ProcessEnv requires NODE_ENV; this native process
                        // deliberately receives no inherited application environment.
                        env: {} });
                    let failure, stderrBytes = 0;
                    const fail = (code) => {
                        failure ??= new gatewayError_1.GatewayError(code);
                        // FFmpeg runs directly and creates no children. SIGKILL maps to
                        // TerminateProcess on Windows; close is awaited before returning.
                        child.kill('SIGKILL');
                    };
                    const abort = () => fail('UPSTREAM_TIMEOUT');
                    const timer = setTimeout(abort, timeoutMs);
                    signal.addEventListener('abort', abort, { once: true });
                    child.stdout.on('data', (chunk) => { if (!failure) {
                        try {
                            counter.write(chunk);
                        }
                        catch {
                            fail('UNSUPPORTED_MEDIA');
                        }
                    } });
                    child.stderr.on('data', (chunk) => { stderrBytes += chunk.length; if (stderrBytes > MAX_STDERR)
                        fail('UNSUPPORTED_MEDIA'); });
                    child.on('error', () => { failure ??= new gatewayError_1.GatewayError('SERVICE_NOT_READY'); });
                    child.on('close', (code, termination) => {
                        clearTimeout(timer);
                        signal.removeEventListener('abort', abort);
                        if (failure)
                            reject(failure);
                        else if (code !== 0 || termination || stderrBytes)
                            reject(new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA'));
                        else
                            accept();
                    });
                    if (signal.aborted)
                        abort();
                });
                const decoded = counter.finish();
                await verifyExecutable(executablePath, executableSha256, signal);
                if (digest(bytes) !== originalSha256 || digest(await fs_1.promises.readFile(input)) !== originalSha256)
                    unavailable();
                if (signal.aborted)
                    throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
                return Object.freeze({ evidence: 'VERIFIED_DECODED', ...decoded, originalSha256, decoderSha256: executableSha256 });
            }
            catch (error) {
                if (error instanceof gatewayError_1.GatewayError)
                    throw error;
                throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
            }
            finally {
                try {
                    if (directory) {
                        await fs_1.promises.rm((0, path_1.join)(directory, 'original.m4a'), { force: true });
                        await fs_1.promises.rmdir(directory);
                    }
                }
                finally {
                    busy = false;
                }
            }
        } });
    registered.add(adapter);
    return adapter;
}
