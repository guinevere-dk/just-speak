import {createHash} from 'crypto';
let mockNative:any={};const mockInstall={getInstallId:jest.fn(),getVerificationInstallId:jest.fn(),requestToken:jest.fn()};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative;},PlayIntegrity:mockInstall}}));
jest.mock('../../src/services/betaCredentialStore',()=>({betaCredentialStore:{getStatus:jest.fn(),getToken:jest.fn(),saveToken:jest.fn(),clearToken:jest.fn()}}));
import {ACCOUNT_VERIFICATION_ORIGIN,resolveAccountVerificationClient} from '../../src/config/accountVerificationClient';
import {createVerificationPlayAccess,getOrBootstrapBetaAccess,getInternalPlayCanaryInstallAccess,createStagingPlayAccess} from '../../src/services/playAccessService';
import {getDevelopmentAccountCanaryEndpoint} from '../../src/accounts/accountCanaryDevelopment';
import {prepareVerificationRegistration} from '../../src/accounts/accountVerificationClient';
import {betaCredentialStore} from '../../src/services/betaCredentialStore';
const flags={isDebugBuild:false,internalPlayAccountCanaryEnabled:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true,transferWorkspaceEnabled:true,accountVerificationClientEnabled:true};
const token='jmb_'+'s'.repeat(43),session='install_12345678-1234-1234-1234-123456789012';let request:jest.SpyInstance;
beforeEach(()=>{mockNative={};jest.clearAllMocks();mockInstall.getVerificationInstallId.mockResolvedValue('jmi_'+'v'.repeat(43));mockInstall.requestToken.mockResolvedValue('synthetic-proof');request=jest.spyOn(global,'fetch').mockRejectedValue(Error('unexpected request'));});
afterEach(()=>request.mockRestore());
const respond=()=>request.mockImplementation(async(url:string)=>{expect(new URL(url).origin).toBe(ACCOUNT_VERIFICATION_ORIGIN);return new Response(JSON.stringify(url.endsWith('/challenge')?{challenge_id:'pic_12345678-1234-1234-1234-123456789012',nonce:'n'.repeat(43),expires_at:new Date(Date.now()+60000).toISOString()}:{credential:token,session_id:session,expires_at:new Date(Date.now()+60000).toISOString()}),{status:200});});
test('default, debug, ordinary release and incomplete flags cannot activate verification or touch credentials',async()=>{
 for(const value of [{},{...flags,isDebugBuild:true},{...flags,accountVerificationClientEnabled:'true'},{...flags,transferWorkspaceEnabled:false},{...flags,developmentGoogleAuthEnabled:false}]){
  mockNative=value;expect(resolveAccountVerificationClient(value)).toBe(false);await expect(createVerificationPlayAccess().getInstallToken()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
 }
 expect(request).not.toHaveBeenCalled();expect(mockInstall.getVerificationInstallId).not.toHaveBeenCalled();expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();
});
test('explicit isolated endpoint is inert, uses only fresh dedicated Play proof and keeps every AI path blocked',async()=>{
 mockNative=flags;const endpoint=getDevelopmentAccountCanaryEndpoint()!;expect(endpoint).toMatchObject({baseUrl:ACCOUNT_VERIFICATION_ORIGIN,mode:'connection-canary'});expect(request).not.toHaveBeenCalled();respond();
 const proof=createVerificationPlayAccess();await expect(Promise.all([proof.getInstallToken(),proof.getInstallToken(),proof.getSessionId()])).resolves.toEqual([token,token,session]);
 expect(request).toHaveBeenCalledTimes(2);expect(mockInstall.getVerificationInstallId).toHaveBeenCalledTimes(1);expect(mockInstall.getInstallId).not.toHaveBeenCalled();
 for(const fn of Object.values(betaCredentialStore))expect(fn).not.toHaveBeenCalled();
 await expect(getOrBootstrapBetaAccess()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});await expect(getInternalPlayCanaryInstallAccess()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});await expect(createStagingPlayAccess(ACCOUNT_VERIFICATION_ORIGIN)()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});expect(request).toHaveBeenCalledTimes(2);
});
test('a rejected proof has no credential fallback and requires fresh proof on explicit retry',async()=>{
 mockNative=flags;respond();mockInstall.requestToken.mockRejectedValueOnce(Error('synthetic rejection'));const proof=createVerificationPlayAccess();await expect(proof.getInstallToken()).rejects.toMatchObject({code:'PLAY_VERIFICATION_FAILED'});await expect(proof.getInstallToken()).resolves.toBe(token);expect(request).toHaveBeenCalledTimes(3);expect(betaCredentialStore.getToken).not.toHaveBeenCalled();
});
const identity={issuer:'https://securetoken.google.com/verory',subject:'synthetic-owned-uid',email:'not-returned@example.invalid',emailVerified:true};
const fixture=()=>{let account:any={...identity};const deps={current:()=>account,refresh:jest.fn(async()=> 'synthetic-secret-token-never-returned'),sessionId:jest.fn(async()=>session),digest:jest.fn(async(_kind:string,value:string)=>createHash('sha256').update(value).digest('hex'))};return{deps,change:(a:any)=>{account=a;}};};
test('registration returns only server-compatible hashes after fresh SDK check and strict installation proof',async()=>{
 mockNative=flags;const f=fixture(),result=await prepareVerificationRegistration(f.deps);expect(result).toEqual({identitySha256:createHash('sha256').update(JSON.stringify([identity.issuer,identity.subject])).digest('hex'),installationSha256:createHash('sha256').update(session).digest('hex')});
 expect(Object.keys(result).sort()).toEqual(['identitySha256','installationSha256']);expect(JSON.stringify(result)).not.toMatch(/synthetic|@|install_/);expect(f.deps.refresh).toHaveBeenCalledTimes(1);
});
test.each(['before-refresh','after-refresh','after-proof','after-identity-digest','after-install-digest'])('account changes are fenced at %s with no stale result',async stage=>{
 mockNative=flags;const f=fixture();if(stage==='before-refresh')f.change(null);
 if(stage==='after-refresh')f.deps.refresh.mockImplementation(async()=>{f.change(null);return 'unused';});
 if(stage==='after-proof')f.deps.sessionId.mockImplementation(async()=>{f.change({...identity,subject:'other'});return session;});
 if(stage.endsWith('digest'))f.deps.digest.mockImplementation(async(kind,value)=>{if((kind==='identity'&&stage==='after-identity-digest')||(kind==='installation'&&stage==='after-install-digest'))f.change(null);return createHash('sha256').update(value).digest('hex');});
 await expect(prepareVerificationRegistration(f.deps)).rejects.toThrow(/^VERIFICATION_/);
});
test('unverified/wrong-project account, bad session and malformed digest never produce registration codes',async()=>{
 mockNative=flags;for(const account of [{...identity,emailVerified:false},{...identity,issuer:'https://securetoken.google.com/other'}]){const f=fixture();f.change(account);await expect(prepareVerificationRegistration(f.deps)).rejects.toThrow('VERIFICATION_IDENTITY_REQUIRED');expect(f.deps.refresh).not.toHaveBeenCalled();}
 const f=fixture();f.deps.sessionId.mockResolvedValue('bad');await expect(prepareVerificationRegistration(f.deps)).rejects.toThrow('VERIFICATION_INSTALLATION_REQUIRED');expect(f.deps.digest).not.toHaveBeenCalled();
 const g=fixture();g.deps.digest.mockResolvedValue('not-a-hash');await expect(prepareVerificationRegistration(g.deps)).rejects.toThrow('VERIFICATION_DIGEST_INVALID');
});

