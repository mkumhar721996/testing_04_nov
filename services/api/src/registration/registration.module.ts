import { Module } from '@nestjs/common';
import { IDENTITY_PROVIDER, createIdentityProvider } from './identity-provider';
import { RegistrationController } from './registration.controller';
import { RegistrationService } from './registration.service';
import { RegistrationThrottle } from './registration.throttle';
import { PgUserProfilesRepository, USER_PROFILES_REPOSITORY } from './user-profiles.repository';

@Module({
  controllers: [RegistrationController],
  providers: [
    RegistrationService,
    // Factory: the constructor's clock parameter is a test seam Nest cannot resolve by type.
    { provide: RegistrationThrottle, useFactory: () => new RegistrationThrottle() },
    { provide: IDENTITY_PROVIDER, useFactory: () => createIdentityProvider() },
    { provide: USER_PROFILES_REPOSITORY, useClass: PgUserProfilesRepository },
  ],
  exports: [RegistrationService],
})
export class RegistrationModule {}
