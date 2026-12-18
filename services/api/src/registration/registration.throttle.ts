import { Injectable } from '@nestjs/common';

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 10 * 60 * 1000;

// In-memory, per process: the smallest control against automated sign-ups until a shared store
// or CAPTCHA is chosen. Keyed on the client IP Express resolved (see trust-proxy.ts).
@Injectable()
export class RegistrationThrottle {
  private readonly attempts = new Map<string, number[]>();

  constructor(private readonly now: () => number = Date.now) {}

  allow(ip: string): boolean {
    const now = this.now();
    this.sweep(now);
    const recent = this.attempts.get(ip) ?? [];
    if (recent.length >= MAX_ATTEMPTS) return false;
    recent.push(now);
    this.attempts.set(ip, recent);
    return true;
  }

  // Drops expired entries so the map cannot grow without bound.
  private sweep(now: number): void {
    for (const [ip, times] of this.attempts) {
      const live = times.filter((t) => now - t < WINDOW_MS);
      if (live.length === 0) this.attempts.delete(ip);
      else this.attempts.set(ip, live);
    }
  }
}
