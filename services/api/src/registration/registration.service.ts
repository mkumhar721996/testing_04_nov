import { Inject, Injectable } from '@nestjs/common';
import { IDENTITY_PROVIDER, IdentityProvider } from './identity-provider';
import { EmailInUseError } from './registration.errors';
import type { RegistrationInput } from './registration.validation';
import { USER_PROFILES_REPOSITORY, UserProfilesRepository } from './user-profiles.repository';

@Injectable()
export class RegistrationService {
  constructor(
    @Inject(IDENTITY_PROVIDER) private readonly identity: IdentityProvider,
    @Inject(USER_PROFILES_REPOSITORY) private readonly profiles: UserProfilesRepository,
  ) {}

  // Throws EmailInUseError when the address is taken; nothing is created in that case.
  async register(input: RegistrationInput): Promise<{ id: string }> {
    if (await this.profiles.existsByEmail(input.email)) throw new EmailInUseError();

    const { identityId } = await this.identity.createUser({
      email: input.email,
      password: input.password,
      displayName: `${input.firstName} ${input.lastName}`,
    });

    try {
      return await this.profiles.insert({
        identityId,
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        termsAcceptedAt: new Date(),
      });
    } catch (error) {
      // Undo the Entra user so the two stores do not drift apart.
      await this.identity.deleteUser(identityId).catch(() => undefined);
      throw error;
    }
  }
}
