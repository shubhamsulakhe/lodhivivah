import { ImageResponse } from 'next/og'

export interface BiodataCardRow {
  label: string
  value: string
}

export interface BiodataCardInput {
  roleLabel: string
  badgeLabel: string
  name: string
  subtitle: string
  initial: string
  avatarDataUri: string | null
  rows: BiodataCardRow[]
  footerLeft: string
  footerRight: string
  fileSlug: string
  inline?: boolean
}

export function sanitizeAscii(val?: string | null, fallback = 'Not specified') {
  if (!val) return fallback
  // Strip characters Satori's default Latin font cannot render cleanly
  const cleaned = String(val).replace(/[^\x20-\x7E]/g, '').trim()
  return cleaned || fallback
}

export function buildBiodataCardImage(input: BiodataCardInput) {
  const compact = input.rows.length > 5
  const rowPad = compact ? '13px 22px' : '18px 24px'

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
              padding: '34px 40px',
              color: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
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
                {input.roleLabel}
              </div>
              <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: 0.5 }}>
                {input.badgeLabel}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
              {input.avatarDataUri ? (
                <img
                  src={input.avatarDataUri}
                  width={140}
                  height={140}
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
                    width: 140,
                    height: 140,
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
                  {input.initial}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                <div style={{ fontSize: 42, fontWeight: 900, lineHeight: 1.15, marginBottom: 10 }}>
                  {input.name}
                </div>
                <div style={{ fontSize: 21, color: '#ffedd5', fontWeight: 600 }}>
                  {input.subtitle}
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
              padding: compact ? '28px 40px' : '34px 40px',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 14 : 18 }}>
              {input.rows.slice(0, 6).map(r => (
                <div
                  key={r.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#fffaf6',
                    border: '1px solid #ffedd5',
                    borderRadius: 18,
                    padding: rowPad,
                  }}
                >
                  <div style={{ fontSize: 19, color: '#9a3412', fontWeight: 700 }}>{r.label}</div>
                  <div style={{ fontSize: 21, color: '#292524', fontWeight: 700, maxWidth: 460 }}>
                    {r.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Viral Footer Branding */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: '2px solid #ffedd5',
                paddingTop: 20,
                marginTop: 16,
              }}
            >
              <div style={{ fontSize: 17, color: '#78716c', fontWeight: 600 }}>
                {input.footerLeft}
              </div>
              <div style={{ fontSize: 19, color: '#c2410c', fontWeight: 800 }}>
                {input.footerRight}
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
        'Content-Disposition': `${input.inline ? 'inline' : 'attachment'}; filename="wedly-biodata-${input.fileSlug}.png"`,
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  )
}
