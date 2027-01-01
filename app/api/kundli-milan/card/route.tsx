import { NextRequest } from 'next/server'
import { ImageResponse } from 'next/og'
import { cleanCardText, getCardFonts } from '@/lib/biodataCardRenderer'
import { computeKundliMatch } from '@/lib/vedicKundli'

export const dynamic = 'force-dynamic'

/**
 * Generates a crisp, WhatsApp-shareable 36-Gun Ashtakoot score PNG card.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const g = body?.groom || {}
    const b = body?.bride || {}

    const res = computeKundliMatch(
      {
        name: String(g.name || 'Groom'),
        gender: 'male',
        dob: typeof g.dob === 'string' ? g.dob : '',
        birthTime: typeof g.birthTime === 'string' ? g.birthTime : '',
        gotra: typeof g.gotra === 'string' ? g.gotra : '',
      },
      {
        name: String(b.name || 'Bride'),
        gender: 'female',
        dob: typeof b.dob === 'string' ? b.dob : '',
        birthTime: typeof b.birthTime === 'string' ? b.birthTime : '',
        gotra: typeof b.gotra === 'string' ? b.gotra : '',
      }
    )

    const fonts = getCardFonts()
    const fontFamily = fonts.length > 0 ? 'WedlyLatin, WedlyDeva, sans-serif' : 'sans-serif'

    const scoreColor =
      res.tier === 'uttam' || res.tier === 'shreshtha'
        ? '#047857'
        : res.tier === 'madhyam'
          ? '#b45309'
          : '#be123c'

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#fffaf6',
            padding: 40,
            fontFamily,
          }}
        >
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
            {/* Header */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                backgroundImage: 'linear-gradient(135deg, #5c1d0c 0%, #9a3412 55%, #ea580c 100%)',
                padding: '32px 40px',
                color: '#ffffff',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase' }}>
                  ASHTAKOOT 36-GUN MILAN
                </div>
                <div style={{ fontSize: 20, fontWeight: 700 }}>Wedly Kundli</div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20 }}>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <div style={{ fontSize: 32, fontWeight: 700 }}>
                    {`${cleanCardText(res.groom.name, 'Groom')} & ${cleanCardText(res.bride.name, 'Bride')}`}
                  </div>
                  <div style={{ fontSize: 18, color: '#ffedd5', marginTop: 8 }}>
                    {`${cleanCardText(res.groom.rashi.nameEn)} / ${cleanCardText(res.groom.nakshatra.nameEn)}  •  ${cleanCardText(res.bride.rashi.nameEn)} / ${cleanCardText(res.bride.nakshatra.nameEn)}`}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#ffffff',
                    color: scoreColor,
                    borderRadius: 24,
                    padding: '16px 26px',
                  }}
                >
                  <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1 }}>
                    {`${res.totalScore}/36`}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 6 }}>GUN SCORE</div>
                </div>
              </div>
            </div>

            {/* Body */}
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, padding: '26px 36px', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#fff7ed',
                    border: '1px solid #fed7aa',
                    borderRadius: 18,
                    padding: '16px 22px',
                  }}
                >
                  <div style={{ fontSize: 20, fontWeight: 700, color: scoreColor }}>
                    {cleanCardText(res.verdictEn)}
                  </div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: res.gotraSafe === false ? '#be123c' : '#047857' }}>
                    {res.gotraSafe === true
                      ? 'Gotra Safe'
                      : res.gotraSafe === false
                        ? 'Same Gotra Flag'
                        : 'Ashtakoot Verified'}
                  </div>
                </div>

                {/* Groom & Bride Summary Pair */}
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      width: '49%',
                      backgroundColor: '#fffaf6',
                      border: '1px solid #fed7aa',
                      borderRadius: 18,
                      padding: '16px 20px',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#9a3412', marginBottom: 4 }}>GROOM CHART</div>
                    <div style={{ fontSize: 19, fontWeight: 700, color: '#431407' }}>
                      {`${res.groom.rashi.nameEn} · ${res.groom.nakshatra.nameEn}`}
                    </div>
                    <div style={{ fontSize: 15, color: '#78716c', marginTop: 4 }}>
                      {`Pada ${res.groom.pada} · ${res.groom.ganaLabel} · ${res.groom.nadiLabel} Nadi`}
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      width: '49%',
                      backgroundColor: '#fff5f7',
                      border: '1px solid #fecdd3',
                      borderRadius: 18,
                      padding: '16px 20px',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#be123c', marginBottom: 4 }}>BRIDE CHART</div>
                    <div style={{ fontSize: 19, fontWeight: 700, color: '#431407' }}>
                      {`${res.bride.rashi.nameEn} · ${res.bride.nakshatra.nameEn}`}
                    </div>
                    <div style={{ fontSize: 15, color: '#78716c', marginTop: 4 }}>
                      {`Pada ${res.bride.pada} · ${res.bride.ganaLabel} · ${res.bride.nadiLabel} Nadi`}
                    </div>
                  </div>
                </div>

                {/* 8 Koota Pillars */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
                  {res.kootas.map(k => (
                    <div
                      key={k.key}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        width: '48.8%',
                        backgroundColor: '#fffaf6',
                        border: '1px solid #ffedd5',
                        borderRadius: 16,
                        padding: '18px 20px',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <div style={{ fontSize: 19, fontWeight: 700, color: '#431407' }}>{k.nameEn}</div>
                        <div style={{ fontSize: 13, color: '#78716c', marginTop: 3 }}>
                          {cleanCardText(k.summaryEn, '')}
                        </div>
                      </div>
                      <div style={{ fontSize: 22, fontWeight: 700, color: '#c2410c' }}>
                        {`${k.score}/${k.max}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderTop: '2px solid #ffedd5',
                  paddingTop: 18,
                  marginTop: 10,
                }}
              >
                <div style={{ fontSize: 17, color: '#78716c' }}>
                  Check free 36-Gun Milan &amp; Gotra Match
                </div>
                <div style={{ fontSize: 19, color: '#c2410c', fontWeight: 700 }}>
                  wedly.co.in/kundli-milan
                </div>
              </div>
            </div>
          </div>
        </div>
      ),
      {
        width: 900,
        height: 1120,
        fonts: fonts.length > 0 ? fonts : undefined,
        headers: {
          'Content-Disposition': 'attachment; filename="wedly-kundli-36-gun.png"',
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    )
  } catch {
    return new Response('Failed to generate Kundli card', { status: 500 })
  }
}
