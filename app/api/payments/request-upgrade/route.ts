import { NextRequest, NextResponse } from 'next/server'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getPlanAmountInr, isBillingMonths, isPaidPlan } from '@/lib/pricing'
import {
  computeProfileCompleteness,
  MILESTONE_MIN_COMPLETENESS,
  PROVISIONAL_HOURS,
} from '@/lib/subscriptions'
import {
  dispatchAdminAlert,
  dispatchUserAlert,
  grantMilestoneTrial,
  safeUpdateProfile,
} from '@/lib/subscriptionServer'

export const dynamic = 'force-dynamic'

async function recordPaymentRequest(
  admin: ReturnType<typeof getSupabaseAdmin>,
  row: {
    user_id: string
    profile_id: string | null
    plan: string
    months: number
    amount_inr: number
    request_type: 'upi' | 'trial'
    utr: string
    order_ref: string
    status: 'pending' | 'provisional'
  }
) {
  const res = await admin.from('payment_requests').insert(row)
  if (!res.error) return
  // Fallback cleanly if latest SQL columns/constraint have not been applied yet
  const { order_ref: _dropRef, ...legacy } = row
  await admin
    .from('payment_requests')
    .insert({ ...legacy, status: 'pending' })
    .then(() => undefined, () => undefined)
}

/**
 * Handles zero-UTR UPI confirmation (1-time 24h Provisional Pass + Admin queue)
 * and milestone-based 7-day Silver trials.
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
    const orderRef = typeof body?.orderRef === 'string' ? body.orderRef.trim().slice(0, 24) : ''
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

    // Prevent rapid duplicate pending/provisional requests in the last 10 mins
    if (prof?.id) {
      try {
        const tenMinsAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString()
        const { data: recent } = await admin
          .from('payment_requests')
          .select('id')
          .eq('profile_id', prof.id)
          .in('status', ['pending', 'provisional'])
          .eq('plan', plan)
          .gte('created_at', tenMinsAgo)
          .limit(1)
        if (recent && recent.length > 0) {
          return NextResponse.json({ ok: true, alreadyPending: true, orderRef })
        }
      } catch {
        // Table not migrated yet — fall through
      }
    }

    // Grant 1-time 24h Provisional Pass when user taps "I've Completed Payment" without waiting on UTR
    const hasActivePaid = Boolean(
      prof?.is_premium &&
        !prof?.is_trial &&
        (!prof?.premium_until || new Date(prof.premium_until).getTime() > Date.now())
    )
    const canGrantProvisional = Boolean(
      requestType === 'upi' && prof?.id && !prof?.provisional_used_at && !hasActivePaid
    )

    if (canGrantProvisional) {
      const now = new Date()
      const nowIso = now.toISOString()
      const provUntil = new Date(now.getTime() + PROVISIONAL_HOURS * 60 * 60 * 1000).toISOString()

      await safeUpdateProfile(
        admin,
        prof.id,
        {
          plan,
          is_premium: true,
          is_trial: false,
          premium_until: provUntil,
          provisional_used_at: nowIso,
          sub_notif_stage: null,
          sub_notif_at: nowIso,
        },
        {
          plan,
          is_premium: true,
          premium_until: provUntil,
        }
      )

      await recordPaymentRequest(admin, {
        user_id: user.id,
        profile_id: prof.id,
        plan,
        months,
        amount_inr: amountInr,
        request_type: 'upi',
        utr,
        order_ref: orderRef,
        status: 'provisional',
      })

      await dispatchUserAlert(
        admin,
        prof.id,
        'plan_upgraded',
        `⏳ 24h Provisional ${plan.toUpperCase()} Pass Active!`,
        `आपको तुरंत 24 घंटे का अस्थायी एक्सेस मिल गया है। एडमिन UPI ${orderRef ? `(${orderRef}) ` : ''}पुष्टि होते ही पूरा ${months} माह का प्लान पक्का कर देगा।`,
        '/profiles'
      )

      await dispatchAdminAlert(
        admin,
        'upgrade_request',
        `⚡ Verify UPI ${orderRef || ''}: ${prof?.name || user.email} (₹${amountInr})`,
        `${plan.toUpperCase()} (${months}mo · ₹${amountInr})${orderRef ? ` · Ref: ${orderRef}` : ''}${utr ? ` · UTR: ${utr}` : ' · 1-Tap (24h provisional active)'} · ${prof?.phone || user.email}`,
        '/admin?tab=subscriptions'
      )

      return NextResponse.json({
        ok: true,
        provisionalActivated: true,
        orderRef,
        premium_until: provUntil,
      })
    }

    await recordPaymentRequest(admin, {
      user_id: user.id,
      profile_id: prof?.id || null,
      plan,
      months,
      amount_inr: amountInr,
      request_type: requestType,
      utr,
      order_ref: orderRef,
      status: 'pending',
    })

    const title =
      requestType === 'trial'
        ? `🎁 Trial Request: ${prof?.name || user.email}`
        : `💳 UPI Upgrade ${orderRef || ''}: ${prof?.name || user.email} (₹${amountInr})`
    const notifBody =
      requestType === 'trial'
        ? `${plan.toUpperCase()} 7-day trial requested (${prof?.phone || user.email})`
        : `${plan.toUpperCase()} (${months}mo · ₹${amountInr})${orderRef ? ` · Ref: ${orderRef}` : ''}${utr ? ` · UTR: ${utr}` : ''} · ${prof?.phone || user.email}`

    await dispatchAdminAlert(admin, 'upgrade_request', title, notifBody, '/admin?tab=subscriptions')

    return NextResponse.json({ ok: true, provisionalActivated: false, orderRef })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
