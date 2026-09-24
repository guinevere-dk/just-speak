import { createServer } from 'http';
import { randomUUID } from 'crypto';
import { ServerOpenAiLunaPracticeAnalysisProvider } from '../../src/server/serverOpenAiAdapters';
import { mockRecallAnalysis, MOCK_RECALL_TRANSCRIPT } from '../../src/server/mockRecallAnalysis';
import { PracticeAnalysisRequest } from '../../src/ai/contracts';
import { practiceValidationDiagnostic } from '../../src/server/practiceAnalysisDiagnostics';
import { listenLocalHttp } from '../helpers/localHttp';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../../src/data/nodeDatabase';
import { executeRecallAnalysisPipeline } from '../../src/services/recallAnalysisService';
import { recallFixture } from '../helpers/recallFixture';

const request: PracticeAnalysisRequest = {
  requestId:'gw_'+randomUUID(), isRecallSpeaking:true,
  presentedQuestionSnapshot:{variantId:'synthetic-variant',promptEn:'Describe your current home.',taskType:'description'},
  transcriptUsed:{type:'raw',text:MOCK_RECALL_TRANSCRIPT}, rawTranscriptText:MOCK_RECALL_TRANSCRIPT,
  answerVersionUsed:{id:'synthetic-answer',answerText:'My current home is close to work.'},
  baselineTranscriptText:'My home now near office. Old home far.', recommendedExpressions:['close to work'],
  helpState:'script_hidden', recallContext:{practiceAttemptId:'synthetic-attempt',noteId:'synthetic-note',familyId:'synthetic-family',assistance:'UNAIDED_RECALL'},
};
const validOutput = () => {
  const { provider_metadata: _metadata, used_learned_expressions: _derived, ...output } = mockRecallAnalysis(request);
  return { ...output, better_expressions:[], next_practice_suggestion:'Add one concrete detail next time.' };
};
const envelope = (text: string, status='completed') => ({ status,
  usage:{input_tokens:100,input_tokens_details:{cached_tokens:0},output_tokens:50},
  output:[{type:'message',content:[{type:'output_text',text}]}] });

