import { getSupabaseAdmin, getSupabasePublic } from '@/lib/supabase/admin'
import { COMMUNITIES } from '@/lib/communities'
import { getAge } from '@/lib/utils'

export {
  SITE_URL,
  SITE_NAME,
  SAMAJ_LANDING_PAGES,
  getSamajPageBySlug,
  type SamajLandingConfig,
} from '@/lib/seoConfig'

function maskPublicName(fullName?: string | null): string {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'Verified Member'
  if (parts.length === 1) return `${parts[0].slice(0, 4)}.`
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`
}

export async function getPublicSamajStats(communityKey?: string, cityFilter?: string) {
  try {
    const admin = getSupabaseAdmin()
    const pub = getSupabasePublic()

    let pRes = await admin
      .from('profiles')
      .select('id, name, gender, date_of_birth, city, state, education, occupation, community, gotra')
      .eq('status', 'approved')
      .order('created_at', { ascending: false })
      .limit(400)

    if (pRes.error) {
      pRes = await pub
        .from('profiles')
        .select('id, name, gender, date_of_birth, city, state, education, occupation, community, gotra')
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(400)
    }

    const all = pRes.data || []
    const byCommunity = communityKey ? all.filter(r => r.community === communityKey) : all
    const byCity = cityFilter
      ? byCommunity.filter(r => String(r.city || '').toLowerCase().includes(cityFilter.toLowerCase()))
      : byCommunity

    const previewSource = byCity.length >= 2 ? byCity : byCommunity.length > 0 ? byCommunity : all
    const previews = previewSource
      .filter(r => r.name && (r.city || r.occupation || r.education))
      .slice(0, 6)
      .map(r => ({
        initial: String(r.name).charAt(0).toUpperCase(),
        displayName: maskPublicName(r.name),
        gender: r.gender || 'male',
        age: r.date_of_birth ? getAge(r.date_of_birth) : null,
        city: r.city || r.state || 'India',
        occ: r.occupation || r.education || 'Verified Profile',
        hasGotra: Boolean(r.gotra),
      }))

    const countsByCommunity: Record<string, number> = {}
    for (const c of COMMUNITIES) countsByCommunity[c.value] = 0
    for (const r of all) {
      if (r.community) countsByCommunity[r.community] = (countsByCommunity[r.community] || 0) + 1
    }

    const { data: activeEvents } = await admin
      .from('events')
      .select('id, slug, title, title_hindi, organizer, community, event_date, venue')
      .eq('status', 'active')
      .order('event_date', { ascending: true })
      .limit(4)
      .then(res => res, () => ({ data: [] }))

    const matchedEvents = (activeEvents || []).filter(
      (e: any) => !communityKey || e.community === communityKey
    )

    return {
      totalApproved: all.length,
      communityCount: byCommunity.length,
      cityCount: byCity.length,
      countsByCommunity,
      previews,
      events: matchedEvents.length > 0 ? matchedEvents : (activeEvents || []).slice(0, 2),
    }
  } catch {
    return {
      totalApproved: 0,
      communityCount: 0,
      cityCount: 0,
      countsByCommunity: {},
      previews: [],
      events: [],
    }
  }
}
