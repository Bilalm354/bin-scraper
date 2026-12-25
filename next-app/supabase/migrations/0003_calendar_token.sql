-- Private calendar link (/cal/<token>.ics). Additive and safe to re-run.
-- Kept apart from manage_token so sharing a calendar never grants access to
-- the reminder page, and so it can be reset on its own.
-- Apply BEFORE deploying code that reads the column.

BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS calendar_token text;

CREATE UNIQUE INDEX IF NOT EXISTS users_calendar_token_uidx
  ON public.users (calendar_token);

COMMIT;
