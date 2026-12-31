import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin, verifyUser } from '@/lib/supabase/admin'
import { syncSingleProfileLifecycle } from '@/lib/subscriptionServer'

export const dynamic = 'force-dynamic'

async function handleSync(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const state = await syncSingleProfileLifecycle(user.id)
    if (!state) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const admin = getSupabaseAdmin()
    let pendingReqs: any[] = []
    const resFull = await admin
      .from('payment_requests')
      .select('id, plan, months, amount_inr, request_type, utr, order_ref, status, created_at')
      .eq('profile_id', state.profileId)
      .in('status', ['pending', 'provisional'])
      .order('created_at', { ascending: false })
      .limit(3)

    if (!resFull.error && resFull.data) {
      pendingReqs = resFull.data
    } else {
      const resLegacy = await admin
        .from('payment_requests')
        .select('id, plan, months, amount_inr, request_type, utr, status, created_at')
        .eq('profile_id', state.profileId)
        .in('status', ['pending', 'provisional'])
        .order('created_at', { ascending: false })
        .limit(3)
        .then(r => r, () => ({ data: [] }))
      pendingReqs = resLegacy.data || []
    }

    return NextResponse.json({
      ...state,
      pendingRequests: pendingReqs,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  return handleSync(req)
}

export async function POST(req: NextRequest) {
  return handleSync(req)
}
