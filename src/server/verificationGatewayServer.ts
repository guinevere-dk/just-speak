/**
 * gatewayServer.ts
 * App Gateway Server (v1.0)
 *
 * Invariants:
 * - Operates as the server-side boundary between the Android mobile client and external AI providers.
 * - Mobile app calls this gateway; OpenAI credentials exist strictly on the server.
 * - Exposes three separate product operations:
 *     1. POST /api/v1/transcribe (ASR with gpt-transcribe)
 *     2. POST /api/v1/generate-answer (AnswerGeneration with gpt-5.6-luna)
 *     3. POST /api/v1/analyze-practice (PracticeAnalysis with gpt-5.6-luna)
 * - Zero external API calls in mock-upstream mode.
 */

import * as http from 'http';
import {assertPublicLiveBlocked} from './publicLiveBoundary';
import { createHash } from 'crypto';
import { mockRecallAnalysis, MOCK_RECALL_TRANSCRIPT } from './mockRecallAnalysis';
import { validatePracticeAnalysisOutput } from '../ai/contracts';
import {
  ServerOpenAiGptTranscribeProvider,
  ServerOpenAiLunaAnswerGenerationProvider,
  ServerOpenAiLunaPracticeAnalysisProvider,
  globalLiveCallTracker,
} from './serverOpenAiAdapters';
import {
  TranscriptionOutput,
  AnswerGenerationRequest,
  AnswerGenerationOutput,
  PracticeAnalysisRequest,
  PracticeAnalysisOutput,
} from '../ai/contracts';
import { extractBoundary, parseMultipartFormData } from './multipartParser';

export interface GatewayServerOptions {
  port?: number;
  openAiKey?: string;
  isLiveCallAuthorized?: boolean;
  upstreamMode?: 'mock' | 'live';
  onLog?: (message: string) => void;
}

