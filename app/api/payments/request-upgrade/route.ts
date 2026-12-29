import { NextRequest, NextResponse } from 'next/server'
import * as webpush from 'web-push'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  readRuntimeEnv,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getPlanAmountInr, isBillingMonths, isPaidPlan } from '@/lib/pricing'

export const dynamic = 'force-dynamic'

/**
 * Logs a manual UPI / Trial upgrade request for admin review and sends a push notification to admin.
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

    let prof: { id: string; name: string; phone?: string } | null = null
    if (token) {
      const { data } = await getSupabasePublic(token)
        .from('profiles')
        .select('id, name, phone')
        .eq('user_id', user.id)
        .maybeSingle()
      prof = data
    }
    if (!prof) {
      try {
        const serverClient = await createServerClient()
        const { data } = await serverClient
          .from('profiles')
          .select('id, name, phone')
          .eq('user_id', user.id)
          .maybeSingle()
        prof = data
      } catch {
        // Ignore cookie failure
      }
    }

    const adminUserId = readRuntimeEnv('NEXT_PUBLIC_ADMIN_USER_ID') || process.env.NEXT_PUBLIC_ADMIN_USER_ID
    const amountInr = getPlanAmountInr(plan, months)
    const title =
      requestType === 'trial'
        ? `🎁 Trial Request: ${prof?.name || user.email}`
        : `💳 Upgrade Request: ${prof?.name || user.email}`
    const notifBody =
      requestType === 'trial'
        ? `${plan.toUpperCase()} 7-day trial requested (${prof?.phone || user.email})`
        : `${plan.toUpperCase()} (${months}mo · ₹${amountInr})${utr ? ` · UTR: ${utr}` : ''} · ${prof?.phone || user.email}`

    if (adminUserId) {
      // Find admin's profile_id via public client so push lookup works too
      const { data: adminProf } = await getSupabasePublic()
        .from('profiles')
        .select('id')
        .eq('user_id', adminUserId)
        .maybeSingle()

      const targetId = adminProf?.id || adminUserId
      await admin.from('notifications').insert({
        user_id: targetId,
        type: 'upgrade_request',
        title,
        body: notifBody,
        link: '/admin',
        read: false,
      })

      // Push notify admin if subscribed
      const publicKey = readRuntimeEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PUBLIC_KEY')
      const privateKey = readRuntimeEnv('VAPID_PRIVATE_KEY')
      const subject = readRuntimeEnv('VAPID_SUBJECT') || 'mailto:support@wedly.co.in'
      if (publicKey && privateKey) {
        const { data: subs } = await admin
          .from('push_subscriptions')
          .select('endpoint, p256dh, auth')
          .eq('user_id', adminUserId)

        if (subs && subs.length > 0) {
          webpush.setVapidDetails(subject, publicKey, privateKey)
          await Promise.all(
            subs.map((sub) =>
              webpush
                .sendNotification(
                  { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                  JSON.stringify({ title, body: notifBody, url: '/admin', tag: 'wedly-upgrade' })
                )
                .catch(() => {})
            )
          )
        }
      }
    }

    return NextResponse.json({ ok: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
