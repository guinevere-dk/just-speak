import {EventEmitter} from 'events';
import {PassThrough} from 'stream';
import {spawn} from 'child_process';
import {createHash} from 'crypto';
import {mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {createVerifiedFfmpegDecoder,DecodedPcmCounter} from '../../src/server/accounts/verifiedFfmpegDecoder';
import {measureAccountAsr,assertAccountAsrBinding,isVerifiedDecodedAsrMeasurement,AccountAsrInput} from '../../src/server/accounts/accountAsrEvidence';
import {realM4a} from '../helpers/realM4a';

// Injected process output tests the adapter contract, not live codec validity.
jest.mock('child_process',()=>({spawn:jest.fn()}));
const launch = spawn as jest.Mock;
const signal = new AbortController().signal;
const sha = (b:Buffer) => createHash('sha256').update(b).digest('hex');
let directory:string,executablePath:string,executableSha256:string;
beforeAll(()=>{directory=mkdtempSync(join(tmpdir(),'decoder-test-'));executablePath=join(directory,'pinned-ffmpeg');
  const bytes=Buffer.from('synthetic executable bytes');writeFileSync(executablePath,bytes);executableSha256=sha(bytes);});
afterAll(()=>rmSync(directory,{recursive:true,force:true}));
beforeEach(()=>launch.mockReset());
function wavHeader(rate=48000,channels=1) {
  const b=Buffer.alloc(44);b.write('RIFF');b.writeUInt32LE(0xffffffff,4);b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(channels,22);b.writeUInt32LE(rate,24);
  b.writeUInt32LE(rate*channels*2,28);b.writeUInt16LE(channels*2,32);b.writeUInt16LE(16,34);
  b.write('data',36);b.writeUInt32LE(0xffffffff,40);return b;
}
function request():AccountAsrInput {const audioBuffer=realM4a();return {audioBuffer,filename:'recording.m4a',model:'gpt-transcribe',requestId:'synthetic-decoder',
  audioAsset:{uri:'',duration_ms:1,file_size_bytes:audioBuffer.length,mime_type:'audio/m4a'}};}
function fakeProcess(options:{frames?:number;code?:number;stderr?:string;wait?:boolean;onSpawn?:(args:string[])=>void}={}) {
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),
    kill:jest.fn(()=>{queueMicrotask(()=>child.emit('close',null,'SIGKILL'));return true;})});
  launch.mockImplementationOnce((_path:string,args:string[])=>{
    options.onSpawn?.(args);
    if(!options.wait)queueMicrotask(()=>{
      child.stdout.write(wavHeader());child.stdout.end(Buffer.alloc((options.frames??13312)*2));
      if(options.stderr)child.stderr.write(options.stderr);child.stderr.end();child.emit('close',options.code??0,null);
    });return child;
  });return child;
}
test.each([180,180.001,185])('streamed complete PCM accepts %s seconds inclusively',seconds=>{
  const counter=new DecodedPcmCounter(48000),header=wavHeader();
  counter.write(header.subarray(0,9));counter.write(header.subarray(9));
  counter.write(Buffer.alloc(Math.round(seconds*48000)*2));
  expect(counter.finish()).toMatchObject({seconds,decodedFrames:Math.round(seconds*48000),sampleRate:48000,channels:1});
});
test.each([185.001,186])('PCM beyond %s seconds is refused without truncation',seconds=>{
  const counter=new DecodedPcmCounter(48000);counter.write(wavHeader());
  expect(()=>counter.write(Buffer.alloc(Math.round(seconds*48000)*2))).toThrow();
});
test('partial PCM frames, mismatched rate and empty decode fail closed',()=>{
  const partial=new DecodedPcmCounter(48000);partial.write(wavHeader());partial.write(Buffer.alloc(3));expect(()=>partial.finish()).toThrow();
  expect(()=>new DecodedPcmCounter(32000).write(wavHeader())).toThrow();
  const empty=new DecodedPcmCounter(48000);empty.write(wavHeader());expect(()=>empty.finish()).toThrow();
});
test('verified adapter binds decoded frames and unchanged original SHA in production',async()=>{
  const input=request(),original=Buffer.from(input.audioBuffer);let copyPath='';
  fakeProcess({onSpawn:args=>{copyPath=args[args.indexOf('-i')+1];expect(readFileSync(copyPath)).toEqual(original);}});
  const env=process.env.NODE_ENV;
  try {
    process.env.NODE_ENV='production';
    const result=await measureAccountAsr(input,createVerifiedFfmpegDecoder({executablePath,executableSha256}),signal);
    expect(result).toMatchObject({evidence:'VERIFIED_DECODED',decodedFrames:13312,sampleRate:48000,
      audioSeconds:13312/48000,sha256:sha(original),decoderSha256:executableSha256,decodedPcmSha256:sha(Buffer.alloc(13312*2))});
    expect(isVerifiedDecodedAsrMeasurement(result)).toBe(true);
    expect(isVerifiedDecodedAsrMeasurement({...result})).toBe(false);
    expect(input.audioBuffer).toEqual(original);assertAccountAsrBinding(input,result);
    input.audioBuffer[50]^=1;expect(()=>assertAccountAsrBinding(input,result)).toThrow();
  } finally {process.env.NODE_ENV=env;}
  expect(existsSync(copyPath)).toBe(false);
  const [,args,options]=launch.mock.calls[0];
  expect(args).toEqual(expect.arrayContaining(['-protocol_whitelist','file,pipe','-xerror','-err_detect','explode']));
  for(const disallowed of ['-t','-to','-ss','-ar','-ac','-af'])expect(args).not.toContain(disallowed);
  expect(options).toMatchObject({shell:false,windowsHide:true,stdio:['ignore','pipe','pipe']});
});
test('a fake kind cannot turn an injected parser into verified evidence',async()=>{
  const inspect=jest.fn();
  await expect(measureAccountAsr(request(),{kind:'VERIFIED_FFMPEG_DECODE',timeoutMs:1,inspect},signal)).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  expect(inspect).not.toHaveBeenCalled();
});
test('a mismatched executable pin prevents native execution',async()=>{
  await expect(measureAccountAsr(request(),createVerifiedFfmpegDecoder({executablePath,executableSha256:'0'.repeat(64)}),signal))
    .rejects.toMatchObject({code:'SERVICE_NOT_READY'});expect(launch).not.toHaveBeenCalled();
});
test.each([{code:1},{stderr:'corrupt AAC'},{frames:185*48000+1}])('decode failure or excess output cannot yield accepted evidence: %p',async options=>{
  const child=fakeProcess(options);
  await expect(measureAccountAsr(request(),createVerifiedFfmpegDecoder({executablePath,executableSha256}),signal))
    .rejects.toMatchObject({code:'UNSUPPORTED_MEDIA'});
  if(options.frames)expect(child.kill).toHaveBeenCalledWith('SIGKILL');
});
test('cancellation kills the direct process and waits for close before removing the temporary copy',async()=>{
  const controller=new AbortController();let copyPath='';
  const child=fakeProcess({wait:true,onSpawn:args=>{copyPath=args[args.indexOf('-i')+1];queueMicrotask(()=>controller.abort());}});
  await expect(measureAccountAsr(request(),createVerifiedFfmpegDecoder({executablePath,executableSha256}),controller.signal))
    .rejects.toMatchObject({code:'UPSTREAM_TIMEOUT'});
  expect(child.kill).toHaveBeenCalledWith('SIGKILL');expect(existsSync(copyPath)).toBe(false);
});
