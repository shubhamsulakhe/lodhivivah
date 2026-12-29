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
 * Marks all incoming unread messages (and matching message notifications)
 * for a chat as read using service_role after verifying chat participation.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const chatId = typeof body?.chatId === 'string' ? body.chatId.trim() : ''
    if (!chatId) {
      return NextResponse.json({ error: 'chatId required' }, { status: 400 })
    }

    const profileId = await resolveProfileId(req, user.id)
    if (!profileId) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const admin = getSupabaseAdmin()

    // Ensure caller participates in this chat
    const { data: chat } = await admin
      .from('chats')
      .select('id, user1_id, user2_id')
      .eq('id', chatId)
      .maybeSingle()

    if (!chat || (chat.user1_id !== profileId && chat.user2_id !== profileId)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { error: msgErr } = await admin
      .from('messages')
      .update({ read: true })
      .eq('chat_id', chatId)
      .neq('sender_id', profileId)
      .eq('read', false)

    if (msgErr) {
      return NextResponse.json({ error: msgErr.message }, { status: 500 })
    }

    // Clear corresponding unread chat notifications as well
    await admin
      .from('notifications')
      .update({ read: true })
      .eq('user_id', profileId)
      .eq('type', 'new_message')
      .eq('link', `/chat/${chatId}`)
      .eq('read', false)

    // Compute fresh total unread across user's chats
    const { data: myChats } = await admin
      .from('chats')
      .select('id')
      .or(`user1_id.eq.${profileId},user2_id.eq.${profileId}`)

    const myChatIds = (myChats || []).map((c) => c.id)
    let totalUnread = 0
    if (myChatIds.length > 0) {
      const { count } = await admin
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .in('chat_id', myChatIds)
        .neq('sender_id', profileId)
        .eq('read', false)
      totalUnread = count || 0
    }

    return NextResponse.json({ ok: true, totalUnread })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
