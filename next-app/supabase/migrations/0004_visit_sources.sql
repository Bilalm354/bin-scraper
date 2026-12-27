-- How people find the site. Visits are anonymous: no IP address, no user ID and
-- no link to a sign-up. Users only gain empty columns; existing rows are unchanged.
BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS signup_source text,
  ADD COLUMN IF NOT EXISTS signup_referrer text,
  ADD COLUMN IF NOT EXISTS signup_landing_path text,
  ADD COLUMN IF NOT EXISTS heard_from text;

CREATE TABLE IF NOT EXISTS public.site_visits (
  id serial PRIMARY KEY,
  source text NOT NULL,
  referrer_host text,
  landing_path text NOT NULL,
  device text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_visits_created_idx
  ON public.site_visits (created_at);

ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.site_visits FROM %I', r);
      EXECUTE format('REVOKE ALL ON SEQUENCE public.site_visits_id_seq FROM %I', r);
    END IF;
  END LOOP;
END $$;

COMMIT;
