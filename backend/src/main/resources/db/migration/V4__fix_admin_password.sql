-- The hash seeded in V2 was not a valid BCrypt digest of 'admin1234', so the seeded
-- administrator could never sign in. V2 is left untouched to keep its Flyway checksum;
-- this migration repairs the row.
-- Generated with the application's own BCryptPasswordEncoder. CHANGE IT IN PRODUCTION.
UPDATE app_user
   SET password_hash = '$2a$10$nxaxqvwbfd8ZcofbvMMo6un2RewMepKxcY96.MFie0G8B1mPjjHTm'
 WHERE email = 'admin@holdyngsagrootechhss.com';
