export type RegistrationField =
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'emailConfirmation'
  | 'password'
  | 'dateOfBirth'
  | 'gender'
  | 'terms';
export type FieldErrors = Partial<Record<RegistrationField, string>>;
export interface RegistrationInput {
  firstName: string;
  lastName: string;
  email: string;
  emailConfirmation: string;
  password: string;
  dateOfBirth: string;
  gender: 'female' | 'male';
  termsAccepted: true;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME = 100;
const MAX_EMAIL = 254;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

function passwordError(password: string): string | null {
  if (!password) return 'Enter a password.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Z]/.test(password)) return 'Password needs at least one uppercase letter.';
  if (!/\d/.test(password)) return 'Password needs at least one number.';
  return null;
}

function isPastCalendarDate(value: string, today: Date): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return false;
  }
  return value <= today.toISOString().slice(0, 10);
}

export function validateRegistration(
  body: unknown,
  today: Date = new Date(),
): { ok: true; value: RegistrationInput } | { ok: false; errors: FieldErrors } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: FieldErrors = {};

  const firstName = text(b.firstName);
  const lastName = text(b.lastName);
  const email = text(b.email).toLowerCase();
  const emailConfirmation = text(b.emailConfirmation).toLowerCase();
  const password = typeof b.password === 'string' ? b.password : '';
  const dateOfBirth = text(b.dateOfBirth);

  if (!firstName) errors.firstName = 'Enter your first name.';
  else if (firstName.length > MAX_NAME) errors.firstName = 'First name must be 100 characters or fewer.';
  if (!lastName) errors.lastName = 'Enter your last name.';
  else if (lastName.length > MAX_NAME) errors.lastName = 'Last name must be 100 characters or fewer.';

  if (!email) errors.email = 'Enter your email address.';
  else if (!EMAIL_PATTERN.test(email) || email.length > MAX_EMAIL) {
    errors.email = 'Enter an email address like name@company.com.';
  }

  if (!emailConfirmation) errors.emailConfirmation = 'Re-enter your email address.';
  else if (emailConfirmation !== email) {
    errors.emailConfirmation = "The email addresses don't match. Check both and try again.";
  }

  const pwError = passwordError(password);
  if (pwError) errors.password = pwError;

  if (!isPastCalendarDate(dateOfBirth, today)) {
    errors.dateOfBirth = 'Select your day, month and year of birth.';
  }
  if (b.gender !== 'female' && b.gender !== 'male') errors.gender = 'Select a gender.';
  if (b.termsAccepted !== true) {
    errors.terms = 'Accept the Terms and Privacy Policy to create your account.';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      firstName,
      lastName,
      email,
      emailConfirmation,
      password,
      dateOfBirth,
      gender: b.gender as 'female' | 'male',
      termsAccepted: true,
    },
  };
}
