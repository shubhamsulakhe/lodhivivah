'use client'
import { KundliMatchResult } from '@/lib/vedicKundli'

export type CardThemeId = 'saffron' | 'royal_maroon' | 'cream_gold'

const THEME_PALETTES: Record<
  CardThemeId,
  {
    outerBg: string
    border: string
    gradStart: string
    gradMid: string
    gradEnd: string
    subtitle: string
    rowBg: string
    rowBorder: string
    label: string
    value: string
    accent: string
  }
> = {
  saffron: {
    outerBg: '#fffaf6',
    border: '#fed7aa',
    gradStart: '#5c1d0c',
    gradMid: '#9a3412',
    gradEnd: '#ea580c',
    subtitle: '#ffedd5',
    rowBg: '#fffaf6',
    rowBorder: '#ffedd5',
    label: '#9a3412',
    value: '#292524',
    accent: '#c2410c',
  },
  royal_maroon: {
    outerBg: '#fff5f7',
    border: '#fda4af',
    gradStart: '#4c0519',
    gradMid: '#881337',
    gradEnd: '#be123c',
    subtitle: '#ffe4e6',
    rowBg: '#fff8fa',
    rowBorder: '#ffe4e6',
    label: '#881337',
    value: '#1f2937',
    accent: '#be123c',
  },
  cream_gold: {
    outerBg: '#fefce8',
    border: '#fde047',
    gradStart: '#3b2204',
    gradMid: '#78350f',
    gradEnd: '#b45309',
    subtitle: '#fef3c7',
    rowBg: '#fffbeb',
    rowBorder: '#fde68a',
    label: '#92400e',
    value: '#1c1917',
    accent: '#b45309',
  },
}

const FONT_STACK = 'system-ui, -apple-system, "Segoe UI", "Noto Sans Devanagari", sans-serif'

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | [number, number, number, number]
) {
  const [tl, tr, br, bl] = typeof r === 'number' ? [r, r, r, r] : r
  ctx.beginPath()
  ctx.moveTo(x + tl, y)
  ctx.lineTo(x + w - tr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + tr)
  ctx.lineTo(x + w, y + h - br)
  ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h)
  ctx.lineTo(x + bl, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - bl)
  ctx.lineTo(x, y + tl)
  ctx.quadraticCurveTo(x, y, x + tl, y)
  ctx.closePath()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const str = String(text || '').trim()
  if (ctx.measureText(str).width <= maxWidth) return str
  let trimmed = str
  while (trimmed.length > 3 && ctx.measureText(trimmed + '…').width > maxWidth) {
    trimmed = trimmed.slice(0, -1)
  }
  return trimmed + '…'
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

async function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('PNG export failed'))
    }, 'image/png')
  })
}

export interface ClientBiodataCardInput {
  name: string
  roleLabel: string
  subtitle: string
  rows: { label: string; value: string }[]
  photoDataUri?: string | null
  theme?: CardThemeId
}

/**
 * Generates a crisp 900x1120 biodata PNG using native OS/browser HarfBuzz text shaping
 * so Devanagari Hindi + English ligatures & matras render cleanly at zero server cost.
 */
