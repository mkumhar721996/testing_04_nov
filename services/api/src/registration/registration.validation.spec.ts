import { describe, expect, it } from 'vitest';
import { validateRegistration } from './registration.validation';

const valid = {
  firstName: 'Maya',
  lastName: 'Okafor',
  email: 'maya@company.com',
  emailConfirmation: 'maya@company.com',
  password: 'Password1',
  dateOfBirth: '1990-05-17',
  gender: 'female',
  termsAccepted: true,
};
const today = new Date('2026-12-18T00:00:00Z');

describe('validateRegistration', () => {
  it('accepts a valid body and normalises it', () => {
    const r = validateRegistration(
      { ...valid, firstName: ' Maya ', email: ' Maya@Company.com ' },
      today,
    );
    expect(r).toEqual({ ok: true, value: valid });
  });

  it('rejects a non-object body', () => {
    expect(validateRegistration(null, today).ok).toBe(false);
  });

  it.each([
    ['firstName', 'Enter your first name.'],
    ['lastName', 'Enter your last name.'],
    ['email', 'Enter your email address.'],
    ['emailConfirmation', 'Re-enter your email address.'],
    ['password', 'Enter a password.'],
  ])('requires %s', (field, message) => {
    const r = validateRegistration({ ...valid, [field]: '' }, today);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[field as keyof typeof r.errors]).toBe(message);
  });

  it('requires gender and date of birth', () => {
    expect(validateRegistration({ ...valid, gender: undefined }, today)).toEqual({
      ok: false,
      errors: { gender: 'Select a gender.' },
    });
    expect(validateRegistration({ ...valid, dateOfBirth: '' }, today)).toEqual({
      ok: false,
      errors: { dateOfBirth: 'Select your day, month and year of birth.' },
    });
  });

  it('rejects impossible and future dates and unknown genders', () => {
    expect(validateRegistration({ ...valid, dateOfBirth: '2021-02-30' }, today).ok).toBe(false);
    expect(validateRegistration({ ...valid, dateOfBirth: '2027-01-01' }, today).ok).toBe(false);
    expect(validateRegistration({ ...valid, gender: 'other' }, today).ok).toBe(false);
  });

  it('rejects a malformed email', () => {
    const r = validateRegistration({ ...valid, email: 'nope', emailConfirmation: 'nope' }, today);
    expect(r).toEqual({
      ok: false,
      errors: { email: 'Enter an email address like name@company.com.' },
    });
  });

  it('names the unmet password rule', () => {
    const pw = (password: string) => {
      const r = validateRegistration({ ...valid, password }, today);
      return r.ok ? null : r.errors.password;
    };
    expect(pw('short1A')).toBe('Password must be at least 8 characters.');
    expect(pw('lowercase1')).toBe('Password needs at least one uppercase letter.');
    expect(pw('NoNumbers')).toBe('Password needs at least one number.');
  });

  it('flags an email confirmation that differs, ignoring case', () => {
    expect(validateRegistration({ ...valid, emailConfirmation: 'other@x.com' }, today)).toEqual({
      ok: false,
      errors: { emailConfirmation: "The email addresses don't match. Check both and try again." },
    });
    expect(validateRegistration({ ...valid, emailConfirmation: 'MAYA@company.com' }, today).ok).toBe(
      true,
    );
  });

  it('requires the terms to be accepted', () => {
    for (const termsAccepted of [false, undefined, 'true']) {
      expect(validateRegistration({ ...valid, termsAccepted }, today)).toEqual({
        ok: false,
        errors: { terms: 'Accept the Terms and Privacy Policy to create your account.' },
      });
    }
  });
});
