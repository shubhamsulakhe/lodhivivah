-- ============================================================
-- Wedly AI Usage & Smart Query Analytics Table (Optional)
-- Works gracefully even before SQL execution
-- ============================================================

CREATE TABLE IF NOT EXISTS public.ai_query_logs (
  id         UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    UUID,
  intent     TEXT NOT NULL,
  query_text TEXT,
  results    INTEGER DEFAULT 0,
  used_llm   BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_logs_user_date
  ON public.ai_query_logs(user_id, created_at);

ALTER TABLE public.ai_query_logs ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.ai_query_logs TO service_role;
GRANT SELECT, INSERT ON TABLE public.ai_query_logs TO authenticated;
