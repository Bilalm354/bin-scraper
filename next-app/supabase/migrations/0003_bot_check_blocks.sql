-- One row per sign-up attempt stopped by the bot check. Only the time is kept:
-- no phone number, IP address or browser details.
BEGIN;

CREATE TABLE IF NOT EXISTS public.bot_check_blocks (
  id serial PRIMARY KEY,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bot_check_blocks_created_idx
  ON public.bot_check_blocks (created_at);

ALTER TABLE public.bot_check_blocks ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.bot_check_blocks FROM %I', r);
      EXECUTE format('REVOKE ALL ON SEQUENCE public.bot_check_blocks_id_seq FROM %I', r);
    END IF;
  END LOOP;
END $$;

COMMIT;
