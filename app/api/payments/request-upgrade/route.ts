import { NextRequest, NextResponse } from 'next/server'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getPlanAmountInr, isBillingMonths, isPaidPlan } from '@/lib/pricing'
import { computeProfileCompleteness, MILESTONE_MIN_COMPLETENESS } from '@/lib/subscriptions'
import { dispatchAdminAlert, grantMilestoneTrial } from '@/lib/subscriptionServer'

export const dynamic = 'force-dynamic'

/**
 * Handles manual UPI payment verification submissions and milestone-based 7-day Silver trials.
 * Never auto-grants paid plans without Admin verification of the UPI credit.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const plan = String(body?.plan || '')
    const months = Number(body?.months || 1)
    const utr = typeof body?.utr === 'string' ? body.utr.trim().slice(0, 60) : ''
    const requestType = body?.type === 'trial' ? 'trial' : 'upi'

    if (!isPaidPlan(plan) || !isBillingMonths(months)) {
      return NextResponse.json({ error: 'Invalid plan or duration' }, { status: 400 })
    }

    const admin = getSupabaseAdmin()
    const token = extractBearerToken(req)

    let prof: any = null
    const { data: aProf } = await admin.from('profiles').select('*').eq('user_id', user.id).maybeSingle()
    prof = aProf

    if (!prof && token) {
      const { data } = await getSupabasePublic(token).from('profiles').select('*').eq('user_id', user.id).maybeSingle()
      prof = data
    }
    if (!prof) {
      try {
        const serverClient = await createServerClient()
        const { data } = await serverClient.from('profiles').select('*').eq('user_id', user.id).maybeSingle()
        prof = data
      } catch {
        // Ignore cookie failure
      }
    }

    // Automated Milestone 7-Day Trial Path
    if (requestType === 'trial') {
      if (!prof) {
        return NextResponse.json({
          ok: false,
          needsProfileCompletion: true,
          message: 'Please complete your profile first to unlock a free 7-day Silver trial.',
        })
      }

      if (prof.trial_used_at || prof.is_trial || (prof.premium_until && !prof.is_premium)) {
        return NextResponse.json(
          { error: 'Free trial has already been used on this profile. Choose a plan to continue.' },
          { status: 409 }
        )
      }

      const comp = computeProfileCompleteness(prof)
      if (comp.pct < MILESTONE_MIN_COMPLETENESS || !comp.hasPhoto) {
        return NextResponse.json({
          ok: true,
          needsProfileCompletion: true,
          pct: comp.pct,
          hasPhoto: comp.hasPhoto,
          missing: comp.missingEn,
        })
      }

      if (prof.status === 'approved') {
        const until = await grantMilestoneTrial(admin, prof)
        return NextResponse.json({ ok: true, trialActivated: true, premium_until: until })
      }
    }

    const amountInr = requestType === 'trial' ? 0 : getPlanAmountInr(plan, months)

    // Prevent rapid duplicate pending requests in the last 10 mins
    if (prof?.id) {
      try {
        const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()
        const { data: recent } = await admin
          .from('payment_requests')
          .select('id')
          .eq('profile_id', prof.id)
          .eq('status', 'pending')
          .eq('plan', plan)
          .gte('created_at', tenMinsAgo)
          .limit(1)
        if (recent && recent.length > 0) {
          return NextResponse.json({ ok: true, alreadyPending: true })
        }
      } catch {
        // Table not migrated yet — fall through
      }
    }

    // Store structured pending request (best-effort if SQL migration is not run yet)
    await admin
      .from('payment_requests')
      .insert({
        user_id: user.id,
        profile_id: prof?.id || null,
        plan,
        months,
        amount_inr: amountInr,
        request_type: requestType,
        utr,
        status: 'pending',
      })
      .then(() => undefined, () => undefined)

    const title =
      requestType === 'trial'
        ? `🎁 Trial Request: ${prof?.name || user.email}`
        : `💳 UPI Upgrade: ${prof?.name || user.email} (₹${amountInr})`
    const notifBody =
      requestType === 'trial'
        ? `${plan.toUpperCase()} 7-day trial requested (${prof?.phone || user.email})`
        : `${plan.toUpperCase()} (${months}mo · ₹${amountInr})${utr ? ` · UTR: ${utr}` : ''} · ${prof?.phone || user.email}`

    await dispatchAdminAlert(admin, 'upgrade_request', title, notifBody, '/admin?tab=subscriptions')

    return NextResponse.json({ ok: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
