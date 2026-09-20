/**
 * gatewayAiProvider.ts
 * Mobile Client Gateway Adapters (v1.0)
 * 
 * Mobile Client Boundary:
 * - The Android mobile app NEVER touches, persists, or reads an OpenAI API key.
 * - All remote inference calls are routed through the app-owned backend gateway.
 * - Exposes three separate operations:
 *     1. GatewayTranscriptionProvider (ASR with gpt-transcribe)
 *     2. GatewayAnswerGenerationProvider (AnswerGeneration with gpt-5.6-luna)
 *     3. GatewayPracticeAnalysisProvider (PracticeAnalysis with gpt-5.6-luna)
 */

import {
  TranscriptionProvider,
  AnswerGenerationProvider,
  PracticeAnalysisProvider,
} from './aiProvider';
import {
  TranscriptionRequest,
  TranscriptionOutput,
  AnswerGenerationRequest,
  AnswerGenerationOutput,
  PracticeAnalysisRequest,
  PracticeAnalysisOutput,
} from '../contracts';

export interface GatewayClientConfig {
  readonly gatewayBaseUrl: string;
}

export class GatewayTranscriptionProvider implements TranscriptionProvider {
  public readonly providerName = 'app_gateway';
  public readonly modelId = 'gpt-transcribe';

  constructor(private readonly config: GatewayClientConfig) {}

  async transcribe(request: TranscriptionRequest): Promise<TranscriptionOutput> {
    const url = `${this.config.gatewayBaseUrl.replace(/\/$/, '')}/api/v1/transcribe`;

    // 1. In React Native / mobile environment, use expo-file-system/legacy uploadAsync
    let uploadAsyncFn: any = null;
    try {
      const legacyFs = require('expo-file-system/legacy');
      if (legacyFs && typeof legacyFs.uploadAsync === 'function') {
        uploadAsyncFn = legacyFs.uploadAsync;
      }
    } catch {
      uploadAsyncFn = null;
    }

    if (uploadAsyncFn && request.audioAsset?.uri) {
      try {
        const uploadResult = await uploadAsyncFn(url, request.audioAsset.uri, {
          httpMethod: 'POST',
          uploadType: 1, // MULTIPART
          fieldName: 'file',
          mimeType: request.audioAsset.mime_type || 'audio/m4a',
          parameters: {
            requestId: request.requestId,
            duration_ms: String(request.audioAsset.duration_ms || 0),
            file_size_bytes: String(request.audioAsset.file_size_bytes || 0),
            mime_type: request.audioAsset.mime_type || 'audio/m4a',
          },
        });

        if (uploadResult.status < 200 || uploadResult.status >= 300) {
          throw new Error(`Gateway ASR error [HTTP ${uploadResult.status}]: ${uploadResult.body}`);
        }

        return JSON.parse(uploadResult.body) as TranscriptionOutput;
      } catch (uploadErr: any) {
        // If native uploadAsync failed, try JSON fallback before throwing
        console.warn('Native uploadAsync failed, trying JSON fallback:', uploadErr);
      }
    }

    // 2. Fetch JSON fallback (used in test runners or when uploadAsync is unavailable)
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Gateway ASR error [HTTP ${response.status}]: ${errBody}`);
      }

      return (await response.json()) as TranscriptionOutput;
    } catch (netErr: any) {
      throw new Error(`Gateway ASR Network Error: ${netErr.message || String(netErr)}`);
    }
  }
}

export class GatewayAnswerGenerationProvider implements AnswerGenerationProvider {
  public readonly providerName = 'app_gateway';
  public readonly modelId = 'gpt-5.6-luna';

  constructor(private readonly config: GatewayClientConfig) {}

  async generateAnswer(request: AnswerGenerationRequest): Promise<AnswerGenerationOutput> {
    const url = `${this.config.gatewayBaseUrl.replace(/\/$/, '')}/api/v1/generate-answer`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Gateway AnswerGen error [HTTP ${response.status}]: ${errBody}`);
    }

    return (await response.json()) as AnswerGenerationOutput;
  }
}

export class GatewayPracticeAnalysisProvider implements PracticeAnalysisProvider {
  public readonly providerName = 'app_gateway';
  public readonly modelId = 'gpt-5.6-luna';

  constructor(private readonly config: GatewayClientConfig) {}

  async analyzePractice(request: PracticeAnalysisRequest): Promise<PracticeAnalysisOutput> {
    const url = `${this.config.gatewayBaseUrl.replace(/\/$/, '')}/api/v1/analyze-practice`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    });

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`Gateway PracticeAnalysis error [HTTP ${response.status}]: ${errBody}`);
    }

    return (await response.json()) as PracticeAnalysisOutput;
  }
}

/**
 * Convenience factory to create all three Gateway AI providers pointing to a target base URL.
 */
export function createGatewayAiProviders(gatewayBaseUrl = 'http://127.0.0.1:3000') {
  const config: GatewayClientConfig = { gatewayBaseUrl };
  return {
    transcriptionProvider: new GatewayTranscriptionProvider(config),
    answerGenerationProvider: new GatewayAnswerGenerationProvider(config),
    practiceAnalysisProvider: new GatewayPracticeAnalysisProvider(config),
  };
}
