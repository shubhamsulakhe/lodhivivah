import { ImageResponse } from 'next/og'
import { NextRequest } from 'next/server'
import { getSupabaseAdmin, getSupabasePublic } from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { getCommunityLabel } from '@/lib/communities'
import { getAge, cmToFeet } from '@/lib/utils'

export const dynamic = 'force-dynamic'

const PROFILE_SELECT =
  'id, name, gender, date_of_birth, height_cm, community, gotra, education, occupation, city, state, father_name, family_type, photo_url, status'

function sanitizeAscii(val?: string | null, fallback = 'Not specified') {
  if (!val) return fallback
  // Strip characters Satori's default Latin font cannot render to avoid broken glyphs
  const cleaned = String(val).replace(/[^\x20-\x7E]/g, '').trim()
  return cleaned || fallback
}

async function fetchProfileForCard(profileId: string) {
  // 1. Try logged-in cookie client first so users can download their own pending/incomplete card
  try {
    const serverClient = await createServerClient()
    const { data } = await serverClient
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', profileId)
      .maybeSingle()
    if (data) return data
  } catch {
    // Ignore cookie client failure
  }

  // 2. Public anon client (respects RLS; works even if service_role lacks GRANT on profiles)
  try {
    const { data } = await getSupabasePublic()
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', profileId)
      .maybeSingle()
    if (data) return data
  } catch {
    // Fallback to admin client
  }

  // 3. Service role client fallback
  try {
    const { data } = await getSupabaseAdmin()
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', profileId)
      .maybeSingle()
    if (data) return data
  } catch {
    // Exhausted all clients
  }

  return null
}

/**
 * Fetches an avatar image and validates PNG/JPEG/GIF magic bytes so WebP or dead URLs
 * never crash Satori ImageResponse generation.
 */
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
    const education = sanitizeAscii(profile.education)
    const occupation = sanitizeAscii(profile.occupation)
    const gotra = sanitizeAscii(profile.gotra, 'Ask family')
    const father = sanitizeAscii(profile.father_name, 'Verified Family')
    const roleLabel = profile.gender === 'female' ? 'BRIDE PROFILE' : 'GROOM PROFILE'
    const initial = name.charAt(0).toUpperCase()
    const fileSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile'
    const inlinePreview = req.nextUrl.searchParams.get('inline') === '1'

    const rows = [
      { label: 'Education', value: education },
      { label: 'Occupation', value: occupation },
      { label: 'Location', value: location },
      { label: 'Gotra', value: gotra },
      { label: 'Father', value: father },
    ]

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#fffaf6',
            padding: 44,
            fontFamily: 'sans-serif',
          }}
        >
          {/* Outer Invitation Border */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              backgroundColor: '#ffffff',
              borderRadius: 32,
              border: '3px solid #fed7aa',
              overflow: 'hidden',
            }}
          >
            {/* Header Banner */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                backgroundImage: 'linear-gradient(135deg, #5c1d0c 0%, #9a3412 55%, #ea580c 100%)',
                padding: '36px 40px',
                color: '#ffffff',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    backgroundColor: 'rgba(255,255,255,0.16)',
                    borderRadius: 999,
                    padding: '8px 18px',
                    fontSize: 16,
                    fontWeight: 700,
                    letterSpacing: 2,
                  }}
                >
                  {roleLabel}
                </div>
                <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: 0.5 }}>Wedly Verified</div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
                {avatarDataUri ? (
                  <img
                    src={avatarDataUri}
                    width={144}
                    height={144}
                    style={{
                      borderRadius: 28,
                      objectFit: 'cover',
                      border: '4px solid rgba(255,255,255,0.85)',
                    }}
                    alt=""
                  />
                ) : (
                  <div
                    style={{
                      width: 144,
                      height: 144,
                      borderRadius: 28,
                      backgroundColor: 'rgba(255,255,255,0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 64,
                      fontWeight: 900,
                      color: '#ffffff',
                      border: '4px solid rgba(255,255,255,0.5)',
                    }}
                  >
                    {initial}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <div style={{ fontSize: 44, fontWeight: 900, lineHeight: 1.15, marginBottom: 10 }}>
                    {name}
                  </div>
                  <div style={{ fontSize: 22, color: '#ffedd5', fontWeight: 600 }}>
                    {subtitle}
                  </div>
                </div>
              </div>
            </div>

            {/* Details Grid */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                padding: '34px 40px',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                {rows.map((r) => (
                  <div
                    key={r.label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: '#fffaf6',
                      border: '1px solid #ffedd5',
                      borderRadius: 18,
                      padding: '18px 24px',
                    }}
                  >
                    <div style={{ fontSize: 20, color: '#9a3412', fontWeight: 700 }}>{r.label}</div>
                    <div style={{ fontSize: 22, color: '#292524', fontWeight: 700 }}>{r.value}</div>
                  </div>
                ))}
              </div>

              {/* Footer Branding */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '2px solid #ffedd5',
                  paddingTop: 22,
                  marginTop: 20,
                }}
              >
                <div style={{ fontSize: 18, color: '#78716c', fontWeight: 600 }}>
                  Contact protected for family privacy
                </div>
                <div style={{ fontSize: 20, color: '#c2410c', fontWeight: 800 }}>
                  wedly.co.in
                </div>
              </div>
            </div>
          </div>
        </div>
      ),
      {
        width: 900,
        height: 1120,
        headers: {
          'Content-Disposition': `${inlinePreview ? 'inline' : 'attachment'}; filename="wedly-biodata-${fileSlug}.png"`,
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    )
  } catch {
    return new Response('Failed to generate card', { status: 500 })
  }
}
