import {
  Body,
  ConflictException,
  Controller,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Req,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EmailInUseError, IdentityUnavailableError } from './registration.errors';
import { RegistrationService } from './registration.service';
import { RegistrationThrottle } from './registration.throttle';
import { validateRegistration } from './registration.validation';

export const EMAIL_IN_USE_MESSAGE =
  'This email address is already in use. Use a different address or log in.';

// Public: the caller is a visitor, so there is no AuthGuard.
@Controller('auth')
export class RegistrationController {
  private readonly logger = new Logger(RegistrationController.name);

  constructor(
    @Inject(RegistrationService) private readonly service: RegistrationService,
    @Inject(RegistrationThrottle) private readonly throttle: RegistrationThrottle,
  ) {}

  @Post('register')
  async register(@Req() req: { ip?: string }, @Body() body: unknown): Promise<{ id: string }> {
    if (!this.throttle.allow(req.ip ?? 'unknown')) {
      this.logger.warn(`Registration throttled for client ${req.ip ?? 'unknown'}`);
      throw new HttpException(
        { message: 'Too many sign-up attempts. Try again later.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const result = validateRegistration(body);
    if (!result.ok) throw new UnprocessableEntityException({ errors: result.errors });
    try {
      return await this.service.register(result.value);
    } catch (error) {
      if (error instanceof EmailInUseError) {
        throw new ConflictException({ errors: { email: EMAIL_IN_USE_MESSAGE } });
      }
      if (error instanceof IdentityUnavailableError) {
        // Cause only (status codes from the identity provider); never the password or email.
        this.logger.error(`Registration failed: identity provider unavailable: ${error.message}`);
        throw new ServiceUnavailableException('Registration is unavailable. Try again later.');
      }
      throw error;
    }
  }
}
