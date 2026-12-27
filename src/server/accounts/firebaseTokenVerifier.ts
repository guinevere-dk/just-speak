import { GatewayError } from '../../ai/contracts/gatewayError';

export interface VerifiedFirebaseIdentity {
  readonly issuer: string;
  readonly subject: string;
  readonly provider: 'firebase';
  readonly expiresAtMs: number;
  readonly authenticatedAtMs: number;
}
export interface FirebaseTokenVerifier {
  verify(raw: string): Promise<VerifiedFirebaseIdentity>;
}
/** Narrow official SDK seam. Tests inject only synthetic SDK responses; they
 * neither decode JWTs nor initialize Firebase/ADC or read ambient credentials. */
export interface FirebaseAdminApp {
  readonly name: string;
  readonly options: { readonly projectId?: string };
}
export interface FirebaseAdminAuth {
  verifyIdToken(raw: string, checkRevoked: true): Promise<unknown>;
}
export interface FirebaseAdminSdk {
  getApps(): readonly FirebaseAdminApp[];
  applicationDefault(): unknown;
  initializeApp(options: { projectId: string; credential: unknown }, name: string): FirebaseAdminApp;
  getAuth(app: FirebaseAdminApp): FirebaseAdminAuth;
}
const publicProject = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const sdkLoader = (): FirebaseAdminSdk => {
  // Admin SDK skips normal signature verification for emulator tokens. This
  // adapter deliberately has no emulator mode, including when callers pass an
  // env object different from the real runtime environment.
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== undefined) throw new GatewayError('AUTH_INVALID');
  const app = require('firebase-admin/app');
  const auth = require('firebase-admin/auth');
  return { getApps: app.getApps, applicationDefault: app.applicationDefault,
    initializeApp: app.initializeApp, getAuth: auth.getAuth };
};
function safeSdkError(error: unknown): GatewayError {
  const code = error && typeof error === 'object' && 'code' in error ? (error as { code: unknown }).code : undefined;
  if (code === 'auth/id-token-revoked' || code === 'auth/user-disabled' || code === 'auth/user-not-found') return new GatewayError('AUTH_REVOKED');
  if (code === 'auth/id-token-expired') return new GatewayError('AUTH_EXPIRED');
  return new GatewayError('AUTH_INVALID');
}
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const seconds = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) &&
  value > 0 && value <= Math.floor(Number.MAX_SAFE_INTEGER / 1000);

/** Disabled or incomplete public configuration never imports or initializes
 * the SDK. Enabled configuration lazily uses named app + runtime ADC only.
 * Runtime ADC must belong to the approved project and have least-required
 * firebaseauth.users.get access for SDK revoked/disabled/deleted-user checks.
 * Public signing keys alone cannot perform those account-status checks.
 * Official requirements: https://firebase.google.com/docs/auth/admin/verify-id-tokens
 * Revocation: https://firebase.google.com/docs/auth/admin/manage-sessions
 * ADC: https://firebase.google.com/docs/admin/setup
 * Never hold a storage transaction/lock while awaiting verify().
 */
export function firebaseTokenVerifierFromEnv(
  env: Readonly<Record<string, string | undefined>>,
  loadSdk: () => FirebaseAdminSdk = sdkLoader,
  now: () => number = Date.now,
): FirebaseTokenVerifier | undefined {
  const projectId = env.FIREBASE_PROJECT_ID;
  if (env.VERORY_ACCOUNT_AUTH_ENABLED !== '1' || !projectId || !publicProject.test(projectId) ||
      env.FIREBASE_AUTH_EMULATOR_HOST !== undefined) return undefined;
  const issuer = `https://securetoken.google.com/${projectId}`;
  const allowedProviders = Object.freeze([
    'password',
    ...(env.VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED === '1' ? ['google.com'] : []),
    ...(env.VERORY_APPLE_ACCOUNT_AUTH_ENABLED === '1' ? ['apple.com'] : []),
  ]);
  const name = `verory-account-auth-${projectId}`;
  let auth: FirebaseAdminAuth | undefined;
  const getAuth = () => {
    // Recheck runtime emulator configuration on EVERY real SDK verification,
    // even if the named app has already been initialized.
    if (loadSdk === sdkLoader && process.env.FIREBASE_AUTH_EMULATOR_HOST !== undefined)
      throw new GatewayError('AUTH_INVALID');
    if (auth) return auth;
    const sdk = loadSdk();
    const existing = sdk.getApps().find(app => app.name === name);
    const app = existing ?? sdk.initializeApp({ projectId, credential: sdk.applicationDefault() }, name);
    if (app.name !== name || app.options.projectId !== projectId) throw new GatewayError('AUTH_INVALID');
    auth = sdk.getAuth(app);
    return auth;
  };
  return Object.freeze({ verify: async (raw: string): Promise<VerifiedFirebaseIdentity> => {
    if (raw === '') throw new GatewayError('AUTH_REQUIRED');
    if (typeof raw !== 'string' || raw.length > 16384 || !raw.length || /\s|[\x00-\x1f\x7f-\x9f]/.test(raw))
      throw new GatewayError('AUTH_INVALID');
    let claims: unknown;
    try {
      // No token/result cache: this invokes revocation + disabled-user checking
      // for EVERY request using Firebase Admin's own cryptographic verifier.
      claims = await getAuth().verifyIdToken(raw, true);
    } catch (error) { throw safeSdkError(error); }
    const timestamp = now();
    if (!Number.isSafeInteger(timestamp) || timestamp < 0 || !record(claims)) throw new GatewayError('AUTH_INVALID');
    const { uid, sub, aud, iss, exp, iat, auth_time: authTime, firebase } = claims;
    if (iss !== issuer || aud !== projectId || typeof uid !== 'string' || uid !== sub || !uid.length ||
        uid.length > 128 || uid.trim() !== uid || /[\x00-\x1f\x7f-\x9f]/.test(uid) ||
        !seconds(exp) || !seconds(iat) || !seconds(authTime) || iat * 1000 > timestamp ||
        authTime > iat || exp <= iat || !record(firebase) || firebase.tenant !== undefined ||
        firebase.tenant_id !== undefined || claims.tenant_id !== undefined ||
        !allowedProviders.includes(firebase.sign_in_provider as string))
      throw new GatewayError('AUTH_INVALID');
    if (exp * 1000 <= timestamp) throw new GatewayError('AUTH_EXPIRED');
    if(claims.email_verified!==true)throw new GatewayError('AUTH_EMAIL_UNVERIFIED');
    // No email/claim grant lookup, reviewer bypass or persisted bearer. The
    // service/store derives its own account key from verified issuer + UID.
    return Object.freeze({ issuer, subject: uid, provider: 'firebase', expiresAtMs: exp * 1000,
      authenticatedAtMs: authTime * 1000 });
  } });
}
