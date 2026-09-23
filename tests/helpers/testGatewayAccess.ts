import { randomBytes } from 'crypto';
// Ephemeral synthetic credentials for local verification transport, never issued or committed tokens.
export const testGatewayAccess = { getAccessToken: async () => 'jmb_'+randomBytes(32).toString('base64url'), onAccessRejected: async () => {} };
