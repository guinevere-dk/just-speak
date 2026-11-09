import {createGatewayServer} from '../../src/server/gatewayServer';
import {createGatewayServer as createVerificationGateway} from '../../src/server/verificationGatewayServer';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {openAccountVerificationRuntime} from '../../src/server/accounts/accountVerificationRuntime';
import {ServerOpenAiGptTranscribeProvider,ServerOpenAiTerraAnswerGenerationProvider,ServerOpenAiLunaAnswerGenerationProvider,ServerOpenAiLunaPracticeAnalysisProvider} from '../../src/server/serverOpenAiAdapters';
import {assertPublicLiveBlocked} from '../../src/server/publicLiveBoundary';

const env={...process.env};
beforeEach(()=>{process.env.VERORY_PRODUCT_MODE='PUBLIC';process.env.OPENAI_UPSTREAM_MODE='live';});
afterEach(()=>{process.env= {...env};jest.restoreAllMocks();});
test('legacy executable rejects PUBLIC before stores, secrets or listening',()=>{
  expect(()=>jest.isolateModules(()=>require('../../src/server/runGateway'))).toThrow('PUBLIC_LIVE_NOT_READY');
});
test('Gateway and Account constructors deny PUBLIC live without a verified cost authority',()=>{
  expect(()=>createGatewayServer({upstreamMode:'live',openAiKey:'synthetic-extra-key',isLiveCallAuthorized:true})).toThrow('PUBLIC_LIVE_NOT_READY');
  expect(()=>createAccountVerificationServer({ai:{upstream:{upstreamMode:'live'}}} as any)).toThrow('PUBLIC_LIVE_NOT_READY');
  expect(()=>createVerificationGateway({upstreamMode:'live',openAiKey:'synthetic-key',isLiveCallAuthorized:true})).toThrow('PUBLIC_LIVE_NOT_READY');
});
test('executable Account runtime rejects PUBLIC before configuration/secret/DB access',()=>{
  expect(()=>openAccountVerificationRuntime({VERORY_PRODUCT_MODE:'PUBLIC',VERORY_BILLING_MODEL:'credit-packs'})).toThrow('PUBLIC_LIVE_NOT_READY');
  expect(()=>openAccountVerificationRuntime({VERORY_PRODUCT_MODE:'PUBLIC',VERORY_BILLING_MODEL:'subscription'})).toThrow('PUBLIC_LIVE_NOT_READY');
});
test('all four direct provider entrypoints reject PUBLIC before fetch even with an extra key and callback',async()=>{
  const fetch=jest.spyOn(global,'fetch'),callback=jest.fn();
  const config={apiKey:'synthetic-extra-key',isLiveCallAuthorized:true,betaBeforeDispatch:callback};
  await expect(new ServerOpenAiGptTranscribeProvider(config).transcribe({} as any)).rejects.toThrow('PUBLIC_LIVE_NOT_READY');
  await expect(new ServerOpenAiTerraAnswerGenerationProvider(config).generateAnswer({} as any)).rejects.toThrow('PUBLIC_LIVE_NOT_READY');
  await expect(new ServerOpenAiLunaAnswerGenerationProvider(config).generateAnswer({} as any)).rejects.toThrow('PUBLIC_LIVE_NOT_READY');
  await expect(new ServerOpenAiLunaPracticeAnalysisProvider(config).analyzePractice({} as any)).rejects.toThrow('PUBLIC_LIVE_NOT_READY');
  expect(fetch).not.toHaveBeenCalled();expect(callback).not.toHaveBeenCalled();
});
test('unknown mode is rejected, while explicit CLOSED_TEST retains its original gates',()=>{
  expect(()=>assertPublicLiveBlocked({VERORY_PRODUCT_MODE:'PULBIC'})).toThrow();
  expect(()=>assertPublicLiveBlocked({VERORY_PRODUCT_MODE:'CLOSED_TEST'})).not.toThrow();
  expect(()=>assertPublicLiveBlocked({})).not.toThrow();
  expect(()=>createGatewayServer({accountCostCandidate:true,upstreamMode:'live'})).toThrow();
});
