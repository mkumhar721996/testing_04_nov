import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SessionProvider, useSession } from '../auth/SessionProvider';
import { RegisterPage } from './RegisterPage';

function Probe() {
  return <p data-testid="notice">{useSession().notice ?? 'none'}</p>;
}

const mount = () =>
  render(
    <SessionProvider>
      <RegisterPage />
      <Probe />
    </SessionProvider>,
  );

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fillValid({ terms = true, dob = true, gender = true } = {}) {
  type('First name', 'Maya');
  type('Last name', 'Okafor');
  type('Email', 'maya@company.com');
  type('Re-enter email', 'maya@company.com');
  type('New password', 'Password1');
  if (dob) {
    type('Day', '7');
    type('Month', '5');
    type('Year', '1990');
  }
  if (gender) fireEvent.click(screen.getByLabelText('Female'));
  if (terms) fireEvent.click(screen.getByLabelText(/I agree to the/));
}

const create = () => screen.getByRole('button', { name: /Create account|Creating account/ });
const respond = (status: number, body: unknown = {}) =>
  vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));

describe('RegisterPage', () => {
  beforeEach(() => window.history.pushState({}, '', '/register'));
  afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('shows every sign-up field (AC1)', () => {
    mount();
    expect(screen.getByRole('heading', { name: 'Sign up' })).toBeInTheDocument();
    for (const label of ['First name', 'Last name', 'Email', 'Re-enter email', 'New password']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole('group', { name: 'Date of birth' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Gender' })).toBeInTheDocument();
    expect(screen.getByLabelText(/I agree to the/)).toBeInTheDocument();
  });

  it('asks for an empty date of birth and gender without calling the API (AC2)', () => {
    const f = respond(201);
    vi.stubGlobal('fetch', f);
    mount();
    fillValid({ dob: false, gender: false });
    fireEvent.click(create());
    expect(screen.getByText('Select your day, month and year of birth.')).toBeInTheDocument();
    expect(screen.getByText('Select a gender.')).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
  });

  it('asks for the terms when everything else is valid (AC3)', () => {
    const f = respond(201);
    vi.stubGlobal('fetch', f);
    mount();
    fillValid({ terms: false });
    fireEvent.click(create());
    expect(
      screen.getByText('Accept the Terms and Privacy Policy to create your account.'),
    ).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
  });

  it('clears a field error once its value is corrected and keeps the others (AC4)', () => {
    vi.stubGlobal('fetch', respond(201));
    mount();
    fireEvent.click(create());
    expect(screen.getByText('Enter your first name.')).toBeInTheDocument();
    expect(screen.getByLabelText('First name')).toHaveAttribute('aria-invalid', 'true');
    type('First name', 'Maya');
    expect(screen.queryByText('Enter your first name.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('First name')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('Enter your last name.')).toBeInTheDocument();
  });

  it('focuses the first invalid control', () => {
    mount();
    fireEvent.click(create());
    expect(screen.getByLabelText('First name')).toHaveFocus();
  });

  it('submits again when Create account is pressed after a failed attempt (AC5)', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 500 }))
      .mockResolvedValueOnce(new Response('{"id":"p-1"}', { status: 201 }));
    vi.stubGlobal('fetch', f);
    mount();
    fillValid();
    fireEvent.click(create());
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't create your account");
    fireEvent.click(create());
    await waitFor(() => expect(f).toHaveBeenCalledTimes(2));
  });

  it('shows a server email error under Email, then clears it on edit (AC9, AC4)', async () => {
    const message = 'This email address is already in use. Use a different address or log in.';
    vi.stubGlobal('fetch', respond(409, { errors: { email: message } }));
    mount();
    fillValid();
    fireEvent.click(create());
    const emailField = screen.getByLabelText('Email').closest('.field') as HTMLElement;
    expect(await within(emailField).findByText(message)).toBeInTheDocument();
    expect(screen.getByText(/We could not create your account/)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/register');
    type('Email', 'other@company.com');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it('shows the unmet password rule under the password and does not call the API (AC10)', () => {
    const f = respond(201);
    vi.stubGlobal('fetch', f);
    mount();
    fillValid();
    type('New password', 'NoNumbers');
    fireEvent.click(create());
    const message = screen.getByText('Password needs at least one number.');
    expect(screen.getByLabelText('New password').getAttribute('aria-describedby')).toContain(message.id);
    expect(f).not.toHaveBeenCalled();
  });

  it('shows a mismatch on the email confirmation and does not call the API (AC11)', () => {
    const f = respond(201);
    vi.stubGlobal('fetch', f);
    mount();
    fillValid();
    type('Re-enter email', 'other@company.com');
    fireEvent.click(create());
    const field = screen.getByLabelText('Re-enter email').closest('.field') as HTMLElement;
    expect(within(field).getByText(/don't match/)).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
    // Changing Email so that it matches clears the confirmation error too.
    type('Email', 'other@company.com');
    expect(within(field).queryByText(/don't match/)).not.toBeInTheDocument();
  });

  it.each([
    ['First name', 'Enter your first name.'],
    ['Last name', 'Enter your last name.'],
    ['Email', 'Enter your email address.'],
    ['Re-enter email', 'Re-enter your email address.'],
    ['New password', 'Enter a password.'],
  ])('asks for %s when it is the only empty field (AC12)', (label, message) => {
    const f = respond(201);
    vi.stubGlobal('fetch', f);
    mount();
    fillValid();
    type(label, '');
    fireEvent.click(create());
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(f).not.toHaveBeenCalled();
  });

  it('sends the user to the sign-in page with a notice after registering (AC13)', async () => {
    const f = respond(201, { id: 'p-1' });
    vi.stubGlobal('fetch', f);
    mount();
    fillValid();
    fireEvent.click(create());
    await waitFor(() => expect(screen.getByTestId('notice')).toHaveTextContent('registered'));
    expect(window.location.pathname).toBe('/');
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('disables the button and says so while the request runs', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    mount();
    fillValid();
    fireEvent.click(create());
    expect(screen.getByRole('button', { name: /Creating account/ })).toBeDisabled();
  });

  it('remembers /pages/new and opens the sign-in page from Create a Page (AC7)', () => {
    mount();
    fireEvent.click(screen.getByRole('link', { name: 'Create a Page' }));
    expect(sessionStorage.getItem('post-login-path')).toBe('/pages/new');
    expect(window.location.pathname).toBe('/');
  });

  it('opens the sign-in page from the header Log in button', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(window.location.pathname).toBe('/');
  });
});