export async function renderBiodataCanvasPng(input: ClientBiodataCardInput): Promise<Blob> {
  const palette = THEME_PALETTES[input.theme || 'saffron'] || THEME_PALETTES.saffron
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 1120
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported')

  // Outer background
  ctx.fillStyle = palette.outerBg
  ctx.fillRect(0, 0, 900, 1120)

  // Inner white card with border
  drawRoundedRect(ctx, 44, 44, 812, 1032, 32)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = palette.border
  ctx.stroke()

  // Header gradient banner
  const grad = ctx.createLinearGradient(44, 44, 856, 336)
  grad.addColorStop(0, palette.gradStart)
  grad.addColorStop(0.55, palette.gradMid)
  grad.addColorStop(1, palette.gradEnd)
  drawRoundedRect(ctx, 44, 44, 812, 290, [32, 32, 0, 0])
  ctx.fillStyle = grad
  ctx.fill()

  // Role badge pill + Brand text
  drawRoundedRect(ctx, 84, 78, 190, 36, 18)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fill()

  ctx.fillStyle = '#ffffff'
  ctx.font = `700 15px ${FONT_STACK}`
  ctx.textBaseline = 'middle'
  ctx.fillText(input.roleLabel, 104, 96)

  ctx.textAlign = 'right'
  ctx.font = `700 22px ${FONT_STACK}`
  ctx.fillText('Wedly Biodata', 816, 96)
  ctx.textAlign = 'left'

  // Avatar or Initial box
  const ax = 84
  const ay = 148
  const asize = 142
  let drewPhoto = false
  if (input.photoDataUri) {
    try {
      const img = await loadImage(input.photoDataUri)
      ctx.save()
      drawRoundedRect(ctx, ax, ay, asize, asize, 28)
      ctx.clip()
      ctx.drawImage(img, ax, ay, asize, asize)
      ctx.restore()
      drewPhoto = true
    } catch {
      drewPhoto = false
    }
  }
  if (!drewPhoto) {
    drawRoundedRect(ctx, ax, ay, asize, asize, 28)
    ctx.fillStyle = 'rgba(255,255,255,0.20)'
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 62px ${FONT_STACK}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((input.name || 'W').trim().charAt(0).toUpperCase(), ax + asize / 2, ay + asize / 2 + 2)
    ctx.textAlign = 'left'
  }
  drawRoundedRect(ctx, ax, ay, asize, asize, 28)
  ctx.lineWidth = 4
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.stroke()

  // Candidate Name + Subtitle
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'alphabetic'
  ctx.font = `700 38px ${FONT_STACK}`
  ctx.fillText(fitText(ctx, input.name || 'Wedly Member', 550), 252, 206)

  ctx.fillStyle = palette.subtitle
  ctx.font = `600 20px ${FONT_STACK}`
  ctx.fillText(fitText(ctx, input.subtitle || 'Community Family', 550), 252, 246)

  // Rows
  const visibleRows = input.rows.slice(0, 6)
  const startY = 368
  const rowGap = visibleRows.length > 5 ? 16 : 22
  const rowH = visibleRows.length > 5 ? 82 : 96

  visibleRows.forEach((row, idx) => {
    const ry = startY + idx * (rowH + rowGap)
    drawRoundedRect(ctx, 84, ry, 732, rowH, 18)
    ctx.fillStyle = palette.rowBg
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = palette.rowBorder
    ctx.stroke()

    ctx.textBaseline = 'middle'
    ctx.fillStyle = palette.label
    ctx.font = `700 20px ${FONT_STACK}`
    ctx.fillText(row.label, 110, ry + rowH / 2)

    ctx.textAlign = 'right'
    ctx.fillStyle = palette.value
    ctx.font = `700 21px ${FONT_STACK}`
    ctx.fillText(fitText(ctx, row.value || '—', 460), 790, ry + rowH / 2)
    ctx.textAlign = 'left'
  })

  // Footer divider & branding
  ctx.beginPath()
  ctx.moveTo(84, 996)
  ctx.lineTo(816, 996)
  ctx.lineWidth = 2
  ctx.strokeStyle = palette.rowBorder
  ctx.stroke()

  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#78716c'
  ctx.font = `600 17px ${FONT_STACK}`
  ctx.fillText('Make yours free in 10s', 84, 1034)

  ctx.textAlign = 'right'
  ctx.fillStyle = palette.accent
  ctx.font = `700 19px ${FONT_STACK}`
  ctx.fillText('wedly.co.in/biodata-maker', 816, 1034)
  ctx.textAlign = 'left'

  return canvasToBlob(canvas)
}

/**
 * Generates a crisp 900x1120 Vedic 36-Gun Ashtakoot scorecard PNG with native Devanagari shaping.
 */
