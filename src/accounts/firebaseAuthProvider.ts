import {emailPasswordIssue} from './emailPasswordPolicy';
import { AccountAuthError, AuthenticatedAccount, AuthErrorCode, AuthProvider } from './authProvider';

/** Native SDK bridge. No REST authentication, token decoding, password storage,
 * emulator connection or identity fallback exists in this adapter. */
export interface NativeAccountAuth {
  configured(): Promise<boolean>;
  current(): Promise<unknown>;
  currentIdentity?():Promise<unknown>;
  signInEmail(email: string, password: string): Promise<unknown>;
  signUpEmail(email:string,password:string):Promise<unknown>;
  sendEmailVerification():Promise<void>;
  reloadCurrent():Promise<unknown>;
  sendPasswordResetEmail(email:string):Promise<void>;
  reauthenticateEmail(password:string):Promise<unknown>;
  linkGoogle():Promise<unknown>;
  signInGoogle(): Promise<unknown>;
  signInGoogleAuthorized?():Promise<unknown>;
  signInApple?(): Promise<unknown>;
  reauthenticateApple?(): Promise<{ identity: unknown; authorizationCode: string }>;
  signOut(): Promise<void>;
  getIdToken(forceRefresh: boolean): Promise<string>;
}
export type AuthEvents = { subscribe(listener: (account: unknown) => void): () => void };
const codes = new Set<AuthErrorCode>(['AUTH_NOT_CONFIGURED', 'AUTH_GOOGLE_NOT_CONFIGURED', 'AUTH_APPLE_NOT_CONFIGURED',
  'AUTH_REQUIRED', 'AUTH_NETWORK_ERROR', 'AUTH_FAILED', 'AUTH_CANCELLED', 'AUTH_BUSY', 'AUTH_SESSION_STALE',
  'AUTH_EMAIL_UNVERIFIED','AUTH_ACCOUNT_CONFLICT','AUTH_REAUTH_REQUIRED','AUTH_WEAK_PASSWORD','AUTH_RATE_LIMITED']);
