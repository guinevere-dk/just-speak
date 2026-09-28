import { readFileSync } from 'fs';
import { bootstrapPlayAccess } from '../../src/services/playAccessService';
import { GATEWAY_ERRORS } from '../../src/ai/contracts/gatewayError';

const credential='jmb_'+'c'.repeat(43),installId='jmi_'+'i'.repeat(43),nonce='n'.repeat(43),challengeId='pic_'+'a'.repeat(36);
test('missing local credential can bootstrap from Play with no beta code or invitation input',async()=>{
  const save=jest.fn(async()=>{}),requestToken=jest.fn(async value=>{expect(value).toBe(nonce);return 'integrity.'+'x'.repeat(120);});
  const request=jest.fn(async(_url:string,init:any)=>{
    const body=JSON.parse(init.body);
    if(body.install_id&& !body.integrity_token)return{ok:true,json:async()=>({challenge_id:challengeId,nonce,expires_at:new Date(Date.now()+60_000).toISOString()})} as Response;
    expect(body).toMatchObject({challenge_id:challengeId,install_id:installId,nonce});
    return{ok:true,json:async()=>({credential,session_id:'install_'+'b'.repeat(36),expires_at:new Date(Date.now()+86400_000).toISOString()})} as Response;
  });
  await expect(bootstrapPlayAccess({request:request as any,getInstallId:async()=>installId,requestToken,save})).resolves.toBe(credential);
  expect(request).toHaveBeenCalledTimes(2);expect(requestToken).toHaveBeenCalledTimes(1);expect(save).toHaveBeenCalledWith(credential);
});

test('normal user-visible auth failures never request a beta code or invitation link',()=>{
  for(const code of ['AUTH_REQUIRED','AUTH_INVALID','AUTH_EXPIRED','PLAY_VERIFICATION_FAILED','PLAY_BOOTSTRAP_UNAVAILABLE'] as const){
    expect(GATEWAY_ERRORS[code][2]).toBe('이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.');
    expect(GATEWAY_ERRORS[code][2]).not.toMatch(/초대|링크|코드/);
  }
  const settings=readFileSync('src/features/settings/SettingsScreen.tsx','utf8');
  expect(settings.indexOf('<BetaAccessSection')).toBeGreaterThan(settings.indexOf('developerTools ?'));
});

test('invalid server attestation response never saves a credential',async()=>{
  const save=jest.fn(async()=>{}),request=jest.fn(async()=>({ok:false,json:async()=>({error_code:'PLAY_VERIFICATION_FAILED'})} as Response));
  await expect(bootstrapPlayAccess({request:request as any,getInstallId:async()=>installId,requestToken:async()=>'',save})).rejects.toMatchObject({code:'PLAY_VERIFICATION_FAILED'});
  expect(save).not.toHaveBeenCalled();
});
