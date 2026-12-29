import { NextRequest, NextResponse } from 'next/server'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

async function resolveProfileId(req: NextRequest, userId: string): Promise<string | null> {
  const admin = getSupabaseAdmin()
  const { data: adminProf } = await admin
    .from('profiles')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle()
  if (adminProf?.id) return adminProf.id

  const token = extractBearerToken(req)
  if (token) {
    const { data: tokenProf } = await getSupabasePublic(token)
      .from('profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()
    if (tokenProf?.id) return tokenProf.id
  }

  try {
    const serverClient = await createServerClient()
    const { data: cookieProf } = await serverClient
      .from('profiles')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle()
    if (cookieProf?.id) return cookieProf.id
  } catch {
    // Ignore cookie error
  }

  return null
}

/**
 * Unmatches (and optionally blocks) a chat partner reliably server-side so RLS
 * never silently leaves stale chat threads or interests behind.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const chatId = typeof body?.chatId === 'string' ? body.chatId.trim() : ''
    const shouldBlock = Boolean(body?.block)

    if (!chatId) {
      return NextResponse.json({ error: 'chatId required' }, { status: 400 })
    }

    const myProfileId = await resolveProfileId(req, user.id)
    if (!myProfileId) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const admin = getSupabaseAdmin()
    const { data: chat, error: chatFetchErr } = await admin
      .from('chats')
      .select('id, user1_id, user2_id')
      .eq('id', chatId)
      .maybeSingle()

    if (chatFetchErr) {
      return NextResponse.json({ error: chatFetchErr.message }, { status: 500 })
    }

    if (!chat || (chat.user1_id !== myProfileId && chat.user2_id !== myProfileId)) {
      return NextResponse.json({ error: 'Chat not found or forbidden' }, { status: 403 })
    }

    const otherProfileId = chat.user1_id === myProfileId ? chat.user2_id : chat.user1_id

    // 1. If blocking, persist in blocks table first (idempotent check)
    if (shouldBlock) {
      const { data: existingBlock } = await admin
        .from('blocks')
        .select('id')
        .eq('blocker_id', myProfileId)
        .eq('blocked_id', otherProfileId)
        .maybeSingle()

      if (!existingBlock) {
        const { error: blockErr } = await admin.from('blocks').insert({
          blocker_id: myProfileId,
          blocked_id: otherProfileId,
        })
        if (blockErr) {
          return NextResponse.json({ error: blockErr.message }, { status: 500 })
        }
      }
    }

    // 2. Delete all messages in this chat, then delete the chat row itself
    const { error: msgDelErr } = await admin.from('messages').delete().eq('chat_id', chatId)
    if (msgDelErr) {
      return NextResponse.json({ error: msgDelErr.message }, { status: 500 })
    }

    const { error: chatDelErr } = await admin.from('chats').delete().eq('id', chatId)
    if (chatDelErr) {
      return NextResponse.json({ error: chatDelErr.message }, { status: 500 })
    }

    // 3. Clear matching new_message notifications
    await admin
      .from('notifications')
      .update({ read: true })
      .eq('link', `/chat/${chatId}`)
      .eq('read', false)

    // 4. Delete or reject connecting interest row across admin / user-scoped clients
    const pairFilter = `and(sender_id.eq.${myProfileId},receiver_id.eq.${otherProfileId}),and(sender_id.eq.${otherProfileId},receiver_id.eq.${myProfileId})`
    const { error: adminIntErr } = await admin.from('interests').delete().or(pairFilter)
    if (adminIntErr) {
      const token = extractBearerToken(req)
      const userClient = token ? getSupabasePublic(token) : await createServerClient().catch(() => null)
      if (userClient) {
        const { error: delErr } = await userClient.from('interests').delete().or(pairFilter)
        if (delErr) {
          await userClient
            .from('interests')
            .update({ status: 'rejected' })
            .eq('sender_id', otherProfileId)
            .eq('receiver_id', myProfileId)
        }
      }
    }

    return NextResponse.json({ ok: true, blocked: shouldBlock })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
