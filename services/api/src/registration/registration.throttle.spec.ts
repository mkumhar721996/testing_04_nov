import { describe, expect, it } from 'vitest';
import { RegistrationThrottle } from './registration.throttle';

describe('RegistrationThrottle', () => {
  it('refuses the 11th attempt from one IP inside 10 minutes', () => {
    const throttle = new RegistrationThrottle();
    for (let i = 0; i < 10; i++) expect(throttle.allow('1.2.3.4')).toBe(true);
    expect(throttle.allow('1.2.3.4')).toBe(false);
  });

  it('does not affect a different IP', () => {
    const throttle = new RegistrationThrottle();
    for (let i = 0; i < 11; i++) throttle.allow('1.2.3.4');
    expect(throttle.allow('5.6.7.8')).toBe(true);
  });

  it('allows attempts again once the window has passed', () => {
    let now = 0;
    const throttle = new RegistrationThrottle(() => now);
    for (let i = 0; i < 11; i++) throttle.allow('1.2.3.4');
    now = 10 * 60 * 1000 + 1;
    expect(throttle.allow('1.2.3.4')).toBe(true);
  });
});
