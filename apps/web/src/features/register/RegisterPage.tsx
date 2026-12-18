import { useState, type FormEvent, type ReactNode } from 'react';
import { register } from '../../api/register';
import { navigate, rememberPostLoginPath } from '../auth/navigate';
import { useSession } from '../auth/SessionProvider';
import { validateRegistration, type FieldErrors, type RegistrationField, type RegistrationValues } from './validate';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MIN_YEAR = 1910;
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
const CREATE_PAGE_PATH = '/pages/new';
const PASSWORD_FIELD_NAME: RegistrationField = 'password';
const PASSWORD_INPUT_ID = 'reg-password';

const EMPTY: RegistrationValues = {
  firstName: '',
  lastName: '',
  email: '',
  emailConfirmation: '',
  password: '',
  day: '',
  month: '',
  year: '',
  gender: '',
  termsAccepted: false,
};

// The error field each value belongs to.
const FIELD_OF: Record<keyof RegistrationValues, RegistrationField> = {
  firstName: 'firstName',
  lastName: 'lastName',
  email: 'email',
  emailConfirmation: 'emailConfirmation',
  password: PASSWORD_FIELD_NAME,
  day: 'dateOfBirth',
  month: 'dateOfBirth',
  year: 'dateOfBirth',
  gender: 'gender',
  termsAccepted: 'terms',
};

// Where focus goes for a field with an error.
const FOCUS_ID: Record<RegistrationField, string> = {
  firstName: 'reg-first',
  lastName: 'reg-last',
  email: 'reg-email',
  emailConfirmation: 'reg-email2',
  password: PASSWORD_INPUT_ID,
  dateOfBirth: 'reg-day',
  gender: 'reg-gender-female',
  terms: 'reg-terms',
};
const FIELD_ORDER = Object.keys(FOCUS_ID) as RegistrationField[];

type Banner = 'fields' | 'retry' | null;

