import { validateRegistration, type RegistrationValues } from './validate';

const valid: RegistrationValues = {
  firstName: 'Maya',
  lastName: 'Okafor',
  email: 'maya@company.com',
  emailConfirmation: 'maya@company.com',
  password: 'Password1',
  day: '17',
  month: '5',
  year: '1990',
  gender: 'female',
  termsAccepted: true,
};

describe('validateRegistration', () => {
  it('has no errors for valid values', () => {
    expect(validateRegistration(valid)).toEqual({});
  });

  it.each([
    ['firstName', 'Enter your first name.'],
    ['lastName', 'Enter your last name.'],
    ['email', 'Enter your email address.'],
    ['emailConfirmation', 'Re-enter your email address.'],
    ['password', 'Enter a password.'],
  ] as const)('requires %s', (field, message) => {
    expect(validateRegistration({ ...valid, [field]: '' })[field]).toBe(message);
  });

  it('requires a full date of birth and a gender', () => {
    const errors = validateRegistration({ ...valid, day: '', gender: '' });
    expect(errors.dateOfBirth).toBe('Select your day, month and year of birth.');
    expect(errors.gender).toBe('Select a gender.');
  });

  it('rejects a date that does not exist', () => {
    expect(validateRegistration({ ...valid, day: '31', month: '2' }).dateOfBirth).toBeTruthy();
  });

  it('names the unmet password rule', () => {
    const pw = (password: string) => validateRegistration({ ...valid, password }).password;
    expect(pw('short1A')).toBe('Password must be at least 8 characters.');
    expect(pw('lowercase1')).toBe('Password needs at least one uppercase letter.');
    expect(pw('NoNumbers')).toBe('Password needs at least one number.');
  });

  it('flags a confirmation that does not match', () => {
    expect(validateRegistration({ ...valid, emailConfirmation: 'other@x.com' }).emailConfirmation).toBe(
      "The email addresses don't match. Check both and try again.",
    );
  });

  it('flags an invalid email and unaccepted terms', () => {
    expect(validateRegistration({ ...valid, email: 'nope', emailConfirmation: 'nope' }).email).toBe(
      'Enter an email address like name@company.com.',
    );
    expect(validateRegistration({ ...valid, termsAccepted: false }).terms).toBe(
      'Accept the Terms and Privacy Policy to create your account.',
    );
  });
});
