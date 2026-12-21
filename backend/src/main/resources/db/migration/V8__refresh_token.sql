-- Refresh tokens for native clients (the mobile app), which cannot use the web's httpOnly cookie.
-- Like auth_token, only the SHA-256 hash is stored. Tokens rotate on every refresh; all tokens
-- issued from one login share a family_id so a replayed (already rotated) token revokes the
-- whole family (reuse detection).
CREATE TABLE refresh_token (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    family_id         uuid NOT NULL,
    token_hash        varchar(64) NOT NULL UNIQUE,
    expires_at        timestamptz NOT NULL,   -- sliding: moves forward on each rotation
    family_expires_at timestamptz NOT NULL,   -- absolute cap for the login session
    used_at           timestamptz,            -- set when rotated
    revoked_at        timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_token_family ON refresh_token(family_id);
CREATE INDEX idx_refresh_token_user ON refresh_token(user_id);

-- A password change (reset or otherwise) signs every native client out.
CREATE FUNCTION revoke_refresh_tokens_on_password_change() RETURNS trigger AS $$
BEGIN
    UPDATE refresh_token SET revoked_at = now()
     WHERE user_id = NEW.id AND revoked_at IS NULL;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_revoke_refresh_tokens
    AFTER UPDATE OF password_hash ON app_user
    FOR EACH ROW
    WHEN (OLD.password_hash IS DISTINCT FROM NEW.password_hash)
    EXECUTE FUNCTION revoke_refresh_tokens_on_password_change();
