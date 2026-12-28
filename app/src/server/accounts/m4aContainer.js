"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inspectM4aContainer = inspectM4aContainer;
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const recordingLimits_1 = require("../../config/recordingLimits");
// Deliberately restricted, non-fragmented AAC-LC candidate, NOT a codec decoder.
// No filesystem, URL, process, provider or package access. This is a structural
// prerequisite only; production duration authority requires complete decoding.
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_FREE_BYTES = 262_144;
const MAX_ENTRIES = 65_536;
function invalid(stage, onRejectStage) {
    if (stage)
        onRejectStage?.(stage);
    throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA');
}
function inspectM4aContainer(bytes, signal, onRejectStage) {
    function check(ok, stage) {
        if (!ok)
            invalid(stage, onRejectStage);
    }
    check(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_BYTES, 'asr_m4a_buffer');
    let boxCount = 0;
    let totalFreeBytes = 0;
    function alive() { if (signal.aborted)
        throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT'); }
    function boxes(start, end, allowed, allowLargeMdat = false, stage = 'asr_m4a_box_kind') {
        const out = [];
        for (let p = start; p < end;) {
            alive();
            check(++boxCount <= 512 && end - p >= 8, 'asr_m4a_box_header');
            const rawSize = bytes.readUInt32BE(p), kind = bytes.toString('latin1', p + 4, p + 8);
            check(allowed.includes(kind), stage);
            let size = rawSize, headerBytes = 8;
            if (rawSize === 1 && allowLargeMdat && kind === 'mdat') {
                check(end - p >= 16, 'asr_m4a_box_size');
                const largeSize = bytes.readBigUInt64BE(p + 8);
                check(largeSize >= 16n && largeSize <= BigInt(end - p), 'asr_m4a_box_size');
                size = Number(largeSize);
                headerBytes = 16;
            }
            else {
                // size 0 / non-mdat largesize are unsupported, never truncated to 32 bits.
                check(rawSize >= 8 && rawSize <= end - p, 'asr_m4a_box_size');
            }
            const b = { kind, start: p, body: p + headerBytes, end: p + size };
            if (kind === 'free') {
                totalFreeBytes += size;
                check(size <= MAX_FREE_BYTES && totalFreeBytes <= MAX_FREE_BYTES, 'asr_m4a_free_size');
            }
            if (kind === 'wide')
                check(size === 8, 'asr_m4a_wide');
            out.push(b);
            p += size;
        }
        return out;
    }
    function one(list, kind, stage) {
        const found = list.filter(b => b.kind === kind);
        check(found.length === 1, stage);
        return found[0];
    }
    function optional(list, kind, stage) {
        const found = list.filter(b => b.kind === kind);
        check(found.length <= 1, stage);
        return found[0];
    }
    function length(b, n, stage) { check(b.end - b.body === n, stage); }
    function u32(b, offset, stage) { check(offset >= 0 && b.body + offset + 4 <= b.end, stage); return bytes.readUInt32BE(b.body + offset); }
    function full(b, value = 0, stage) { check(u32(b, 0, stage) === value, stage); }
    function table(b, width, stage) {
        full(b, 0, stage);
        const n = u32(b, 4, stage);
        check(n > 0 && n <= MAX_ENTRIES && b.end - b.body === 8 + width * n, stage);
        return n;
    }
    const top = boxes(0, bytes.length, ['ftyp', 'free', 'wide', 'mdat', 'moov'], true, 'asr_m4a_box_kind');
    const ftyp = one(top, 'ftyp', 'asr_m4a_ftyp'), media = one(top, 'mdat', 'asr_m4a_box_kind'), moov = one(top, 'moov', 'asr_m4a_box_kind');
    check(top[0] === ftyp && ftyp.end - ftyp.body >= 8 && (ftyp.end - ftyp.body) % 4 === 0 && ftyp.end - ftyp.body <= 64, 'asr_m4a_ftyp');
    check(['M4A ', 'isom', 'mp41', 'mp42'].includes(bytes.toString('latin1', ftyp.body, ftyp.body + 4)), 'asr_m4a_ftyp');
    check(media.end > media.body, 'asr_m4a_mdat_cursor');
    const movie = boxes(moov.body, moov.end, ['mvhd', 'trak', 'udta', 'meta', 'free'], false, 'asr_m4a_box_kind');
    const mvhd = one(movie, 'mvhd', 'asr_m4a_mvhd');
    full(mvhd, 0, 'asr_m4a_mvhd');
    length(mvhd, 100, 'asr_m4a_mvhd');
    const movieTimescale = u32(mvhd, 12, 'asr_m4a_mvhd');
    check(movieTimescale > 0, 'asr_m4a_mvhd');
    const track = one(movie, 'trak', 'asr_m4a_box_kind'); // Reject any second/hidden track.
    const tr = boxes(track.body, track.end, ['tkhd', 'edts', 'mdia', 'free'], false, 'asr_m4a_box_kind');
    const tkhd = one(tr, 'tkhd', 'asr_m4a_tkhd');
    length(tkhd, 84, 'asr_m4a_tkhd');
    check((u32(tkhd, 0, 'asr_m4a_tkhd') & 0xfffffff0) === 0 && u32(tkhd, 12, 'asr_m4a_tkhd') > 0, 'asr_m4a_tkhd');
    const edts = optional(tr, 'edts', 'asr_m4a_edts');
    let edtsPriming = 0n;
    if (edts) {
        const elst = one(boxes(edts.body, edts.end, ['elst'], false, 'asr_m4a_edts'), 'elst', 'asr_m4a_edts');
        const ver = bytes[elst.body];
        check((ver === 0 || ver === 1) && elst.end - elst.body >= 8 && bytes[elst.body + 1] === 0 && bytes[elst.body + 2] === 0 && bytes[elst.body + 3] === 0, 'asr_m4a_edts');
        const entryCount = u32(elst, 4, 'asr_m4a_edts');
        check(entryCount === 1, 'asr_m4a_edts');
        let segmentDuration;
        let mediaTime;
        let mediaRateInt;
        let mediaRateFrac;
        if (ver === 0) {
            length(elst, 20, 'asr_m4a_edts');
            segmentDuration = BigInt(u32(elst, 8, 'asr_m4a_edts'));
            mediaTime = BigInt(bytes.readInt32BE(elst.body + 12));
            mediaRateInt = bytes.readInt16BE(elst.body + 16);
            mediaRateFrac = bytes.readInt16BE(elst.body + 18);
        }
        else {
            length(elst, 28, 'asr_m4a_edts');
            segmentDuration = bytes.readBigUInt64BE(elst.body + 8);
            mediaTime = bytes.readBigInt64BE(elst.body + 16);
            mediaRateInt = bytes.readInt16BE(elst.body + 24);
            mediaRateFrac = bytes.readInt16BE(elst.body + 26);
        }
        const maxSegDuration = BigInt(recordingLimits_1.MAX_DECODED_RECORDING_SECONDS) * BigInt(movieTimescale) + BigInt(movieTimescale);
        check(segmentDuration > 0n && segmentDuration <= maxSegDuration, 'asr_m4a_edts');
        check(mediaTime >= 0n && mediaTime <= 4096n, 'asr_m4a_edts');
        check(mediaRateInt === 1 && mediaRateFrac === 0, 'asr_m4a_edts');
        edtsPriming = mediaTime;
    }
    const mdia = one(tr, 'mdia', 'asr_m4a_mdhd');
    const md = boxes(mdia.body, mdia.end, ['mdhd', 'hdlr', 'minf', 'free'], false, 'asr_m4a_box_kind');
    const header = one(md, 'mdhd', 'asr_m4a_mdhd');
    full(header, 0, 'asr_m4a_mdhd');
    length(header, 24, 'asr_m4a_mdhd');
    const timescale = u32(header, 12, 'asr_m4a_mdhd'), declared = u32(header, 16, 'asr_m4a_mdhd');
    const handler = one(md, 'hdlr', 'asr_m4a_hdlr');
    full(handler, 0, 'asr_m4a_hdlr');
    check(handler.end - handler.body >= 24 && handler.end - handler.body <= 256, 'asr_m4a_hdlr');
    check(u32(handler, 4, 'asr_m4a_hdlr') === 0 || bytes.toString('latin1', handler.body + 4, handler.body + 8) === 'mhlr', 'asr_m4a_hdlr');
    check(bytes.toString('latin1', handler.body + 8, handler.body + 12) === 'soun', 'asr_m4a_hdlr');
    const minf = one(md, 'minf', 'asr_m4a_box_kind');
    const info = boxes(minf.body, minf.end, ['smhd', 'dinf', 'stbl', 'free'], false, 'asr_m4a_box_kind');
    const smhd = one(info, 'smhd', 'asr_m4a_smhd');
    full(smhd, 0, 'asr_m4a_smhd');
    length(smhd, 8, 'asr_m4a_smhd');
    const dinf = one(info, 'dinf', 'asr_m4a_dref');
    const dref = one(boxes(dinf.body, dinf.end, ['dref'], false, 'asr_m4a_dref'), 'dref', 'asr_m4a_dref');
    full(dref, 0, 'asr_m4a_dref');
    check(u32(dref, 4, 'asr_m4a_dref') === 1, 'asr_m4a_dref');
    const url = one(boxes(dref.body + 8, dref.end, ['url '], false, 'asr_m4a_dref'), 'url ', 'asr_m4a_dref');
    length(url, 4, 'asr_m4a_dref');
    full(url, 1, 'asr_m4a_dref'); // self-contained only; no URI is ever followed.
    const stbl = one(info, 'stbl', 'asr_m4a_stsd');
    const tables = boxes(stbl.body, stbl.end, ['stsd', 'stts', 'stsz', 'stsc', 'stco', 'co64', 'sgpd', 'sbgp', 'free'], false, 'asr_m4a_box_kind');
    const stsd = one(tables, 'stsd', 'asr_m4a_stsd');
    full(stsd, 0, 'asr_m4a_stsd');
    check(u32(stsd, 4, 'asr_m4a_stsd') === 1, 'asr_m4a_stsd');
    const entry = one(boxes(stsd.body + 8, stsd.end, ['mp4a'], false, 'asr_m4a_mp4a'), 'mp4a', 'asr_m4a_mp4a');
    check(entry.end - entry.body >= 28, 'asr_m4a_mp4a');
    check(bytes.subarray(entry.body, entry.body + 6).every(v => v === 0), 'asr_m4a_mp4a');
    check(bytes.readUInt16BE(entry.body + 6) === 1, 'asr_m4a_mp4a'); // data_reference_index
    check(bytes.subarray(entry.body + 8, entry.body + 16).every(v => v === 0), 'asr_m4a_mp4a'); // version 0 only
    const channels = bytes.readUInt16BE(entry.body + 16);
    check((channels === 1 || channels === 2) && bytes.readUInt16BE(entry.body + 18) === 16, 'asr_m4a_mp4a');
    check(u32(entry, 20, 'asr_m4a_mp4a') === 0 && u32(entry, 24, 'asr_m4a_mp4a') === timescale * 65_536, 'asr_m4a_mp4a');
    const mp4aChildren = boxes(entry.body + 28, entry.end, ['esds', 'btrt', 'chan', 'free'], false, 'asr_m4a_mp4a');
    const esds = one(mp4aChildren, 'esds', 'asr_m4a_esds');
    full(esds, 0, 'asr_m4a_esds');
    const btrt = optional(mp4aChildren, 'btrt', 'asr_m4a_mp4a');
    if (btrt)
        length(btrt, 12, 'asr_m4a_mp4a');
    const chan = optional(mp4aChildren, 'chan', 'asr_m4a_chan');
    if (chan) {
        full(chan, 0, 'asr_m4a_chan');
        check(chan.end - chan.body >= 16 && chan.end - chan.body <= 128, 'asr_m4a_chan');
        const numDescs = u32(chan, 12, 'asr_m4a_chan');
        check(numDescs <= 5 && chan.end - chan.body === 16 + 20 * numDescs, 'asr_m4a_chan');
    }
    // MPEG-4 descriptors, bounded varint (including the conventional four-byte length).
    function descriptor(start, end, tag) {
        check(start < end && bytes[start++] === tag, 'asr_m4a_esds_tag');
        let size = 0, complete = false;
        for (let i = 0; i < 4; i++) {
            check(start < end, 'asr_m4a_esds_tag');
            const v = bytes[start++];
            size = size * 128 + (v & 127);
            if (!(v & 128)) {
                complete = true;
                break;
            }
        }
        check(complete && size <= end - start, 'asr_m4a_esds_tag');
        return { start, end: start + size };
    }
    const es = descriptor(esds.body + 4, esds.end, 3);
    check(es.end === esds.end && es.end - es.start >= 3 && (bytes[es.start + 2] & 0xe0) === 0, 'asr_m4a_esds_es');
    const decoder = descriptor(es.start + 3, es.end, 4);
    // Apple CoreAudio may set reserved bit 0 (0x14) or 1 (0x15) while keeping streamType=Audio (0x05), upStream=0.
    check(decoder.end - decoder.start >= 13 && bytes[decoder.start] === 0x40 && (bytes[decoder.start + 1] & 0xfe) === 0x14, 'asr_m4a_esds_dec');
    const asc = descriptor(decoder.start + 13, decoder.end, 5);
    check(asc.end === decoder.end && [2, 4, 5].includes(asc.end - asc.start), 'asr_m4a_esds_asc_len');
    const config = bytes.readUInt16BE(asc.start), rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    check((config >>> 11) === 2 && rates[(config >>> 7) & 15] === timescale, 'asr_m4a_esds_asc_cfg');
    // ISO 14496-12 Section 12.2.3 permits mp4a.channelcount=2 template default for mono CoreAudio AAC.
    const ascChannels = (config >>> 3) & 15;
    check((ascChannels === 1 || ascChannels === 2) && (ascChannels === channels || channels === 2), 'asr_m4a_esds_asc_ch');
    check((config & 7) === 0, 'asr_m4a_esds_asc_cfg'); // LC, 1024-frame, no core dependency/extension
    if (asc.end - asc.start === 4)
        check(bytes.subarray(asc.start + 2, asc.end).equals(Buffer.from('0000', 'hex')), 'asr_m4a_esds_sbr');
    if (asc.end - asc.start === 5)
        check(bytes.subarray(asc.start + 2, asc.end).equals(Buffer.from('56e500', 'hex')), 'asr_m4a_esds_sbr'); // explicit SBR absent
    const sl = descriptor(decoder.end, es.end, 6);
    check(sl.end === es.end && sl.end - sl.start === 1 && bytes[sl.start] === 2, 'asr_m4a_esds_sl');
    const sizes = one(tables, 'stsz', 'asr_m4a_stsz');
    full(sizes, 0, 'asr_m4a_stsz');
    const constant = u32(sizes, 4, 'asr_m4a_stsz'), samples = u32(sizes, 8, 'asr_m4a_stsz');
    check(samples > 0 && samples <= MAX_ENTRIES && sizes.end - sizes.body === 12 + (constant ? 0 : 4 * samples), 'asr_m4a_stsz');
    const sampleSizes = [];
    for (let i = 0; i < samples; i++) {
        const n = constant || u32(sizes, 12 + i * 4, 'asr_m4a_stsz');
        check(n > 0 && n <= media.end - media.body, 'asr_m4a_stsz');
        sampleSizes.push(n);
    }
    const stts = one(tables, 'stts', 'asr_m4a_stts'), runs = table(stts, 8, 'asr_m4a_stts');
    let count = 0n, ticks = 0n;
    for (let i = 0; i < runs; i++) {
        const n = u32(stts, 8 + i * 8, 'asr_m4a_stts'), delta = u32(stts, 12 + i * 8, 'asr_m4a_stts');
        check(n > 0 && delta > 0 && delta <= 1088, 'asr_m4a_stts');
        // AAC-LC frames are 1024 samples; allow bounded timestamp rounding jitter (e.g., Android MPEG4Writer 1023..1025) and a trimmed final sample.
        check((delta >= 960 && delta <= 1088) || (i === runs - 1 && n === 1), 'asr_m4a_stts');
        count += BigInt(n);
        ticks += BigInt(n) * BigInt(delta);
        check(count <= BigInt(samples) && ticks <= BigInt(recordingLimits_1.MAX_DECODED_RECORDING_SECONDS) * BigInt(timescale), 'asr_m4a_stts');
    }
    const drift = ticks >= BigInt(declared) ? ticks - BigInt(declared) : BigInt(declared) - ticks;
    check(count === BigInt(samples) && declared > 0 && drift <= BigInt(samples) + (edts ? edtsPriming + 1024n : 0n), 'asr_m4a_mdhd_drift');
    check(BigInt(samples) * 1024n <= BigInt(recordingLimits_1.MAX_DECODED_RECORDING_SECONDS) * BigInt(timescale) + 1024n, 'asr_m4a_stts');
    // A final AAC frame may contain padding. The real decoder counts every emitted
    // PCM frame and applies the inclusive 185s limit; this timeline is not authority.
    const offsets = tables.filter(b => ['stco', 'co64'].includes(b.kind));
    check(offsets.length === 1, 'asr_m4a_stco');
    const offsetBox = offsets[0], width = offsetBox.kind === 'co64' ? 8 : 4, chunks = table(offsetBox, width, 'asr_m4a_stco');
    const stsc = one(tables, 'stsc', 'asr_m4a_stsc'), mappings = table(stsc, 12, 'asr_m4a_stsc');
    const maps = [];
    for (let i = 0; i < mappings; i++) {
        const first = u32(stsc, 8 + i * 12, 'asr_m4a_stsc'), n = u32(stsc, 12 + i * 12, 'asr_m4a_stsc');
        check(first >= 1 && first <= chunks && n > 0 && n <= samples && u32(stsc, 16 + i * 12, 'asr_m4a_stsc') === 1, 'asr_m4a_stsc');
        check(i === 0 ? first === 1 : first > maps[i - 1].first, 'asr_m4a_stsc');
        maps.push({ first, count: n });
    }
    let sample = 0, cursor = BigInt(media.body), mapping = 0;
    for (let i = 0; i < chunks; i++) {
        alive();
        if (mapping + 1 < maps.length && maps[mapping + 1].first === i + 1)
            mapping++;
        const offset = width === 8 ? bytes.readBigUInt64BE(offsetBox.body + 8 + i * 8) : BigInt(u32(offsetBox, 8 + i * 4, 'asr_m4a_stco'));
        check(offset === cursor, 'asr_m4a_mdat_cursor');
        const n = maps[mapping].count;
        check(sample + n <= samples, 'asr_m4a_mdat_cursor');
        for (let j = 0; j < n; j++)
            cursor += BigInt(sampleSizes[sample++]);
        check(cursor <= BigInt(media.end), 'asr_m4a_mdat_cursor');
    }
    check(sample === samples && cursor === BigInt(media.end), 'asr_m4a_mdat_cursor');
    // Known AAC roll / pre-roll recovery metadata, never allowed to change the timeline.
    const sgpd = optional(tables, 'sgpd', 'asr_m4a_sgpd'), sbgp = optional(tables, 'sbgp', 'asr_m4a_sbgp');
    check(Boolean(sgpd) === Boolean(sbgp), 'asr_m4a_sgpd');
    if (sgpd && sbgp) {
        const sgpdHeader = u32(sgpd, 0, 'asr_m4a_sgpd');
        const groupType = bytes.toString('latin1', sgpd.body + 4, sgpd.body + 8);
        check(groupType === 'roll' || groupType === 'prol', 'asr_m4a_sgpd');
        let sgpdEntryCount = 0;
        if (sgpdHeader === 0x01000000) {
            const defaultLen = u32(sgpd, 8, 'asr_m4a_sgpd');
            const countVal = u32(sgpd, 12, 'asr_m4a_sgpd');
            check(countVal === 1, 'asr_m4a_sgpd');
            if (defaultLen === 2) {
                length(sgpd, 18, 'asr_m4a_sgpd');
                const rollDist = bytes.readInt16BE(sgpd.body + 16);
                check(rollDist === -1 || rollDist === -2, 'asr_m4a_sgpd');
            }
            else if (defaultLen === 0) {
                length(sgpd, 22, 'asr_m4a_sgpd');
                check(u32(sgpd, 16, 'asr_m4a_sgpd') === 2, 'asr_m4a_sgpd');
                const rollDist = bytes.readInt16BE(sgpd.body + 20);
                check(rollDist === -1 || rollDist === -2, 'asr_m4a_sgpd');
            }
            else {
                invalid('asr_m4a_sgpd', onRejectStage);
            }
            sgpdEntryCount = 1;
        }
        else if (sgpdHeader === 0) {
            length(sgpd, 14, 'asr_m4a_sgpd');
            check(u32(sgpd, 8, 'asr_m4a_sgpd') === 1, 'asr_m4a_sgpd');
            const rollDist = bytes.readInt16BE(sgpd.body + 12);
            check(rollDist === -1 || rollDist === -2, 'asr_m4a_sgpd');
            sgpdEntryCount = 1;
        }
        else {
            invalid('asr_m4a_sgpd', onRejectStage);
        }
        full(sbgp, 0, 'asr_m4a_sbgp');
        check(bytes.toString('latin1', sbgp.body + 4, sbgp.body + 8) === groupType, 'asr_m4a_sbgp');
        const sbgpCount = u32(sbgp, 8, 'asr_m4a_sbgp');
        check(sbgpCount >= 1 && sbgpCount <= 8 && sbgp.end - sbgp.body === 12 + 8 * sbgpCount, 'asr_m4a_sbgp');
        let mappedSamples = 0;
        for (let i = 0; i < sbgpCount; i++) {
            const sampleCount = u32(sbgp, 12 + i * 8, 'asr_m4a_sbgp');
            const groupDescIndex = u32(sbgp, 16 + i * 8, 'asr_m4a_sbgp');
            check(sampleCount > 0 && groupDescIndex <= sgpdEntryCount, 'asr_m4a_sbgp');
            mappedSamples += sampleCount;
        }
        check(mappedSamples === samples, 'asr_m4a_sbgp');
    }
    // Only bounded iTunes encoder text or device OEM metadata, not artwork/URLs/arbitrary nested tracks.
    const udta = optional(movie, 'udta', 'asr_m4a_udta');
    if (udta) {
        check(udta.end - udta.body <= 4096, 'asr_m4a_udta');
        const udtaChildren = boxes(udta.body, udta.end, ['meta', 'SDLN', 'smrd', 'smta', 'loci', 'auth', 'titl', 'cprt', 'free'], false, 'asr_m4a_udta');
        check(udtaChildren.length > 0, 'asr_m4a_udta');
        const meta = optional(udtaChildren, 'meta', 'asr_m4a_udta');
        if (meta) {
            check(udtaChildren.every(child => child.kind === 'meta' || child.kind === 'free'), 'asr_m4a_udta');
            full(meta, 0, 'asr_m4a_udta');
            const children = boxes(meta.body + 4, meta.end, ['hdlr', 'ilst', 'free'], false, 'asr_m4a_udta');
            const mh = one(children, 'hdlr', 'asr_m4a_udta');
            full(mh, 0, 'asr_m4a_udta');
            check(mh.end - mh.body >= 24 && mh.end - mh.body <= 128, 'asr_m4a_udta');
            check(bytes.toString('latin1', mh.body + 8, mh.body + 12) === 'mdir', 'asr_m4a_udta');
            const ilst = optional(children, 'ilst', 'asr_m4a_udta');
            if (ilst) {
                const items = boxes(ilst.body, ilst.end, ['©too', '©day', '©nam', '©enc', '----'], false, 'asr_m4a_udta');
                check(items.length >= 1 && items.length <= 8, 'asr_m4a_udta');
                for (const item of items) {
                    check(item.end - item.start <= 256, 'asr_m4a_udta');
                }
                const encoder = optional(items, '©too', 'asr_m4a_udta');
                if (encoder) {
                    const data = one(boxes(encoder.body, encoder.end, ['data'], false, 'asr_m4a_udta'), 'data', 'asr_m4a_udta');
                    check(data.end - data.body >= 8 && data.end - data.body <= 256 && u32(data, 0, 'asr_m4a_udta') === 1 && u32(data, 4, 'asr_m4a_udta') === 0, 'asr_m4a_udta');
                }
            }
        }
        else {
            for (const child of udtaChildren) {
                check(child.end - child.start <= 256, 'asr_m4a_udta');
            }
        }
    }
    const moovMeta = optional(movie, 'meta', 'asr_m4a_meta');
    if (moovMeta) {
        check(moovMeta.end - moovMeta.body >= 8 && moovMeta.end - moovMeta.body <= 4096, 'asr_m4a_meta');
        // Support both ISO FullBox meta (4-byte 0 version/flags) and QuickTime meta (immediate child boxes like Android MPEG4Writer).
        const childStart = u32(moovMeta, 0, 'asr_m4a_meta') === 0 ? moovMeta.body + 4 : moovMeta.body;
        const metaChildren = boxes(childStart, moovMeta.end, ['hdlr', 'keys', 'ilst', 'free'], false, 'asr_m4a_meta');
        const metaHdlr = one(metaChildren, 'hdlr', 'asr_m4a_meta');
        full(metaHdlr, 0, 'asr_m4a_meta');
        check(metaHdlr.end - metaHdlr.body >= 24 && metaHdlr.end - metaHdlr.body <= 128, 'asr_m4a_meta');
        const subtype = bytes.toString('latin1', metaHdlr.body + 8, metaHdlr.body + 12);
        check(subtype === 'mdta' || subtype === 'mdir', 'asr_m4a_meta');
        optional(metaChildren, 'keys', 'asr_m4a_meta');
        optional(metaChildren, 'ilst', 'asr_m4a_meta');
    }
    alive();
    return Object.freeze({ evidence: 'M4A_CONTAINER_TIMELINE', seconds: Number(ticks) / timescale,
        ticks: Number(ticks), timescale, sampleCount: samples, mediaBytes: media.end - media.body });
}
