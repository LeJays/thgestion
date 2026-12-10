CREATE TABLE IF NOT EXISTS local_sessions (
  token_hash text PRIMARY KEY,
  email text NOT NULL REFERENCES local_users(email) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
