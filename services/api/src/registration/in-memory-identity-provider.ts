import { randomUUID } from 'node:crypto';
import type { IdentityProvider } from './identity-provider';
import { EmailInUseError } from './registration.errors';

// Used only when NODE_ENV=test and TEST_AUTH=1. It keeps the address, never the password.
export class InMemoryIdentityProvider implements IdentityProvider {
  readonly created: { identityId: string; email: string }[] = [];

  async createUser(input: { email: string; password: string; displayName: string }) {
    const email = input.email.toLowerCase();
    if (this.created.some((u) => u.email === email)) throw new EmailInUseError();
    const identityId = randomUUID();
    this.created.push({ identityId, email });
    return { identityId };
  }

  async deleteUser(identityId: string): Promise<void> {
    const index = this.created.findIndex((u) => u.identityId === identityId);
    if (index >= 0) this.created.splice(index, 1);
  }
}
