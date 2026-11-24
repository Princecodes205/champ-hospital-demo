-- 0012_add_pharmacist_role.sql
-- Add the pharmacist role to the user_role enum.
-- NOTE: This must run in its own transaction/migration because Postgres does
-- not allow using a new enum value in the same transaction that adds it.

ALTER TYPE user_role ADD VALUE 'pharmacist';

NOTIFY pgrst, 'reload schema';