export async function renderKundliCanvasPng(res: KundliMatchResult): Promise<Blob> {
  const palette = THEME_PALETTES.saffron
  const canvas = document.createElement('canvas')
  canvas.width = 900
  canvas.height = 1120
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas not supported')

  ctx.fillStyle = palette.outerBg
  ctx.fillRect(0, 0, 900, 1120)

  drawRoundedRect(ctx, 40, 40, 820, 1040, 32)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = palette.border
  ctx.stroke()

  // Header
  const grad = ctx.createLinearGradient(40, 40, 860, 265)
  grad.addColorStop(0, palette.gradStart)
  grad.addColorStop(0.55, palette.gradMid)
  grad.addColorStop(1, palette.gradEnd)
  drawRoundedRect(ctx, 40, 40, 820, 224, [32, 32, 0, 0])
  ctx.fillStyle = grad
  ctx.fill()

  ctx.fillStyle = '#ffedd5'
  ctx.textBaseline = 'middle'
  ctx.font = `700 15px ${FONT_STACK}`
  ctx.fillText('ASHTAKOOT 36-GUN MILAN', 80, 82)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 20px ${FONT_STACK}`
  ctx.fillText('Wedly Kundli', 820, 82)
  ctx.textAlign = 'left'

  // Couple Names
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 32px ${FONT_STACK}`
  ctx.fillText(fitText(ctx, `${res.groom.name}  &  ${res.bride.name}`, 530), 80, 152)

  ctx.fillStyle = '#ffedd5'
  ctx.font = `600 18px ${FONT_STACK}`
  ctx.fillText(
    fitText(
      ctx,
      `${res.groom.rashi.nameHi} (${res.groom.nakshatra.nameHi})  •  ${res.bride.rashi.nameHi} (${res.bride.nakshatra.nameHi})`,
      530
    ),
    80,
    196
  )

  // White Score Pill on right
  const scoreColor =
    res.tier === 'uttam' || res.tier === 'shreshtha'
      ? '#047857'
      : res.tier === 'madhyam'
        ? '#b45309'
        : '#be123c'

  drawRoundedRect(ctx, 636, 118, 184, 112, 22)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = scoreColor
  ctx.font = `700 38px ${FONT_STACK}`
  ctx.fillText(`${res.totalScore}/36`, 728, 162)
  ctx.font = `700 13px ${FONT_STACK}`
  ctx.fillText('GUN SCORE', 728, 202)
  ctx.textAlign = 'left'

  // Verdict + Gotra Strip
  drawRoundedRect(ctx, 76, 290, 748, 62, 16)
  ctx.fillStyle = '#fff7ed'
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#fed7aa'
  ctx.stroke()

  ctx.fillStyle = scoreColor
  ctx.font = `700 20px ${FONT_STACK}`
  ctx.fillText(fitText(ctx, `${res.verdictHi} · ${res.verdictEn}`, 510), 98, 321)

  ctx.textAlign = 'right'
  ctx.fillStyle = res.gotraSafe === false ? '#be123c' : '#047857'
  ctx.font = `700 17px ${FONT_STACK}`
  ctx.fillText(
    res.gotraSafe === true ? '✓ Gotra Safe' : res.gotraSafe === false ? '⚠ Same Gotra' : 'Ashtakoot Verified',
    802,
    321
  )
  ctx.textAlign = 'left'

  // Groom & Bride Astro Cards
  const charts = [
    { x: 76, title: 'GROOM CHART (वर)', titleColor: '#9a3412', bg: '#fffaf6', border: '#fed7aa', data: res.groom },
    { x: 460, title: 'BRIDE CHART (वधू)', titleColor: '#be123c', bg: '#fff5f7', border: '#fecdd3', data: res.bride },
  ]
  for (const ch of charts) {
    drawRoundedRect(ctx, ch.x, 372, 364, 108, 18)
    ctx.fillStyle = ch.bg
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = ch.border
    ctx.stroke()

    ctx.fillStyle = ch.titleColor
    ctx.font = `700 13px ${FONT_STACK}`
    ctx.fillText(ch.title, ch.x + 20, 398)

    ctx.fillStyle = '#431407'
    ctx.font = `700 19px ${FONT_STACK}`
    ctx.fillText(fitText(ctx, `${ch.data.rashi.nameEn} · ${ch.data.nakshatra.nameEn}`, 324), ch.x + 20, 428)

    ctx.fillStyle = '#78716c'
    ctx.font = `500 15px ${FONT_STACK}`
    ctx.fillText(
      `Pada ${ch.data.pada} · ${ch.data.ganaLabel} · ${ch.data.nadiLabel} Nadi`,
      ch.x + 20,
      458
    )
  }

  // 8 Koota 2x4 Grid
  res.kootas.forEach((k, idx) => {
    const col = idx % 2
    const row = Math.floor(idx / 2)
    const kx = 76 + col * 384
    const ky = 502 + row * 116

    drawRoundedRect(ctx, kx, ky, 364, 98, 16)
    ctx.fillStyle = '#fffaf6'
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#ffedd5'
    ctx.stroke()

    ctx.fillStyle = '#431407'
    ctx.font = `700 19px ${FONT_STACK}`
    ctx.fillText(`${k.nameHi} (${k.nameEn})`, kx + 20, ky + 34)

    ctx.fillStyle = '#78716c'
    ctx.font = `500 14px ${FONT_STACK}`
    ctx.fillText(fitText(ctx, k.summaryEn, 240), kx + 20, ky + 66)

    ctx.textAlign = 'right'
    ctx.fillStyle = '#c2410c'
    ctx.font = `700 22px ${FONT_STACK}`
    ctx.fillText(`${k.score}/${k.max}`, kx + 342, ky + 48)
    ctx.textAlign = 'left'
  })

  // Footer
  ctx.beginPath()
  ctx.moveTo(76, 996)
  ctx.lineTo(824, 996)
  ctx.lineWidth = 2
  ctx.strokeStyle = '#ffedd5'
  ctx.stroke()

  ctx.fillStyle = '#78716c'
  ctx.font = `500 17px ${FONT_STACK}`
  ctx.fillText('Check free 36-Gun Milan & Gotra Match', 76, 1034)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#c2410c'
  ctx.font = `700 19px ${FONT_STACK}`
  ctx.fillText('wedly.co.in/kundli-milan', 824, 1034)
  ctx.textAlign = 'left'

  return canvasToBlob(canvas)
}
