import { PRODUCT_AI_MODELS } from '../../config/aiModels';
import { TranscriptionProvider, AnswerGenerationProvider, PracticeAnalysisProvider } from './aiProvider';
import { TranscriptionRequest, TranscriptionOutput, AnswerGenerationRequest, AnswerGenerationOutput, PracticeAnalysisRequest, PracticeAnalysisOutput } from '../contracts';
import { GatewayClientConfig, GatewayTransport } from './gatewayTransport';
import { GATEWAY_BASE_URL } from '../../config/gateway';
import { GatewayError } from '../contracts/gatewayError';
export type { GatewayClientConfig } from './gatewayTransport';
export class GatewayTranscriptionProvider implements TranscriptionProvider {
  readonly providerName='app_gateway'; readonly modelId='gpt-transcribe';
  private transport: GatewayTransport;
  constructor(config: GatewayClientConfig) { this.transport=new GatewayTransport(config); }
  async transcribe(request: TranscriptionRequest): Promise<TranscriptionOutput> {
    if (!request.audioAsset?.uri) throw new GatewayError('INVALID_REQUEST');
    return this.transport.upload('/api/v1/transcribe',request.audioAsset.uri,{
      requestId:request.requestId,duration_ms:String(request.audioAsset.duration_ms||0),
      ...(request.submissionId?{submissionId:request.submissionId}:{}),
      ...(request.costTrace?{costTrace:JSON.stringify(request.costTrace)}:{}),
      file_size_bytes:String(request.audioAsset.file_size_bytes||0),mime_type:request.audioAsset.mime_type||'audio/m4a',
    },request.audioAsset.mime_type||'audio/m4a');
  }
}
export class GatewayAnswerGenerationProvider implements AnswerGenerationProvider {
  readonly providerName='app_gateway'; readonly modelId=PRODUCT_AI_MODELS.answerGeneration;
  private transport: GatewayTransport;
  constructor(config: GatewayClientConfig) { this.transport=new GatewayTransport(config); }
  generateAnswer(request: AnswerGenerationRequest): Promise<AnswerGenerationOutput> { return this.transport.json('/api/v1/generate-answer',request); }
}
export class GatewayPracticeAnalysisProvider implements PracticeAnalysisProvider {
  readonly providerName='app_gateway'; readonly modelId='gpt-5.6-luna';
  private transport: GatewayTransport;
  constructor(config: GatewayClientConfig) { this.transport=new GatewayTransport(config); }
  analyzePractice(request: PracticeAnalysisRequest): Promise<PracticeAnalysisOutput> { return this.transport.json('/api/v1/analyze-practice',request); }
}
export function createGatewayAiProviders(gatewayBaseUrl=GATEWAY_BASE_URL, access: Omit<GatewayClientConfig,'gatewayBaseUrl'>={}) {
  const config={gatewayBaseUrl,...access};
  return { transcriptionProvider:new GatewayTranscriptionProvider(config),answerGenerationProvider:new GatewayAnswerGenerationProvider(config),practiceAnalysisProvider:new GatewayPracticeAnalysisProvider(config) };
}
