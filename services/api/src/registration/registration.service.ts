import { Inject, Injectable, Logger } from '@nestjs/common';
import { IDENTITY_PROVIDER, IdentityProvider } from './identity-provider';
import { EmailInUseError } from './registration.errors';
import type { RegistrationInput } from './registration.validation';
import { USER_PROFILES_REPOSITORY, UserProfilesRepository } from './user-profiles.repository';

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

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
      this.logger.warn(
        `Profile insert failed for identity ${identityId}; running compensating delete: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      await this.identity.deleteUser(identityId).catch((cleanupError: unknown) => {
        this.logger.error(
          `Orphaned identity ${identityId}: compensating delete failed`,
          cleanupError instanceof Error ? cleanupError.stack : undefined,
        );
      });
      throw error;
    }
  }
}
