import {createHash} from 'crypto';
import {assertAccountAsrBinding,measureAccountAsr,compareMockAsrUsage} from '../../src/server/accounts/accountAsrEvidence';
import type {AccountAsrInput,MockM4aInspection} from '../../src/server/accounts/accountAsrEvidence';
import {inspectMockM4a,mockM4a} from '../helpers/mockM4a';

const signal = new AbortController().signal;
const parser = {inspect: inspectMockM4a};
function input(bytes = mockM4a(), duration_ms = 1000): AccountAsrInput {
  return {
    audioBuffer: bytes, filename: 'recording.m4a', model: 'gpt-transcribe', requestId: 'mock-asr',
    audioAsset: {uri: '', duration_ms, file_size_bytes: bytes.length, mime_type: 'audio/m4a'},
  };
}

test.each([1000, 179998, 180000, 180002, 185000])('sample timeline accepts %i ms and variable-sized samples', async ms => {
  const request = input(mockM4a(ms), ms + 100);
  const measurement = await measureAccountAsr(request, parser, signal);
  expect(measurement).toMatchObject({
    evidence: 'MOCK_ASR_TIMELINE', audioSeconds: ms / 1000,
    sha256: createHash('sha256').update(request.audioBuffer).digest('hex'),
  });
});

test.each([[185002, 185002], [185002, 1000], [1000, 0], [1000, NaN]])(
  'rejects timeline %i ms with timer %s ms', async (measured, reported) => {
    await expect(measureAccountAsr(input(mockM4a(measured), reported), parser, signal)).rejects.toThrow();
  },
);

const invalidInspections: Array<[string, (i: MockM4aInspection) => void]> = [
  ['external reference', i => {i.selfContained = false;}],
  ['multiple audio tracks', i => {i.tracks = [...i.tracks, i.tracks[0]];}],
  ['audio plus video', i => {i.tracks = [...i.tracks, {...i.tracks[0], kind: 'video'}];}],
  ['unknown codec', i => {i.tracks[0].codec = 'alac';}],
  ['header duration underreport', i => {i.tracks[0].declaredTicks = 1;}],
  ['unsafe timescale', i => {i.tracks[0].timescale = 2 ** 53;}],
  ['sample arithmetic overflow', i => {i.tracks[0].timing = [{sampleCount: 2 ** 32, deltaTicks: 2 ** 32}];}],
  ['overlapping chunks', i => {i.tracks[0].chunks[1].offset--;}],
  ['unmapped trailing bytes', i => {i.tracks[0].chunks[1].bytes--;}],
  ['out-of-range chunk', i => {i.tracks[0].chunks[1].bytes++;}],
  ['sample count mismatch', i => {i.tracks[0].chunks[1].sampleCount++;}],
];
test.each(invalidInspections)('%s is rejected before dispatch', async (_name, change) => {
  await expect(measureAccountAsr(input(mockM4a(1000, change)), parser, signal)).rejects.toThrow();
});

test.each(['bad size', 'zero size', 'extended size', 'magic', 'truncation', 'trailing bytes'])(
  'rejects %s before invoking the parser', async kind => {
    let bytes = mockM4a();
    if (kind === 'bad size') bytes.writeUInt32BE(0xffffffff, 0);
    if (kind === 'zero size') bytes.writeUInt32BE(0, 0);
    if (kind === 'extended size') bytes.writeUInt32BE(1, 0);
    if (kind === 'magic') bytes.write('xxxx', 4, 'ascii');
    if (kind === 'truncation') bytes = bytes.subarray(0, -1);
    if (kind === 'trailing bytes') bytes = Buffer.concat([bytes, Buffer.alloc(1)]);
    const inspect = jest.fn(inspectMockM4a);
    await expect(measureAccountAsr(input(bytes), {inspect}, signal)).rejects.toThrow();
    expect(inspect).not.toHaveBeenCalled();
  },
);

test.each(['bytes', 'mime', 'filename', 'model', 'timer'])('binding rejects changed %s', async key => {
  const request = input();
  const measurement = await measureAccountAsr(request, parser, signal);
  if (key === 'bytes') request.audioBuffer[25] ^= 1;
  if (key === 'mime') request.audioAsset.mime_type = 'audio/mp4';
  if (key === 'filename') request.filename = 'different.m4a';
  if (key === 'model') Object.assign(request, {model: 'wrong'});
  if (key === 'timer') request.audioAsset.duration_ms += 1;
  expect(() => assertAccountAsrBinding(request, measurement)).toThrow();
});

test('parser sees a copy and cannot bind evidence to altered upload bytes', async () => {
  const request = input();
  const original = Buffer.from(request.audioBuffer);
  const inspect = async (copy: Buffer) => {
    const evidence = await inspectMockM4a(copy);
    copy[25] ^= 1;
    return evidence;
  };
  await expect(measureAccountAsr(request, {inspect}, signal)).rejects.toThrow();
  expect(request.audioBuffer).toEqual(original);
});

test('default and production parser entry points fail closed', async () => {
  await expect(measureAccountAsr(input(), undefined, signal)).rejects.toMatchObject({code: 'SERVICE_NOT_READY'});
  const inspect = jest.fn(inspectMockM4a);
  const env = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'production';
    await expect(measureAccountAsr(input(), {inspect}, signal)).rejects.toMatchObject({code: 'SERVICE_NOT_READY'});
  } finally {
    process.env.NODE_ENV = env;
  }
  expect(inspect).not.toHaveBeenCalled();
});

test.each([1, undefined, 0, NaN, Infinity, -1, 181, 2, '1'])('mock usage seconds %s is classified conservatively', async seconds => {
  const measured = await measureAccountAsr(input(), parser, signal);
  const receipt = {evidence: 'MOCK_ASR_USAGE', model: 'gpt-transcribe', usage: seconds === undefined ? undefined : {type: 'duration', seconds}};
  const stat = compareMockAsrUsage(receipt, measured);
  expect(stat.status).toBe(seconds === 1 ? 'MATCHED' : seconds === undefined ? 'MISSING' : 'INCONSISTENT');
  if (seconds !== 1) expect(stat).not.toHaveProperty('seconds');
});

test('mock evidence also treats a smaller positive timer only as a bound hint',async()=>{
  const request=input(mockM4a(2000),1);
  expect((await measureAccountAsr(request,parser,signal)).audioSeconds).toBe(2);
});
