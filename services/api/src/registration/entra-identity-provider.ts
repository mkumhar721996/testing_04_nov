import type { IdentityProvider } from './identity-provider';
import { EmailInUseError, IdentityUnavailableError } from './registration.errors';

export interface EntraConfig {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  // Verified domain used for the user principal name (the sign-in name in Entra).
  userDomain: string;
}

const GRAPH = 'https://graph.microsoft.com/v1.0';

// Creates users through Microsoft Graph with the app's client-credentials token. The password is
// only placed in the Graph request body; it is never kept, logged or put in an error message.
export class EntraIdentityProvider implements IdentityProvider {
  constructor(
    private readonly config: EntraConfig,
    private readonly http: typeof fetch = fetch,
  ) {}

  private async token(): Promise<string> {
    const { tenantId, clientId, clientSecret } = this.config;
    const res = await this.http(
      `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret,
          scope: 'https://graph.microsoft.com/.default',
        }).toString(),
      },
    );
    const body = (await res.json().catch(() => null)) as { access_token?: string } | null;
    if (!res.ok || !body?.access_token) {
      throw new IdentityUnavailableError(`Entra token request failed (${res.status})`);
    }
    return body.access_token;
  }

  async createUser(input: {
    email: string;
    password: string;
    displayName: string;
  }): Promise<{ identityId: string }> {
    const accessToken = await this.token();
    const local = input.email.toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
    const res = await this.http(`${GRAPH}/users`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountEnabled: true,
        displayName: input.displayName,
        mail: input.email,
        mailNickname: local,
        userPrincipalName: `${local}@${this.config.userDomain}`,
        passwordProfile: { forceChangePasswordNextSignIn: false, password: input.password },
      }),
    });
    const body = (await res.json().catch(() => null)) as {
      id?: string;
      error?: { code?: string };
    } | null;
    if (res.status === 409 || body?.error?.code === 'ObjectConflict') throw new EmailInUseError();
    if (!res.ok || !body?.id) {
      throw new IdentityUnavailableError(`Entra user creation failed (${res.status})`);
    }
    return { identityId: body.id };
  }

  async deleteUser(identityId: string): Promise<void> {
    const accessToken = await this.token();
    const res = await this.http(`${GRAPH}/users/${encodeURIComponent(identityId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok && res.status !== 404) {
      throw new IdentityUnavailableError(`Entra user deletion failed (${res.status})`);
    }
  }
}
