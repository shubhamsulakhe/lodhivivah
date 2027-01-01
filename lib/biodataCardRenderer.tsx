import fs from 'node:fs'
import path from 'node:path'
import { ImageResponse } from 'next/og'

export type BiodataCardTheme = 'saffron' | 'royal_maroon' | 'cream_gold'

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
  theme?: BiodataCardTheme
}

interface FontEntry {
  name: string
  data: Buffer
  weight: 400 | 700
  style: 'normal'
}

let cachedFonts: FontEntry[] | null = null

export function getCardFonts(): FontEntry[] {
  if (cachedFonts) return cachedFonts
  const dir = path.join(process.cwd(), 'public', 'fonts')
  const entries: FontEntry[] = []

  const tryRead = (file: string, name: string, weight: 400 | 700) => {
    try {
      const p = path.join(dir, file)
      if (fs.existsSync(p)) {
        entries.push({ name, data: fs.readFileSync(p), weight, style: 'normal' })
      }
    } catch {
      // Ignore missing font
    }
  }

  tryRead('noto-latin-400.woff', 'WedlyLatin', 400)
  tryRead('noto-latin-700.woff', 'WedlyLatin', 700)
  tryRead('noto-deva-400.ttf', 'WedlyDeva', 400)
  tryRead('noto-deva-700.ttf', 'WedlyDeva', 700)

  cachedFonts = entries
  return entries
}

const THEMES: Record<
  BiodataCardTheme,
  {
    outerBg: string
    border: string
    headerGradient: string
    subtitleColor: string
    rowBg: string
    rowBorder: string
    labelColor: string
    valueColor: string
    accentColor: string
  }
> = {
  saffron: {
    outerBg: '#fffaf6',
    border: '#fed7aa',
    headerGradient: 'linear-gradient(135deg, #5c1d0c 0%, #9a3412 55%, #ea580c 100%)',
    subtitleColor: '#ffedd5',
    rowBg: '#fffaf6',
    rowBorder: '#ffedd5',
    labelColor: '#9a3412',
    valueColor: '#292524',
    accentColor: '#c2410c',
  },
  royal_maroon: {
    outerBg: '#fff5f7',
    border: '#fda4af',
    headerGradient: 'linear-gradient(135deg, #4c0519 0%, #881337 55%, #be123c 100%)',
    subtitleColor: '#ffe4e6',
    rowBg: '#fff8fa',
    rowBorder: '#ffe4e6',
    labelColor: '#881337',
    valueColor: '#1f2937',
    accentColor: '#be123c',
  },
  cream_gold: {
    outerBg: '#fefce8',
    border: '#fde047',
    headerGradient: 'linear-gradient(135deg, #3b2204 0%, #78350f 55%, #b45309 100%)',
    subtitleColor: '#fef3c7',
    rowBg: '#fffbeb',
    rowBorder: '#fde68a',
    labelColor: '#92400e',
    valueColor: '#1c1917',
    accentColor: '#b45309',
  },
}

/**
 * Strips characters server Satori lacks HarfBuzz Indic shaping for;
 * full Hindi+English cards render natively via client HarfBuzz Canvas.
 */
export function cleanCardText(val?: string | null, fallback = 'Not specified') {
  if (!val) return fallback
  const cleaned = String(val)
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
  return cleaned || fallback
}

// Legacy alias kept cleanly for compatibility
export const sanitizeAscii = cleanCardText

export function buildBiodataCardImage(input: BiodataCardInput) {
  const theme = THEMES[input.theme || 'saffron'] || THEMES.saffron
  const compact = input.rows.length > 5
  const rowPad = compact ? '13px 22px' : '18px 24px'
  const fonts = getCardFonts()
  const fontFamily = fonts.length > 0 ? 'WedlyLatin, WedlyDeva, sans-serif' : 'sans-serif'

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: theme.outerBg,
          padding: 44,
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
            border: `3px solid ${theme.border}`,
            overflow: 'hidden',
          }}
        >
          {/* Header */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              backgroundImage: theme.headerGradient,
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
              <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: 0.5 }}>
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
                    fontWeight: 700,
                    color: '#ffffff',
                    border: '4px solid rgba(255,255,255,0.5)',
                  }}
                >
                  {input.initial}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.15, marginBottom: 10 }}>
                  {input.name}
                </div>
                <div style={{ fontSize: 20, color: theme.subtitleColor, fontWeight: 400 }}>
                  {input.subtitle}
                </div>
              </div>
            </div>
          </div>

          {/* Rows */}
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
                    backgroundColor: theme.rowBg,
                    border: `1px solid ${theme.rowBorder}`,
                    borderRadius: 18,
                    padding: rowPad,
                  }}
                >
                  <div style={{ fontSize: 19, color: theme.labelColor, fontWeight: 700 }}>{r.label}</div>
                  <div style={{ fontSize: 20, color: theme.valueColor, fontWeight: 700, maxWidth: 460 }}>
                    {r.value}
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                borderTop: `2px solid ${theme.rowBorder}`,
                paddingTop: 20,
                marginTop: 16,
              }}
            >
              <div style={{ fontSize: 17, color: '#78716c', fontWeight: 400 }}>
                {input.footerLeft}
              </div>
              <div style={{ fontSize: 19, color: theme.accentColor, fontWeight: 700 }}>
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
      fonts: fonts.length > 0 ? fonts : undefined,
      headers: {
        'Content-Disposition': `${input.inline ? 'inline' : 'attachment'}; filename="wedly-biodata-${input.fileSlug}.png"`,
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  )
}
