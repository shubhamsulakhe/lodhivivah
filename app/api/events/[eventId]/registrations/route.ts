import { NextRequest, NextResponse } from 'next/server'
import { unstable_noStore as noStore } from 'next/cache'
import { getSupabaseAdmin, verifyAdmin } from '@/lib/supabase/admin'
import { signClaimToken } from '@/lib/eventClaim'

export const dynamic = 'force-dynamic'

// Admin-only: get all registrations for an event
export async function GET(
  req: NextRequest,
  { params }: { params: { eventId: string } }
) {
  noStore()
  try {
    const admin = await verifyAdmin(req)
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { eventId } = params
    const { data, error } = await getSupabaseAdmin()
      .from('event_registrations')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const withTokens = (data || []).map((reg: Record<string, unknown>) => ({
      ...reg,
      claim_token: typeof reg.id === 'string' ? signClaimToken(reg.id) : '',
    }))

    return NextResponse.json(
      { registrations: withTokens },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
