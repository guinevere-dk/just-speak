jest.mock('expo-file-system/legacy', () => ({ createUploadTask: jest.fn() }));
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import ts from 'typescript';
import { AI_DATA_DISCLOSURE_VERSION as VERSION, BETA_SUPPORT_CONTACT, AI_DISCLOSURE_COPY, disclosureSections } from '../../src/config/aiDataDisclosure';
import { createDisclosureAcknowledgement, DisclosureActionGate, DisclosureState, requireCurrentDisclosure } from '../../src/services/aiDataDisclosure';
import { createGatewayAiProviders } from '../../src/ai/adapters/gatewayAiProvider';
import { GatewayTransport } from '../../src/ai/adapters/gatewayTransport';
import { testGatewayAccess } from '../helpers/testGatewayAccess';

function fixture(version: number | null = null) {
  const data = new Map<string, string>();
  const storage = { getItemAsync: jest.fn(async (key: string) => data.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => { data.set(key, value); }) };
  const ack = createDisclosureAcknowledgement(storage);
  if (version !== null) data.set('ai_data_disclosure_acknowledgement', JSON.stringify({ acknowledged_version: version }));
  const states: DisclosureState[] = [];
  const gate = new DisclosureActionGate(ack, state => states.push(state));
  return { ack, gate, states, data, storage };
}
function deferred() { let resolve!: () => void; const promise = new Promise<void>(r => { resolve = r; }); return { promise, resolve }; }

test('bundled disclosure distinguishes current packs, historical subscriptions and self-declared guardian permission',()=>{
 const sections=disclosureSections(),billing=sections.find(s=>s.title==='계정·결제 정보')!.body,choice=sections.find(s=>s.title==='사용자의 선택')!.body;
 expect(billing).toContain('유료 횟수권');expect(billing).toContain('과거 구독');
 expect(choice).toContain('새 유료 횟수권 구매');expect(choice).toContain('본인 진술은 보호자 결제 승인으로 간주하지 않습니다');
 expect(choice).not.toContain('새 구독 결제');expect(VERSION).toBeGreaterThan(4);
});

