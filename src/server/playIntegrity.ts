import { createSign } from 'crypto';

export const PLAY_PACKAGE_NAME = 'com.justspeak.app';
export const PLAY_APP_SIGNING_SHA256 = 'CF31291854BE72B363C2CA93D7E164C37FFC797EF2CF5D7294E21AD8971D115B';
export const PLAY_MIN_VERSION_CODE = 15;

export interface PlayIntegrityVerdict {
  requestDetails?: { requestPackageName?: string; nonce?: string; timestampMillis?: string };
  appIntegrity?: { appRecognitionVerdict?: string; packageName?: string; certificateSha256Digest?: string[]; versionCode?: string };
  accountDetails?: { appLicensingVerdict?: string };
  deviceIntegrity?: { deviceRecognitionVerdict?: string[] };
}
export interface PlayIntegrityVerifier { decode(integrityToken: string): Promise<PlayIntegrityVerdict> }
export interface PlayIntegrityPolicy {
  packageName: string; certificateSha256: string; minimumVersionCode: number; maximumVerdictAgeMs: number;
}
export const defaultPlayIntegrityPolicy = (): PlayIntegrityPolicy => ({ packageName:PLAY_PACKAGE_NAME,
  certificateSha256:PLAY_APP_SIGNING_SHA256, minimumVersionCode:PLAY_MIN_VERSION_CODE, maximumVerdictAgeMs:2*60_000 });

const base64url = (value: Buffer | string) => Buffer.from(value).toString('base64url');
const certificateBase64url = (hex: string) => Buffer.from(hex, 'hex').toString('base64url');
export function validatePlayIntegrityVerdict(verdict: PlayIntegrityVerdict, expectedNonce: string,
  policy: PlayIntegrityPolicy, now=Date.now()): boolean {
  const details=verdict.requestDetails, app=verdict.appIntegrity;
  const timestamp=Number(details?.timestampMillis), version=Number(app?.versionCode);
  return details?.requestPackageName===policy.packageName && details?.nonce===expectedNonce
    && Number.isFinite(timestamp) && timestamp<=now+30_000 && now-timestamp<=policy.maximumVerdictAgeMs
    && app?.appRecognitionVerdict==='PLAY_RECOGNIZED' && app?.packageName===policy.packageName
    && Number.isSafeInteger(version) && version>=policy.minimumVersionCode
    && (app?.certificateSha256Digest||[]).includes(certificateBase64url(policy.certificateSha256))
    && verdict.accountDetails?.appLicensingVerdict==='LICENSED'
    && (verdict.deviceIntegrity?.deviceRecognitionVerdict||[]).includes('MEETS_DEVICE_INTEGRITY');
}

interface ServiceAccountCredentials { client_email:string; private_key:string; token_uri?:string }
/** Server-only Google decoder. Host credentials and Google responses are never logged. */
export class GooglePlayIntegrityVerifier implements PlayIntegrityVerifier {
  private access?: {token:string;expiresAt:number};
  constructor(private readonly credentials:ServiceAccountCredentials, private readonly packageName=PLAY_PACKAGE_NAME) {}
  private async accessToken():Promise<string> {
    if(this.access&&this.access.expiresAt-Date.now()>60_000)return this.access.token;
    const now=Math.floor(Date.now()/1000),endpoint=this.credentials.token_uri||'https://oauth2.googleapis.com/token';
    const header=base64url(JSON.stringify({alg:'RS256',typ:'JWT'}));
    const payload=base64url(JSON.stringify({iss:this.credentials.client_email,scope:'https://www.googleapis.com/auth/playintegrity',aud:endpoint,iat:now,exp:now+3600}));
    const unsigned=`${header}.${payload}`,signer=createSign('RSA-SHA256');signer.update(unsigned);signer.end();
    const assertion=`${unsigned}.${signer.sign(this.credentials.private_key).toString('base64url')}`;
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}).toString(),redirect:'error'});
    const body:any=await response.json().catch(()=>({}));
    if(!response.ok||typeof body.access_token!=='string'||!Number.isFinite(body.expires_in))throw new Error('PLAY_DECODER_AUTH_FAILED');
    this.access={token:body.access_token,expiresAt:Date.now()+Number(body.expires_in)*1000};return this.access.token;
  }
  async decode(integrityToken:string):Promise<PlayIntegrityVerdict>{
    if(typeof integrityToken!=='string'||integrityToken.length<100||integrityToken.length>20_000)throw new Error('PLAY_TOKEN_INVALID');
    const token=await this.accessToken();
    const response=await fetch(`https://playintegrity.googleapis.com/v1/${encodeURIComponent(this.packageName)}:decodeIntegrityToken`,{
      method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({integrity_token:integrityToken}),redirect:'error'});
    const body:any=await response.json().catch(()=>({}));
    if(!response.ok||!body.tokenPayloadExternal||typeof body.tokenPayloadExternal!=='object')throw new Error('PLAY_TOKEN_DECODE_FAILED');
    return body.tokenPayloadExternal as PlayIntegrityVerdict;
  }
}
export function playIntegrityVerifierFromEnv(env:Record<string,string|undefined>):PlayIntegrityVerifier|undefined{
  const raw=env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON;if(!raw)return undefined;
  try{const value=JSON.parse(raw) as ServiceAccountCredentials;
    if(typeof value.client_email!=='string'||!value.client_email.endsWith('.gserviceaccount.com')||typeof value.private_key!=='string'||!value.private_key.includes('BEGIN PRIVATE KEY'))return undefined;
    return new GooglePlayIntegrityVerifier(value);
  }catch{return undefined;}
}
