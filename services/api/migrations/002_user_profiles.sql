-- The registered person's profile. The password lives only in Entra ID (ADR-0020).
CREATE TABLE user_profiles (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id       text NOT NULL,
  email             text NOT NULL,
  first_name        text NOT NULL CHECK (length(btrim(first_name)) BETWEEN 1 AND 100),
  last_name         text NOT NULL CHECK (length(btrim(last_name)) BETWEEN 1 AND 100),
  date_of_birth     date NOT NULL,
  gender            text NOT NULL CHECK (gender IN ('female','male')),
  terms_accepted_at timestamptz NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX user_profiles_email_key ON user_profiles (lower(email));
