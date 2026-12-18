import { renderHook, act } from '@testing-library/react';
import { landAfterSignIn, navigate, rememberPostLoginPath, usePath } from './navigate';

describe('navigate', () => {
  afterEach(() => {
    sessionStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('changes the path and re-renders usePath', () => {
    const { result } = renderHook(() => usePath());
    expect(result.current).toBe('/');
    act(() => navigate('/register'));
    expect(window.location.pathname).toBe('/register');
    expect(result.current).toBe('/register');
  });

  it('uses the stored post-login path once, then clears it', () => {
    rememberPostLoginPath('/pages/new');
    landAfterSignIn();
    expect(window.location.pathname).toBe('/pages/new');
    expect(sessionStorage.getItem('post-login-path')).toBeNull();
    window.history.pushState({}, '', '/dashboard');
    landAfterSignIn();
    expect(window.location.pathname).toBe('/dashboard');
  });

  it('goes home from /register when nothing is stored', () => {
    window.history.pushState({}, '', '/register');
    landAfterSignIn();
    expect(window.location.pathname).toBe('/');
  });

  it('leaves any other path alone', () => {
    window.history.pushState({}, '', '/items/d-1');
    landAfterSignIn();
    expect(window.location.pathname).toBe('/items/d-1');
  });
});
