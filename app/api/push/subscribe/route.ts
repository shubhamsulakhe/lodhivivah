import { NextRequest, NextResponse } from 'next/server'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  readRuntimeEnv,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const publicKey = readRuntimeEnv(
    'NEXT_PUBLIC_VAPID_PUBLIC_KEY',
    'VAPID_PUBLIC_KEY',
    'NEXT_PUBLIC_VAPID_KEY'
  )

  const body = publicKey
    ? { publicKey }
    : {
        publicKey: null,
        missingEnvHint: Object.keys(process['env']).filter((k) => /VAPID|PUSH/i.test(k)),
      }

  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}

export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const sub = body?.subscription
    const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint : ''
    const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh : ''
    const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth : ''

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json({ error: 'Invalid push subscription' }, { status: 400 })
    }

    const admin = getSupabaseAdmin()
    const token = extractBearerToken(req)
    let profileId: string | null = null

    const { data: adminProf } = await admin
      .from('profiles')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (adminProf?.id) {
      profileId = adminProf.id
    } else if (token) {
      const { data: tokenProf } = await getSupabasePublic(token)
        .from('profiles')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle()
      profileId = tokenProf?.id || null
    } else {
      try {
        const serverClient = await createServerClient()
        const { data: cookieProf } = await serverClient
          .from('profiles')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle()
        profileId = cookieProf?.id || null
      } catch {
        // Ignore cookie client failure
      }
    }

    const { error } = await admin
      .from('push_subscriptions')
      .upsert(
        {
          user_id: user.id,
          profile_id: profileId,
          endpoint,
          p256dh,
          auth,
          user_agent: req.headers.get('user-agent') || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'endpoint' }
      )

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : ''

    const admin = getSupabaseAdmin()
    let query = admin.from('push_subscriptions').delete().eq('user_id', user.id)
    if (endpoint) query = query.eq('endpoint', endpoint)

    await query
    return NextResponse.json({ success: true })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
