import { NextRequest, NextResponse } from 'next/server'
import * as webpush from 'web-push'
import { getSupabaseAdmin, readRuntimeEnv, verifyUser } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const publicKey = readRuntimeEnv(
      'NEXT_PUBLIC_VAPID_PUBLIC_KEY',
      'VAPID_PUBLIC_KEY',
      'NEXT_PUBLIC_VAPID_KEY'
    )
    const privateKey = readRuntimeEnv('VAPID_PRIVATE_KEY')
    const subject = readRuntimeEnv('VAPID_SUBJECT') || 'mailto:support@wedly.co.in'

    if (!publicKey || !privateKey) {
      return NextResponse.json({ sent: 0, skipped: true })
    }

    const { targetProfileId, title, body, link, tag } = await req.json()
    if (!targetProfileId || !title) {
      return NextResponse.json({ error: 'targetProfileId and title required' }, { status: 400 })
    }

    const safeLink = typeof link === 'string' && link.startsWith('/') ? link : '/dashboard'
    const admin = getSupabaseAdmin()

    // Lookup target subscriptions by profile_id
    const { data: subs, error } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('profile_id', targetProfileId)

    if (error || !subs || subs.length === 0) {
      return NextResponse.json({ sent: 0 })
    }

    webpush.setVapidDetails(subject, publicKey, privateKey)

    const payload = JSON.stringify({
      title: String(title).slice(0, 120),
      body: body ? String(body).slice(0, 200) : '',
      url: safeLink,
      tag: tag || 'wedly-alert',
    })

    let sent = 0
    const staleIds: string[] = []

    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload
          )
          sent++
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number })?.statusCode
          if (statusCode === 404 || statusCode === 410) {
            staleIds.push(sub.id)
          }
        }
      })
    )

    if (staleIds.length > 0) {
      await admin.from('push_subscriptions').delete().in('id', staleIds)
    }

    return NextResponse.json({ sent })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