const safeError = (error: unknown) => {
  const code = error && typeof error === 'object' && 'code' in error ? (error as { code: unknown }).code : null;
  return new AccountAuthError(typeof code === 'string' && codes.has(code as AuthErrorCode) ? code as AuthErrorCode : 'AUTH_FAILED');
};
function account(value: unknown): AuthenticatedAccount | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object') throw new AccountAuthError('AUTH_FAILED');
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.issuer !== 'string' || !/^https:\/\/securetoken\.google\.com\/[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(candidate.issuer) ||
      typeof candidate.subject !== 'string' || !candidate.subject.length || candidate.subject.length > 128 ||
      candidate.subject.trim() !== candidate.subject || /[\x00-\x1f\x7f]/.test(candidate.subject) ||
      !(candidate.email === null || typeof candidate.email === 'string' && candidate.email.length <= 320))
    throw new AccountAuthError('AUTH_FAILED');
  const displayName=typeof candidate.displayName==='string'?candidate.displayName.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,80):'';
  return Object.freeze({ issuer: candidate.issuer, subject: candidate.subject, email: candidate.email,
    ...(displayName?{displayName}:{}),
    emailVerified:candidate.emailVerified===true,providers:Object.freeze(Array.isArray(candidate.providers)?candidate.providers.filter((p):p is string=>p==='password'||p==='google.com'||p==='apple.com'):[]) });
}
export function createFirebaseAuthProvider(native?: NativeAccountAuth, events?: AuthEvents): AuthProvider {
  let generation = 0;
  let observedKey: string | null = null;
  let signingIn = false;
  const listeners = new Set<(account: AuthenticatedAccount | null) => void>();
  let unsubscribe: (() => void) | undefined;
  const publish = (value: AuthenticatedAccount | null) => {
    for (const listener of [...listeners]) { try { listener(value); } catch { /* One observer cannot prevent isolation. */ } }
  };
  const requireNative = async () => {
    if (!native || !await native.configured()) throw new AccountAuthError('AUTH_NOT_CONFIGURED');
    return native;
  };
  const remember = (value: AuthenticatedAccount | null) => {
    observedKey = value ? JSON.stringify([value.issuer, value.subject]) : null;
    return value;
  };
  const request = async <T>(action: () => Promise<T>): Promise<T> => {
    const captured = generation;
    try {
      const result = await action();
      if (captured !== generation) throw new AccountAuthError('AUTH_SESSION_STALE');
      return result;
    } catch (error) {
      if (captured !== generation) throw new AccountAuthError('AUTH_SESSION_STALE');
      if (error instanceof AccountAuthError) throw error;
      throw safeError(error);
    }
  };
  return {
    configured: async () => { try { return native ? await native.configured() === true : false; } catch { return false; } },
    current: async () => remember(await request(async () => account(await (await requireNative()).current()))),
    currentIdentity:async()=>remember(await request(async()=>{const bridge=await requireNative();return account(await (bridge.currentIdentity?bridge.currentIdentity():bridge.current()));})),
    signInEmail: async (email, password) => {
      if (signingIn) throw new AccountAuthError('AUTH_BUSY');
      signingIn = true;
      try { return remember(await request(async () => {
      if (!email.trim() || email.length > 320 || !password.length) throw new AccountAuthError('AUTH_FAILED');
      const value = account(await (await requireNative()).signInEmail(email.trim(), password));
      if (!value) throw new AccountAuthError('AUTH_FAILED');
      return value;
    }))!; } finally { signingIn = false; }
    },
    signInGoogle: async () => {
      if (signingIn) throw new AccountAuthError('AUTH_BUSY');
      signingIn = true;
      try { return remember(await request(async () => {
      const value = account(await (await requireNative()).signInGoogle());
      if (!value) throw new AccountAuthError('AUTH_FAILED');
      return value;
    }))!; } finally { signingIn = false; }
    },
    signInGoogleAuthorized:async()=>{
      if(signingIn)throw new AccountAuthError('AUTH_BUSY');signingIn=true;
      try{return remember(await request(async()=>{
        const bridge=await requireNative();if(!bridge.signInGoogleAuthorized)throw new AccountAuthError('AUTH_GOOGLE_NOT_CONFIGURED');
        const value=account(await bridge.signInGoogleAuthorized());if(!value)throw new AccountAuthError('AUTH_FAILED');return value;
      }))!;}finally{signingIn=false;}
    },
    signInApple:async()=>{
      if(signingIn)throw new AccountAuthError('AUTH_BUSY');signingIn=true;
      try{return remember(await request(async()=>{
        const bridge=await requireNative();if(!bridge.signInApple)throw new AccountAuthError('AUTH_APPLE_NOT_CONFIGURED');
        const value=account(await bridge.signInApple());if(!value)throw new AccountAuthError('AUTH_FAILED');return value;
      }))!;}finally{signingIn=false;}
    },
    reauthenticateApple:async()=>{
      if(signingIn)throw new AccountAuthError('AUTH_BUSY');signingIn=true;
      try{return await request(async()=>{
        const bridge=await requireNative();if(!bridge.reauthenticateApple)throw new AccountAuthError('AUTH_APPLE_NOT_CONFIGURED');
        const before=account(await bridge.current());if(!before)throw new AccountAuthError('AUTH_REQUIRED');
        const res=await bridge.reauthenticateApple();
        const next=account(res?.identity);
        const code=typeof res?.authorizationCode==='string'?res.authorizationCode.trim():'';
        if(!next||!code||next.issuer!==before.issuer||next.subject!==before.subject)throw new AccountAuthError('AUTH_SESSION_STALE');
        remember(next);
        return {account:next,authorizationCode:code};
      });}finally{signingIn=false;}
    },
    signUpEmail:async(email,password)=>{
      if(signingIn)throw new AccountAuthError('AUTH_BUSY');signingIn=true;
      try{return remember(await request(async()=>{
        if(!email.trim()||email.length>320||!!emailPasswordIssue(password))throw new AccountAuthError('AUTH_WEAK_PASSWORD');
        const value=account(await (await requireNative()).signUpEmail(email.trim(),password));if(!value)throw new AccountAuthError('AUTH_FAILED');return value;
      }))!;}finally{signingIn=false;}
    },
    sendEmailVerification:()=>request(async()=>{await (await requireNative()).sendEmailVerification();}),
    reloadCurrent:async()=>remember(await request(async()=>account(await (await requireNative()).reloadCurrent()))),
    sendPasswordResetEmail:email=>request(async()=>{if(!email.trim()||email.length>320)throw new AccountAuthError('AUTH_FAILED');await (await requireNative()).sendPasswordResetEmail(email.trim());}),
    reauthenticateEmail:async password=>{
      if(signingIn)throw new AccountAuthError('AUTH_BUSY');signingIn=true;
      try{return await request(async()=>{
      const bridge=await requireNative(),before=account(await bridge.current());if(!before||!password)throw new AccountAuthError('AUTH_REQUIRED');
      const next=account(await bridge.reauthenticateEmail(password));if(!next||next.issuer!==before.issuer||next.subject!==before.subject)throw new AccountAuthError('AUTH_SESSION_STALE');return remember(next)!;
      });}finally{signingIn=false;}
    },
    linkGoogle:async()=>{
      if(signingIn)throw new AccountAuthError('AUTH_BUSY');signingIn=true;
      try{return remember(await request(async()=>{
        const bridge=await requireNative(),before=account(await bridge.current());if(!before||!before.emailVerified)throw new AccountAuthError('AUTH_EMAIL_UNVERIFIED');
        const next=account(await bridge.linkGoogle());if(!next||next.issuer!==before.issuer||next.subject!==before.subject){await bridge.signOut();remember(null);publish(null);throw new AccountAuthError('AUTH_ACCOUNT_CONFLICT');}return next;
      }))!;}finally{signingIn=false;}
    },
    signOut: async () => {
      ++generation;
      observedKey = null;
      publish(null); // Revoke local use synchronously, before SDK/network cleanup.
      try { if (native) await native.signOut(); } catch (error) { throw safeError(error); }
    },
    getIdToken: (forceRefresh = false) => request(async () => {
      const bridge=await requireNative(),read=()=>bridge.currentIdentity?bridge.currentIdentity():bridge.current(),current=account(await read());
      if(!current?.emailVerified)throw new AccountAuthError('AUTH_EMAIL_UNVERIFIED');
      const token = await bridge.getIdToken(forceRefresh);
      if (typeof token !== 'string' || !token || token.length > 16384) throw new AccountAuthError('AUTH_FAILED');
      const after=account(await read());if(!after?.emailVerified||after.issuer!==current.issuer||after.subject!==current.subject)throw new AccountAuthError('AUTH_SESSION_STALE');
      return token; // No token cache; Firebase SDK controls refresh/storage.
    }),
    onAuthChanged: listener => {
      listeners.add(listener);
      if (!unsubscribe && events) unsubscribe = events.subscribe(value => {
        try {
          const next = account(value), key = next ? JSON.stringify([next.issuer, next.subject]) : null;
          // Initial restoration may publish the same SDK user before current()
          // returns. Known account switches/logout invalidate old requests.
          if (key !== observedKey && (key === null || observedKey !== null) && (!signingIn || key === null)) ++generation;
          remember(next); publish(next);
        } catch { ++generation; observedKey = null; publish(null); }
      });
      return () => { listeners.delete(listener); if (!listeners.size) { unsubscribe?.(); unsubscribe = undefined; } };
    },
  };
}