describe('production Recall Responses extraction and validation, local synthetic upstream only', () => {
  let server: ReturnType<typeof createServer>, baseUrl: string, reply: unknown, logs: string[], logSpy: jest.SpyInstance, capturedPayload: any;
  beforeEach(async () => {
    reply=envelope(JSON.stringify(validOutput())); logs=[]; capturedPayload=undefined;
    logSpy=jest.spyOn(console,'log').mockImplementation(line=>logs.push(String(line)));
    server=createServer(async(req,res)=>{
      let body=''; for await (const chunk of req) body+=chunk.toString();
      capturedPayload=JSON.parse(body);
      res.writeHead(200,{'Content-Type':'application/json','x-request-id':'req_synthetic'});res.end(JSON.stringify(reply));
    });
    baseUrl=await listenLocalHttp(server);
  });
  afterEach(async()=>{ logSpy.mockRestore(); server.closeAllConnections(); await new Promise<void>(resolve=>server.close(()=>resolve())); });
  const invoke=(input=request)=>new ServerOpenAiLunaPracticeAnalysisProvider({apiKey:'synthetic-test-only',baseUrl,isLiveCallAuthorized:true,
    betaBeforeDispatch:()=>{},timeoutMs:1000}).analyzePractice(input);
  const diagnostic=()=>JSON.parse(logs.find(line=>line.includes('beta_upstream_attempt'))||'{}').diagnostic;

  test('P3-era synthetic 1.1 shape traverses actual extraction, parse, local validation and succeeds',async()=>{
    const result=await invoke();
    expect(result.status).toBe('ready'); expect(result.schema_version).toBe('1.1');
    expect(capturedPayload.input[0].content).not.toContain('used_learned_expressions');
    expect(JSON.parse(capturedPayload.input[1].content)).not.toHaveProperty('recommendedExpressions');
    expect(capturedPayload.text.format.schema.properties).not.toHaveProperty('used_learned_expressions');
    expect(capturedPayload.text.format.schema.required).not.toContain('used_learned_expressions');
    expect(result.used_learned_expressions).toEqual(['close to work']);
    expect(logs).toHaveLength(1);expect(JSON.parse(logs[0])).toMatchObject({operation:'practice_analysis',success:true,httpStatus:200});
    expect(diagnostic()).toBeUndefined();
  });
  test.each([
    ['missing',()=>({status:'completed',output:[]}), 'UPSTREAM_OUTPUT_MISSING','extraction'],
    ['incomplete',()=>({status:'incomplete',output:[]}), 'UPSTREAM_OUTPUT_INCOMPLETE','response'],
    ['refusal',()=>({status:'completed',output:[{type:'message',content:[{type:'refusal',refusal:'PRIVATE_REFUSAL'}]}]}),'UPSTREAM_REFUSAL','response'],
    ['malformed JSON',()=>envelope('{'), 'UPSTREAM_JSON_PARSE_FAILED','json'],
    ['schema version',()=>envelope(JSON.stringify({...validOutput(),schema_version:'9.0'})),'UPSTREAM_SCHEMA_VALIDATION_FAILED','schema'],
    ['invalid enum',()=>envelope(JSON.stringify({...validOutput(),question_fit:'PRIVATE_INVALID_ENUM'})),'UPSTREAM_SCHEMA_VALIDATION_FAILED','schema'],
    ['semantic acoustic claim',()=>envelope(JSON.stringify({...validOutput(),attempt_summary:'PRIVATE_USER_TEXT pronunciation improved.'})),'UPSTREAM_SEMANTIC_VALIDATION_FAILED','semantic'],
  ] as const)('%s retains public error and emits only safe diagnosis',async(_name,makeReply,failureClass,validationStage)=>{
    reply=makeReply();
    await expect(invoke()).rejects.toMatchObject({code:'INVALID_UPSTREAM_OUTPUT'});
    expect(logs).toHaveLength(1);
    expect(diagnostic()).toMatchObject({failureClass,validationStage,contractVersion:'1.1'});
    expect(logs[0]).not.toMatch(/PRIVATE_|synthetic-test-only|Authorization|rawTranscriptText|baselineTranscriptText/);
  });
  test('comparison quote validation logs a fixed path and code, never the rejected quote',()=>{
    const result=practiceValidationDiagnostic(['evidence_backed_corrections[0].original_quote "PRIVATE_QUOTE" does not exist in the analyzed transcript (raw)'],true);
    expect(result).toMatchObject({failureClass:'UPSTREAM_SEMANTIC_VALIDATION_FAILED',issues:[{code:'QUOTE_NOT_IN_TRANSCRIPT',path:'evidence_backed_corrections[].original_quote'}]});
    expect(JSON.stringify(result)).not.toContain('PRIVATE_QUOTE');
  });
  test('even a nonconforming model expression field cannot override deterministic recall evidence',async()=>{
    reply=envelope(JSON.stringify({...validOutput(),used_learned_expressions:['PRIVATE_EXPRESSION']}));
    const result=await invoke({...request,recommendedExpressions:['close to work','PRIVATE_EXPRESSION']});
    expect(result.used_learned_expressions).toEqual(['close to work']);
    expect(diagnostic()).toBeUndefined();
    expect(logs).toHaveLength(1);
    expect(logs[0]).not.toContain('PRIVATE_EXPRESSION');
    expect(logs[0]).not.toContain(MOCK_RECALL_TRANSCRIPT);
  });

  test('a taught but absent expression yields [] without an upstream validation failure',async()=>{
    const result=await invoke({...request,recommendedExpressions:['PRIVATE_EXPRESSION']});
    expect(result.status).toBe('ready');
    expect(result.used_learned_expressions).toEqual([]);
    expect(diagnostic()).toBeUndefined();
    expect(logs).toHaveLength(1);
    expect(logs[0]).not.toContain('PRIVATE_EXPRESSION');
  });

  test('synthetic Responses output merges deterministic expressions and persists final Recall 1.1',async()=>{
    const db=await createNodeTestDatabase() as NodeDatabaseAdapter;
    try {
      const fixture=await recallFixture(db,true,false);
      const result=await executeRecallAnalysisPipeline({db,practiceAttemptId:fixture.attempt.id,providers:{
        transcriptionProvider:{providerName:'local-fixture',transcribe:async()=>({schema_version:'1.0',status:'ready',transcript_raw:MOCK_RECALL_TRANSCRIPT})},
        practiceAnalysisProvider:new ServerOpenAiLunaPracticeAnalysisProvider({apiKey:'synthetic-test-only',baseUrl,isLiveCallAuthorized:true,
          betaBeforeDispatch:()=>{},timeoutMs:1000}),
      }});
      const saved=JSON.parse(result.practice_analysis_json!);
      expect(result.status).toBe('completed');
      expect(result.analysis_schema_version).toBe('1.1');
      expect(saved.used_learned_expressions).toEqual(['close to work']);
      expect(capturedPayload.text.format.schema.properties).not.toHaveProperty('used_learned_expressions');
      expect(logs).toHaveLength(1);
      expect(logs[0]).not.toContain(MOCK_RECALL_TRANSCRIPT);
    } finally { db.db.close(); }
  });
});
