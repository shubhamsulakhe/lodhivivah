import { ImageResponse } from 'next/og'
import { NextRequest } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { getCommunityLabel } from '@/lib/communities'
import { getAge, cmToFeet } from '@/lib/utils'

export const dynamic = 'force-dynamic'

function sanitizeAscii(val?: string | null, fallback = 'Not specified') {
  if (!val) return fallback
  // Strip characters Satori's default Latin font cannot render to avoid broken glyphs
  const cleaned = String(val).replace(/[^\x20-\x7E]/g, '').trim()
  return cleaned || fallback
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const admin = getSupabaseAdmin()
    const { data: profile, error } = await admin
      .from('profiles')
      .select('id, name, gender, date_of_birth, height_cm, community, gotra, education, occupation, city, state, father_name, family_type, photo_url, status')
      .eq('id', params.id)
      .maybeSingle()

    if (error || !profile) {
      return new Response('Profile not found', { status: 404 })
    }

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
                background: 'linear-gradient(135deg, #5c1d0c 0%, #9a3412 55%, #ea580c 100%)',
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
                {profile.photo_url ? (
                  <img
                    src={profile.photo_url}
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
      }
    )
  } catch {
    return new Response('Failed to generate card', { status: 500 })
  }
}
