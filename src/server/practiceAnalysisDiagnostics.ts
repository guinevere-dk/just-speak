/** Safe, allowlisted diagnostics for a rejected Responses API PracticeAnalysis result. */
export type PracticeFailureClass =
  | 'UPSTREAM_OUTPUT_MISSING' | 'UPSTREAM_OUTPUT_INCOMPLETE' | 'UPSTREAM_REFUSAL'
  | 'UPSTREAM_JSON_PARSE_FAILED' | 'UPSTREAM_SCHEMA_VALIDATION_FAILED'
  | 'UPSTREAM_SEMANTIC_VALIDATION_FAILED' | 'UPSTREAM_VALIDATION_UNCLASSIFIED';
export type PracticeValidationStage = 'response' | 'extraction' | 'json' | 'schema' | 'semantic' | 'mixed' | 'unknown';
export interface PracticeDiagnostic {
  failureClass: PracticeFailureClass;
  validationStage: PracticeValidationStage;
  contractVersion: '1.0' | '1.1';
  issueCount?: number;
  issues?: { code: string; path: string }[];
}

function responseKind(data: any): 'incomplete' | 'refusal' | 'other' {
  if (data?.status === 'incomplete') return 'incomplete';
  if (Array.isArray(data?.output) && data.output.some((item: any) =>
    item?.type === 'message' && Array.isArray(item.content) &&
    item.content.some((part: any) => part?.type === 'refusal'))) return 'refusal';
  return 'other';
}
export function missingPracticeTextDiagnostic(data: any, recall: boolean): PracticeDiagnostic {
  const kind = responseKind(data);
  return { failureClass: kind === 'incomplete' ? 'UPSTREAM_OUTPUT_INCOMPLETE'
    : kind === 'refusal' ? 'UPSTREAM_REFUSAL' : 'UPSTREAM_OUTPUT_MISSING',
    validationStage: kind === 'other' ? 'extraction' : 'response', contractVersion: recall ? '1.1' : '1.0' };
}
export function practiceJsonParseDiagnostic(data: any, recall: boolean): PracticeDiagnostic {
  const kind = responseKind(data);
  return { failureClass: kind === 'incomplete' ? 'UPSTREAM_OUTPUT_INCOMPLETE'
    : kind === 'refusal' ? 'UPSTREAM_REFUSAL' : 'UPSTREAM_JSON_PARSE_FAILED',
    validationStage: kind === 'other' ? 'json' : 'response', contractVersion: recall ? '1.1' : '1.0' };
}

