import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDENTITY_PROVIDER, IdentityUnavailableError } from './identity-provider';
import { InMemoryIdentityProvider } from './in-memory-identity-provider';
import { InMemoryUserProfilesRepository } from './in-memory-user-profiles.repository.fake';
import { RegistrationController } from './registration.controller';
import { RegistrationService } from './registration.service';
import { RegistrationThrottle } from './registration.throttle';
import { USER_PROFILES_REPOSITORY } from './user-profiles.repository';

const valid = {
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@company.com',
  emailConfirmation: 'jane@company.com',
  password: 'Password1',
  dateOfBirth: '1990-05-17',
  gender: 'female',
  termsAccepted: true,
};

let app: INestApplication;
let repo: InMemoryUserProfilesRepository;
let identity: InMemoryIdentityProvider;

async function build(overrides: { identity?: unknown } = {}) {
  repo = new InMemoryUserProfilesRepository();
  identity = new InMemoryIdentityProvider();
  const module = await Test.createTestingModule({
    controllers: [RegistrationController],
    providers: [
      RegistrationService,
      RegistrationThrottle,
      { provide: USER_PROFILES_REPOSITORY, useValue: repo },
      { provide: IDENTITY_PROVIDER, useValue: overrides.identity ?? identity },
    ],
  }).compile();
  app = module.createNestApplication();
  await app.init();
}

beforeEach(() => build());
afterEach(() => app.close());

describe('POST /auth/register', () => {
  it('registers a valid body with no sign-in and answers 201 with the profile id', async () => {
    const res = await request(app.getHttpServer()).post('/auth/register').send(valid).expect(201);
    expect(res.body.id).toBeTruthy();
    expect(repo.rows).toHaveLength(1);
  });

  it('answers 422 with field errors when terms are not accepted and does not register', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ ...valid, termsAccepted: false })
      .expect(422);
    expect(res.body.errors.terms).toContain('Accept the Terms');
    expect(repo.rows).toHaveLength(0);
  });

  it.each(['firstName', 'lastName', 'email', 'emailConfirmation', 'password'])(
    'answers 422 when %s is empty',
    async (field) => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ ...valid, [field]: '' })
        .expect(422);
      expect(res.body.errors[field]).toBeTruthy();
      expect(repo.rows).toHaveLength(0);
    },
  );

  it('answers 409 with an email field error for an address already registered', async () => {
    await request(app.getHttpServer()).post('/auth/register').send(valid).expect(201);
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ ...valid, email: 'Jane@Company.com', emailConfirmation: 'Jane@Company.com' })
      .expect(409);
    expect(res.body.errors.email).toContain('already in use');
    expect(repo.rows).toHaveLength(1);
  });

  it('answers 429 after 10 attempts from one client', async () => {
    for (let i = 0; i < 10; i++) {
      await request(app.getHttpServer()).post('/auth/register').send({}).expect(422);
    }
    await request(app.getHttpServer()).post('/auth/register').send({}).expect(429);
  });

  it('answers 503 when the identity provider is unavailable', async () => {
    await app.close();
    await build({
      identity: {
        createUser: vi.fn(async () => {
          throw new IdentityUnavailableError();
        }),
        deleteUser: vi.fn(),
      },
    });
    await request(app.getHttpServer()).post('/auth/register').send(valid).expect(503);
  });
});
