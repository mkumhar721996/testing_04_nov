import { randomUUID } from 'node:crypto';
import { EmailInUseError } from './registration.errors';
import { NewProfile, UserProfilesRepository } from './user-profiles.repository';

// Test double that mirrors the SQL repository's rules (case-insensitive unique email).
export class InMemoryUserProfilesRepository implements UserProfilesRepository {
  rows: (NewProfile & { id: string })[] = [];

  private taken(email: string): boolean {
    return this.rows.some((r) => r.email.toLowerCase() === email.toLowerCase());
  }

  async existsByEmail(email: string): Promise<boolean> {
    return this.taken(email);
  }

  async insert(profile: NewProfile): Promise<{ id: string }> {
    if (this.taken(profile.email)) throw new EmailInUseError();
    const id = randomUUID();
    this.rows.push({ ...profile, id });
    return { id };
  }
}