describe('durable acknowledgement and screen action orchestration', () => {
  test('visible inline notice and one explicit feedback tap persist before dispatch, with no second confirmation',async()=>{
    const f=fixture(),hold=deferred(),action=jest.fn(async()=>{expect(await f.ack.readVersion()).toBe(VERSION);});
    f.storage.setItemAsync.mockImplementationOnce(async(k,v)=>{await hold.promise;f.data.set(k,v);});
    const work=f.gate.run(action,false,true);await Promise.resolve();await Promise.resolve();
    expect(action).not.toHaveBeenCalled();const duplicate=f.gate.run(action,false,true);hold.resolve();await Promise.all([work,duplicate]);
    expect(action).toHaveBeenCalledTimes(1);expect(f.storage.setItemAsync).toHaveBeenCalledTimes(1);
    await f.gate.run(action,false,true);expect(action).toHaveBeenCalledTimes(2);expect(f.storage.setItemAsync).toHaveBeenCalledTimes(1);
  });
  test('inline read/write failures send nothing and allow an explicit feedback retry',async()=>{
    const f=fixture(),action=jest.fn(async()=>{});
    f.storage.getItemAsync.mockRejectedValueOnce(Error('PRIVATE'));await f.gate.run(action,false,true);expect(action).not.toHaveBeenCalled();
    f.storage.setItemAsync.mockRejectedValueOnce(Error('PRIVATE'));await f.gate.run(action,false,true);expect(action).not.toHaveBeenCalled();
    expect(JSON.stringify(f.states)).not.toContain('PRIVATE');await f.gate.run(action,false,true);expect(action).toHaveBeenCalledTimes(1);
  });
  test('background cancellation during inline save never dispatches a late request',async()=>{
    const f=fixture(),hold=deferred(),action=jest.fn(async()=>{});
    f.storage.setItemAsync.mockImplementationOnce(async(k,v)=>{await hold.promise;f.data.set(k,v);});
    const work=f.gate.run(action,false,true);await Promise.resolve();await Promise.resolve();f.gate.cancel();hold.resolve();await work;expect(action).not.toHaveBeenCalled();
  });
  test.each(['initial', 'recall'])('%s: cancel sends nothing, confirm resumes exactly once, later action needs no prompt', async () => {
    const f = fixture(), action = jest.fn(async () => {});
    await f.gate.run(action); expect(f.states.at(-1)?.phase).toBe('prompt'); expect(action).not.toHaveBeenCalled();
    f.gate.cancel(); await f.gate.confirm(); expect(action).not.toHaveBeenCalled();
    await f.gate.run(action); await Promise.all([f.gate.confirm(), f.gate.confirm(), f.gate.run(action)]);
    expect(action).toHaveBeenCalledTimes(1); expect(f.storage.setItemAsync).toHaveBeenCalledTimes(1);
    expect(await f.ack.readVersion()).toBe(VERSION);
    f.states.length = 0; await f.gate.run(action);
    expect(action).toHaveBeenCalledTimes(2); expect(f.states.some(s => s.phase === 'prompt')).toBe(false);
  });
  test.each([null, VERSION - 1, VERSION + 1])('only the exact current version authorizes, stored %s prompts again', async version => {
    const f = fixture(version), action = jest.fn(async () => {});
    await expect(requireCurrentDisclosure(f.ack.readVersion)).rejects.toMatchObject({ code: 'DATA_PROCESSING_DISCLOSURE_REQUIRED', retryable: false });
    await f.gate.run(action); expect(f.states.at(-1)?.phase).toBe('prompt'); expect(action).not.toHaveBeenCalled();
  });
  test.each(['write', 'readback'])('failed durable %s never resumes', async mode => {
    const f = fixture(), action = jest.fn(async () => {});
    await f.gate.run(action);
    if (mode === 'write') f.storage.setItemAsync.mockRejectedValue(new Error('PRIVATE_STORAGE_DETAIL'));
    else f.storage.setItemAsync.mockImplementation(async () => {});
    await f.gate.confirm(); expect(action).not.toHaveBeenCalled();
    expect(f.states.at(-1)).toMatchObject({ phase: 'prompt', error: '안내 확인을 저장하지 못했어요. 다시 시도해 주세요.' });
    expect(JSON.stringify(f.states)).not.toContain('PRIVATE_STORAGE_DETAIL');
  });
  test('read failure and corrupt record fail closed', async () => {
    const f = fixture(); f.data.set('ai_data_disclosure_acknowledgement', '{');
    expect(await f.ack.readVersion()).toBeNull();
    f.storage.getItemAsync.mockRejectedValue(new Error('PRIVATE_STORAGE_DETAIL'));
    await expect(requireCurrentDisclosure(f.ack.readVersion)).rejects.toMatchObject({ code: 'DATA_PROCESSING_DISCLOSURE_REQUIRED' });
    await f.gate.run(jest.fn()); expect(f.states.at(-1)?.phase).toBe('prompt');
  });
  test.each(['checking', 'saving'])('background/unmount cancels continuation during %s; remount has no pending action', async phase => {
    const f = fixture(), hold = deferred(), action = jest.fn(async () => {});
    if (phase === 'checking') f.storage.getItemAsync.mockImplementationOnce(async () => { await hold.promise; return null; });
    const pending = f.gate.run(action);
    if (phase === 'saving') {
      await pending;
      f.storage.setItemAsync.mockImplementationOnce(async () => { await hold.promise; });
    }
    const confirmation = phase === 'saving' ? f.gate.confirm() : Promise.resolve();
    f.gate.cancel(); hold.resolve(); await Promise.all([pending, confirmation]);
    expect(action).not.toHaveBeenCalled(); expect(f.states.at(-1)?.phase).toBe('idle');
    const remounted = new DisclosureActionGate(f.ack, () => {}); await remounted.confirm();
    expect(action).not.toHaveBeenCalled();
  });
  test('rapid double action during storage check queues only the original action', async () => {
    const f = fixture(), hold = deferred(), first = jest.fn(async () => {}), second = jest.fn(async () => {});
    f.storage.getItemAsync.mockImplementationOnce(async () => { await hold.promise; return null; });
    const one = f.gate.run(first); await f.gate.run(second); hold.resolve(); await one; await f.gate.confirm();
    expect(first).toHaveBeenCalledTimes(1); expect(second).not.toHaveBeenCalled();
  });
  test('Settings review is available even after acknowledgement; review cannot save a confirmation or run an AI action', async () => {
    const f = fixture(VERSION), close = jest.fn(async () => {});
    await f.gate.run(close, true); expect(f.states.at(-1)?.phase).toBe('prompt');
    expect(close).not.toHaveBeenCalled(); await f.gate.confirm(); expect(close).not.toHaveBeenCalled();expect(f.storage.setItemAsync).not.toHaveBeenCalled();
  });
  test('acknowledgement survives a real SQLite close/reopen without touching the learning schema', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'disclosure-')), path = join(dir, 'preferences.sqlite');
    let db = new Database(path);
    const store = () => createDisclosureAcknowledgement({
      getItemAsync: async key => (db.prepare('SELECT value FROM kv WHERE key=?').get(key) as any)?.value ?? null,
      setItemAsync: async (key, value) => { db.prepare('INSERT OR REPLACE INTO kv VALUES (?, ?)').run(key, value); },
    });
    try {
      db.exec('CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT)'); await store().acknowledge(); db.close();
      db = new Database(path); await expect(requireCurrentDisclosure(store().readVersion)).resolves.toBeUndefined();
    } finally { db.close(); rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('central provider boundary blocks before serialization/native multipart/network', () => {
  let fetchSpy: jest.SpyInstance;
  beforeEach(() => { jest.clearAllMocks(); fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ status: 200, text: async () => '{}' } as Response); });
  afterEach(() => fetchSpy.mockRestore());
  const audio = { requestId: 'synthetic', audioAsset: { uri: 'file:///synthetic.m4a', duration_ms: 1000, file_size_bytes: 24, mime_type: 'audio/m4a' } };
  test.each([null, VERSION - 1, VERSION + 1])('all five pipeline operations blocked for version %s', async version => {
    const providers = createGatewayAiProviders('https://synthetic.example', { ...testGatewayAccess, getAcknowledgedDisclosureVersion: async () => version });
    const invocations = [() => providers.transcriptionProvider.transcribe(audio), () => providers.answerGenerationProvider.generateAnswer({} as any),
      () => providers.practiceAnalysisProvider.analyzePractice({} as any), () => providers.transcriptionProvider.transcribe(audio),
      () => providers.practiceAnalysisProvider.analyzePractice({ isRecallSpeaking: true } as any)];
    for (const invoke of invocations) await expect(invoke()).rejects.toMatchObject({ code: 'DATA_PROCESSING_DISCLOSURE_REQUIRED' });
    expect(fetchSpy).not.toHaveBeenCalled(); expect(require('expo-file-system/legacy').createUploadTask).not.toHaveBeenCalled();
  });
  test('default native storage unavailable, storage rejection, future routes and body disguised as access all fail closed', async () => {
    const serialization = jest.fn(() => { throw new Error('must not serialize'); });
    const defaultProvider = createGatewayAiProviders('https://synthetic.example', { getAccessToken: testGatewayAccess.getAccessToken });
    await expect(defaultProvider.answerGenerationProvider.generateAnswer({ toJSON: serialization } as any)).rejects.toMatchObject({ code: 'DATA_PROCESSING_DISCLOSURE_REQUIRED' });
    const transport = new GatewayTransport({ gatewayBaseUrl: 'https://synthetic.example', ...testGatewayAccess, getAcknowledgedDisclosureVersion: async () => { throw new Error('unreadable'); } });
    for (const path of ['/api/v1/future-ai', '/api/v1/access']) await expect(transport.json(path, { toJSON: serialization })).rejects.toMatchObject({ code: 'DATA_PROCESSING_DISCLOSURE_REQUIRED' });
    expect(serialization).not.toHaveBeenCalled(); expect(fetchSpy).not.toHaveBeenCalled();
  });
  test('credential-only GET is exempt and sends no learning body', async () => {
    const transport = new GatewayTransport({ gatewayBaseUrl: 'https://synthetic.example', ...testGatewayAccess, getAcknowledgedDisclosureVersion: async () => null });
    await transport.json('/api/v1/access'); expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ method: 'GET', body: undefined });
  });
  test('confirm resumes actual upload exactly once, acknowledgement is re-read for every operation', async () => {
    const f = fixture(); const createUpload = require('expo-file-system/legacy').createUploadTask;
    createUpload.mockReturnValue({ uploadAsync: async () => ({ status: 200, body: '{}' }), cancelAsync: async () => {} });
    const p = createGatewayAiProviders('https://synthetic.example', { ...testGatewayAccess, getAcknowledgedDisclosureVersion: f.ack.readVersion });
    await f.gate.run(async () => { await p.transcriptionProvider.transcribe(audio); });
    expect(createUpload).not.toHaveBeenCalled(); await Promise.all([f.gate.confirm(), f.gate.confirm()]);
    expect(createUpload).toHaveBeenCalledTimes(1);
    await p.answerGenerationProvider.generateAnswer({} as any); expect(fetchSpy).toHaveBeenCalledTimes(1);
    f.data.clear(); await expect(p.practiceAnalysisProvider.analyzePractice({} as any)).rejects.toMatchObject({ code: 'DATA_PROCESSING_DISCLOSURE_REQUIRED' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

test('screen wiring gates only AI actions; review and cancellation remain accessible', () => {
  const read = (path: string) => readFileSync(join(__dirname, '../../src', path), 'utf8');
  const screen = ts.createSourceFile('Speaking.tsx', read('features/story/InitialStoryScreen.tsx'),
    ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const pipelineCalls: ts.CallExpression[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && node.expression.getText(screen) === 'executeLearningPipeline') pipelineCalls.push(node);
    ts.forEachChild(node, visit);
  };
  visit(screen);
  expect(pipelineCalls.length).toBeGreaterThan(0);
  for (const call of pipelineCalls) {
    let ancestor: ts.Node | undefined = call.parent;
    let insideDisclosureAction = false;
    while (ancestor) {
      if (ts.isArrowFunction(ancestor) && ts.isCallExpression(ancestor.parent) &&
          ancestor.parent.expression.getText(screen) === 'disclosure.run' &&
          ancestor.parent.arguments[0] === ancestor) insideDisclosureAction = true;
      ancestor = ancestor.parent;
    }
    expect(insideDisclosureAction).toBe(true);
  }
  // 07B practice and historical feedback reads no longer request any new AI operation.
  for (const file of ['features/notes/NoteDetailScreen.tsx', 'features/notes/PracticeHistory.tsx', 'features/practice/AnswerPractice.tsx']) {
    expect(read(file)).not.toMatch(/executeRecallAnalysisPipeline|createGatewayAiProviders|\.fetch\(/);
  }
  expect(read('features/settings/SettingsScreen.tsx')).toContain('settings-ai-data-disclosure');
  expect(read('features/settings/AiDataDisclosure.tsx')).toContain('onRequestClose={onCancel}');
  expect(read('features/settings/AiDataDisclosure.tsx')).toContain("next !== 'active'");
  expect(read('features/settings/AiDataDisclosure.tsx')).toContain('<PageScroll>');
  expect(read('ui/primitives.tsx')).toContain('<ScrollView');
  expect(disclosureSections().map(s => s.title)).toEqual(['처리하는 정보', '계정·결제 정보', '처리 경로', '앱 서버 보관', '선택적 품질 개선', '기기 저장·백업·삭제', 'AI 결과 신고', '거래기록 보존', 'OpenAI API', '국외 처리', '사용자의 선택', '주의', '문의']);
  expect(BETA_SUPPORT_CONTACT).toBe('support.dksoft@gmail.com');
  const contact=disclosureSections().find(section => section.title === '문의')?.body;
  for(const value of ['운영자: 디케이 소프트(DK Soft)','사업자등록번호: 566-63-01071','대표자: 신동권','연락처: 010-5483-0311','사업장 주소: 경기도 평택시 고덕국제1로 50, 825동 1502호(고덕동, 호반써밋고덕신도시)','통신판매업 신고번호: 2026-경기송탄-0137','신고기관: 경기도 평택시','개인정보 문의 담당: DKSoft Support팀','support.dksoft@gmail.com'])expect(contact).toContain(value);
});

 test('processing confirmation is separate from optional default-OFF quality collection and local practice', () => {
  expect(VERSION).toBe(5);
  expect(AI_DISCLOSURE_COPY.body).toContain('선택적인 품질 개선 동의와는 별개');
  const text = disclosureSections().map(s => s.body).join('\n');
  expect(text).toContain('기본값은 OFF');
  expect(text).toContain('허용하지 않아도 AI 기능');
  expect(text).toContain('연습은 기기에서 진행하며 AI 전송이나 분석을 요청하지 않습니다');
  expect(text).toContain('녹음은 메모리에서 사용');
  expect(text).toContain('음성 원본은 평가 사본에 포함하지 않습니다');
  expect(text).not.toContain('다시 말하기에는 비교할 최초 이야기');
  expect(AI_DISCLOSURE_COPY.body).not.toContain('평가 데이터 처리에도 동의');
 });

test('current notice describes recovery storage and does not reuse the separate 50-use invitation program',()=>{
 const text=disclosureSections().map(s=>s.body).join('\n');expect(text).toContain('암호화하여 1시간');expect(text).toContain('완전한 익명화를 보장하지 않습니다');
 expect(text).toContain('백업');expect(text).toContain('국외 이전 동의로 취급하지');expect(text).not.toMatch(/총 50회|서버.*텍스트.*보관하지/);
});
