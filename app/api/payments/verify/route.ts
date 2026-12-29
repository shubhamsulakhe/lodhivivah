import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  readRuntimeEnv,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { isBillingMonths, isPaidPlan } from '@/lib/pricing'

export const dynamic = 'force-dynamic'

/**
 * Verifies Razorpay signature with HMAC-SHA256 and activates the user's paid plan.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const secret = readRuntimeEnv('RAZORPAY_KEY_SECRET')
    if (!secret) {
      return NextResponse.json({ error: 'Razorpay is not configured' }, { status: 503 })
    }

    const body = await req.json().catch(() => ({}))
    const orderId = String(body?.razorpay_order_id || '')
    const paymentId = String(body?.razorpay_payment_id || '')
    const signature = String(body?.razorpay_signature || '')
    const plan = String(body?.plan || '')
    const months = Number(body?.months || 1)

    if (!orderId || !paymentId || !signature || !isPaidPlan(plan) || !isBillingMonths(months)) {
      return NextResponse.json({ error: 'Invalid payment verification payload' }, { status: 400 })
    }

    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex')

    const valid =
      expectedSig.length === signature.length &&
      crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(signature))

    if (!valid) {
      return NextResponse.json({ error: 'Payment signature verification failed' }, { status: 400 })
    }

    const until = new Date()
    until.setMonth(until.getMonth() + months)

    const updatePayload = {
      plan,
      is_premium: true,
      premium_until: until.toISOString(),
    }

    // Try admin client first, then token/cookie scoped client if service_role lacks profiles GRANT
    const admin = getSupabaseAdmin()
    let profileId: string | null = null

    const { data: adminUpdated, error: adminErr } = await admin
      .from('profiles')
      .update(updatePayload)
      .eq('user_id', user.id)
      .select('id')
      .maybeSingle()

    if (!adminErr && adminUpdated?.id) {
      profileId = adminUpdated.id
    } else {
      const token = extractBearerToken(req)
      if (token) {
        const { data: tokenUpdated } = await getSupabasePublic(token)
          .from('profiles')
          .update(updatePayload)
          .eq('user_id', user.id)
          .select('id')
          .maybeSingle()
        profileId = tokenUpdated?.id || null
      } else {
        try {
          const serverClient = await createServerClient()
          const { data: cookieUpdated } = await serverClient
            .from('profiles')
            .update(updatePayload)
            .eq('user_id', user.id)
            .select('id')
            .maybeSingle()
          profileId = cookieUpdated?.id || null
        } catch {
          // Ignore cookie failure
        }
      }
    }

    if (profileId) {
      await admin.from('notifications').insert({
        user_id: profileId,
        type: 'plan_upgraded',
        title: `👑 ${plan.toUpperCase()} Plan Activated!`,
        body: `Your ${plan} plan is active for ${months} month(s). Payment ID: ${paymentId}`,
        link: '/dashboard',
        read: false,
      })
    }

    return NextResponse.json({ ok: true, plan, premium_until: until.toISOString() })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
