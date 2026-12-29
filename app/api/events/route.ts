import { NextRequest, NextResponse } from 'next/server'
import { unstable_noStore as noStore } from 'next/cache'
import { extractBearerToken, getSupabaseAdmin, getSupabasePublic, verifyAdmin, verifyUser } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const VALID_EVENT_STATUSES = new Set(['active', 'completed', 'cancelled'])

function buildSlug(title: string, eventDate: string) {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'samaj-event'
  const suffix = Math.random().toString(36).slice(2, 6)
  return `${base}-${eventDate}-${suffix}`
}

/**
 * Returns active events with live registration counts for public view,
 * or all events (including completed/cancelled) when requested by an admin.
 */
export async function GET(req: NextRequest) {
  noStore()
  try {
    const scope = req.nextUrl.searchParams.get('scope')
    const supabaseAdmin = getSupabaseAdmin()

    if (scope === 'admin') {
      const admin = await verifyAdmin(req)
      if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }

      const { data: events, error } = await supabaseAdmin
        .from('events')
        .select('id, slug, title, title_hindi, description, organizer, community, event_date, venue, google_meet, youtube_live, banner_url, status')
        .order('event_date', { ascending: false })

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 })
      }

      return NextResponse.json(
        { events: events || [] },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      )
    }

    const communityParam = req.nextUrl.searchParams.get('community')
    const slugParam = req.nextUrl.searchParams.get('slug')

    let query = supabaseAdmin
      .from('events')
      .select('id, slug, title, title_hindi, description, organizer, community, event_date, google_meet, youtube_live, banner_url, venue, status')
      .eq('status', 'active')

    if (slugParam) {
      query = query.eq('slug', slugParam)
    } else if (communityParam) {
      query = query.in('community', [communityParam, 'all'])
    } else {
      // If user is logged in (non-admin), show only events for their own community
      const user = await verifyUser(req)
      if (user && user.id !== process.env.NEXT_PUBLIC_ADMIN_USER_ID) {
        let userCommunity: string | null = null
        const { data: adminProf } = await supabaseAdmin
          .from('profiles')
          .select('community')
          .eq('user_id', user.id)
          .maybeSingle()

        if (adminProf?.community) {
          userCommunity = adminProf.community
        } else {
          const token = extractBearerToken(req)
          if (token) {
            const { data: tokenProf } = await getSupabasePublic(token)
              .from('profiles')
              .select('community')
              .eq('user_id', user.id)
              .maybeSingle()
            userCommunity = tokenProf?.community || null
          } else {
            try {
              const serverClient = await createServerClient()
              const { data: cookieProf } = await serverClient
                .from('profiles')
                .select('community')
                .eq('user_id', user.id)
                .maybeSingle()
              userCommunity = cookieProf?.community || null
            } catch {
              // Ignore cookie read error
            }
          }
        }

        if (userCommunity) {
          query = query.in('community', [userCommunity, 'all'])
        }
      }
    }

    const { data: events, error } = await query.order('event_date', { ascending: true })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const eventsWithCount = await Promise.all(
      (events || []).map(async (ev) => {
        const { count } = await supabaseAdmin
          .from('event_registrations')
          .select('id', { count: 'exact', head: true })
          .eq('event_id', ev.id)
        return { ...ev, registration_count: count ?? 0 }
      })
    )

    return NextResponse.json(
      { events: eventsWithCount },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * Admin-only: create a new planned community event.
 */
export async function POST(req: NextRequest) {
  try {
    const admin = await verifyAdmin(req)
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    const title = typeof body.title === 'string' && body.title.trim()
      ? body.title.trim()
      : (typeof body.title_hindi === 'string' ? body.title_hindi.trim() : '')
    const title_hindi = typeof body.title_hindi === 'string' ? body.title_hindi.trim() : title
    const organizer = typeof body.organizer === 'string' ? body.organizer.trim() : ''
    const event_date = typeof body.event_date === 'string' ? body.event_date.trim() : ''

    if (!title || !organizer || !event_date) {
      return NextResponse.json(
        { error: 'Title, organizer, and event date are required' },
        { status: 400 }
      )
    }

    const status = VALID_EVENT_STATUSES.has(body.status) ? body.status : 'active'

    const { data, error } = await getSupabaseAdmin()
      .from('events')
      .insert({
        slug: buildSlug(title, event_date),
        title,
        title_hindi: title_hindi || null,
        description: typeof body.description === 'string' ? body.description.trim() || null : null,
        organizer,
        community: typeof body.community === 'string' && body.community.trim() ? body.community.trim() : 'lodhi_kshatriya',
        event_date,
        venue: typeof body.venue === 'string' ? body.venue.trim() || null : null,
        google_meet: typeof body.google_meet === 'string' ? body.google_meet.trim() || null : null,
        youtube_live: typeof body.youtube_live === 'string' ? body.youtube_live.trim() || null : null,
        status,
      })
      .select('id, slug, title, title_hindi, description, organizer, community, event_date, venue, google_meet, youtube_live, status')
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ event: data })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * Admin-only: update event date, details, links, or status.
 */
export async function PATCH(req: NextRequest) {
  try {
    const admin = await verifyAdmin(req)
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json()
    if (!body.id) {
      return NextResponse.json({ error: 'Event id is required' }, { status: 400 })
    }

    const updates: Record<string, string | null> = {
      updated_at: new Date().toISOString(),
    }

    if (typeof body.title === 'string' && body.title.trim()) updates.title = body.title.trim()
    if (typeof body.title_hindi === 'string') updates.title_hindi = body.title_hindi.trim() || null
    if (typeof body.description === 'string') updates.description = body.description.trim() || null
    if (typeof body.organizer === 'string' && body.organizer.trim()) updates.organizer = body.organizer.trim()
    if (typeof body.community === 'string' && body.community.trim()) updates.community = body.community.trim()
    if (typeof body.event_date === 'string' && body.event_date.trim()) updates.event_date = body.event_date.trim()
    if (typeof body.venue === 'string') updates.venue = body.venue.trim() || null
    if (typeof body.google_meet === 'string') updates.google_meet = body.google_meet.trim() || null
    if (typeof body.youtube_live === 'string') updates.youtube_live = body.youtube_live.trim() || null
    if (typeof body.status === 'string' && VALID_EVENT_STATUSES.has(body.status)) {
      updates.status = body.status
    }

    const { data, error } = await getSupabaseAdmin()
      .from('events')
      .update(updates)
      .eq('id', body.id)
      .select('id, slug, title, title_hindi, description, organizer, community, event_date, venue, google_meet, youtube_live, status')
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json({ event: data })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