type Issue = { code: string; path: string; stage: 'schema' | 'semantic' | 'unknown' };
/** Never return validator error text: it can contain a verbatim user quote. */
function safeIssue(error: string): Issue {
  if (/does not exist in the analyzed transcript/.test(error)) return { code:'QUOTE_NOT_IN_TRANSCRIPT', path:'evidence_backed_corrections[].original_quote', stage:'semantic' };
  if (/^Comparison quotes must exist/.test(error)) return { code:'COMPARISON_QUOTE_NOT_FOUND', path:'comparison_evidence[]', stage:'semantic' };
  if (/^Every improvement needs/.test(error)) return { code:'COMPARISON_EVIDENCE_COUNT', path:'comparison_evidence', stage:'semantic' };
  if (/^Invalid comparison mode/.test(error)) return { code:'COMPARISON_MODE_MISMATCH', path:'comparison_mode', stage:'semantic' };
  if (/^Assistance must match/.test(error)) return { code:'ASSISTANCE_MISMATCH', path:'assistance', stage:'semantic' };
  if (/^Missing baseline forbids/.test(error)) return { code:'BASELINE_REQUIRED', path:'comparison_evidence', stage:'semantic' };
  if (/^Transcript-only coaching/.test(error)) return { code:'ACOUSTIC_CLAIM', path:'coaching', stage:'semantic' };
  if (/^Standalone coaching/.test(error)) return { code:'UNSUPPORTED_IMPROVEMENT_CLAIM', path:'coaching', stage:'semantic' };
  if (/^Assisted recall cannot/.test(error)) return { code:'ASSISTANCE_CLAIM_CONTRADICTION', path:'coaching', stage:'semantic' };
  if (/^Recall coaching must stay compact/.test(error)) return { code:'RECALL_ITEM_LIMIT', path:'coaching', stage:'semantic' };
  if (/^Expression is not in the learned expression bank/.test(error)) return { code:'EXPRESSION_NOT_IN_LEARNED_BANK', path:'used_learned_expressions[]', stage:'semantic' };
  if (/^Learned expression is not present in the recall transcript/.test(error)) return { code:'EXPRESSION_NOT_PRESENT_IN_RECALL', path:'used_learned_expressions[]', stage:'semantic' };
  if (/^Administrative field/.test(error)) return { code:'ADMIN_FIELD_FORBIDDEN', path:'output', stage:'semantic' };
  if (/^Acoustic\/scoring field/.test(error)) return { code:'ACOUSTIC_FIELD_FORBIDDEN', path:'output', stage:'semantic' };
  if (/^Recall coaching requires schema|^schema_version must/.test(error)) return { code:'SCHEMA_VERSION', path:'schema_version', stage:'schema' };
  if (/^Invalid status:/.test(error)) return { code:'STATUS_ENUM', path:'status', stage:'schema' };
  if (/^question_fit must/.test(error)) return { code:'QUESTION_FIT_ENUM', path:'question_fit', stage:'schema' };
  for (const field of ['attempt_summary','next_focus_point','assistance_note','maintained_strengths',
    'improvements_from_baseline','used_learned_expressions']) {
    if (error.startsWith(field+' entries')) return { code:'ARRAY_ITEM_EMPTY', path:field+'[]', stage:'schema' };
    if (error.startsWith(field+' ')) return { code:'FIELD_TYPE_OR_EMPTY', path:field, stage:'schema' };
  }
  if (/^PracticeAnalysis output must be an object/.test(error)) return { code:'OUTPUT_TYPE', path:'output', stage:'schema' };
  if (/^evidence_backed_corrections must/.test(error)) return { code:'FIELD_TYPE', path:'evidence_backed_corrections', stage:'schema' };
  if (/^evidence_backed_corrections\[\d+\]\./.test(error)) {
    const field = /\.(kind|original_quote|suggested_correction|reason_ko)/.exec(error)?.[1];
    return { code:field === 'kind' ? 'CORRECTION_KIND_ENUM' : 'CORRECTION_FIELD_TYPE_OR_EMPTY',
      path:field ? `evidence_backed_corrections[].${field}` : 'evidence_backed_corrections[]', stage:'schema' };
  }
  if (/^evidence_backed_corrections\[\d+\] must/.test(error)) return { code:'CORRECTION_ITEM_TYPE', path:'evidence_backed_corrections[]', stage:'schema' };
  return { code:'UNCLASSIFIED_VALIDATION_ISSUE', path:'output', stage:'unknown' };
}
export function practiceValidationDiagnostic(errors: readonly string[], recall: boolean): PracticeDiagnostic {
  const mapped = errors.map(safeIssue);
  const stages = new Set(mapped.map(issue => issue.stage));
  const stage: PracticeValidationStage = stages.size === 1 ? mapped[0]?.stage || 'unknown' : 'mixed';
  const failureClass: PracticeFailureClass = stages.has('unknown') ? 'UPSTREAM_VALIDATION_UNCLASSIFIED'
    : stages.has('semantic') ? 'UPSTREAM_SEMANTIC_VALIDATION_FAILED' : 'UPSTREAM_SCHEMA_VALIDATION_FAILED';
  return { failureClass, validationStage:stage, contractVersion:recall ? '1.1' : '1.0',
    issueCount:errors.length, issues:mapped.slice(0,8).map(({code,path})=>({code,path})) };
}
