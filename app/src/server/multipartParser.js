"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractBoundary = extractBoundary;
exports.parseMultipartFormData = parseMultipartFormData;
const gatewayError_1 = require("../ai/contracts/gatewayError");
const validBoundary = (value) => /^[A-Za-z0-9'()+_,./:=?-]{1,70}$/.test(value);
function extractBoundary(header) {
    if (!header || !/^multipart\/form-data(?:\s*;|$)/i.test(header))
        return null;
    const matches = [...header.matchAll(/(?:;\s*)boundary=(?:"([^"]*)"|([^;\s]+))/gi)];
    const value = matches.length === 1 ? matches[0][1] ?? matches[0][2] : '';
    return validBoundary(value) ? value : null;
}
/** Bounded caller body; strict CRLF framing, bounded headers/parts, unique names. */
function parseMultipartFormData(body, boundary) {
    const fail = () => { throw new gatewayError_1.GatewayError('INVALID_REQUEST'); };
    if (!validBoundary(boundary))
        return fail();
    const fields = Object.create(null);
    const files = Object.create(null);
    const first = Buffer.from(`--${boundary}\r\n`), separator = Buffer.from(`\r\n--${boundary}`);
    if (!body.subarray(0, first.length).equals(first))
        return fail();
    let position = first.length, parts = 0;
    while (position < body.length) {
        if (++parts > 8)
            return fail();
        const headerEnd = body.indexOf('\r\n\r\n', position);
        if (headerEnd < 0 || headerEnd - position > 4096)
            return fail();
        const headers = Object.create(null);
        for (const line of body.subarray(position, headerEnd).toString('utf8').split('\r\n')) {
            const match = /^([a-zA-Z-]+):\s*(.*)$/.exec(line);
            if (!match || headers[match[1].toLowerCase()] !== undefined)
                return fail();
            headers[match[1].toLowerCase()] = match[2];
        }
        const disposition = headers['content-disposition'] || '';
        const name = /(?:^|;\s*)name="([A-Za-z0-9_]{1,64})"(?:;|$)/.exec(disposition)?.[1];
        const filename = /(?:;\s*)filename="([^"\r\n]{1,128})"(?:;|$)/.exec(disposition)?.[1];
        if (!disposition.startsWith('form-data;') || !name || name === '__proto__' || name === 'constructor' || fields[name] !== undefined || files[name])
            return fail();
        const next = body.indexOf(separator, headerEnd + 4);
        if (next < 0)
            return fail();
        const data = body.subarray(headerEnd + 4, next);
        if (filename) {
            if (Object.keys(files).length !== 0)
                return fail();
            files[name] = { name, filename, mimeType: headers['content-type'] || '', data, size: data.length };
        }
        else {
            if (disposition.includes('filename=') || data.length > 1024)
                return fail();
            fields[name] = data.toString('utf8');
        }
        position = next + separator.length;
        if (body.subarray(position, position + 2).toString() === '--') {
            const tail = body.subarray(position + 2).toString();
            if (tail !== '' && tail !== '\r\n')
                return fail();
            return { fields, files };
        }
        if (body.subarray(position, position + 2).toString() !== '\r\n')
            return fail();
        position += 2;
    }
    return fail();
}
