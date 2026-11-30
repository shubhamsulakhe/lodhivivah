-- ============================================================
-- Events & Event Registrations Schema
-- Run this in Supabase SQL Editor
-- ============================================================

-- 1. Events table — stores each community event
CREATE TABLE IF NOT EXISTS events (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  slug          TEXT UNIQUE NOT NULL,                          -- URL-friendly slug
  title         TEXT NOT NULL,
  title_hindi   TEXT,
  description   TEXT,
  organizer     TEXT NOT NULL,                                 -- e.g. 'जय लोधेश्वर सामाजिक संस्थान'
  community     TEXT NOT NULL DEFAULT 'lodhi_kshatriya',       -- links to community value
  event_date    DATE NOT NULL,
  event_time    TIME,
  venue         TEXT,                                          -- physical venue or 'Online'
  google_meet   TEXT,                                          -- Google Meet link
  youtube_live  TEXT,                                          -- YouTube live link
  banner_url    TEXT,                                          -- optional banner image
  status        TEXT NOT NULL DEFAULT 'active'                 -- active, completed, cancelled
                CHECK (status IN ('active','completed','cancelled')),
  max_registrations INT,                                      -- NULL = unlimited
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  updated_at    TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Event Registrations table — public form submissions (no login required)
CREATE TABLE IF NOT EXISTS event_registrations (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id        UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  candidate_type  TEXT NOT NULL CHECK (candidate_type IN ('युवक','युवती')),
  name            TEXT NOT NULL,
  father_name     TEXT NOT NULL,
  mother_name     TEXT NOT NULL,
  date_of_birth   DATE NOT NULL,
  birth_place     TEXT,
  birth_time      TEXT,                                        -- free text like '10:30 AM'
  height          TEXT,
  education       TEXT NOT NULL,
  occupation      TEXT NOT NULL,                               -- job / business
  siblings_detail TEXT,                                        -- brothers/sisters details
  address         TEXT NOT NULL,
  mobile          TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending'              -- pending, approved, rejected
                  CHECK (status IN ('pending','approved','rejected')),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_events_slug ON events(slug);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_event_reg_event ON event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_event_reg_mobile ON event_registrations(mobile);

-- 4. RLS policies — public read on active events, public insert on registrations
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_registrations ENABLE ROW LEVEL SECURITY;

-- Anyone can view active events
CREATE POLICY "Public can view active events" ON events
  FOR SELECT USING (status = 'active');

-- Anyone can submit registrations (no login required)
CREATE POLICY "Public can register for events" ON event_registrations
  FOR INSERT WITH CHECK (true);

-- Admins (service role) can do everything — handled by service_role key

-- 4b. Table permissions (required by PostgreSQL alongside RLS)
GRANT ALL ON TABLE public.events TO service_role;
GRANT ALL ON TABLE public.event_registrations TO service_role;
GRANT SELECT ON TABLE public.events TO anon, authenticated;
GRANT INSERT ON TABLE public.event_registrations TO anon, authenticated;

-- 5. Seed the first event
INSERT INTO events (slug, title, title_hindi, description, organizer, community, event_date, google_meet, youtube_live, venue, status)
VALUES (
  'lodhi-parichay-sammelan-dec-2026',
  'Online Yuvak-Yuvati Parichay Sammelan',
  'ऑनलाइन युवक-युवती परिचय सम्मेलन',
  'इस सम्मेलन में आप घर बैठे Google Meet के माध्यम से जुड़कर भाग ले सकते हैं। साथ ही कार्यक्रम का YouTube पर सीधा प्रसारण (Live) भी किया जाएगा।',
  'जय लोधेश्वर सामाजिक संस्थान',
  'lodhi_kshatriya',
  '2026-12-27',
  'https://meet.google.com/nvh-uhro-rky',
  'https://www.youtube.com/@mksulakhe',
  'ऑनलाइन — Google Meet',
  'active'
)
ON CONFLICT (slug) DO NOTHING;
