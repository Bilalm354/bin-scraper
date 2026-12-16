BEGIN;

-- 1. Snapshot bin_count on notification_logs so homepage stats never shrink
ALTER TABLE public.notification_logs
  ADD COLUMN IF NOT EXISTS bin_count integer;

-- Backfill from upcoming_collections where still present
UPDATE public.notification_logs nl
SET bin_count = array_length(uc.bin_types, 1)
FROM public.users u, public.upcoming_collections uc
WHERE nl.user_id = u.id
  AND uc.address_key = u.address_key
  AND uc.collection_date = nl.collection_date
  AND nl.bin_count IS NULL;

-- Backfill any already-sent reminder whose collection row was pruned (e.g. Bristol #18 on 2026-12-16)
UPDATE public.notification_logs
SET bin_count = GREATEST(
  1,
  1
  + (length(split_part(split_part(message, ' - ', 2), '. Wrong', 1))
     - length(replace(split_part(split_part(message, ' - ', 2), '. Wrong', 1), ', ', ''))) / 2
  + CASE WHEN split_part(split_part(message, ' - ', 2), '. Wrong', 1) LIKE '% & %' THEN 1 ELSE 0 END
)
WHERE bin_count IS NULL AND mode = 'live' AND status = 'sent';

-- 2. Expand live uniqueness to also cover in-flight 'sending' reservations
DROP INDEX IF EXISTS public.notification_logs_live_sent_unique;
CREATE UNIQUE INDEX IF NOT EXISTS notification_logs_live_sent_unique
  ON public.notification_logs (user_id, collection_date)
  WHERE mode = 'live' AND status IN ('sending', 'sent');

-- 3. Prevent exact duplicate active (phone, address_key) rows while allowing multiple addresses per phone
CREATE UNIQUE INDEX IF NOT EXISTS users_active_phone_address_uidx
  ON public.users (phone, address_key)
  WHERE unsubscribed_at IS NULL AND address_key IS NOT NULL;

COMMIT;
