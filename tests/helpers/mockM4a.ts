import type {MockM4aInspection} from '../../src/server/accounts/accountAsrEvidence';

function box(kind: string, body: Buffer) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + body.length);
  header.write(kind, 4, 'ascii');
  return Buffer.concat([header, body]);
}

// Only the outer box envelope is BMFF. moov holds JSON inspection fixtures
// and mdat holds dummy bytes. These fixtures do not contain decodable AAC.
export function mockM4a(durationMs = 1000, change?: (inspection: MockM4aInspection) => void) {
  const ftyp = box('ftyp', Buffer.from('M4A \0\0\0\0', 'ascii'));
  const media = box('mdat', Buffer.alloc(7, 0x51));
  const offset = ftyp.length + 8;
  const inspection: MockM4aInspection = {
    evidence: 'MOCK_M4A_INSPECTION',
    selfContained: true,
    tracks: [{
      kind: 'audio',
      codec: 'mp4a',
      timescale: 1000,
      declaredTicks: durationMs,
      timing: [{sampleCount: 2, deltaTicks: durationMs / 2}],
      chunks: [{offset, bytes: 2, sampleCount: 1}, {offset: offset + 2, bytes: 5, sampleCount: 1}],
    }],
  };
  change?.(inspection);
  return Buffer.concat([ftyp, media, box('moov', Buffer.from(JSON.stringify(inspection)))]);
}

export async function inspectMockM4a(bytes: Buffer, _signal?: AbortSignal): Promise<MockM4aInspection> {
  const media = bytes.readUInt32BE(0);
  const metadata = media + bytes.readUInt32BE(media);
  if (bytes.toString('ascii', metadata + 4, metadata + 8) !== 'moov') throw Error('Synthetic fixture layout');
  return JSON.parse(bytes.toString('utf8', metadata + 8));
}
