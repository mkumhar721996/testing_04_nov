import { EntraIdentityProvider } from './entra-identity-provider';
import { InMemoryIdentityProvider } from './in-memory-identity-provider';

import { IdentityUnavailableError } from './registration.errors';

export { EmailInUseError, IdentityUnavailableError } from './registration.errors';

export const IDENTITY_PROVIDER = 'IDENTITY_PROVIDER';

// The password is passed straight through to Entra ID: it is never stored or logged (ADR-0020).
export interface IdentityProvider {
  // Returns the Entra object id. Throws EmailInUseError when Entra already has the address.
  createUser(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<{ identityId: string }>;
  deleteUser(identityId: string): Promise<void>;
}

// Fail closed until the ENTRA_* settings are supplied: registration answers 503.
const unavailable: IdentityProvider = {
  createUser: async () => {
    throw new IdentityUnavailableError('identity provider is not configured');
  },
  deleteUser: async () => {
    throw new IdentityUnavailableError('identity provider is not configured');
  },
};

// TEST_AUTH=1 is honoured only when NODE_ENV=test; it is never read in production.
export function createIdentityProvider(env: NodeJS.ProcessEnv = process.env): IdentityProvider {
  if (env.NODE_ENV === 'test' && env.TEST_AUTH === '1') return new InMemoryIdentityProvider();
  const { ENTRA_TENANT_ID, ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET, ENTRA_USER_DOMAIN } = env;
  if (ENTRA_TENANT_ID && ENTRA_CLIENT_ID && ENTRA_CLIENT_SECRET && ENTRA_USER_DOMAIN) {
    return new EntraIdentityProvider({
      tenantId: ENTRA_TENANT_ID,
      clientId: ENTRA_CLIENT_ID,
      clientSecret: ENTRA_CLIENT_SECRET,
      userDomain: ENTRA_USER_DOMAIN,
    });
  }
  return unavailable;
}
