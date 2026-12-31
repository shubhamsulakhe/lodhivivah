-- ============================================================
-- Wedly Subscription Automation, Trials, Provisional UPI Queue & Analytics
-- Safe to execute multiple times (idempotent)
-- ============================================================

-- 1. Extend profiles with trial, provisional lock, activity & smart notification dedup
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS trial_used_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS provisional_used_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_trial BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sub_notif_stage TEXT,
  ADD COLUMN IF NOT EXISTS sub_notif_at TIMESTAMPTZ;

-- 2. Structured UPI / Payment / Trial Requests queue for 1-tap Admin verification
CREATE TABLE IF NOT EXISTS public.payment_requests (
  id           UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id      UUID NOT NULL,
  profile_id   UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan         TEXT NOT NULL CHECK (plan IN ('silver', 'gold')),
  months       INTEGER NOT NULL DEFAULT 1,
  amount_inr   INTEGER NOT NULL DEFAULT 0,
  request_type TEXT NOT NULL DEFAULT 'upi' CHECK (request_type IN ('upi', 'trial', 'razorpay', 'admin')),
  order_ref    TEXT DEFAULT '',
  utr          TEXT DEFAULT '',
  status       TEXT NOT NULL DEFAULT 'pending',
  admin_note   TEXT DEFAULT '',
  reviewed_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- Safely support upgrading an existing constraint from an earlier draft
ALTER TABLE public.payment_requests
  ADD COLUMN IF NOT EXISTS order_ref TEXT DEFAULT '';

ALTER TABLE public.payment_requests
  DROP CONSTRAINT IF EXISTS payment_requests_status_check;

ALTER TABLE public.payment_requests
  ADD CONSTRAINT payment_requests_status_check
  CHECK (status IN ('pending', 'provisional', 'approved', 'rejected', 'revoked'));

CREATE INDEX IF NOT EXISTS idx_payment_requests_status
  ON public.payment_requests(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_requests_profile
  ON public.payment_requests(profile_id, created_at DESC);

ALTER TABLE public.payment_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own payment requests" ON public.payment_requests;
CREATE POLICY "Users view own payment requests" ON public.payment_requests
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users create own payment requests" ON public.payment_requests;
CREATE POLICY "Users create own payment requests" ON public.payment_requests
  FOR INSERT WITH CHECK (auth.uid() = user_id);

GRANT ALL ON TABLE public.payment_requests TO service_role;
GRANT SELECT, INSERT ON TABLE public.payment_requests TO authenticated;
