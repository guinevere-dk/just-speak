import type { StableAccount } from './contracts';

/** SDK-authenticated identity. Email is display-only, never an ownership key. */
export interface AuthenticatedAccount extends StableAccount { readonly email: string | null; readonly displayName?:string|null; readonly emailVerified?: boolean; readonly providers?: readonly string[] }
export interface AuthProvider {
  configured(): Promise<boolean>;
  current(): Promise<AuthenticatedAccount | null>;
  /** Cached SDK identity only; never establishes fresh authentication. */
  currentIdentity?():Promise<AuthenticatedAccount|null>;
  signInEmail(email: string, password: string): Promise<AuthenticatedAccount>;
  signUpEmail(email: string, password: string): Promise<AuthenticatedAccount>;
  sendEmailVerification(): Promise<void>;
  reloadCurrent(): Promise<AuthenticatedAccount|null>;
  sendPasswordResetEmail(email:string): Promise<void>;
  reauthenticateEmail(password:string): Promise<AuthenticatedAccount>;
  linkGoogle(): Promise<AuthenticatedAccount>;
  signInGoogle(): Promise<AuthenticatedAccount>;
  /** Legacy bridge name: explicit Google account chooser; no automatic fallback or linking. */
  signInGoogleAuthorized?():Promise<AuthenticatedAccount>;
  signInApple?(): Promise<AuthenticatedAccount>;
  reauthenticateApple?(): Promise<{ account: AuthenticatedAccount; authorizationCode: string }>;
  signOut(): Promise<void>;
  /** Send only to an authenticated HTTPS server which verifies Firebase issuer,
   * audience, signature, expiry and revocation; never trust client UID/email.
   * Billing/reviewer grants belong to verified issuer + UID, not email.
   */
  getIdToken(forceRefresh?: boolean): Promise<string>;
  onAuthChanged(listener: (account: AuthenticatedAccount | null) => void): () => void;
}
export type AuthErrorCode = 'AUTH_NOT_CONFIGURED' | 'AUTH_GOOGLE_NOT_CONFIGURED' | 'AUTH_APPLE_NOT_CONFIGURED' |
  'AUTH_REQUIRED' | 'AUTH_NETWORK_ERROR' | 'AUTH_FAILED' | 'AUTH_CANCELLED' | 'AUTH_BUSY' | 'AUTH_SESSION_STALE' |
  'AUTH_EMAIL_UNVERIFIED' | 'AUTH_ACCOUNT_CONFLICT' | 'AUTH_REAUTH_REQUIRED' | 'AUTH_WEAK_PASSWORD' | 'AUTH_RATE_LIMITED';
export class AccountAuthError extends Error {
  constructor(readonly code: AuthErrorCode) { super(code); this.name = 'AccountAuthError'; }
}