test.each(['challenge','verify'])('invalid %s expiry cannot yield a verification credential',async bad=>{
 mockNative=flags;request.mockImplementation(async(url:string)=>new Response(JSON.stringify(url.endsWith('/challenge')?{challenge_id:'pic_12345678-1234-1234-1234-123456789012',nonce:'n'.repeat(43),expires_at:bad==='challenge'?'invalid':new Date(Date.now()+60000).toISOString()}:{credential:token,session_id:session,expires_at:'invalid'}),{status:200}));
 await expect(createVerificationPlayAccess().getInstallToken()).rejects.toMatchObject({code:'PLAY_VERIFICATION_FAILED'});
 expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
});

test('rejected cached proof is renewed once across concurrent retries; late old rejection preserves new proof',async()=>{
 mockNative=flags;let sequence=0;const fresh='jmb_'+'f'.repeat(43);
 request.mockImplementation(async(url:string)=>new Response(JSON.stringify(url.endsWith('/challenge')?{challenge_id:'pic_12345678-1234-1234-1234-123456789012',nonce:'n'.repeat(43),expires_at:new Date(Date.now()+60000).toISOString()}:{credential:++sequence===1?token:fresh,session_id:session,expires_at:new Date(Date.now()+60000).toISOString()})));
 const proof:any=createVerificationPlayAccess();expect(await proof.getInstallToken()).toBe(token);
 expect(await Promise.all([proof.refreshInstallToken(token),proof.refreshInstallToken(token),proof.getSessionId()])).toEqual([fresh,fresh,session]);expect(request).toHaveBeenCalledTimes(4);
 expect(await proof.refreshInstallToken(token)).toBe(fresh);expect(request).toHaveBeenCalledTimes(4);expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
});

test.each(['native','network'])('a hanging %s proof attempt expires and late completion cannot rotate the newer credential',async kind=>{
 mockNative=flags;respond();let release!:(value:any)=>void;
 if(kind==='native')mockInstall.requestToken.mockImplementationOnce(()=>new Promise(r=>release=r));
 else request.mockImplementationOnce(()=>new Promise(r=>release=r));
 const proof=createVerificationPlayAccess(undefined,30);
 await expect(proof.getInstallToken()).rejects.toMatchObject({code:'REQUEST_TIMEOUT'});
 expect(await proof.getInstallToken()).toBe(token);const count=request.mock.calls.length;
 release(kind==='native'?'late-native-proof':new Response(JSON.stringify({challenge_id:'pic_12345678-1234-1234-1234-123456789012',nonce:'n'.repeat(43),expires_at:new Date(Date.now()+60000).toISOString()})));
 await new Promise(r=>setImmediate(r));expect(request).toHaveBeenCalledTimes(count);expect(await proof.getInstallToken()).toBe(token);
});

test('checkout requires its own signed native approval; old canaries/debug/strings cannot open it',()=>{
 const {resolveAccountBilling}=require('../../src/config/accountVerificationClient');
 expect(resolveAccountBilling({...flags,accountBillingEnabled:true})).toBe(true);
 for(const value of [flags,{...flags,accountBillingEnabled:'true'},{...flags,accountBillingEnabled:true,isDebugBuild:true},{...flags,accountBillingEnabled:true,transferWorkspaceEnabled:false}])expect(resolveAccountBilling(value)).toBe(false);
});
