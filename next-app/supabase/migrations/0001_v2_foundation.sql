-- Idempotent, lossless foundation migration for Bin Day v2
-- Safe to run against existing production Supabase database.

BEGIN;

-- 1. Evolve users table without dropping any existing columns or data
ALTER TABLE public.users
  ALTER COLUMN "houseNumber" TYPE text USING "houseNumber"::text;

ALTER TABLE public.users
  ALTER COLUMN "houseNumber" SET DEFAULT '1';

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS council_slug text,
  ADD COLUMN IF NOT EXISTS uprn text,
  ADD COLUMN IF NOT EXISTS address_key text,
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamp,
  ADD COLUMN IF NOT EXISTS consent_given_at timestamp,
  ADD COLUMN IF NOT EXISTS unsubscribed_at timestamp,
  ADD COLUMN IF NOT EXISTS manage_token text,
  ADD COLUMN IF NOT EXISTS expected_weekday integer,
  ADD COLUMN IF NOT EXISTS updated_at timestamp NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_manage_token_key'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_manage_token_key UNIQUE (manage_token);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS users_address_key_idx ON public.users (address_key);
CREATE INDEX IF NOT EXISTS users_council_slug_idx ON public.users (council_slug);
CREATE INDEX IF NOT EXISTS users_active_idx ON public.users (is_active);

-- 2. Normalized upcoming collections cache (shared across neighbours at same address_key)
CREATE TABLE IF NOT EXISTS public.upcoming_collections (
  id serial PRIMARY KEY,
  address_key text NOT NULL,
  council_slug text NOT NULL,
  collection_date date NOT NULL,
  bin_types text[] NOT NULL,
  source text NOT NULL,
  fetched_at timestamp NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS upcoming_collections_addr_date_uidx
  ON public.upcoming_collections (address_key, collection_date);
CREATE INDEX IF NOT EXISTS upcoming_collections_date_idx
  ON public.upcoming_collections (collection_date);

-- 3. Recurrence rules for CAPTCHA-gated / deterministic councils (e.g. Boston)
CREATE TABLE IF NOT EXISTS public.recurrence_rules (
  id serial PRIMARY KEY,
  address_key text NOT NULL,
  council_slug text NOT NULL,
  bin_type text NOT NULL,
  anchor_date date NOT NULL,
  interval_days integer NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recurrence_rules_address_key_idx
  ON public.recurrence_rules (address_key);
CREATE INDEX IF NOT EXISTS recurrence_rules_council_slug_idx
  ON public.recurrence_rules (council_slug);

-- 4. Bank holiday overrides for council schedule shifts
CREATE TABLE IF NOT EXISTS public.holiday_overrides (
  id serial PRIMARY KEY,
  council_slug text NOT NULL,
  original_date date NOT NULL,
  revised_date date NOT NULL,
  bin_type text,
  reason text,
  verified_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS holiday_overrides_council_orig_idx
  ON public.holiday_overrides (council_slug, original_date);

-- 5. Notification logs with DB-level live deduplication per (user_id, collection_date)
CREATE TABLE IF NOT EXISTS public.notification_logs (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  collection_date date NOT NULL,
  report_token text NOT NULL UNIQUE,
  message text NOT NULL,
  mode text NOT NULL,
  status text NOT NULL,
  segments integer NOT NULL DEFAULT 1,
  provider_message_id text,
  error text,
  sent_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_logs_user_date_idx
  ON public.notification_logs (user_id, collection_date);

CREATE UNIQUE INDEX IF NOT EXISTS notification_logs_live_sent_unique
  ON public.notification_logs (user_id, collection_date)
  WHERE status = 'sent' AND mode = 'live';

-- 6. User inaccuracy feedback reports
CREATE TABLE IF NOT EXISTS public.feedback_reports (
  id serial PRIMARY KEY,
  notification_log_id integer REFERENCES public.notification_logs(id) ON DELETE SET NULL,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  council_slug text,
  collection_date date,
  category text NOT NULL,
  note text,
  github_issue_url text,
  resolved_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_reports_user_idx
  ON public.feedback_reports (user_id);

-- 7. SMS OTP verifications for public sign-up
CREATE TABLE IF NOT EXISTS public.sms_verifications (
  id serial PRIMARY KEY,
  phone_hash text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamp NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  verified_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sms_verifications_phone_created_idx
  ON public.sms_verifications (phone_hash, created_at);

-- 8. Sync health audit log
CREATE TABLE IF NOT EXISTS public.sync_runs (
  id serial PRIMARY KEY,
  address_key text NOT NULL,
  council_slug text NOT NULL,
  provider text NOT NULL,
  status text NOT NULL,
  error text,
  duration_ms integer,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sync_runs_council_created_idx
  ON public.sync_runs (council_slug, created_at);

-- 9. Supabase RLS lockdown: prevent public PostgREST anon/authenticated access
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'upcoming_collections',
    'recurrence_rules',
    'holiday_overrides',
    'notification_logs',
    'feedback_reports',
    'sms_verifications',
    'sync_runs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon', tbl);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM authenticated', tbl);
    END IF;
  END LOOP;
END $$;

COMMIT;