export function createGatewayServer(options: GatewayServerOptions = {}): http.Server {
  if (process.env.NODE_ENV === 'production') throw new Error('Verification server is not a beta entrypoint');
  const upstreamMode = options.upstreamMode || 'mock';
  if(upstreamMode==='live')assertPublicLiveBlocked();
  const isLiveCallAuthorized = options.isLiveCallAuthorized ?? false;
  const log = options.onLog || ((msg: string) => console.log(`[Gateway] ${msg}`));

  const asrProvider = upstreamMode === 'live' ? new ServerOpenAiGptTranscribeProvider({
    apiKey: options.openAiKey,
    isLiveCallAuthorized,
  }) : null;

  const answerGenProvider = upstreamMode === 'live' ? new ServerOpenAiLunaAnswerGenerationProvider({
    apiKey: options.openAiKey,
    isLiveCallAuthorized,
  }) : null;

  const practiceAnalysisProvider = upstreamMode === 'live' ? new ServerOpenAiLunaPracticeAnalysisProvider({
    apiKey: options.openAiKey,
    isLiveCallAuthorized,
  }) : null;

  const mockLedger: Record<string, unknown>[] = [];
  const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
  const server = http.createServer(async (req, res) => {
    if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')) {
      res.writeHead(403); res.end(); return;
    }
    // Verification-only server; never imported by the beta runner.
    // Enable basic CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname;

    if (req.method === 'GET' && (pathname === '/health' || pathname === '/api/v1/health')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'healthy', version: '1.0.0', upstreamMode, liveAuthorized: upstreamMode === 'live' && isLiveCallAuthorized }));
      return;
    }

    if (req.method === 'GET' && pathname === '/api/v1/mock-ledger' && upstreamMode === 'mock') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(mockLedger));
      return;
    }

    if (req.method === 'GET' && (pathname === '/api/v1/call-ledger' || pathname === '/call-ledger')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(globalLiveCallTracker.getEntries()));
      return;
    }

    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Method Not Allowed' }));
      return;
    }

    // Collect raw chunks into Buffer
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    req.on('end', async () => {
      const rawBody = Buffer.concat(chunks);
      const contentType = req.headers['content-type'] || '';

      try {
        // =====================================================================
        // Operation 1: POST /api/v1/transcribe (ASR: gpt-transcribe)
        // =====================================================================
        if (pathname === '/api/v1/transcribe') {
          let requestId = '';
          let receivedBytes = 0;
          let localAudioBytes = 0;
          let filename = 'audio.m4a';
          let mimeType = 'audio/m4a';
          let audioUri = '';
          let durationMs = 5000;

          let audioBuffer: Buffer | undefined = undefined;

          if (contentType.includes('multipart/form-data')) {
            const boundary = extractBoundary(contentType);
            if (!boundary) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'Invalid multipart boundary' }));
              return;
            }
            const parsed = parseMultipartFormData(rawBody, boundary);
            requestId = parsed.fields['requestId'] || requestId;
            localAudioBytes = Number(parsed.fields['file_size_bytes'] || 0);
            durationMs = parsed.fields['duration_ms'] ? parseInt(parsed.fields['duration_ms'], 10) : durationMs;

            const file = parsed.files['file'] || parsed.files['audio'] || Object.values(parsed.files)[0];
            if (file) {
              receivedBytes = file.size;
              filename = file.filename || filename;
              mimeType = file.mimeType || mimeType;
              audioBuffer = file.data;
            }
          }
          if (!audioBuffer?.length || !/^audio\//.test(mimeType) || !requestId.trim()) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Non-empty audio multipart file, audio MIME and request ID required' }));
            return;
          }

          log(`[ASR] Request ${requestId}: received ${receivedBytes} audio bytes (file: ${filename}, mime: ${mimeType}, mode: ${upstreamMode})`);

          if (upstreamMode === 'mock') {
            mockLedger.push({ operation: 'transcription', requestId, receivedBytes, localAudioBytes, mimeType, audioSha256: hash(audioBuffer) });
            const output: TranscriptionOutput = {
              schema_version: '1.0',
              status: 'ready',
              transcript_raw: requestId.startsWith('req_asr_recall_') ? MOCK_RECALL_TRANSCRIPT : 'On weekends, I usually go to the park near my house to take a walk and get some fresh air.',
              provider_metadata: {
                provider: 'openai',
                model: 'gpt-transcribe',
                requestId,
              },
            };
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(output));
            return;
          }

          // Live mode
          const output = await asrProvider!.transcribe({
            requestId,
            audioAsset: {
              uri: audioUri,
              duration_ms: durationMs,
              file_size_bytes: receivedBytes,
              mime_type: mimeType,
            },
            audioBuffer,
            filename,
          } as any);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(output));
          return;
        }

        // Parse JSON for remaining operations
        let payload: any;
        try {
          payload = rawBody.length > 0 ? JSON.parse(rawBody.toString('utf8')) : {};
        } catch (err: any) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
          return;
        }

        // =====================================================================
        // Operation 2: POST /api/v1/generate-answer (AnswerGen: gpt-5.6-luna)
        // =====================================================================
        if (pathname === '/api/v1/generate-answer') {
          const request = payload as AnswerGenerationRequest;
          log(`[AnswerGen] Request ${request.requestId}: generating answer for family ${request.questionFamilyId || 'unknown'} (mode: ${upstreamMode})`);

          if (upstreamMode === 'mock') {
            const output: AnswerGenerationOutput = {
              schema_version: '1.0',
              status: 'ready',
              answer: "On weekends, I often go to the neighborhood park near my house. It's a peaceful place with lots of green trees and walking trails. I usually walk along the path, listen to music, and enjoy the fresh air.",
              expressions: [
                {
                  english_expression: 'neighborhood park',
                  meaning_ko: '집 근처 동네 공원',
                  usage_example: 'I often take a walk in the neighborhood park.',
                  source_type: 'ai_suggested_expression',
                },
                {
                  english_expression: 'peaceful place',
                  meaning_ko: '평화롭고 조용한 장소',
                  usage_example: 'The park is a very peaceful place.',
                  source_type: 'ai_suggested_expression',
                },
                {
                  english_expression: 'walking trails',
                  meaning_ko: '산책로',
                  usage_example: 'There are nice walking trails along the lake.',
                  source_type: 'ai_suggested_expression',
                },
              ],
              coach_notes: [
                {
                  kind: 'story_flow',
                  message_ko: '주말에 공원에 가는 이유와 주로 하는 활동을 자연스럽게 설명했습니다.',
                  evidence_source: 'recommended_answer',
                  origin: 'ai_suggestion',
                },
              ],
              provider_metadata: {
                provider: 'openai',
                model: 'gpt-5.6-luna',
                style: request.requestedStyle || 'simple',
              },
            };
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(output));
            return;
          }

          // Live mode
          const output = await answerGenProvider!.generateAnswer(request);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(output));
          return;
        }

        // =====================================================================
        // Operation 3: POST /api/v1/analyze-practice (PracticeAnalysis: gpt-5.6-luna)
        // =====================================================================
        if (pathname === '/api/v1/analyze-practice') {
          const request = payload as PracticeAnalysisRequest;
          log(`[PracticeAnalysis] Request ${request.requestId}: analyzing practice attempt (mode: ${upstreamMode})`);

          if (upstreamMode === 'mock') {
            if (request.isRecallSpeaking) {
              if (!request.recallContext || !request.presentedQuestionSnapshot?.promptEn || !request.answerVersionUsed?.id ||
                  !request.answerVersionUsed.answerText || !request.transcriptUsed?.text) {
                res.writeHead(400); res.end(JSON.stringify({ error: 'Recall context required' })); return;
              }
              const output = mockRecallAnalysis(request);
              if (!validatePracticeAnalysisOutput(output, request).valid) throw new Error('Invalid mock recall contract');
              mockLedger.push({ operation: 'practice_analysis', requestId: request.requestId,
                ...request.recallContext, variantId: request.presentedQuestionSnapshot.variantId,
                answerVersionId: request.answerVersionUsed.id, taskType: request.presentedQuestionSnapshot.taskType,
                questionSha256: hash(request.presentedQuestionSnapshot.promptEn),
                answerSha256: hash(request.answerVersionUsed.answerText), baselinePresent: Boolean(request.baselineTranscriptText),
                baselineSha256: request.baselineTranscriptText ? hash(request.baselineTranscriptText) : null,
                recallSha256: hash(request.transcriptUsed.text), helpState: request.helpState });
              res.writeHead(200, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify(output)); return;
            }
            const output: PracticeAnalysisOutput = {
              schema_version: '1.0',
              status: 'ready',
              question_fit: 'well_matched',
              evidence_backed_corrections: [],
              better_expressions: [
                {
                  english_expression: 'enjoy the fresh air',
                  meaning_ko: '상쾌한 공기를 즐기다',
                  usage_example: 'I love to sit on the bench and enjoy the fresh air.',
                  source_type: 'ai_suggested_expression',
                },
              ],
              next_practice_suggestion: '다음 회차에서는 공원에서 느끼는 기분이나 계절의 변화를 한 문장 더 덧붙여보세요.',
              provider_metadata: {
                provider: 'openai',
                model: 'gpt-5.6-luna',
              },
            };
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(output));
            return;
          }

          // Live mode
          const output = await practiceAnalysisProvider!.analyzePractice(request);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(output));
          return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Not found: ${pathname}` }));
      } catch (err: any) {
        const isUnauthorized = err.message?.includes('LIVE_CALL_UNAUTHORIZED');
        res.writeHead(isUnauthorized ? 403 : 500, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: isUnauthorized ? 'Live verification is not authorized' : 'Verification request failed',
            error_code: isUnauthorized ? 'LIVE_CALL_UNAUTHORIZED' : 'GATEWAY_ERROR',
          })
        );
      }
    });
  });

  return server;
}
