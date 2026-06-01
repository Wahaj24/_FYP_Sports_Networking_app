-- Preserve join request history, keep cancellations authoritative,
-- and cap cancel/re-request cycles per user per match.

ALTER TABLE public.match_requests
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

ALTER TABLE public.match_requests
  ADD COLUMN IF NOT EXISTS cancel_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.match_requests
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.match_requests
  DROP CONSTRAINT IF EXISTS match_requests_status_check;

ALTER TABLE public.match_requests
  ADD CONSTRAINT match_requests_status_check
  CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled'));

CREATE INDEX IF NOT EXISTS idx_match_requests_match_requester_created_at
  ON public.match_requests (match_id, requester_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_match_requests_match_requester_updated_at
  ON public.match_requests (match_id, requester_id, updated_at DESC);

DROP INDEX IF EXISTS idx_match_requests_unique_pending_per_user_match;

CREATE UNIQUE INDEX idx_match_requests_unique_pending_per_user_match
  ON public.match_requests (match_id, requester_id)
  WHERE status = 'pending';

COMMENT ON COLUMN public.match_requests.cancel_count IS
'Number of times the requester cancelled this match request. After 2 cancellations, no new request should be allowed.';

COMMENT ON COLUMN public.match_requests.cancelled_at IS
'Timestamp recorded when a pending join request is cancelled by the requester.';
