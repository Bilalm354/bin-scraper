-- Whether each text reached the phone, and our own errors for 30 days.
-- Only adds empty columns and one table; existing rows are unchanged.
BEGIN;

ALTER TABLE public.notification_logs
  ADD COLUMN IF NOT EXISTS delivery_status text,
  ADD COLUMN IF NOT EXISTS delivery_checked_at timestamp;

CREATE TABLE IF NOT EXISTS public.app_errors (
  id serial PRIMARY KEY,
  message text NOT NULL,
  detail text,
  user_id integer REFERENCES public.users (id) ON DELETE CASCADE,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_errors_created_idx
  ON public.app_errors (created_at);

ALTER TABLE public.app_errors ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.app_errors FROM %I', r);
      EXECUTE format('REVOKE ALL ON SEQUENCE public.app_errors_id_seq FROM %I', r);
    END IF;
  END LOOP;
END $$;

COMMIT;
