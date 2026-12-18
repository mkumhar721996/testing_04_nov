import { register } from './register';
import type { RegistrationValues } from '../features/register/validate';

const values: RegistrationValues = {
  firstName: 'Maya',
  lastName: 'Okafor',
  email: 'maya@company.com',
  emailConfirmation: 'maya@company.com',
  password: 'Password1',
  day: '7',
  month: '5',
  year: '1990',
  gender: 'female',
  termsAccepted: true,
};

describe('register', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (status: number, body: unknown = {}) => {
    const f = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
    vi.stubGlobal('fetch', f);
    return f;
  };

  it('posts the sign-up body with an ISO date of birth and returns ok on 201', async () => {
    const f = stub(201, { id: 'p-1' });
    expect(await register(values)).toEqual({ kind: 'ok' });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/auth\/register$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      firstName: 'Maya',
      lastName: 'Okafor',
      email: 'maya@company.com',
      emailConfirmation: 'maya@company.com',
      password: 'Password1',
      dateOfBirth: '1990-05-07',
      gender: 'female',
      termsAccepted: true,
    });
  });

  it('returns the field errors of a 409 and a 422', async () => {
    stub(409, { errors: { email: 'This email address is already in use.' } });
    expect(await register(values)).toEqual({
      kind: 'fields',
      errors: { email: 'This email address is already in use.' },
    });
    stub(422, { errors: { password: 'Password needs at least one number.' } });
    expect(await register(values)).toEqual({
      kind: 'fields',
      errors: { password: 'Password needs at least one number.' },
    });
  });

  it('reports a throttled attempt on 429', async () => {
    stub(429);
    expect(await register(values)).toEqual({ kind: 'throttled' });
  });

  it('reports an error on 5xx and when the network fails', async () => {
    stub(503);
    expect(await register(values)).toEqual({ kind: 'error' });
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down'))));
    expect(await register(values)).toEqual({ kind: 'error' });
  });
});
