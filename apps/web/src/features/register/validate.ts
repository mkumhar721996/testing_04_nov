// Browser copy of the Core API's registration rules (services/api/src/registration). The server
// re-checks everything; these checks only save the user a round trip.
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

export interface RegistrationValues {
  firstName: string;
  lastName: string;
  email: string;
  emailConfirmation: string;
  password: string;
  day: string;
  month: string;
  year: string;
  gender: '' | 'female' | 'male';
  termsAccepted: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function passwordError(password: string): string | undefined {
  if (!password) return 'Enter a password.';
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (!/[A-Z]/.test(password)) return 'Password needs at least one uppercase letter.';
  if (!/\d/.test(password)) return 'Password needs at least one number.';
  return undefined;
}

// "YYYY-MM-DD", or null when day, month and year do not make a real date.
export function dateOfBirthOf(values: Pick<RegistrationValues, 'day' | 'month' | 'year'>): string | null {
  const [day, month, year] = [Number(values.day), Number(values.month), Number(values.year)];
  if (!day || !month || !year) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

export function validateRegistration(values: RegistrationValues): FieldErrors {
  const errors: FieldErrors = {};
  const email = values.email.trim();
  const confirmation = values.emailConfirmation.trim();

  if (!values.firstName.trim()) errors.firstName = 'Enter your first name.';
  if (!values.lastName.trim()) errors.lastName = 'Enter your last name.';
  if (!email) errors.email = 'Enter your email address.';
  else if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter an email address like name@company.com.';
  if (!confirmation) errors.emailConfirmation = 'Re-enter your email address.';
  else if (confirmation.toLowerCase() !== email.toLowerCase()) {
    errors.emailConfirmation = "The email addresses don't match. Check both and try again.";
  }
  const password = passwordError(values.password);
  if (password) errors.password = password;
  if (!dateOfBirthOf(values)) errors.dateOfBirth = 'Select your day, month and year of birth.';
  if (!values.gender) errors.gender = 'Select a gender.';
  if (!values.termsAccepted) {
    errors.terms = 'Accept the Terms and Privacy Policy to create your account.';
  }
  return errors;
}
