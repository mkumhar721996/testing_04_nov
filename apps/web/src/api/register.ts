import { dateOfBirthOf, type FieldErrors, type RegistrationValues } from '../features/register/validate';

export type RegisterResult =
  | { kind: 'ok' }
  | { kind: 'fields'; errors: FieldErrors } // 409 and 422
  | { kind: 'throttled' } // 429
  | { kind: 'error' }; // 5xx or network

const base = (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? '/';

export async function register(values: RegistrationValues): Promise<RegisterResult> {
  try {
    const res = await fetch(`${base.replace(/\/$/, '')}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        emailConfirmation: values.emailConfirmation.trim(),
        password: values.password,
        dateOfBirth: dateOfBirthOf(values),
        gender: values.gender,
        termsAccepted: values.termsAccepted,
      }),
    });
    if (res.status === 201) return { kind: 'ok' };
    if (res.status === 429) return { kind: 'throttled' };
    if (res.status === 409 || res.status === 422) {
      const body = await res.json().catch(() => null);
      if (body?.errors && typeof body.errors === 'object') {
        return { kind: 'fields', errors: body.errors as FieldErrors };
      }
    }
    return { kind: 'error' };
  } catch {
    return { kind: 'error' };
  }
}
