import { ServerOpenAiLunaAnswerGenerationProvider, ServerOpenAiLunaPracticeAnalysisProvider } from '../../src/server/serverOpenAiAdapters';

// No network: inspect the exact production payload at the fetch boundary, including every foreground variant.
test.each(['answer', 'initial-analysis', 'recall-analysis'])('%s explicitly disables provider response storage', async operation => {
  const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 500, headers: new Headers(), text: async () => '' } as Response);
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const config = { apiKey: 'synthetic-test-only', baseUrl: 'http://127.0.0.1:1', isLiveCallAuthorized: true, betaBeforeDispatch: () => {}, timeoutMs: 1000 };
    const promise = operation === 'answer'
      ? new ServerOpenAiLunaAnswerGenerationProvider(config).generateAnswer({ requestId: 'synthetic', promptEn: 'Synthetic question', originalStoryText: 'Synthetic text', requestedStyle: 'simple' } as any)
      : new ServerOpenAiLunaPracticeAnalysisProvider(config).analyzePractice({ requestId: 'synthetic', isRecallSpeaking: operation === 'recall-analysis' } as any);
    await expect(promise).rejects.toBeDefined();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:1/responses');
    const payload = JSON.parse(options!.body as string);
    expect(payload).toMatchObject({ model: 'gpt-5.6-luna', store: false });
    expect(payload).not.toHaveProperty('previous_response_id');
    expect(payload).not.toHaveProperty('background');
  } finally { fetchSpy.mockRestore(); log.mockRestore(); }
});
