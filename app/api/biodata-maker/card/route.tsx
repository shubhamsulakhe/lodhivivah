import { NextRequest } from 'next/server'
import { getCommunityLabel } from '@/lib/communities'
import {
  BiodataCardTheme,
  buildBiodataCardImage,
  cleanCardText,
} from '@/lib/biodataCardRenderer'
import { cmToFeet, getAge } from '@/lib/utils'

export const dynamic = 'force-dynamic'

function validateSafeDataUri(raw?: unknown): string | null {
  if (typeof raw !== 'string') return null
  if (raw.length > 2_500_000) return null
  if (/^data:image\/(png|jpeg|jpg|gif);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
    return raw
  }
  return null
}

/**
 * Zero-login public PNG biodata card generator supporting Hindi + English & 3 themes.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const name = cleanCardText(body?.name, 'Wedly Candidate').slice(0, 48)
    const samaj = cleanCardText(getCommunityLabel(body?.community || ''), 'Samaj Family')

    const age = body?.date_of_birth ? getAge(String(body.date_of_birth)) : null
    const ageText = age && age >= 18 && age <= 70 ? `${age} yrs` : cleanCardText(body?.age, 'Eligible')
    const heightNum = Number(body?.height_cm)
    const heightText =
      !isNaN(heightNum) && heightNum >= 120 && heightNum <= 220
        ? cmToFeet(heightNum)
        : cleanCardText(body?.height_text, '')
    const subtitle = [samaj, ageText, heightText].filter(Boolean).join('  •  ')

    const location = cleanCardText([body?.city, body?.state].filter(Boolean).join(', '), 'India')
    const avatarDataUri = validateSafeDataUri(body?.photoDataUri)
    const hideMobile = body?.hideMobile !== false
    const cleanPhone = String(body?.phone || '').replace(/\D/g, '').slice(0, 10)
    const validThemes: BiodataCardTheme[] = ['saffron', 'royal_maroon', 'cream_gold']
    const theme: BiodataCardTheme = validThemes.includes(body?.theme) ? body.theme : 'saffron'

    const rows = [
      { label: 'Education', value: cleanCardText(body?.education).slice(0, 42) },
      { label: 'Occupation', value: cleanCardText(body?.occupation).slice(0, 42) },
      ...(body?.annual_income ? [{ label: 'Income', value: cleanCardText(body.annual_income).slice(0, 38) }] : []),
      { label: 'Location', value: location.slice(0, 42) },
      { label: 'Gotra', value: cleanCardText(body?.gotra, 'Ask family').slice(0, 38) },
      {
        label: !hideMobile && cleanPhone ? 'Contact' : 'Father',
        value:
          !hideMobile && cleanPhone
            ? `+91 ${cleanPhone}`
            : cleanCardText(body?.father_name, 'Family Details Included').slice(0, 42),
      },
    ]

    const fileSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'card'

    return buildBiodataCardImage({
      roleLabel: body?.gender === 'female' ? 'BRIDE BIODATA' : 'GROOM BIODATA',
      badgeLabel: 'Wedly Biodata',
      name,
      subtitle,
      initial: name.charAt(0).toUpperCase(),
      avatarDataUri,
      rows,
      footerLeft: 'Make yours free in 10s',
      footerRight: 'wedly.co.in/biodata-maker',
      fileSlug,
      inline: Boolean(body?.inline),
      theme,
    })
  } catch {
    return new Response('Failed to generate biodata card', { status: 500 })
  }
}
