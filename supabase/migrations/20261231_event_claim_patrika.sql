-- ============================================================
-- Phase 1: Event-to-Wedly Claim Bridge, Patrika & Service Grants
-- Run this ONCE in Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. Track claimed Wedly profiles on event_registrations
ALTER TABLE IF EXISTS public.event_registrations
  ADD COLUMN IF NOT EXISTS claimed_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_event_reg_claimed_profile
  ON public.event_registrations(claimed_profile_id);

-- 2. Track Sammelan verification badge & source registration on profiles
ALTER TABLE IF EXISTS public.profiles
  ADD COLUMN IF NOT EXISTS sammelan_verified BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS event_source_id UUID REFERENCES public.event_registrations(id) ON DELETE SET NULL;

-- 3. Ensure server-side service_role has required permissions alongside RLS
GRANT ALL ON TABLE public.profiles TO service_role;
GRANT ALL ON TABLE public.interests TO service_role;
GRANT ALL ON TABLE public.events TO service_role;
GRANT ALL ON TABLE public.event_registrations TO service_role;
