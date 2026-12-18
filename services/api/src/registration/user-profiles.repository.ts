import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.module';
import { EmailInUseError } from './registration.errors';

export interface NewProfile {
  identityId: string;
  email: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: 'female' | 'male';
  termsAcceptedAt: Date;
}

export interface UserProfilesRepository {
  existsByEmail(email: string): Promise<boolean>;
  // Throws EmailInUseError on a unique violation (23505).
  insert(profile: NewProfile): Promise<{ id: string }>;
}

export const USER_PROFILES_REPOSITORY = 'USER_PROFILES_REPOSITORY';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class PgUserProfilesRepository implements UserProfilesRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async existsByEmail(email: string): Promise<boolean> {
    const result = await this.pool.query(
      'SELECT 1 FROM user_profiles WHERE lower(email) = lower($1)',
      [email],
    );
    return result.rows.length > 0;
  }

  async insert(p: NewProfile): Promise<{ id: string }> {
    try {
      const result = await this.pool.query<{ id: string }>(
        `INSERT INTO user_profiles
           (identity_id, email, first_name, last_name, date_of_birth, gender, terms_accepted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [p.identityId, p.email, p.firstName, p.lastName, p.dateOfBirth, p.gender, p.termsAcceptedAt],
      );
      return result.rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) throw new EmailInUseError();
      throw error;
    }
  }
}
