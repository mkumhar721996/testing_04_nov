import { useSyncExternalStore } from 'react';

// No router is installed: screens are chosen from window.location.pathname.
const POST_LOGIN_KEY = 'post-login-path';

export function navigate(path: string): void {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
};

// Re-renders the caller whenever navigate() or the browser's back/forward changes the path.
export function usePath(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname);
}

// Where to go once the visitor has signed in (used by Create a Page).
export function rememberPostLoginPath(path: string): void {
  sessionStorage.setItem(POST_LOGIN_KEY, path);
}

// Called as sign-in starts: the remembered path is used once; /register has no signed-in view, so
// it goes home; any other path (a deep link) is kept.
export function landAfterSignIn(): void {
  const stored = sessionStorage.getItem(POST_LOGIN_KEY);
  if (stored) {
    sessionStorage.removeItem(POST_LOGIN_KEY);
    navigate(stored);
  } else if (window.location.pathname === '/register') {
    navigate('/');
  }
}
