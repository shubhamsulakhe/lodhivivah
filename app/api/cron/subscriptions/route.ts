import { NextRequest, NextResponse } from 'next/server'
import { readRuntimeEnv } from '@/lib/supabase/admin'
import { runBatchSubscriptionLifecycle } from '@/lib/subscriptionServer'

export const dynamic = 'force-dynamic'

/**
 * Daily automated subscription lifecycle cron:
 * expires overdue trials/plans, alerts expiring users, awards 80%+ completion trials,
 * and dispatches frequency-capped smart interest nudges.
 */
export async function GET(req: NextRequest) {
  const cronSecret = readRuntimeEnv('CRON_SECRET')
  if (cronSecret) {
    const auth = req.headers.get('authorization') || ''
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  try {
    const summary = await runBatchSubscriptionLifecycle()
    return NextResponse.json({ ok: true, ...summary })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
