/** Local evaluation artifacts only. This module is never imported by the product gateway. */
import * as fs from 'fs';
import * as path from 'path';
import { AnswerGenerationEvaluationObserver } from '../src/server/answerGenerationDiagnostics';

const sensitiveKey = /authorization|api[_-]?key|access[_-]?token|secret|password/i;
function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !sensitiveKey.test(key)).map(([key, entry]) => [key, redact(entry)]));
  if (typeof value === 'string') {
    let safe = value.replace(/^Authorization:.*$/gim, '[REDACTED_HEADER]')
      .replace(/Bearer\s+[^\s"']+/gi, '[REDACTED_TOKEN]');
    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) safe = safe.split(apiKey).join('[REDACTED]');
    return safe;
  }
  return value;
}
function safeBody(body: string): string {
  try { return JSON.stringify(redact(JSON.parse(body))); }
  catch { return redact(body) as string; }
}
function fileFor(directory: string, caseId: string, suffix: string) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(caseId)) throw new Error('INVALID_EVALUATION_CASE_ID');
  return path.join(directory, `${caseId}-${suffix}.json`);
}

export function createFeedbackEvaluationCapture(directory: string, promptHash: string): AnswerGenerationEvaluationObserver {
  fs.mkdirSync(directory, { recursive: true });
  return {
    captureRaw: ({ caseId, model, httpStatus, responseBody }) => {
      fs.writeFileSync(fileFor(directory, caseId, 'raw'), JSON.stringify({ caseId, model, promptHash,
        httpStatus, rawResponseBody: safeBody(responseBody) }, null, 2), { flag: 'wx' });
    },
    captureResult: ({ caseId, model, httpStatus, result }) => {
      fs.writeFileSync(fileFor(directory, caseId, 'diagnostic'), JSON.stringify({ caseId, model, promptHash,
        httpStatus, usage: result.usage, failure_stage: result.diagnostic?.failure_stage || null,
        issues: result.diagnostic?.issues || [], parsedOutput: result.output ? redact(result.output) : null,
      }, null, 2), { flag: 'wx' });
    },
  };
}
