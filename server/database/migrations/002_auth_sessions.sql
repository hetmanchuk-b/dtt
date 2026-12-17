-- Retain rotated identifiers until expiry so a racing logout can revoke the
-- whole browser-session family, including a newly issued cookie it has not seen.
CREATE TABLE auth_sessions (
  id uuid PRIMARY KEY,
  family_id uuid NOT NULL,
  revoked boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_sessions_expiry_idx ON auth_sessions(expires_at);
CREATE INDEX auth_sessions_family_idx ON auth_sessions(family_id);
