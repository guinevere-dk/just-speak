/**
 * tests/server/multipartParser.test.ts
 * Tests for Pure Node.js Multipart Parser
 */

import { extractBoundary, parseMultipartFormData } from '../../src/server/multipartParser';

describe('Pure Node Multipart Parser', () => {
  test('extracts boundary from Content-Type header with quotes or without quotes', () => {
    expect(extractBoundary('multipart/form-data; boundary=----WebKitFormBoundary123')).toBe('----WebKitFormBoundary123');
    expect(extractBoundary('multipart/form-data; boundary="----WebKitFormBoundary456"')).toBe('----WebKitFormBoundary456');
    expect(extractBoundary('application/json')).toBeNull();
  });

  test('parses fields and binary file correctly', () => {
    const boundary = '----TestBoundary1234';
    const fakeAudioBytes = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41]);

    const bodyBuffer = Buffer.concat([
      Buffer.from(`--${boundary}\r\n`),
      Buffer.from('Content-Disposition: form-data; name="requestId"\r\n\r\n'),
      Buffer.from('req_test_001\r\n'),
      Buffer.from(`--${boundary}\r\n`),
      Buffer.from('Content-Disposition: form-data; name="duration_ms"\r\n\r\n'),
      Buffer.from('5200\r\n'),
      Buffer.from(`--${boundary}\r\n`),
      Buffer.from('Content-Disposition: form-data; name="file"; filename="test.m4a"\r\n'),
      Buffer.from('Content-Type: audio/m4a\r\n\r\n'),
      fakeAudioBytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const parsed = parseMultipartFormData(bodyBuffer, boundary);
    expect(parsed.fields.requestId).toBe('req_test_001');
    expect(parsed.fields.duration_ms).toBe('5200');
    expect(parsed.files.file).toBeDefined();
    expect(parsed.files.file.filename).toBe('test.m4a');
    expect(parsed.files.file.mimeType).toBe('audio/m4a');
    expect(parsed.files.file.size).toBe(fakeAudioBytes.length);
    expect(Buffer.compare(parsed.files.file.data, fakeAudioBytes)).toBe(0);
  });
});
