export type AnalysisStatus = 'ready' | 'needs_detail' | 'unable_to_analyze' | 'failed' | 'PROVIDER_NOT_CONNECTED';

export interface ExpressionItem {
  english_expression: string;
  meaning_ko: string;
  usage_example: string;
  source_type: 'user_actual_expression' | 'ai_suggested_expression';
}

export interface CoachNoteItem {
  kind: 'story_flow' | 'grammar_reason' | 'expression_tip';
  message_ko: string;
  evidence_source: string;
  evidence_quote?: string;
  origin: 'user_expression' | 'ai_suggestion';
}

export interface AnalysisOutputContract {
  schema_version: '1.0';
  status: AnalysisStatus;
  answer?: string;
  expressions?: ExpressionItem[]; // max 3
  coach_notes?: CoachNoteItem[];
  follow_up_question?: string;
  error_message?: string;
}

export interface AnalysisProvider {
  analyzeStory(params: {
    promptEn: string;
    taskType: string;
    storyText?: string | null;
    audioAssetUri?: string | null;
    requestedStyle: 'simple' | 'rich';
  }): Promise<AnalysisOutputContract>;
}

export class DisconnectedAnalysisProvider implements AnalysisProvider {
  async analyzeStory(_params: {
    promptEn: string;
    taskType: string;
    storyText?: string | null;
    audioAssetUri?: string | null;
    requestedStyle: 'simple' | 'rich';
  }): Promise<AnalysisOutputContract> {
    // P0 does not call external AI API. Returns clean disconnected contract.
    return {
      schema_version: '1.0',
      status: 'PROVIDER_NOT_CONNECTED',
      error_message: 'P0 내부 검증판에서는 실제 AI API가 연결되어 있지 않습니다. 직접 대본을 작성하거나 개발용 예시를 불러오세요.',
    };
  }
}

export function validateAnalysisOutputContract(output: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!output || typeof output !== 'object') {
    return { valid: false, errors: ['Output must be an object'] };
  }
  if (output.schema_version !== '1.0') {
    errors.push('schema_version must be "1.0"');
  }
  const allowedStatuses: AnalysisStatus[] = ['ready', 'needs_detail', 'unable_to_analyze', 'failed', 'PROVIDER_NOT_CONNECTED'];
  if (!allowedStatuses.includes(output.status)) {
    errors.push('Invalid status: ' + output.status);
  }
  if (output.expressions) {
    if (!Array.isArray(output.expressions)) {
      errors.push('expressions must be an array');
    } else if (output.expressions.length > 3) {
      errors.push('expressions array cannot exceed 3 items');
    }
  }
  return { valid: errors.length === 0, errors };
}