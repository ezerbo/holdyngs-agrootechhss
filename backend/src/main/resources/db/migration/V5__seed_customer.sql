-- Demo customer, alongside the administrator seeded in V2/V4.
--
-- email_verified_at is set on purpose: launching an analysis is gated on a confirmed
-- address, so without it this account could sign in but not actually be used to walk
-- the flow. CHANGE OR REMOVE THIS ACCOUNT BEFORE ANY DEPLOYMENT.
--
-- Password: 'customer1234' (BCrypt, generated with the application's own encoder).
INSERT INTO app_user (id, name, email, phone, password_hash, role, preferred_locale, email_verified_at)
VALUES ('00000000-0000-0000-0000-0000000000c1',
        'Awa Traoré',
        'customer@holdyngsagrootechhss.com',
        '+22670000001',
        '$2a$10$wFjvZU6uzjs57iK/ITc/MeA1GB8HkZy7HtKEsUnCGW7YKaPCczZQS',
        'CUSTOMER', 'fr', now())
ON CONFLICT (email) DO NOTHING;
