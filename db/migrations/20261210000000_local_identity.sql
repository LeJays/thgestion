CREATE TABLE IF NOT EXISTS local_users (
  email text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS local_password_resets (
  token_hash text PRIMARY KEY,
  email text NOT NULL REFERENCES local_users(email) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
