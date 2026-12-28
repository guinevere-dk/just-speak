import {createHash} from 'crypto';
import {inspectM4aContainer} from '../../src/server/accounts/m4aContainer';
import {measureAccountAsr,containerM4aParser,assertAccountAsrBinding} from '../../src/server/accounts/accountAsrEvidence';
import type {AccountAsrInput} from '../../src/server/accounts/accountAsrEvidence';
import {realM4a,box,locate,rewrite,u32s,timelineM4a} from '../helpers/realM4a';
const signal=new AbortController().signal;
function input(bytes=realM4a(),duration_ms=272): AccountAsrInput {
  return {audioBuffer:bytes,filename:'recording.m4a',model:'gpt-transcribe',requestId:'synthetic-real-container',
    audioAsset:{uri:'',duration_ms,file_size_bytes:bytes.length,mime_type:'audio/m4a'}};
}
const inspect=(b=realM4a())=>inspectM4aContainer(b,signal);
test('independently decoded fixture SHA and VBR sample timeline match ffprobe receipt',()=>{
  const bytes=realM4a();
  expect(bytes.length).toBe(3176);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe('d386b1035e258ef55015ad2577f08799ee3e14a04386059bdd78ed631bc22c61');
  expect(inspect(bytes)).toEqual({evidence:'M4A_CONTAINER_TIMELINE',seconds:13024/48000,ticks:13024,timescale:48000,sampleCount:13,mediaBytes:2353});
});
test('real container measurement is explicitly distinct from mock and binds identical original bytes',async()=>{
  const request=input(),m=await measureAccountAsr(request,containerM4aParser,signal);
  expect(m.evidence).toBe('M4A_CONTAINER_TIMELINE');expect(m.audioSeconds).toBe(13024/48000);
  assertAccountAsrBinding(request,m);request.audioBuffer[50]^=1;
  expect(()=>assertAccountAsrBinding(request,m)).toThrow();
});
test.each([0,NaN,-1,0.5,Infinity,Number.MAX_SAFE_INTEGER+1])('invalid UI hint %s fails telemetry validation',async ms=>{
  await expect(measureAccountAsr(input(realM4a(),ms),containerM4aParser,signal)).rejects.toMatchObject({code:'INVALID_REQUEST'});
});
test.each([1,250,271,272,273,1000,180001,Number.MAX_SAFE_INTEGER])('valid UI hint %s does not replace the file timeline',async ms=>{
  expect((await measureAccountAsr(input(realM4a(),ms),containerM4aParser,signal)).audioSeconds).toBe(13024/48000);
});
test.each([180001,184999,185000])('structural 32kHz LC boundary accepts %i ms (table mutation, not decoded long corpus)',ms=>{
  expect(inspect(timelineM4a(ms,32000)).seconds).toBe(ms/1000);
});
test.each([185001,200000])('timeline %i ms cannot bypass cap with false timer',async ms=>{
  await expect(measureAccountAsr(input(timelineM4a(ms),1),containerM4aParser,signal)).rejects.toMatchObject({code:'UNSUPPORTED_MEDIA'});
});
type Mutation=[string,(b:Buffer)=>Buffer];
const mutations: Mutation[]=[
  ['stts sample count',b=>{b.writeUInt32BE(11,locate(b,'stts')+8);return b;}],
  ['stts fake short delta',b=>{b.writeUInt32BE(1,locate(b,'stts')+12);return b;}],
  ['stts overflow',b=>{b.writeUInt32BE(0xffffffff,locate(b,'stts')+8);return b;}],
  ['mdhd false header',b=>{b.writeUInt32BE(1,locate(b,'mdhd')+16);return b;}],
  ['timescale lie',b=>{b.writeUInt32BE(96000,locate(b,'mdhd')+12);return b;}],
  ['stsz count mismatch',b=>{b.writeUInt32BE(12,locate(b,'stsz')+8);return b;}],
  ['zero sample size',b=>{b.writeUInt32BE(0,locate(b,'stsz')+12);return b;}],
  ['sample extends past mdat',b=>{b.writeUInt32BE(0xffffffff,locate(b,'stsz')+12);return b;}],
  ['stsc count mismatch',b=>{b.writeUInt32BE(12,locate(b,'stsc')+12);return b;}],
  ['stsc wrong first chunk',b=>{b.writeUInt32BE(2,locate(b,'stsc')+8);return b;}],
  ['stsc wrong description',b=>{b.writeUInt32BE(2,locate(b,'stsc')+16);return b;}],
  ['outside mdat',b=>{b.writeUInt32BE(0xffffffff,locate(b,'stco')+8);return b;}],
  ['hidden audio track',b=>rewrite(b,'moov',p=>{const k=locate(p,'trak')-8;return Buffer.concat([p,p.subarray(k,k+p.readUInt32BE(k))]);})],
  ['video handler',b=>{b.write('vide',locate(b,'hdlr')+8);return b;}],
  ['external reference',b=>{b.writeUInt32BE(0,locate(b,'url '));return b;}],
  ['external URL bytes',b=>rewrite(b,'dref',p=>Buffer.concat([p,Buffer.from('https://invalid.example')]))],
  ['edit list',b=>rewrite(b,'trak',p=>Buffer.concat([p,box('edts',box('elst',u32s(0,0)))]))],
  ['fragmented moof',b=>Buffer.concat([b,box('moof')])],
  ['encrypted sample',b=>{b.write('enca',locate(b,'mp4a')-4);return b;}],
  ['unsupported AAC object',b=>{const p=b.indexOf(Buffer.from('118856e500','hex'));b[p]=0x29;return b;}],
  ['SBR extension',b=>{const p=b.indexOf(Buffer.from('118856e500','hex'));b[p+4]=0x80;return b;}],
  ['zero box',b=>{b.writeUInt32BE(0,0);return b;}],
  ['extended box',b=>{b.writeUInt32BE(1,0);return b;}],
  ['box overflow',b=>{b.writeUInt32BE(0xffffffff,0);return b;}],
  ['nested overflow',b=>{b.writeUInt32BE(0xffffffff,locate(b,'stts')-8);return b;}],
  ['nested extended size',b=>{b.writeUInt32BE(1,locate(b,'stts')-8);return b;}],
  ['truncated',b=>b.subarray(0,b.length-1)],
  ['trailing bytes',b=>Buffer.concat([b,Buffer.from([0])])],
  ['unmapped mdat',b=>rewrite(b,'mdat',p=>Buffer.concat([p,Buffer.from([0])]))],
  ['roll mapping mismatch',b=>{b.writeUInt32BE(14,locate(b,'sbgp')+12);return b;}],
  ['unknown metadata',b=>{b.write('covr',locate(b,'©too')-4);return b;}],
  ['oversize padding',b=>Buffer.concat([b,box('free',Buffer.alloc(262_144))])],
  ['unsafe co64',b=>rewrite(b,'stco',()=>Buffer.concat([u32s(0,1),Buffer.from('ffffffffffffffff','hex')]),'co64')],
  ['both offset tables',b=>rewrite(b,'stbl',p=>Buffer.concat([p,box('co64',Buffer.concat([u32s(0,1),Buffer.alloc(8)]))]))],
  ['duplicate overlapping chunks',b=>rewrite(b,'stco',()=>u32s(0,2,44,44))],
];
test.each(mutations)('%s fails closed',(_name,change)=>expect(()=>inspect(change(realM4a()))).toThrow());
test('bounded free padding and known encoder metadata are accepted',()=>{
  expect(inspect(Buffer.concat([realM4a(),box('free',Buffer.alloc(32))])).seconds).toBe(13024/48000);
});
test('safe 64-bit chunk offset works without lossy conversion',()=>{
  const b=rewrite(realM4a(),'stco',()=>{const v=Buffer.alloc(8);v.writeBigUInt64BE(44n);return Buffer.concat([u32s(0,1),v]);},'co64');
  expect(inspect(b).sampleCount).toBe(13);
});
test('multiple contiguous chunks, bounded stsc transitions account for every VBR sample',()=>{
  let b=realM4a(),size=b.readUInt32BE(locate(b,'stsz')+12);
  b=rewrite(b,'stco',()=>u32s(0,2,44,44+size));
  b=rewrite(b,'stsc',()=>u32s(0,2,1,1,1,2,12,1));expect(inspect(b).sampleCount).toBe(13);
});
test('cancelled calls fail and production inspection remains structural only',()=>{
  const controller=new AbortController();controller.abort();
  expect(()=>inspectM4aContainer(realM4a(),controller.signal)).toThrow();
  const old=process.env.NODE_ENV;try {process.env.NODE_ENV='production';expect(inspect().evidence).toBe('M4A_CONTAINER_TIMELINE');}finally{process.env.NODE_ENV=old;}
});
test('bounded malformed corpus never emits evidence',()=>{
  for(let n=0;n<128;n++)expect(()=>inspect(Buffer.alloc(n,0x61))).toThrow();
});

