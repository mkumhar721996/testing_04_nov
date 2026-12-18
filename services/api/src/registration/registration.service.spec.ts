import { describe, expect, it } from 'vitest';
import { EmailInUseError, IdentityProvider } from './identity-provider';
import { InMemoryIdentityProvider } from './in-memory-identity-provider';
import { InMemoryUserProfilesRepository } from './in-memory-user-profiles.repository.fake';
import { RegistrationService } from './registration.service';
import type { RegistrationInput } from './registration.validation';

const valid: RegistrationInput = {
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@company.com',
  emailConfirmation: 'jane@company.com',
  password: 'Password1',
  dateOfBirth: '1990-05-17',
  gender: 'female',
  termsAccepted: true,
};

function setup(identity: IdentityProvider = new InMemoryIdentityProvider()) {
  const repo = new InMemoryUserProfilesRepository();
  return { identity, repo, service: new RegistrationService(identity, repo) };
}

describe('RegistrationService', () => {
  it('creates the Entra user and saves a profile without the password', async () => {
    const { service, repo, identity } = setup();
    const { id } = await service.register(valid);
    expect(id).toBeTruthy();
    expect((identity as InMemoryIdentityProvider).created).toHaveLength(1);
    expect(repo.rows).toHaveLength(1);
    expect(JSON.stringify(repo.rows)).not.toContain('Password1');
    expect(repo.rows[0].termsAcceptedAt).toBeInstanceOf(Date);
  });

  it('refuses an email that is already registered, ignoring case, and creates nothing', async () => {
    const { service, repo, identity } = setup();
    await service.register(valid);
    await expect(service.register({ ...valid, email: 'Jane@Company.com' })).rejects.toBeInstanceOf(
      EmailInUseError,
    );
    expect((identity as InMemoryIdentityProvider).created).toHaveLength(1);
    expect(repo.rows).toHaveLength(1);
  });

  it('maps an Entra duplicate to the same refusal', async () => {
    const identity: IdentityProvider = {
      createUser: async () => {
        throw new EmailInUseError();
      },
      deleteUser: async () => undefined,
    };
    const { service, repo } = setup(identity);
    await expect(service.register(valid)).rejects.toBeInstanceOf(EmailInUseError);
    expect(repo.rows).toHaveLength(0);
  });

  it('deletes the Entra user when saving the profile fails', async () => {
    const { service, repo, identity } = setup();
    repo.insert = async () => {
      throw new Error('db down');
    };
    await expect(service.register(valid)).rejects.toThrow('db down');
    expect((identity as InMemoryIdentityProvider).created).toHaveLength(0);
  });
});
