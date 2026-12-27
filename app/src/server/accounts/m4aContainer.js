"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspectM4aContainer = inspectM4aContainer;
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const recordingLimits_1 = require("../../config/recordingLimits");
// Deliberately restricted, non-fragmented AAC-LC candidate, NOT a codec decoder.
// No filesystem, URL, process, provider or package access. This is a structural
// prerequisite only; production duration authority requires complete decoding.
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 65_536;
function invalid() { throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA'); }
function check(ok) { if (!ok)
    invalid(); }
function inspectM4aContainer(bytes, signal) {
    check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_BYTES);
    let boxCount = 0;
    function alive() { if (signal.aborted)
        throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT'); }
    function boxes(start, end, allowed, allowLargeMdat = false) {
        const out = [];
        for (let p = start; p < end;) {
            alive();
            check(++boxCount <= 512 && end - p >= 8);
            const rawSize = bytes.readUInt32BE(p), kind = bytes.toString('latin1', p + 4, p + 8);
            check(allowed.includes(kind));
            let size = rawSize, headerBytes = 8;
            if (rawSize === 1 && allowLargeMdat && kind === 'mdat') {
                check(end - p >= 16);
                const largeSize = bytes.readBigUInt64BE(p + 8);
                check(largeSize >= 16n && largeSize <= BigInt(end - p));
                size = Number(largeSize);
                headerBytes = 16;
            }
            else {
                // size 0 / non-mdat largesize are unsupported, never truncated to 32 bits.
                check(rawSize >= 8 && rawSize <= end - p);
            }
            const b = { kind, start: p, body: p + headerBytes, end: p + size };
            if (kind === 'free')
                check(size <= 16_384);
            out.push(b);
            p += size;
        }
        return out;
    }
    function one(list, kind) {
        const found = list.filter(b => b.kind === kind);
        check(found.length === 1);
        return found[0];
    }
    function optional(list, kind) {
        const found = list.filter(b => b.kind === kind);
        check(found.length <= 1);
        return found[0];
    }
    function length(b, n) { check(b.end - b.body === n); }
    function u32(b, offset) { check(offset >= 0 && b.body + offset + 4 <= b.end); return bytes.readUInt32BE(b.body + offset); }
    function full(b, value = 0) { check(u32(b, 0) === value); }
    function table(b, width) {
        full(b);
        const n = u32(b, 4);
        check(n > 0 && n <= MAX_ENTRIES && b.end - b.body === 8 + width * n);
        return n;
    }
    const top = boxes(0, bytes.length, ['ftyp', 'free', 'mdat', 'moov'], true);
    const ftyp = one(top, 'ftyp'), media = one(top, 'mdat'), moov = one(top, 'moov');
    check(top[0] === ftyp && ftyp.end - ftyp.body >= 8 && (ftyp.end - ftyp.body) % 4 === 0 && ftyp.end - ftyp.body <= 64);
    check(['M4A ', 'isom', 'mp41', 'mp42'].includes(bytes.toString('latin1', ftyp.body, ftyp.body + 4)));
    check(media.end > media.body);
    const movie = boxes(moov.body, moov.end, ['mvhd', 'trak', 'udta', 'meta', 'free']);
    const mvhd = one(movie, 'mvhd');
    full(mvhd);
    length(mvhd, 100);
    const movieTimescale = u32(mvhd, 12);
    check(movieTimescale > 0);
    const track = one(movie, 'trak'); // Reject any second/hidden track.
    const tr = boxes(track.body, track.end, ['tkhd', 'edts', 'mdia', 'free']);
    const tkhd = one(tr, 'tkhd');
    length(tkhd, 84);
    check((u32(tkhd, 0) & 0xfffffff8) === 0 && u32(tkhd, 12) > 0);
    const edts = optional(tr, 'edts');
    if (edts) {
        const elst = one(boxes(edts.body, edts.end, ['elst']), 'elst');
        const ver = bytes[elst.body];
        check((ver === 0 || ver === 1) && elst.end - elst.body >= 8 && bytes[elst.body + 1] === 0 && bytes[elst.body + 2] === 0 && bytes[elst.body + 3] === 0);
        const entryCount = u32(elst, 4);
        check(entryCount === 1);
        let segmentDuration;
        let mediaTime;
        let mediaRateInt;
        let mediaRateFrac;
        if (ver === 0) {
            length(elst, 20);
            segmentDuration = BigInt(u32(elst, 8));
            mediaTime = BigInt(bytes.readInt32BE(elst.body + 12));
            mediaRateInt = bytes.readInt16BE(elst.body + 16);
            mediaRateFrac = bytes.readInt16BE(elst.body + 18);
        }
        else {
            length(elst, 28);
            segmentDuration = bytes.readBigUInt64BE(elst.body + 8);
            mediaTime = bytes.readBigInt64BE(elst.body + 16);
            mediaRateInt = bytes.readInt16BE(elst.body + 24);
            mediaRateFrac = bytes.readInt16BE(elst.body + 26);
        }
        const maxSegDuration = BigInt(recordingLimits_1.MAX_DECODED_RECORDING_SECONDS) * BigInt(movieTimescale) + BigInt(movieTimescale);
        check(segmentDuration > 0n && segmentDuration <= maxSegDuration);
        check(mediaTime >= 0n && mediaTime <= 4096n);
        check(mediaRateInt === 1 && mediaRateFrac === 0);
    }
    const mdia = one(tr, 'mdia');
    const md = boxes(mdia.body, mdia.end, ['mdhd', 'hdlr', 'minf', 'free']);
    const header = one(md, 'mdhd');
    full(header);
    length(header, 24);
    const timescale = u32(header, 12), declared = u32(header, 16);
    const handler = one(md, 'hdlr');
    full(handler);
    check(handler.end - handler.body >= 24 && handler.end - handler.body <= 256 && u32(handler, 4) === 0);
    check(bytes.toString('latin1', handler.body + 8, handler.body + 12) === 'soun');
    const minf = one(md, 'minf');
    const info = boxes(minf.body, minf.end, ['smhd', 'dinf', 'stbl', 'free']);
    const smhd = one(info, 'smhd');
    full(smhd);
    length(smhd, 8);
    const dinf = one(info, 'dinf');
    const dref = one(boxes(dinf.body, dinf.end, ['dref']), 'dref');
    full(dref);
    check(u32(dref, 4) === 1);
    const url = one(boxes(dref.body + 8, dref.end, ['url ']), 'url ');
    length(url, 4);
    full(url, 1); // self-contained only; no URI is ever followed.
    const stbl = one(info, 'stbl');
    const tables = boxes(stbl.body, stbl.end, ['stsd', 'stts', 'stsz', 'stsc', 'stco', 'co64', 'sgpd', 'sbgp', 'free']);
    const stsd = one(tables, 'stsd');
    full(stsd);
    check(u32(stsd, 4) === 1);
    const entry = one(boxes(stsd.body + 8, stsd.end, ['mp4a']), 'mp4a');
    check(entry.end - entry.body >= 28);
    check(bytes.subarray(entry.body, entry.body + 6).every(v => v === 0));
    check(bytes.readUInt16BE(entry.body + 6) === 1); // data_reference_index
    check(bytes.subarray(entry.body + 8, entry.body + 16).every(v => v === 0)); // version 0 only
    const channels = bytes.readUInt16BE(entry.body + 16);
    check((channels === 1 || channels === 2) && bytes.readUInt16BE(entry.body + 18) === 16);
    check(u32(entry, 20) === 0 && u32(entry, 24) === timescale * 65_536);
    const mp4aChildren = boxes(entry.body + 28, entry.end, ['esds', 'btrt', 'chan']);
    const esds = one(mp4aChildren, 'esds');
    full(esds);
    const btrt = optional(mp4aChildren, 'btrt');
    if (btrt)
        length(btrt, 12);
    const chan = optional(mp4aChildren, 'chan');
    if (chan) {
        full(chan);
        check(chan.end - chan.body >= 16 && chan.end - chan.body <= 128);
        const numDescs = u32(chan, 12);
        check(numDescs <= 5 && chan.end - chan.body === 16 + 20 * numDescs);
    }
    // MPEG-4 descriptors, bounded varint (including the conventional four-byte length).
    function descriptor(start, end, tag) {
        check(start < end && bytes[start++] === tag);
        let size = 0, complete = false;
        for (let i = 0; i < 4; i++) {
            check(start < end);
            const v = bytes[start++];
            size = size * 128 + (v & 127);
            if (!(v & 128)) {
                complete = true;
                break;
            }
        }
        check(complete && size <= end - start);
        return { start, end: start + size };
    }
    const es = descriptor(esds.body + 4, esds.end, 3);
    check(es.end === esds.end && es.end - es.start >= 3 && bytes[es.start + 2] === 0);
    const decoder = descriptor(es.start + 3, es.end, 4);
    check(decoder.end - decoder.start >= 13 && bytes[decoder.start] === 0x40 && bytes[decoder.start + 1] === 0x15);
    const asc = descriptor(decoder.start + 13, decoder.end, 5);
    check(asc.end === decoder.end && [2, 5].includes(asc.end - asc.start));
    const config = bytes.readUInt16BE(asc.start), rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    check((config >>> 11) === 2 && rates[(config >>> 7) & 15] === timescale);
    check(((config >>> 3) & 15) === channels && (config & 7) === 0); // LC, 1024-frame, no core dependency/extension
    if (asc.end - asc.start === 5)
        check(bytes.subarray(asc.start + 2, asc.end).equals(Buffer.from('56e500', 'hex'))); // explicit SBR absent
    const sl = descriptor(decoder.end, es.end, 6);
    check(sl.end === es.end && sl.end - sl.start === 1 && bytes[sl.start] === 2);
    const sizes = one(tables, 'stsz');
    full(sizes);
    const constant = u32(sizes, 4), samples = u32(sizes, 8);
    check(samples > 0 && samples <= MAX_ENTRIES && sizes.end - sizes.body === 12 + (constant ? 0 : 4 * samples));
    const sampleSizes = [];
    for (let i = 0; i < samples; i++) {
        const n = constant || u32(sizes, 12 + i * 4);
        check(n > 0 && n <= media.end - media.body);
        sampleSizes.push(n);
    }
    const stts = one(tables, 'stts'), runs = table(stts, 8);
    let count = 0n, ticks = 0n;
    for (let i = 0; i < runs; i++) {
        const n = u32(stts, 8 + i * 8), delta = u32(stts, 12 + i * 8);
        check(n > 0 && delta > 0 && delta <= 1088);
        // AAC-LC frames are 1024 samples; allow bounded timestamp rounding jitter (e.g., Android MPEG4Writer 1023..1025) and a trimmed final sample.
        check((delta >= 960 && delta <= 1088) || (i === runs - 1 && n === 1));
        count += BigInt(n);
        ticks += BigInt(n) * BigInt(delta);
        check(count <= BigInt(samples) && ticks <= BigInt(recordingLimits_1.MAX_DECODED_RECORDING_SECONDS) * BigInt(timescale));
    }
    const drift = ticks >= BigInt(declared) ? ticks - BigInt(declared) : BigInt(declared) - ticks;
    check(count === BigInt(samples) && declared > 0 && drift <= BigInt(samples));
    check(BigInt(samples) * 1024n <= BigInt(recordingLimits_1.MAX_DECODED_RECORDING_SECONDS) * BigInt(timescale) + 1024n);
    // A final AAC frame may contain padding. The real decoder counts every emitted
    // PCM frame and applies the inclusive 185s limit; this timeline is not authority.
    const offsets = tables.filter(b => ['stco', 'co64'].includes(b.kind));
    check(offsets.length === 1);
    const offsetBox = offsets[0], width = offsetBox.kind === 'co64' ? 8 : 4, chunks = table(offsetBox, width);
    const stsc = one(tables, 'stsc'), mappings = table(stsc, 12);
    const maps = [];
    for (let i = 0; i < mappings; i++) {
        const first = u32(stsc, 8 + i * 12), n = u32(stsc, 12 + i * 12);
        check(first >= 1 && first <= chunks && n > 0 && n <= samples && u32(stsc, 16 + i * 12) === 1);
        check(i === 0 ? first === 1 : first > maps[i - 1].first);
        maps.push({ first, count: n });
    }
    let sample = 0, cursor = BigInt(media.body), mapping = 0;
    for (let i = 0; i < chunks; i++) {
        alive();
        if (mapping + 1 < maps.length && maps[mapping + 1].first === i + 1)
            mapping++;
        const offset = width === 8 ? bytes.readBigUInt64BE(offsetBox.body + 8 + i * 8) : BigInt(u32(offsetBox, 8 + i * 4));
        check(offset === cursor);
        const n = maps[mapping].count;
        check(sample + n <= samples);
        for (let j = 0; j < n; j++)
            cursor += BigInt(sampleSizes[sample++]);
        check(cursor <= BigInt(media.end));
    }
    check(sample === samples && cursor === BigInt(media.end));
    // Known AAC roll recovery metadata, never allowed to change the timeline.
    const sgpd = optional(tables, 'sgpd'), sbgp = optional(tables, 'sbgp');
    check(Boolean(sgpd) === Boolean(sbgp));
    if (sgpd && sbgp) {
        const sgpdHeader = u32(sgpd, 0);
        let sgpdEntryCount = 0;
        if (sgpdHeader === 0x01000000) {
            length(sgpd, 18);
            check(bytes.toString('latin1', sgpd.body + 4, sgpd.body + 8) === 'roll' && u32(sgpd, 8) === 2 && u32(sgpd, 12) === 1);
            const rollDist = bytes.readInt16BE(sgpd.body + 16);
            check(rollDist === -1 || rollDist === -2);
            sgpdEntryCount = 1;
        }
        else if (sgpdHeader === 0) {
            length(sgpd, 14);
            check(bytes.toString('latin1', sgpd.body + 4, sgpd.body + 8) === 'roll' && u32(sgpd, 8) === 1);
            const rollDist = bytes.readInt16BE(sgpd.body + 12);
            check(rollDist === -1 || rollDist === -2);
            sgpdEntryCount = 1;
        }
        else {
            invalid();
        }
        full(sbgp);
        check(bytes.toString('latin1', sbgp.body + 4, sbgp.body + 8) === 'roll');
        const sbgpCount = u32(sbgp, 8);
        check(sbgpCount >= 1 && sbgpCount <= 4 && sbgp.end - sbgp.body === 12 + 8 * sbgpCount);
        let mappedSamples = 0;
        for (let i = 0; i < sbgpCount; i++) {
            const sampleCount = u32(sbgp, 12 + i * 8);
            const groupDescIndex = u32(sbgp, 16 + i * 8);
            check(sampleCount > 0 && groupDescIndex <= sgpdEntryCount);
            mappedSamples += sampleCount;
        }
        check(mappedSamples === samples);
    }
    // Only bounded iTunes encoder text or device OEM metadata, not artwork/URLs/arbitrary nested tracks.
    const udta = optional(movie, 'udta');
    if (udta) {
        check(udta.end - udta.body <= 4096);
        const udtaChildren = boxes(udta.body, udta.end, ['meta', 'SDLN', 'smrd', 'smta', 'loci', 'auth', 'titl', 'cprt', 'free']);
        check(udtaChildren.length > 0);
        const meta = optional(udtaChildren, 'meta');
        if (meta) {
            check(udtaChildren.every(child => child.kind === 'meta' || child.kind === 'free'));
            full(meta);
            const children = boxes(meta.body + 4, meta.end, ['hdlr', 'ilst', 'free']);
            const mh = one(children, 'hdlr');
            full(mh);
            check(mh.end - mh.body >= 24 && mh.end - mh.body <= 128);
            check(bytes.toString('latin1', mh.body + 8, mh.body + 12) === 'mdir');
            const ilst = one(children, 'ilst');
            const items = boxes(ilst.body, ilst.end, ['©too', '©day', '©nam', '©enc', '----']);
            check(items.length >= 1 && items.length <= 8);
            for (const item of items) {
                check(item.end - item.start <= 256);
            }
            const encoder = optional(items, '©too');
            if (encoder) {
                const data = one(boxes(encoder.body, encoder.end, ['data']), 'data');
                check(data.end - data.body >= 8 && data.end - data.body <= 256 && u32(data, 0) === 1 && u32(data, 4) === 0);
            }
        }
        else {
            for (const child of udtaChildren) {
                check(child.end - child.start <= 256);
            }
        }
    }
    const moovMeta = optional(movie, 'meta');
    if (moovMeta) {
        check(moovMeta.end - moovMeta.body >= 8 && moovMeta.end - moovMeta.body <= 4096);
        // Support both ISO FullBox meta (4-byte 0 version/flags) and QuickTime meta (immediate child boxes like Android MPEG4Writer).
        const childStart = u32(moovMeta, 0) === 0 ? moovMeta.body + 4 : moovMeta.body;
        const metaChildren = boxes(childStart, moovMeta.end, ['hdlr', 'keys', 'ilst', 'free']);
        const metaHdlr = one(metaChildren, 'hdlr');
        full(metaHdlr);
        check(metaHdlr.end - metaHdlr.body >= 24 && metaHdlr.end - metaHdlr.body <= 128);
        check(bytes.toString('latin1', metaHdlr.body + 8, metaHdlr.body + 12) === 'mdta');
        optional(metaChildren, 'keys');
        optional(metaChildren, 'ilst');
    }
    alive();
    return Object.freeze({ evidence: 'M4A_CONTAINER_TIMELINE', seconds: Number(ticks) / timescale,
        ticks: Number(ticks), timescale, sampleCount: samples, mediaBytes: media.end - media.body });
}