/** Lazy import allows offline tests without evaluating React Native. */
export function createNativeFirebaseAuthProvider(options:{observe?:boolean}={}): AuthProvider {
  const rn = require('react-native') as typeof import('react-native');
  if (rn.Platform?.OS === 'ios') {
    const { getVeroryAuth, unwrapAuthStateEvent } = require('../../modules/verory-ios-native/src') as typeof import('../../modules/verory-ios-native/src');
    const iosNative = getVeroryAuth();
    if (!iosNative) return createFirebaseAuthProvider();
    if (options.observe === false) return createFirebaseAuthProvider(iosNative);
    return createFirebaseAuthProvider(iosNative, {
      subscribe: listener => {
        const subscription = iosNative.addListener('AccountAuthStateChanged', payload => {
          listener(unwrapAuthStateEvent(payload));
        });
        return () => subscription.remove();
      },
    });
  }
  const native = rn.NativeModules?.AccountAuth as NativeAccountAuth | undefined;
  if (!native) return createFirebaseAuthProvider();
  if(options.observe===false)return createFirebaseAuthProvider(native);
  return createFirebaseAuthProvider(native, { subscribe: listener => {
    const subscription = new rn.NativeEventEmitter(rn.NativeModules.AccountAuth)
      .addListener('AccountAuthStateChanged', listener);
    return () => subscription.remove();
  } });
}
