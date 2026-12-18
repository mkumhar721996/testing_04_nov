import { describe, expect, it, vi } from 'vitest';
import { EntraIdentityProvider } from './entra-identity-provider';
import { EmailInUseError, IdentityUnavailableError, createIdentityProvider } from './identity-provider';
import { InMemoryIdentityProvider } from './in-memory-identity-provider';

const config = {
  tenantId: 'tenant-1',
  clientId: 'client-1',
  clientSecret: 'fake-client-secret',
  userDomain: 'users.example.com',
};
const input = { email: 'jane@company.com', password: 'Password1', displayName: 'Jane Doe' };

const json = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('EntraIdentityProvider', () => {
  it('gets a client-credentials token, creates the user and returns the object id', async () => {
    const fetchMock = vi.fn((url: string) =>
      String(url).includes('/oauth2/v2.0/token')
        ? json(200, { access_token: 'fake-token' })
        : json(201, { id: 'object-1' }),
    );
    const provider = new EntraIdentityProvider(config, fetchMock as unknown as typeof fetch);
    await expect(provider.createUser(input)).resolves.toEqual({ identityId: 'object-1' });
    const [graphUrl, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(graphUrl).toBe('https://graph.microsoft.com/v1.0/users');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer fake-token');
    const body = JSON.parse(init.body as string);
    expect(body.passwordProfile.password).toBe('Password1');
    expect(body.mail).toBe('jane@company.com');
  });

  it('maps a Graph conflict to EmailInUseError', async () => {
    const fetchMock = vi.fn((url: string) =>
      String(url).includes('/token')
        ? json(200, { access_token: 'fake-token' })
        : json(400, { error: { code: 'ObjectConflict' } }),
    );
    const provider = new EntraIdentityProvider(config, fetchMock as unknown as typeof fetch);
    await expect(provider.createUser(input)).rejects.toBeInstanceOf(EmailInUseError);
  });

  it('throws for other failures without leaking the password', async () => {
    const fetchMock = vi.fn((url: string) =>
      String(url).includes('/token')
        ? json(200, { access_token: 'fake-token' })
        : json(500, { error: { code: 'Boom' } }),
    );
    const provider = new EntraIdentityProvider(config, fetchMock as unknown as typeof fetch);
    const error = await provider.createUser(input).catch((e: Error) => e);
    expect(error).toBeInstanceOf(IdentityUnavailableError);
    expect(String((error as Error).message)).not.toContain('Password1');
  });

  it('deletes a user by object id', async () => {
    const fetchMock = vi.fn((url: string) =>
      String(url).includes('/token') ? json(200, { access_token: 'fake-token' }) : Promise.resolve(new Response(null, { status: 204 })),
    );
    const provider = new EntraIdentityProvider(config, fetchMock as unknown as typeof fetch);
    await provider.deleteUser('object-1');
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('https://graph.microsoft.com/v1.0/users/object-1');
    expect(init.method).toBe('DELETE');
  });
});

describe('createIdentityProvider', () => {
  it('uses the in-memory provider only when NODE_ENV=test and TEST_AUTH=1', () => {
    expect(createIdentityProvider({ NODE_ENV: 'test', TEST_AUTH: '1' })).toBeInstanceOf(
      InMemoryIdentityProvider,
    );
  });

  it('uses Entra when configured', () => {
    expect(
      createIdentityProvider({
        ENTRA_TENANT_ID: 't',
        ENTRA_CLIENT_ID: 'c',
        ENTRA_CLIENT_SECRET: 's',
        ENTRA_USER_DOMAIN: 'users.example.com',
      }),
    ).toBeInstanceOf(EntraIdentityProvider);
  });

  it('fails closed when nothing is configured', async () => {
    const provider = createIdentityProvider({});
    await expect(provider.createUser(input)).rejects.toBeInstanceOf(IdentityUnavailableError);
  });
});
