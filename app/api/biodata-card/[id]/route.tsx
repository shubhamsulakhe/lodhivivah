import { NextRequest } from 'next/server'
import { getSupabaseAdmin, getSupabasePublic } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getCommunityLabel } from '@/lib/communities'
import { buildBiodataCardImage, sanitizeAscii } from '@/lib/biodataCardRenderer'
import { getAge, cmToFeet } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const PROFILE_SELECT =
  'id, name, gender, date_of_birth, height_cm, community, gotra, education, occupation, city, state, father_name, family_type, photo_url, status'

async function fetchProfileForCard(profileId: string) {
  try {
    const serverClient = await createServerClient()
    const { data } = await serverClient
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', profileId)
      .maybeSingle()
    if (data) return data
  } catch {
    // Ignore cookie failure
  }

  try {
    const { data } = await getSupabasePublic()
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', profileId)
      .maybeSingle()
    if (data) return data
  } catch {
    // Fallback to admin
  }

  try {
    const { data } = await getSupabaseAdmin()
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', profileId)
      .maybeSingle()
    if (data) return data
  } catch {
    // Exhausted clients
  }

  return null
}

async function fetchSafeAvatarDataUri(photoUrl?: string | null): Promise<string | null> {
  if (!photoUrl || !photoUrl.startsWith('http')) return null
  try {
    const res = await fetch(photoUrl, { signal: AbortSignal.timeout(3500) })
    if (!res.ok) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length < 16 || buf.length > 4 * 1024 * 1024) return null

    let mime: string | null = null
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      mime = 'image/png'
    } else if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      mime = 'image/jpeg'
    } else if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
      mime = 'image/gif'
    }
    if (!mime) return null

    return `data:${mime};base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const profile = await fetchProfileForCard(params.id)
    if (!profile) {
      return new Response('Profile not found', { status: 404 })
    }

    const avatarDataUri = await fetchSafeAvatarDataUri(profile.photo_url)
    const name = sanitizeAscii(profile.name, 'Wedly Member')
    const samaj = sanitizeAscii(getCommunityLabel(profile.community || ''), 'Community Member')
    const ageText = profile.date_of_birth ? `${getAge(profile.date_of_birth)} yrs` : 'Verified'
    const heightText = profile.height_cm ? cmToFeet(profile.height_cm) : ''
    const subtitle = [samaj, ageText, heightText].filter(Boolean).join('  •  ')
    const location = sanitizeAscii([profile.city, profile.state].filter(Boolean).join(', '), 'India')
    const fileSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile'

    return buildBiodataCardImage({
      roleLabel: profile.gender === 'female' ? 'BRIDE PROFILE' : 'GROOM PROFILE',
      badgeLabel: 'Wedly Verified',
      name,
      subtitle,
      initial: name.charAt(0).toUpperCase(),
      avatarDataUri,
      rows: [
        { label: 'Education', value: sanitizeAscii(profile.education) },
        { label: 'Occupation', value: sanitizeAscii(profile.occupation) },
        { label: 'Location', value: location },
        { label: 'Gotra', value: sanitizeAscii(profile.gotra, 'Ask family') },
        { label: 'Father', value: sanitizeAscii(profile.father_name, 'Verified Family') },
      ],
      footerLeft: 'Contact protected for family privacy',
      footerRight: 'wedly.co.in/biodata-maker',
      fileSlug,
      inline: req.nextUrl.searchParams.get('inline') === '1',
    })
  } catch {
    return new Response('Failed to generate card', { status: 500 })
  }
}
