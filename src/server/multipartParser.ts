/**
 * multipartParser.ts
 * Pure Node.js Binary Multipart/Form-Data Parser (Zero External Dependencies)
 */

export interface MultipartFile {
  name: string;
  filename: string;
  mimeType: string;
  data: Buffer;
  size: number;
}

export interface ParsedMultipart {
  fields: Record<string, string>;
  files: Record<string, MultipartFile>;
}

export function extractBoundary(contentTypeHeader?: string): string | null {
  if (!contentTypeHeader) return null;
  const match = contentTypeHeader.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!match) return null;
  return (match[1] || match[2]).trim();
}

export function parseMultipartFormData(bodyBuffer: Buffer, boundary: string): ParsedMultipart {
  const fields: Record<string, string> = {};
  const files: Record<string, MultipartFile> = {};

  const delimiter = Buffer.from(`--${boundary}`);
  const endDelimiter = Buffer.from(`--${boundary}--`);

  let currentIndex = 0;

  while (currentIndex < bodyBuffer.length) {
    const boundaryIndex = bodyBuffer.indexOf(delimiter, currentIndex);
    if (boundaryIndex === -1) break;

    // Move past delimiter
    currentIndex = boundaryIndex + delimiter.length;

    // Check if end delimiter
    if (
      currentIndex + 2 <= bodyBuffer.length &&
      bodyBuffer[currentIndex] === 0x2d && // '-'
      bodyBuffer[currentIndex + 1] === 0x2d // '-'
    ) {
      break;
    }

    // Skip \r\n after delimiter if present
    if (
      currentIndex + 2 <= bodyBuffer.length &&
      bodyBuffer[currentIndex] === 0x0d && // '\r'
      bodyBuffer[currentIndex + 1] === 0x0a // '\n'
    ) {
      currentIndex += 2;
    } else if (
      currentIndex + 1 <= bodyBuffer.length &&
      bodyBuffer[currentIndex] === 0x0a // '\n'
    ) {
      currentIndex += 1;
    }

    // Find next delimiter to know where this section ends
    const nextBoundaryIndex = bodyBuffer.indexOf(delimiter, currentIndex);
    const sectionEnd = nextBoundaryIndex !== -1 ? nextBoundaryIndex : bodyBuffer.length;

    const section = bodyBuffer.subarray(currentIndex, sectionEnd);
    if (section.length === 0) continue;

    // Find header / body split (\r\n\r\n or \n\n)
    let headerEnd = -1;
    let headerSepLen = 0;

    const crlfIndex = section.indexOf('\r\n\r\n');
    const lfIndex = section.indexOf('\n\n');

    if (crlfIndex !== -1 && (lfIndex === -1 || crlfIndex < lfIndex)) {
      headerEnd = crlfIndex;
      headerSepLen = 4;
    } else if (lfIndex !== -1) {
      headerEnd = lfIndex;
      headerSepLen = 2;
    }

    if (headerEnd === -1) {
      currentIndex = sectionEnd;
      continue;
    }

    const headerText = section.subarray(0, headerEnd).toString('utf8');
    let payload = section.subarray(headerEnd + headerSepLen);

    // Strip trailing \r\n from payload if present before next delimiter
    if (payload.length >= 2 && payload[payload.length - 2] === 0x0d && payload[payload.length - 1] === 0x0a) {
      payload = payload.subarray(0, payload.length - 2);
    } else if (payload.length >= 1 && payload[payload.length - 1] === 0x0a) {
      payload = payload.subarray(0, payload.length - 1);
    }

    // Parse headers
    const headers = headerText.split(/\r?\n/);
    let name = '';
    let filename = '';
    let mimeType = 'application/octet-stream';

    for (const h of headers) {
      const lower = h.toLowerCase();
      if (lower.startsWith('content-disposition:')) {
        const nameMatch = h.match(/name="([^"]+)"/i);
        if (nameMatch) name = nameMatch[1];
        const fnMatch = h.match(/filename="([^"]+)"/i);
        if (fnMatch) filename = fnMatch[1];
      } else if (lower.startsWith('content-type:')) {
        const parts = h.split(':');
        if (parts.length > 1) {
          mimeType = parts.slice(1).join(':').trim();
        }
      }
    }

    if (name) {
      if (filename) {
        files[name] = {
          name,
          filename,
          mimeType,
          data: payload,
          size: payload.length,
        };
      } else {
        fields[name] = payload.toString('utf8');
      }
    }

    currentIndex = sectionEnd;
  }

  return { fields, files };
}