test.each([184999,185000])('48kHz timeline %i ms requires a decoder to evaluate final-frame padding',ms=>{
  expect(inspect(timelineM4a(ms)).seconds).toBe(ms/1000);
});
test('48kHz below whole-frame cap passes without trusting declared movie duration',()=>{
  expect(inspect(timelineM4a(179989)).seconds).toBe(179.989);
});
test('container validation does not certify corrupt AAC payload decoding',()=>{
  const bytes=realM4a(),p=locate(bytes,'mdat');bytes.fill(0,p,p+bytes.readUInt32BE(p-8)-8);
  expect(inspect(bytes).evidence).toBe('M4A_CONTAINER_TIMELINE');
});

test('saved independent ffprobe packets and decoded PCM agree with fixture boundaries and disclose padding',()=>{
  const receipt=require('../fixtures/capacity16/receipt.json');
  const b=realM4a(),inspection=inspect(b);
  expect(receipt.fixture.sha256).toBe(createHash('sha256').update(b).digest('hex'));
  expect(receipt.encodeExit).toBe(0);expect(receipt.probeExit).toBe(0);expect(receipt.decodeExit).toBe(0);
  expect(receipt.probe.streams).toHaveLength(1);
  expect(receipt.probe.streams[0]).toMatchObject({codec_name:'aac',profile:'LC',sample_rate:'48000',channels:1,duration_ts:inspection.ticks});
  let cursor=locate(b,'mdat'),ticks=0;
  for(const packet of receipt.probe.packets){expect(Number(packet.pos)).toBe(cursor);cursor+=Number(packet.size);ticks+=packet.duration;}
  expect(cursor).toBe(locate(b,'mdat')-8+b.readUInt32BE(locate(b,'mdat')-8));
  expect(ticks).toBe(inspection.ticks);expect(receipt.probe.packets).toHaveLength(inspection.sampleCount);
  const frames=receipt.decodeFrameMd5.split('\n').filter((line:string)=>line.startsWith('0,'));
  expect(frames).toHaveLength(13);
  const pcmSamples=frames.reduce((n:number,line:string)=>n+Number(line.split(',')[3]),0);
  expect(pcmSamples).toBe(13312);expect(pcmSamples).toBeGreaterThan(inspection.ticks);
});

