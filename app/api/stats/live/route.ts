import { NextResponse } from 'next/server'
import { unstable_noStore as noStore } from 'next/cache'
import { getSupabaseAdmin, getSupabasePublic } from '@/lib/supabase/admin'
import { COMMUNITIES } from '@/lib/communities'
import { getAge } from '@/lib/utils'

export const dynamic = 'force-dynamic'

function maskPublicName(fullName?: string | null): string {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'Verified Member'
  if (parts.length === 1) return `${parts[0].slice(0, 4)}.`
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`
}

/**
 * Serves live non-static platform metrics, community counts, anonymized verified previews,
 * and active events directly from Supabase (zero static demo placeholders).
 */
export async function GET() {
  noStore()
  try {
    const admin = getSupabaseAdmin()
    const pub = getSupabasePublic()

    let profilesRes = await admin
      .from('profiles')
      .select('id, name, gender, date_of_birth, city, state, education, occupation, community, gotra, completeness, is_premium, created_at')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(400)

    if (profilesRes.error) {
      profilesRes = await pub
        .from('profiles')
        .select('id, name, gender, date_of_birth, city, state, education, occupation, community, gotra, completeness, is_premium, created_at')
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(400)
    }

    const rows = profilesRes.data || []
    const totalProfiles = rows.length

    const stateSet = new Set<string>()
    const communityCounts: Record<string, number> = {}
    for (const c of COMMUNITIES) communityCounts[c.value] = 0

    for (const p of rows) {
      if (p.state && String(p.state).trim()) {
        stateSet.add(String(p.state).trim().toLowerCase())
      }
      if (p.community) {
        const key = String(p.community)
        communityCounts[key] = (communityCounts[key] || 0) + 1
      }
    }

    // Pick balanced diverse anonymized spotlights (never exposes phones or private photo URLs)
    const spotlights = rows
      .filter(p => p.name && (p.city || p.occupation || p.education))
      .slice(0, 6)
      .map(p => ({
        initial: String(p.name).charAt(0).toUpperCase(),
        displayName: maskPublicName(p.name),
        gender: p.gender,
        age: p.date_of_birth ? getAge(p.date_of_birth) : null,
        city: p.city || p.state || 'India',
        occ: p.occupation || p.education || 'Verified Member',
        edu: p.education || '',
        hasGotra: Boolean(p.gotra),
        community: p.community || 'lodhi_kshatriya',
      }))

    const { data: activeEvents } = await admin
      .from('events')
      .select('id, slug, title, title_hindi, organizer, community, event_date')
      .eq('status', 'active')
      .order('event_date', { ascending: true })
      .limit(3)

    const liveEvents = await Promise.all(
      (activeEvents || []).map(async (ev) => {
        const { count } = await admin
          .from('event_registrations')
          .select('id', { count: 'exact', head: true })
          .eq('event_id', ev.id)
        return { ...ev, registration_count: count ?? 0 }
      })
    )

    return NextResponse.json(
      {
        totalProfiles,
        totalStates: Math.max(1, stateSet.size),
        communityCounts,
        spotlights,
        liveEvents,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    )
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
