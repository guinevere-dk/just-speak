import { GatewayError } from '../ai/contracts/gatewayError';
export type BetaAccessStatus = 'not_configured' | 'configured' | 'invalid' | 'revoked';
interface NativeCredentials {
  getToken(): Promise<string | null>;
  saveToken(token: string): Promise<void>;
  getStatus(): Promise<BetaAccessStatus>;
  markInvalid(status: 'invalid'|'revoked'): Promise<void>;
  clearToken(): Promise<void>;
}
function native(): NativeCredentials | undefined { return require('react-native').NativeModules?.BetaCredentials; }
export const betaCredentialStore = {
  async getToken(): Promise<string | null> { try { return await native()?.getToken() ?? null; } catch { throw new GatewayError('AUTH_INVALID'); } },
  async getStatus(): Promise<BetaAccessStatus> { try { return await native()?.getStatus() ?? 'not_configured'; } catch { return 'invalid'; } },
  async saveToken(token: string): Promise<void> {
    if (!/^jmb_[A-Za-z0-9_-]{43}$/.test(token)) throw new GatewayError('AUTH_INVALID');
    const module=native(); if (!module) throw new GatewayError('INTERNAL_ERROR');
    try { await module.saveToken(token); } catch { throw new GatewayError('INTERNAL_ERROR'); }
  },
  async markInvalid(status: 'invalid'|'revoked') { try { await native()?.markInvalid(status); } catch { /* Only status metadata; never store the token elsewhere. */ } },
  async clearToken() { try { await native()?.clearToken(); } catch { throw new GatewayError('INTERNAL_ERROR'); } },
};
