import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import LoginScreen from '../src/screens/LoginScreen';
import RegisterScreen from '../src/screens/RegisterScreen';
import AccountScreen from '../src/screens/AccountScreen';
import { pair } from './helpers/fakeServer';
import { renderApp, router } from './helpers/renderApp';

beforeEach(() => jest.clearAllMocks());

describe('LoginScreen', () => {
  it('is in French by default and signs in with the cookieless endpoint', async () => {
    const { srv, ctx } = await renderApp(<LoginScreen />, {
      signedIn: false,
      routes: { 'POST /api/auth/token': () => ({ body: pair() }) },
    });
    expect(screen.getAllByText('Se connecter').length).toBeGreaterThan(0);
    await fireEvent.changeText(screen.getByTestId('login-email'), ' Awa@Example.com ');
    await fireEvent.changeText(screen.getByTestId('login-password'), 'secret123');
    await fireEvent.press(screen.getByTestId('login-submit'));
    await waitFor(() => expect(router().replace).toHaveBeenCalledWith('/'));
    expect(srv.calls.find(c => c.path === '/api/auth/token')?.body).toEqual({ email: 'awa@example.com', password: 'secret123' });
    expect(ctx().status).toBe('signedIn');
  });

  it('shows a translated error for wrong credentials', async () => {
    await renderApp(<LoginScreen />, {
      signedIn: false,
      routes: { 'POST /api/auth/token': () => ({ status: 401, body: { status: 401, message: 'Invalid credentials' } }) },
    });
    await fireEvent.changeText(screen.getByTestId('login-email'), 'a@b.co');
    await fireEvent.changeText(screen.getByTestId('login-password'), 'nope-nope');
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByText('E-mail ou mot de passe incorrect.')).toBeTruthy();
  });

  it('sends a password-reset email for the typed address', async () => {
    const { srv } = await renderApp(<LoginScreen />, {
      signedIn: false,
      routes: { 'POST /api/auth/forgot-password': () => ({ status: 204 }) },
    });
    await fireEvent.press(screen.getByTestId('forgot-password'));
    expect(await screen.findByText(/Saisissez votre adresse e-mail/)).toBeTruthy();
    expect(srv.calls.some(c => c.path === '/api/auth/forgot-password')).toBe(false);
    await fireEvent.changeText(screen.getByTestId('login-email'), 'Awa@Example.com');
    await fireEvent.press(screen.getByTestId('forgot-password'));
    expect(await screen.findByTestId('forgot-sent')).toBeTruthy();
    expect(srv.calls.find(c => c.path === '/api/auth/forgot-password')?.body).toEqual({ email: 'awa@example.com' });
  });

  it('switches to English', async () => {
    await renderApp(<LoginScreen />, { signedIn: false });
    await fireEvent.press(screen.getByTestId('lang-en'));
    expect((await screen.findAllByText('Sign in')).length).toBeGreaterThan(0);
    expect(screen.getByText('No account yet?')).toBeTruthy();
  });
});

describe('RegisterScreen', () => {
  const fill = async (phone: string) => {
    await fireEvent.changeText(screen.getByTestId('reg-name'), 'Awa');
    await fireEvent.changeText(screen.getByTestId('reg-email'), 'awa@example.com');
    await fireEvent.changeText(screen.getByTestId('reg-phone'), phone);
    await fireEvent.changeText(screen.getByTestId('reg-password'), 'secret123');
    await fireEvent.press(screen.getByTestId('reg-submit'));
  };

  it('requires an African phone number before calling the API', async () => {
    const { srv } = await renderApp(<RegisterScreen />, { signedIn: false });
    await fill('+33 6 12 34 56 78');
    expect(await screen.findByText('Le numéro doit être celui d’un pays africain.')).toBeTruthy();
    expect(srv.calls.some(c => c.path.startsWith('/api/auth/token'))).toBe(false);
  });

  it('registers with an E.164 number, the app language, and no cookie flow', async () => {
    const { srv } = await renderApp(<RegisterScreen />, {
      signedIn: false,
      routes: { 'POST /api/auth/token/register': () => ({ body: pair({ emailVerified: false }) }) },
    });
    await fireEvent.press(screen.getByTestId('dial-CI'));
    await fill('07 07 12 34 56');
    await waitFor(() => expect(router().replace).toHaveBeenCalledWith('/'));
    expect(srv.calls.find(c => c.path === '/api/auth/token/register')?.body).toEqual({
      name: 'Awa', email: 'awa@example.com', password: 'secret123', phone: '+2250707123456', preferredLocale: 'fr',
    });
  });

  it('explains a duplicate email', async () => {
    await renderApp(<RegisterScreen />, {
      signedIn: false,
      routes: { 'POST /api/auth/token/register': () => ({ status: 409, body: { status: 409, message: 'Email already registered' } }) },
    });
    await fill('70 12 34 56');
    expect(await screen.findByText('Cette adresse e-mail est déjà utilisée.')).toBeTruthy();
  });
});

describe('AccountScreen', () => {
  it('shows the verification state, resends the email and re-checks it', async () => {
    let verified = false;
    const { srv } = await renderApp(<AccountScreen />, {
      me: { emailVerified: false },
      routes: {
        'GET /api/auth/me': () => ({ body: { email: 'awa@example.com', role: 'CUSTOMER', emailVerified: verified } }),
        'POST /api/auth/resend-verification': () => ({ status: 200 }),
      },
    });
    expect(await screen.findByTestId('verify-banner')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('verify-resend'));
    expect(await screen.findByText('E-mail envoyé. Pensez à vérifier vos indésirables.')).toBeTruthy();
    expect(srv.calls.find(c => c.path === '/api/auth/resend-verification')?.body).toEqual({ email: 'awa@example.com' });

    verified = true;
    await fireEvent.press(screen.getByTestId('verify-check'));
    expect(await screen.findByTestId('verified')).toBeTruthy();
    expect(screen.queryByTestId('verify-banner')).toBeNull();
  });

  it('syncs a language change to the account (drives emails and the PDF)', async () => {
    const { srv } = await renderApp(<AccountScreen />);
    await fireEvent.press(screen.getByTestId('lang-en'));
    await waitFor(() => expect(srv.calls.some(c => c.method === 'PATCH' && c.body?.preferredLocale === 'en')).toBe(true));
    expect(await screen.findByText('My account')).toBeTruthy();
  });
});
