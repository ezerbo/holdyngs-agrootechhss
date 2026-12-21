-- Seed: admin user, thresholds, crops, initial price.
-- NOTE: password_hash below is BCrypt for "admin1234" — change in production.

-- Admin user (BCrypt hash of 'admin1234')
INSERT INTO app_user (id, name, email, phone, password_hash, role, email_verified_at)
VALUES ('00000000-0000-0000-0000-0000000000a1',
        'Admin', 'admin@holdyngsagrootechhss.com', '+22670000000',
        '$2a$10$7EqJtq98hPqEX7fNZaFWoOa2m2i5b9m6mVc4b0m1oT1kF7mQ2xX6y',
        'ADMIN', now());

-- Agronomic thresholds (DEFAULT VALUES — to be validated by a partner agronomist)
INSERT INTO threshold (element, unit, low_max, acceptable_max, direction, optimal_min, optimal_max) VALUES
 ('PH',       '',      5.5, 7.5, 'RANGE',  6.0, 7.5),
 ('CARBON',   'g/kg',  6,   12,  'HIGHER', NULL, NULL),
 ('N',        'g/kg',  0.7, 1.0, 'HIGHER', NULL, NULL),
 ('P',        'mg/kg', 10,  15,  'HIGHER', NULL, NULL),
 ('K',        'mg/kg', 90,  120, 'HIGHER', NULL, NULL),
 ('SALINITY', 'dS/m',  0.5, 1.0, 'LOWER',  NULL, NULL),
 ('MOISTURE', '%',     15,  30,  'RANGE',  15,  30);

-- Crop catalogue (Sahel / Burkina Faso), grouped by category
INSERT INTO crop (name, category, needs_json) VALUES
 ('Sorghum',   'CEREAL', '{"phMin":5.5,"phMax":8.0,"water":"LOW","tempMinC":20,"tempMaxC":35}'),
 ('Millet',    'CEREAL', '{"phMin":5.5,"phMax":7.5,"water":"LOW","tempMinC":20,"tempMaxC":35}'),
 ('Maize',     'CEREAL', '{"phMin":5.8,"phMax":7.0,"water":"MODERATE","tempMinC":18,"tempMaxC":33}'),
 ('Rice',      'CEREAL', '{"phMin":5.0,"phMax":6.5,"water":"HIGH","tempMinC":20,"tempMaxC":35}'),
 ('Cowpea',    'LEGUME', '{"phMin":5.5,"phMax":7.5,"water":"LOW","tempMinC":20,"tempMaxC":35}'),
 ('Groundnut', 'LEGUME', '{"phMin":5.5,"phMax":7.0,"water":"MODERATE","tempMinC":20,"tempMaxC":33}'),
 ('Soybean',   'LEGUME', '{"phMin":6.0,"phMax":7.0,"water":"MODERATE","tempMinC":20,"tempMaxC":32}'),
 ('Onion',     'MARKET_GARDEN', '{"phMin":6.0,"phMax":7.0,"water":"HIGH","tempMinC":13,"tempMaxC":30}'),
 ('Tomato',    'MARKET_GARDEN', '{"phMin":6.0,"phMax":6.8,"water":"HIGH","tempMinC":18,"tempMaxC":30}'),
 ('Cabbage',   'MARKET_GARDEN', '{"phMin":6.0,"phMax":7.5,"water":"HIGH","tempMinC":15,"tempMaxC":25}'),
 ('Mango',     'FRUIT', '{"phMin":5.5,"phMax":7.5,"water":"MODERATE","tempMinC":20,"tempMaxC":38}'),
 ('Cashew',    'FRUIT', '{"phMin":5.0,"phMax":6.5,"water":"LOW","tempMinC":20,"tempMaxC":38}'),
 ('Citrus',    'FRUIT', '{"phMin":6.0,"phMax":7.5,"water":"MODERATE","tempMinC":15,"tempMaxC":35}');

-- Initial price (admin can change it at runtime; every change appends a new row)
INSERT INTO analysis_price (amount_fcfa, currency, set_by_user_id, note)
VALUES (15000, 'XOF', '00000000-0000-0000-0000-0000000000a1', 'Initial launch price');
