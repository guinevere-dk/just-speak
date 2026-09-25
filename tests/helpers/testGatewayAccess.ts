import { randomBytes } from 'crypto';
import { AI_DATA_DISCLOSURE_VERSION } from '../../src/config/aiDataDisclosure';
// Ephemeral synthetic credentials for local verification transport, never issued or committed tokens.
export const testGatewayAccess = { getAccessToken: async () => 'jmb_'+randomBytes(32).toString('base64url'), onAccessRejected: async () => {}, getAcknowledgedDisclosureVersion: async () => AI_DATA_DISCLOSURE_VERSION };
