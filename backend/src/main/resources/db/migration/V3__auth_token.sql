-- Single-use tokens for email verification and password reset.
-- Only the SHA-256 hash is stored, so a database leak cannot be replayed as a live link.
CREATE TABLE auth_token (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    token_hash varchar(64) NOT NULL UNIQUE,
    purpose    varchar(16) NOT NULL CHECK (purpose IN ('EMAIL_VERIFY','PASSWORD_RESET')),
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_auth_token_user ON auth_token(user_id, purpose);
CREATE INDEX idx_auth_token_expiry ON auth_token(expires_at);