export function RegisterPage() {
  const { announceRegistered } = useSession();
  const [values, setValues] = useState<RegistrationValues>(EMPTY);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const [serverErrors, setServerErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<Banner>(null);
  const [busy, setBusy] = useState(false);

  const errors: FieldErrors = { ...clientErrors, ...serverErrors };
  const years = Array.from({ length: new Date().getFullYear() - MIN_YEAR + 1 }, (_, i) => new Date().getFullYear() - i);

  // An error goes away as soon as its field passes its check; a server error as soon as it is edited.
  const change = (patch: Partial<RegistrationValues>) => {
    const next = { ...values, ...patch };
    const now = validateRegistration(next);
    setValues(next);
    setClientErrors((prev) => {
      const kept: FieldErrors = {};
      for (const key of Object.keys(prev) as RegistrationField[]) {
        if (now[key]) kept[key] = now[key];
      }
      return kept;
    });
    setServerErrors((prev) => {
      const kept = { ...prev };
      for (const key of Object.keys(patch) as (keyof RegistrationValues)[]) delete kept[FIELD_OF[key]];
      return kept;
    });
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setServerErrors({});
    const found = validateRegistration(values);
    setClientErrors(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) {
      document.getElementById(FOCUS_ID[first])?.focus();
      return;
    }
    setBusy(true);
    const result = await register(values);
    setBusy(false);
    if (result.kind === 'ok') {
      announceRegistered();
      navigate('/');
    } else if (result.kind === 'fields') {
      setServerErrors(result.errors);
      setBanner('fields');
    } else {
      setBanner('retry');
    }
  };

  const invalid = (field: RegistrationField) =>
    errors[field] ? { 'aria-invalid': true as const, 'aria-describedby': `reg-${field}-err` } : {};
  const cls = (base: string, field: RegistrationField) => (errors[field] ? `${base} is-invalid` : base);
  const fieldError = (field: RegistrationField): ReactNode =>
    errors[field] && (
      <p className="field-error" id={`reg-${field}-err`} role="alert">
        {errors[field]}
      </p>
    );

  return (
    <div className="reg-page">
      <header className="reg-header">
        <strong className="reg-logo">Bounteous Testing</strong>
        <button className="btn btn-secondary" type="button" onClick={() => navigate('/')}>
          Log in
        </button>
      </header>

      <main className="reg-main">
        <div className="stack-lg reg-intro">
          <h2>Bounteous Testing helps you track defects and test runs with your team.</h2>
          <div className="reg-image" role="img" aria-label="Illustration of team members connected across a map">
            <svg viewBox="0 0 320 200" aria-hidden="true" focusable="false">
              <g stroke="var(--color-border-strong)" strokeWidth="2" fill="none">
                <path d="M60 60 L150 110 L250 50 M150 110 L90 160 M150 110 L260 150" />
              </g>
              <g fill="var(--color-primary)">
                <circle cx="60" cy="60" r="14" />
                <circle cx="150" cy="110" r="18" />
                <circle cx="250" cy="50" r="14" />
                <circle cx="90" cy="160" r="12" />
                <circle cx="260" cy="150" r="12" />
              </g>
            </svg>
          </div>
        </div>

        <form className="card stack reg-panel" onSubmit={onSubmit} noValidate>
          <h1>Sign up</h1>
          <p className="field-hint">It's free and always will be. All fields are required.</p>
          {banner && (
            <div className="alert alert-danger" role="alert">
              {banner === 'fields'
                ? 'We could not create your account. Check the highlighted fields and try again.'
                : "We couldn't create your account. Try again in a moment."}
            </div>
          )}
          <div className="reg-row">
            <div className="field">
              <label htmlFor="reg-first">First name</label>
              <input
                id="reg-first"
                className={cls('input', 'firstName')}
                placeholder="Maya"
                autoComplete="given-name"
                value={values.firstName}
                onChange={(e) => change({ firstName: e.target.value })}
                {...invalid('firstName')}
              />
              {fieldError('firstName')}
            </div>
            <div className="field">
              <label htmlFor="reg-last">Last name</label>
              <input
                id="reg-last"
                className={cls('input', 'lastName')}
                placeholder="Okafor"
                autoComplete="family-name"
                value={values.lastName}
                onChange={(e) => change({ lastName: e.target.value })}
                {...invalid('lastName')}
              />
              {fieldError('lastName')}
            </div>
          </div>
          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              className={cls('input', 'email')}
              type="email"
              placeholder="Your email address"
              autoComplete="email"
              value={values.email}
              onChange={(e) => change({ email: e.target.value })}
              {...invalid('email')}
            />
            {fieldError('email')}
          </div>
          <div className="field">
            <label htmlFor="reg-email2">Re-enter email</label>
            <input
              id="reg-email2"
              className={cls('input', 'emailConfirmation')}
              type="email"
              placeholder="Re-enter email address"
              autoComplete="off"
              value={values.emailConfirmation}
              onChange={(e) => change({ emailConfirmation: e.target.value })}
              {...invalid('emailConfirmation')}
            />
            {fieldError('emailConfirmation')}
          </div>
          <div className="field">
            <label htmlFor="reg-password">New password</label>
            <input
              id="reg-password"
              className={cls('input', 'password')}
              type="password"
              placeholder="New password"
              autoComplete="new-password"
              value={values.password}
              onChange={(e) => change({ password: e.target.value })}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? 'reg-password-hint reg-password-err' : 'reg-password-hint'}
            />
            <p className="field-hint" id="reg-password-hint">
              At least 8 characters, one uppercase letter and one number.
            </p>
            {fieldError('password')}
          </div>
          <div className="field">
            <span className="field-label" id="reg-dob-label">
              Date of birth
            </span>
            <div
              className="reg-dob"
              role="group"
              aria-labelledby="reg-dob-label"
              aria-describedby={errors.dateOfBirth ? 'reg-dateOfBirth-err' : undefined}
            >
              <div className="field">
                <label htmlFor="reg-day">Day</label>
                <select
                  id="reg-day"
                  className={cls('select', 'dateOfBirth')}
                  value={values.day}
                  onChange={(e) => change({ day: e.target.value })}
                  aria-invalid={errors.dateOfBirth ? true : undefined}
                >
                  <option value="">Day</option>
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="reg-month">Month</label>
                <select
                  id="reg-month"
                  className={cls('select', 'dateOfBirth')}
                  value={values.month}
                  onChange={(e) => change({ month: e.target.value })}
                  aria-invalid={errors.dateOfBirth ? true : undefined}
                >
                  <option value="">Month</option>
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="reg-year">Year</label>
                <select
                  id="reg-year"
                  className={cls('select', 'dateOfBirth')}
                  value={values.year}
                  onChange={(e) => change({ year: e.target.value })}
                  aria-invalid={errors.dateOfBirth ? true : undefined}
                >
                  <option value="">Year</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {fieldError('dateOfBirth')}
          </div>
          <div
            className="field"
            role="radiogroup"
            aria-labelledby="reg-gender-label"
            aria-describedby={errors.gender ? 'reg-gender-err' : undefined}
          >
            <span className="field-label" id="reg-gender-label">
              Gender
            </span>
            <div className="reg-choices">
              {(['female', 'male'] as const).map((gender) => (
                <label className="reg-choice" key={gender}>
                  <input
                    id={`reg-gender-${gender}`}
                    className={cls('radio', 'gender')}
                    type="radio"
                    name="gender"
                    value={gender}
                    checked={values.gender === gender}
                    onChange={() => change({ gender })}
                    aria-invalid={errors.gender ? true : undefined}
                  />
                  {gender === 'female' ? 'Female' : 'Male'}
                </label>
              ))}
            </div>
            {fieldError('gender')}
          </div>
          <div className="field">
            <div className="reg-terms">
              <input
                id="reg-terms"
                className={cls('checkbox', 'terms')}
                type="checkbox"
                checked={values.termsAccepted}
                onChange={(e) => change({ termsAccepted: e.target.checked })}
                {...invalid('terms')}
              />
              <label htmlFor="reg-terms">
                I agree to the <a href="#terms" onClick={(e) => e.preventDefault()}>Terms</a> and have read the{' '}
                <a href="#privacy" onClick={(e) => e.preventDefault()}>Privacy Policy</a>.
              </label>
            </div>
            {fieldError('terms')}
          </div>
          <button className="btn btn-primary btn-lg reg-btn" type="submit" disabled={busy}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" /> Creating account…
              </>
            ) : (
              'Create account'
            )}
          </button>
          <hr className="divider" />
          <a
            className="reg-link"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              rememberPostLoginPath(CREATE_PAGE_PATH);
              navigate('/');
            }}
          >
            Create a Page
          </a>
        </form>
      </main>
    </div>
  );
}