test.each([undefined,null,'1',true,[],{},Number.MAX_VALUE])('non-number or unrepresentable UI hint %p is rejected before parsing',async hint=>{
  const request=input();Object.assign(request.audioAsset,{duration_ms:hint});
  const inspect=jest.fn(containerM4aParser.inspect);
  await expect(measureAccountAsr(request,{...containerM4aParser,inspect},signal)).rejects.toMatchObject({code:'INVALID_REQUEST'});
  expect(inspect).not.toHaveBeenCalled();
});
test('tiny hint preserves the almost-180-second container measurement',async()=>{
  const m=await measureAccountAsr(input(timelineM4a(179989),1),containerM4aParser,signal);
  expect(m.audioSeconds).toBe(179.989);expect(m.reportedMs).toBe(1);
});
test('a telemetry hint stays immutable across async parsing even though it is not duration authority',async()=>{
  const request=input(realM4a(),250);
  const inspect=async(bytes:Buffer,s:AbortSignal)=>{
    const result=await containerM4aParser.inspect(bytes,s);
    request.audioAsset.duration_ms=1;return result;
  };
  await expect(measureAccountAsr(request,{...containerM4aParser,inspect},signal)).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
});
test('Android MediaRecorder M4A boxes (mp42, moov/meta mdta, tkhd 0x07, btrt, bounded stts/mdhd jitter) pass while malformed moov/meta fails',()=>{
  let b=rewrite(realM4a(),'ftyp',p=>{const next=Buffer.from(p);next.write('mp42',0,'latin1');return next;});
  b=rewrite(b,'tkhd',p=>{const next=Buffer.from(p);next.writeUInt32BE(0x00000007,0);return next;});
  b=rewrite(b,'mp4a',p=>Buffer.concat([p,box('btrt',u32s(0,128000,128000))]));
  const metaHdlr=Buffer.concat([u32s(0,0),Buffer.from('mdta','latin1'),u32s(0,0,0),Buffer.from([0])]);
  const metaBox=box('meta',Buffer.concat([u32s(0),box('hdlr',metaHdlr),box('keys',u32s(0,0)),box('ilst')]));
  b=rewrite(b,'moov',p=>Buffer.concat([p,metaBox]));
  // Replace last stts sample from 736 to jitter around 1024 (12*1024 -> 6*1023 + 6*1025 + 1*736 = 13024, mdhd drift +2)
  b=rewrite(b,'stts',()=>u32s(0,3,6,1023,6,1025,1,736));
  b=rewrite(b,'mdhd',p=>{const next=Buffer.from(p);next.writeUInt32BE(13026,16);return next;});
  expect(inspect(b)).toMatchObject({evidence:'M4A_CONTAINER_TIMELINE',ticks:13024,sampleCount:13});

  // Oversized moov/meta (>4096 bytes) and unknown child inside moov/meta must fail closed
  const oversized=rewrite(realM4a(),'moov',p=>Buffer.concat([p,box('meta',Buffer.concat([u32s(0),box('hdlr',metaHdlr),box('free',Buffer.alloc(4096))]))]));
  expect(()=>inspect(oversized)).toThrow();
  const wrongHdlr=rewrite(realM4a(),'moov',p=>Buffer.concat([p,box('meta',Buffer.concat([u32s(0),box('hdlr',Buffer.concat([u32s(0,0),Buffer.from('soun','latin1'),u32s(0,0,0),Buffer.from([0])]))]))]));
  expect(()=>inspect(wrongHdlr)).toThrow();
});
test('Samsung Galaxy MediaRecorder M4A boxes (64-bit mdat largesize, QuickTime moov/meta, Samsung udta) pass while malformed variants fail closed',()=>{
  const metaHdlr=Buffer.concat([u32s(0,0),Buffer.from('mdta','latin1'),u32s(0,0,0),Buffer.from([0])]);
  const qtMeta=box('meta',Buffer.concat([box('hdlr',metaHdlr),box('keys',u32s(0,0)),box('ilst')]));
  const samsungUdta=Buffer.concat([
    box('SDLN',Buffer.from('SEQ_PLAY','latin1')),
    box('smrd',Buffer.from('TRUEBLUE','latin1')),
    box('smta',Buffer.concat([u32s(0),box('mdln',Buffer.from('SM-F731N','latin1'))])),
  ]);
  const base=realM4a();
  const mdatBodyOff=locate(base,'mdat');
  const mdatPayload=base.subarray(mdatBodyOff,mdatBodyOff-8+base.readUInt32BE(mdatBodyOff-8));
  const largeHead=Buffer.alloc(16);
  largeHead.writeUInt32BE(1,0);
  largeHead.write('mdat',4,4,'latin1');
  largeHead.writeBigUInt64BE(BigInt(16+mdatPayload.length),8);
  const largeMdat=Buffer.concat([largeHead,mdatPayload]);

  let b=rewrite(base,'udta',()=>samsungUdta);
  b=rewrite(b,'moov',p=>Buffer.concat([p,qtMeta]));
  b=rewrite(b,'stco',()=>{const v=Buffer.alloc(8);v.writeBigUInt64BE(BigInt(mdatBodyOff+8));return Buffer.concat([u32s(0,1),v]);},'co64');
  // Replace the top-level 32-bit mdat box with the 64-bit largesize mdat box.
  const bMdatStart=locate(b,'mdat')-8;
  const bMdatSize=b.readUInt32BE(bMdatStart);
  b=Buffer.concat([b.subarray(0,bMdatStart),largeMdat,b.subarray(bMdatStart+bMdatSize)]);
  expect(inspect(b)).toEqual({evidence:'M4A_CONTAINER_TIMELINE',seconds:13024/48000,ticks:13024,timescale:48000,sampleCount:13,mediaBytes:mdatPayload.length});

  // 64-bit mdat largesize invalid bounds (<16 or > remaining bytes) must fail closed
  const tooSmallLarge=Buffer.from(b);
  tooSmallLarge.writeBigUInt64BE(15n,bMdatStart+8);
  expect(()=>inspect(tooSmallLarge)).toThrow();
  const pastEndLarge=Buffer.from(b);
  pastEndLarge.writeBigUInt64BE(BigInt(b.length-bMdatStart+1),bMdatStart+8);
  expect(()=>inspect(pastEndLarge)).toThrow();

  // Unknown or oversized child inside udta must fail closed
  const badUdtaChild=rewrite(base,'udta',()=>box('covr',Buffer.from('art','latin1')));
  expect(()=>inspect(badUdtaChild)).toThrow();
  const oversizedUdtaChild=rewrite(base,'udta',()=>box('SDLN',Buffer.alloc(249)));
  expect(()=>inspect(oversizedUdtaChild)).toThrow();

  // Non-FullBox QuickTime moov/meta with non-mdta handler must fail closed
  const badQtMeta=rewrite(base,'moov',p=>Buffer.concat([p,box('meta',box('hdlr',Buffer.concat([u32s(0,0),Buffer.from('soun','latin1'),u32s(0,0,0),Buffer.from([0])])))]));
  expect(()=>inspect(badQtMeta)).toThrow();
});
test('iOS CoreAudio AAC M4A boxes (edts/elst priming offset, mp4a chan, udta.meta with free & Apple atoms, 2-entry sbgp roll) pass while malicious bounds fail closed',()=>{
  const base=realM4a();
  // Build single-entry elst v0: version/flags=0, count=1, segDur=13024, mediaTime=2112, rateInt=1, rateFrac=0
  const elstV0=Buffer.alloc(20);
  elstV0.writeUInt32BE(0,0);
  elstV0.writeUInt32BE(1,4);
  elstV0.writeUInt32BE(13024,8);
  elstV0.writeInt32BE(2112,12);
  elstV0.writeInt16BE(1,16);
  elstV0.writeInt16BE(0,18);
  const edts=box('edts',box('elst',elstV0));

  // Build valid chan box (version/flags=0, tag=0, bitmap=0, numDescs=0 -> 16 bytes)
  const chan=box('chan',u32s(0,0x00640001,0,0));

  // Build udta with meta containing free padding + ©too + ©day + ----
  const metaHdlr=Buffer.concat([u32s(0,0),Buffer.from('mdir','latin1'),u32s(0,0,0),Buffer.from([0])]);
  const tooAtom=box('©too',box('data',Buffer.concat([u32s(1,0),Buffer.from('CoreAudio AAC','utf8')])));
  const dayAtom=box('©day',box('data',Buffer.concat([u32s(1,0),Buffer.from('2026-12-27','utf8')])));
  const customAtom=box('----',Buffer.concat([box('mean',u32s(0)),box('name',u32s(0)),box('data',Buffer.concat([u32s(1,0),Buffer.from('ok','utf8')]))]));
  const iosUdta=Buffer.concat([
    box('meta',Buffer.concat([u32s(0),box('hdlr',metaHdlr),box('ilst',Buffer.concat([tooAtom,dayAtom,customAtom])),box('free',Buffer.alloc(16))])),
    box('free',Buffer.alloc(12)),
  ]);

  const rewriteMp4a=(buf:Buffer,fn:(payload:Buffer)=>Buffer)=>rewrite(buf,'stsd',stsdPayload=>{
    const head=stsdPayload.subarray(0,8);
    const mp4aSize=stsdPayload.readUInt32BE(8);
    const mp4aKind=stsdPayload.toString('latin1',12,16);
    expect(mp4aKind).toBe('mp4a');
    const mp4aPayload=stsdPayload.subarray(16,8+mp4aSize);
    return Buffer.concat([head,box('mp4a',fn(mp4aPayload)),stsdPayload.subarray(8+mp4aSize)]);
  });

  let b=rewrite(base,'trak',p=>Buffer.concat([p,edts]));
  b=rewriteMp4a(b,p=>Buffer.concat([p,chan]));
  b=rewrite(b,'udta',()=>iosUdta);
  b=rewrite(b,'sbgp',()=>u32s(0,0x726f6c6c,2,1,0,12,1));
  expect(inspect(b)).toEqual({evidence:'M4A_CONTAINER_TIMELINE',seconds:13024/48000,ticks:13024,timescale:48000,sampleCount:13,mediaBytes:2353});

  // Malicious elst: mediaTime > 4096 must fail closed
  const badPriming=Buffer.from(elstV0);badPriming.writeInt32BE(4097,12);
  expect(()=>inspect(rewrite(base,'trak',p=>Buffer.concat([p,box('edts',box('elst',badPriming))])))).toThrow();
  // Malicious elst: entry_count > 1 must fail closed
  const multiElst=Buffer.concat([u32s(0,2),elstV0.subarray(8),elstV0.subarray(8)]);
  expect(()=>inspect(rewrite(base,'trak',p=>Buffer.concat([p,box('edts',box('elst',multiElst))])))).toThrow();
  // Malicious elst: mediaRate != 1 must fail closed
  const badRate=Buffer.from(elstV0);badRate.writeInt16BE(2,16);
  expect(()=>inspect(rewrite(base,'trak',p=>Buffer.concat([p,box('edts',box('elst',badRate))])))).toThrow();
  // Oversized chan (>128 bytes) must fail closed
  expect(()=>inspect(rewriteMp4a(base,p=>Buffer.concat([p,box('chan',u32s(0,0,0,6,...Array(30).fill(0)))])))).toThrow();
  // Artwork atom covr inside udta.meta.ilst must still fail closed
  const covrUdta=box('meta',Buffer.concat([u32s(0),box('hdlr',metaHdlr),box('ilst',box('covr',box('data',u32s(1,0))))]));
  expect(()=>inspect(rewrite(base,'udta',()=>covrUdta))).toThrow();
});
test('iOS AVAudioRecorder CoreAudio quirks (8-byte wide, tkhd 0x0f, mhlr, prol sgpd/sbgp, priming mdhd, udta.meta without ilst) pass while invalid variants report granular stages',()=>{
  const base=realM4a();
  const elstV0=Buffer.alloc(20);
  elstV0.writeUInt32BE(0,0);
  elstV0.writeUInt32BE(1,4);
  elstV0.writeUInt32BE(13024,8);
  elstV0.writeInt32BE(2112,12);
  elstV0.writeInt16BE(1,16);
  elstV0.writeInt16BE(0,18);
  const edts=box('edts',box('elst',elstV0));

  // Add top-level 8-byte wide box immediately before mdat (does not shift offsets? adjust stco by +8!)
  const mdatStart=locate(base,'mdat')-8;
  const wideBox=box('wide');
  let b: Buffer = Buffer.concat([base.subarray(0,mdatStart),wideBox,base.subarray(mdatStart)]);
  b=rewrite(b,'stco',p=>{const next=Buffer.from(p);next.writeUInt32BE(p.readUInt32BE(8)+8,8);return next;});
  b=rewrite(b,'tkhd',p=>{const next=Buffer.from(p);next.writeUInt32BE(0x0000000f,0);return next;});
  b=rewrite(b,'mdia',p=>rewrite(p,'hdlr',h=>{const next=Buffer.from(h);next.write('mhlr',4,'latin1');return next;}));
  b=rewrite(b,'trak',p=>Buffer.concat([p,edts]));
  // Shift mdhd declared duration by priming offset (2112 samples)
  b=rewrite(b,'mdhd',p=>{const next=Buffer.from(p);next.writeUInt32BE(13024+2112,16);return next;});
  // CoreAudio prol sample group (v1, default_length=0, entry_count=1, desc_length=2, roll=-1)
  const sgpdProlVar=Buffer.alloc(22);
  sgpdProlVar.writeUInt32BE(0x01000000,0);
  sgpdProlVar.write('prol',4,'latin1');
  sgpdProlVar.writeUInt32BE(0,8);
  sgpdProlVar.writeUInt32BE(1,12);
  sgpdProlVar.writeUInt32BE(2,16);
  sgpdProlVar.writeInt16BE(-1,20);
  b=rewrite(b,'sgpd',()=>sgpdProlVar);
  b=rewrite(b,'sbgp',()=>u32s(0,0x70726f6c,1,13,1));
  // udta.meta with hdlr only (no ilst)
  const metaHdlr=Buffer.concat([u32s(0,0),Buffer.from('mdir','latin1'),u32s(0,0,0),Buffer.from([0])]);
  b=rewrite(b,'udta',()=>box('meta',Buffer.concat([u32s(0),box('hdlr',metaHdlr)])));
  expect(inspect(b)).toEqual({evidence:'M4A_CONTAINER_TIMELINE',seconds:13024/48000,ticks:13024,timescale:48000,sampleCount:13,mediaBytes:2353});

  // Also accept fixed default_length=2 prol sgpd
  const sgpdProlFixed=Buffer.alloc(18);
  sgpdProlFixed.writeUInt32BE(0x01000000,0);
  sgpdProlFixed.write('prol',4,'latin1');
  sgpdProlFixed.writeUInt32BE(2,8);
  sgpdProlFixed.writeUInt32BE(1,12);
  sgpdProlFixed.writeInt16BE(-1,16);
  expect(inspect(rewrite(b,'sgpd',()=>sgpdProlFixed)).sampleCount).toBe(13);

  // Adversarial: non-empty wide box (>8 bytes) fails with asr_m4a_wide
  let stage='';
  const badWide=Buffer.concat([base.subarray(0,mdatStart),box('wide',Buffer.alloc(4)),base.subarray(mdatStart)]);
  expect(()=>inspectM4aContainer(badWide,signal,s=>{stage=s;})).toThrow();
  expect(stage).toBe('asr_m4a_wide');

  // Adversarial: tkhd flag bit 4 (0x10) fails with asr_m4a_tkhd
  stage='';
  const badTkhd=rewrite(base,'tkhd',p=>{const next=Buffer.from(p);next.writeUInt32BE(0x00000010,0);return next;});
  expect(()=>inspectM4aContainer(badTkhd,signal,s=>{stage=s;})).toThrow();
  expect(stage).toBe('asr_m4a_tkhd');

  // Adversarial: sgpd/sbgp grouping mismatch ('prol' vs 'roll') fails with asr_m4a_sbgp
  stage='';
  const mismatch=rewrite(b,'sbgp',()=>u32s(0,0x726f6c6c,1,13,1));
  expect(()=>inspectM4aContainer(mismatch,signal,s=>{stage=s;})).toThrow();
  expect(stage).toBe('asr_m4a_sbgp');

  // CoreAudio 64KB free reservation placeholder passes; cumulative >256KB fails with asr_m4a_free_size.
  const with64kFree=Buffer.concat([base,box('free',Buffer.alloc(65_536))]);
  expect(inspect(with64kFree).sampleCount).toBe(13);
  stage='';
  const overCumulativeFree=Buffer.concat([base,box('free',Buffer.alloc(140_000)),box('free',Buffer.alloc(140_000))]);
  expect(()=>inspectM4aContainer(overCumulativeFree,signal,s=>{stage=s;})).toThrow();
  expect(stage).toBe('asr_m4a_free_size');

  // ISO 14496-12 mp4a.channelcount=2 default with mono AudioSpecificConfig (channelConfig=1) passes.
  const mp4aOff=locate(base,'mp4a');
  const ch2Default=Buffer.from(base);
  ch2Default.writeUInt16BE(2,mp4aOff+16);
  expect(inspect(ch2Default).sampleCount).toBe(13);

  // Invalid ascChannels (0 or 3, or mp4a=1 with ascChannels=2) fails closed with asr_m4a_esds_asc_ch.
  for (const badAscCh of [0, 3]) {
    stage='';
    const bad=Buffer.from(base);
    const ascPos=bad.indexOf(Buffer.from('118856e500','hex'));
    bad.writeUInt16BE((bad.readUInt16BE(ascPos) & ~(15 << 3)) | (badAscCh << 3), ascPos);
    expect(()=>inspectM4aContainer(bad,signal,s=>{stage=s;})).toThrow();
    expect(stage).toBe('asr_m4a_esds_asc_ch');
  }
  stage='';
  const monoMp4aStereoAsc=Buffer.from(base);
  const ascPos=monoMp4aStereoAsc.indexOf(Buffer.from('118856e500','hex'));
  monoMp4aStereoAsc.writeUInt16BE((monoMp4aStereoAsc.readUInt16BE(ascPos) & ~(15 << 3)) | (2 << 3), ascPos);
  expect(()=>inspectM4aContainer(monoMp4aStereoAsc,signal,s=>{stage=s;})).toThrow();
  expect(stage).toBe('asr_m4a_esds_asc_ch');

  // CoreAudio DecoderConfigDescriptor streamType byte 0x14 (reserved=0) passes; 0x16/0x10 fail with asr_m4a_esds_dec.
  const decByteIdx=base.indexOf(Buffer.from('4015','hex'))+1;
  const coreAudioDec=Buffer.from(base);
  coreAudioDec[decByteIdx]=0x14;
  expect(inspect(coreAudioDec).sampleCount).toBe(13);
  for (const badStreamByte of [0x16, 0x10]) {
    stage='';
    const badDec=Buffer.from(base);
    badDec[decByteIdx]=badStreamByte;
    expect(()=>inspectM4aContainer(badDec,signal,s=>{stage=s;})).toThrow();
    expect(stage).toBe('asr_m4a_esds_dec');
  }
});
