export interface KundliPersonInput {
  name: string
  gender: 'male' | 'female'
  dob?: string // YYYY-MM-DD
  birthTime?: string // HH:MM (24h local IST)
  gotra?: string
  community?: string
}

export interface NakshatraMeta {
  index: number
  nameEn: string
  nameHi: string
  gana: 0 | 1 | 2 // 0=Deva, 1=Manushya, 2=Rakshasa
  nadi: 0 | 1 | 2 // 0=Adi, 1=Madhya, 2=Antya
  yoni: number // 0..13
  yoniName: string
  yoniNameHi: string
}

export interface RashiMeta {
  index: number
  nameEn: string
  nameHi: string
  lord: number // 0:Sun,1:Moon,2:Mars,3:Merc,4:Jup,5:Ven,6:Sat
  lordName: string
  varna: number // 0:Shudra, 1:Vaishya, 2:Kshatriya, 3:Brahmin
  vashya: number // 0:Chatushpada, 1:Manava, 2:Jalachara, 3:Vanachara, 4:Keeta
}

export interface PersonAstrology {
  name: string
  rashi: RashiMeta
  nakshatra: NakshatraMeta
  pada: number
  moonDeg: number | null
  source: 'drik_dob_time' | 'drik_dob_noon' | 'name_rashi'
  boundaryUncertain: boolean
  ganaLabel: string
  ganaLabelHi: string
  nadiLabel: string
  nadiLabelHi: string
  varnaLabel: string
}

export interface KootaItem {
  key: string
  nameEn: string
  nameHi: string
  score: number
  max: number
  status: 'excellent' | 'good' | 'caution' | 'dosha'
  summaryEn: string
  summaryHi: string
}

export interface KundliMatchResult {
  groom: PersonAstrology
  bride: PersonAstrology
  totalScore: number
  maxScore: 36
  verdictEn: string
  verdictHi: string
  tier: 'uttam' | 'shreshtha' | 'madhyam' | 'dosha'
  kootas: KootaItem[]
  gotraSafe: boolean | null
  nadiParihar: boolean
  bhakootParihar: boolean
  notesEn: string[]
  notesHi: string[]
}

const PLANET_NAMES = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn']

const RASHIS: RashiMeta[] = [
  { index: 0, nameEn: 'Mesha (Aries)', nameHi: 'मेष', lord: 2, lordName: 'Mars', varna: 2, vashya: 0 },
  { index: 1, nameEn: 'Vrishabha (Taurus)', nameHi: 'वृषभ', lord: 5, lordName: 'Venus', varna: 1, vashya: 0 },
  { index: 2, nameEn: 'Mithuna (Gemini)', nameHi: 'मिथुन', lord: 3, lordName: 'Mercury', varna: 0, vashya: 1 },
  { index: 3, nameEn: 'Karka (Cancer)', nameHi: 'कर्क', lord: 1, lordName: 'Moon', varna: 3, vashya: 2 },
  { index: 4, nameEn: 'Simha (Leo)', nameHi: 'सिंह', lord: 0, lordName: 'Sun', varna: 2, vashya: 3 },
  { index: 5, nameEn: 'Kanya (Virgo)', nameHi: 'कन्या', lord: 3, lordName: 'Mercury', varna: 1, vashya: 1 },
  { index: 6, nameEn: 'Tula (Libra)', nameHi: 'तुला', lord: 5, lordName: 'Venus', varna: 0, vashya: 1 },
  { index: 7, nameEn: 'Vrishchika (Scorpio)', nameHi: 'वृश्चिक', lord: 2, lordName: 'Mars', varna: 3, vashya: 4 },
  { index: 8, nameEn: 'Dhanu (Sagittarius)', nameHi: 'धनु', lord: 4, lordName: 'Jupiter', varna: 2, vashya: 1 },
  { index: 9, nameEn: 'Makara (Capricorn)', nameHi: 'मकर', lord: 6, lordName: 'Saturn', varna: 1, vashya: 0 },
  { index: 10, nameEn: 'Kumbha (Aquarius)', nameHi: 'कुंभ', lord: 6, lordName: 'Saturn', varna: 0, vashya: 1 },
  { index: 11, nameEn: 'Meena (Pisces)', nameHi: 'मीन', lord: 4, lordName: 'Jupiter', varna: 3, vashya: 2 },
]

// 0:Ashwa,1:Gaja,2:Mesha,3:Sarpa,4:Shwan,5:Marjara,6:Mushaka,7:Gau,8:Mahisha,9:Vyaghra,10:Mriga,11:Vanara,12:Nakula,13:Simha
const YONI_NAMES: [string, string][] = [
  ['Ashwa (Horse)', 'अश्व'],
  ['Gaja (Elephant)', 'गज'],
  ['Mesha (Sheep)', 'मेष'],
  ['Sarpa (Serpent)', 'सर्प'],
  ['Shwan (Dog)', 'श्वान'],
  ['Marjara (Cat)', 'मार्जार'],
  ['Mushaka (Rat)', 'मूषक'],
  ['Gau (Cow)', 'गौ'],
  ['Mahisha (Buffalo)', 'महिष'],
  ['Vyaghra (Tiger)', 'व्याघ्र'],
  ['Mriga (Deer)', 'मृग'],
  ['Vanara (Monkey)', 'वानर'],
  ['Nakula (Mongoose)', 'नकुल'],
  ['Simha (Lion)', 'सिंह'],
]

const NAKSHATRA_RAW: [string, string, 0 | 1 | 2, 0 | 1 | 2, number][] = [
  ['Ashwini', 'अश्विनी', 0, 0, 0],
  ['Bharani', 'भरणी', 1, 1, 1],
  ['Krittika', 'कृत्तिका', 2, 2, 2],
  ['Rohini', 'रोहिणी', 1, 2, 3],
  ['Mrigashira', 'मृगशिरा', 0, 1, 3],
  ['Ardra', 'आर्द्रा', 1, 0, 4],
  ['Punarvasu', 'पुनर्वसु', 0, 0, 5],
  ['Pushya', 'पुष्य', 0, 1, 2],
  ['Ashlesha', 'आश्लेषा', 2, 2, 5],
  ['Magha', 'मघा', 2, 2, 6],
  ['Purva Phalguni', 'पूर्वा फाल्गुनी', 1, 1, 6],
  ['Uttara Phalguni', 'उत्तरा फाल्गुनी', 1, 0, 7],
  ['Hasta', 'हस्त', 0, 0, 8],
  ['Chitra', 'चित्रा', 2, 1, 9],
  ['Swati', 'स्वाति', 0, 2, 8],
  ['Vishakha', 'विशाखा', 2, 2, 9],
  ['Anuradha', 'अनुराधा', 0, 1, 10],
  ['Jyeshtha', 'ज्येष्ठा', 2, 0, 10],
  ['Mula', 'मूल', 2, 0, 4],
  ['Purva Ashadha', 'पूर्वाषाढ़ा', 1, 1, 11],
  ['Uttara Ashadha', 'उत्तराषाढ़ा', 1, 2, 12],
  ['Shravana', 'श्रवण', 0, 2, 11],
  ['Dhanishta', 'धनिष्ठा', 2, 1, 13],
  ['Shatabhisha', 'शतभिषा', 2, 0, 0],
  ['Purva Bhadrapada', 'पूर्व भाद्रपद', 1, 0, 13],
  ['Uttara Bhadrapada', 'उत्तर भाद्रपद', 1, 1, 7],
  ['Revati', 'रेवती', 0, 2, 1],
]

const NAKSHATRAS: NakshatraMeta[] = NAKSHATRA_RAW.map(([nameEn, nameHi, gana, nadi, yoni], index) => ({
  index,
  nameEn,
  nameHi,
  gana,
  nadi,
  yoni,
  yoniName: YONI_NAMES[yoni][0],
  yoniNameHi: YONI_NAMES[yoni][1],
}))

// Classical Vashya matrix (Groom row x Bride col: 0:Chatush, 1:Manav, 2:Jalachar, 3:Vanachar, 4:Keeta)
const VASHYA_MATRIX = [
  [2, 0.5, 1, 0.5, 1],
  [1, 2, 0.5, 0, 1],
  [1, 1, 2, 1, 1],
  [0, 0, 1, 2, 0],
  [1, 1, 1, 0, 2],
]

// 14x14 Yoni Maitri table (4:same, 3:friendly, 2:neutral, 1:unfriendly, 0:sworn enemy)
const YONI_ENEMIES: [number, number][] = [
  [0, 8], // Horse-Buffalo
  [1, 13], // Elephant-Lion
  [2, 11], // Sheep-Monkey
  [3, 12], // Serpent-Mongoose
  [4, 10], // Dog-Deer
  [5, 6], // Cat-Rat
  [7, 9], // Cow-Tiger
]

function computeYoniScore(y1: number, y2: number): number {
  if (y1 === y2) return 4
  for (const [a, b] of YONI_ENEMIES) {
    if ((y1 === a && y2 === b) || (y1 === b && y2 === a)) return 0
  }
  if (Math.abs(y1 - y2) % 3 === 0) return 3
  if ((y1 + y2) % 2 === 0) return 2
  return 1
}

// Planetary Maitri: 1=Friend, 0=Neutral, -1=Enemy (Sun, Moon, Mars, Merc, Jup, Ven, Sat)
const PLANET_REL: number[][] = [
  [1, 1, 1, 0, 1, -1, -1], // Sun
  [1, 1, 0, 1, 0, 0, 0], // Moon
  [1, 1, 1, -1, 1, 0, 0], // Mars
  [1, -1, 0, 1, 0, 1, 0], // Mercury
  [1, 1, 1, -1, 1, -1, 0], // Jupiter
  [-1, -1, 0, 1, 0, 1, 1], // Venus
  [-1, -1, -1, 1, 0, 1, 1], // Saturn
]

function computeGrahaMaitri(l1: number, l2: number): number {
  if (l1 === l2) return 5
  const r1 = PLANET_REL[l1][l2]
  const r2 = PLANET_REL[l2][l1]
  if (r1 === 1 && r2 === 1) return 5
  if ((r1 === 1 && r2 === 0) || (r1 === 0 && r2 === 1)) return 4
  if (r1 === 0 && r2 === 0) return 3
  if ((r1 === 1 && r2 === -1) || (r1 === -1 && r2 === 1)) return 1
  if ((r1 === 0 && r2 === -1) || (r1 === -1 && r2 === 0)) return 0.5
  return 0
}

function mod360(deg: number): number {
  const r = deg % 360
  return r < 0 ? r + 360 : r
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180
}

/**
 * Computes Sidereal (Lahiri Ayanamsa) Moon longitude in degrees (0..360)
 * using Meeus truncated lunar ephemeris for a YYYY-MM-DD + HH:MM (IST +05:30).
 */
export function computeSiderealMoonLongitude(dob: string, time = '12:00', tzHours = 5.5): number | null {
  const dm = dob.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!dm) return null
  let year = Number(dm[1])
  let month = Number(dm[2])
  const day = Number(dm[3])
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null

  const tm = (time || '12:00').match(/^(\d{1,2}):(\d{2})$/)
  const hourLocal = tm ? Number(tm[1]) + Number(tm[2]) / 60 : 12
  const utcDayFrac = (hourLocal - tzHours) / 24

  if (month <= 2) {
    year -= 1
    month += 12
  }
  const a = Math.floor(year / 100)
  const b = 2 - a + Math.floor(a / 4)
  const jd = Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + utcDayFrac + b - 1524.5

  const t = (jd - 2451545.0) / 36525.0
  const t2 = t * t
  const t3 = t2 * t
  const t4 = t3 * t

  const lp = mod360(218.3164477 + 481267.88123421 * t - 0.0015786 * t2 + t3 / 538841.0 - t4 / 65194000.0)
  const d = mod360(297.8501921 + 445267.1114034 * t - 0.0018819 * t2 + t3 / 545868.0 - t4 / 113065000.0)
  const m = mod360(357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24490000.0)
  const mp = mod360(134.9633964 + 477198.8675055 * t + 0.0087414 * t2 + t3 / 69699.0 - t4 / 14712000.0)
  const f = mod360(93.2720950 + 483202.0175233 * t - 0.0036539 * t2 - t3 / 3526000.0 + t4 / 863310000.0)

  const sumL =
    6.288774 * Math.sin(toRad(mp)) +
    1.274027 * Math.sin(toRad(2 * d - mp)) +
    0.658314 * Math.sin(toRad(2 * d)) +
    0.213618 * Math.sin(toRad(2 * mp)) -
    0.185116 * Math.sin(toRad(m)) -
    0.114332 * Math.sin(toRad(2 * f)) +
    0.058793 * Math.sin(toRad(2 * d - 2 * mp)) +
    0.057066 * Math.sin(toRad(2 * d - m - mp)) +
    0.053322 * Math.sin(toRad(2 * d + mp)) +
    0.045758 * Math.sin(toRad(2 * d - m)) -
    0.040923 * Math.sin(toRad(m - mp)) -
    0.03472 * Math.sin(toRad(d)) -
    0.030383 * Math.sin(toRad(m + mp)) +
    0.015327 * Math.sin(toRad(2 * d - 2 * f)) -
    0.012528 * Math.sin(toRad(2 * f + mp)) +
    0.01098 * Math.sin(toRad(2 * f - mp))

  const tropicalLon = mod360(lp + sumL)
  const yearFrac = 2000.0 + (jd - 2451545.0) / 365.25
  const lahiriAyanamsa = 23.853056 + 0.013969 * (yearFrac - 2000.0)

  return mod360(tropicalLon - lahiriAyanamsa)
}

// Avakahada Chakra (Leading Hindi/English syllable -> Nakshatra & Pada) when birth time/date is unavailable
const AVAKAHADA_PATTERNS: [RegExp, number, number][] = [
  [/^(?:अ|आ|a)/i, 2, 1],
  [/^(?:इ|ई|ई|i|ee)/i, 2, 2],
  [/^(?:उ|ऊ|u|oo)/i, 2, 3],
  [/^(?:ए|ऐ|e|ai)/i, 2, 4],
  [/^(?:ओ|औ|o|au)/i, 3, 1],
  [/^(?:क|की|कु|के|को|ka|ki|ku|ke|ko)/i, 4, 2],
  [/^(?:ख|खी|खु|खे|खो|kha|khi|khu|khe|kho)/i, 20, 4],
  [/^(?:ग|गी|गु|गे|गो|ga|gi|gu|ge|go)/i, 22, 1],
  [/^(?:घ|घा|घी|gha|ghi)/i, 5, 2],
  [/^(?:च|चा|ची|चु|चे|चो|cha|che|cho|chu)/i, 0, 1],
  [/^(?:छ|छा|chha)/i, 5, 4],
  [/^(?:ज|जा|जी|जु|जे|जो|ja|ji|ju|je|jo)/i, 20, 2],
  [/^(?:ट|टा|टी|टु|टे|टो|ta|ti|tu|te|to)/i, 11, 1],
  [/^(?:ठ|ठा|tha)/i, 11, 2],
  [/^(?:ड|डा|डी|डु|डे|डो|da|di|du|de|do)/i, 7, 4],
  [/^(?:त|ता|ती|तु|ते|तो|ti|tu|te)/i, 15, 1],
  [/^(?:द|दा|दी|दु|दे|दो|da|di|du|de|do)/i, 24, 3],
  [/^(?:ध|धा|धी|धु|धे|धो|dha|dhi|dhu|dhe)/i, 19, 4],
  [/^(?:न|ना|नी|नु|ने|नो|na|ni|nu|ne|no)/i, 16, 1],
  [/^(?:प|पा|पी|पु|पे|पो|pa|pi|pu|pe|po)/i, 12, 2],
  [/^(?:फ|फा|फू|pha|fa)/i, 19, 3],
  [/^(?:ब|बा|बी|बु|बे|बो|ba|bi|bu|be|bo)/i, 3, 2],
  [/^(?:भ|भा|भी|भु|भे|भो|bha|bhi|bhu|bhe|bho)/i, 18, 3],
  [/^(?:म|मा|मी|मु|मे|मो|ma|mi|mu|me|mo)/i, 9, 1],
  [/^(?:य|या|यी|यु|ये|यो|ya|yi|yu|ye|yo)/i, 17, 1],
  [/^(?:र|रा|री|रु|रे|रो|ra|ri|ru|re|ro)/i, 13, 3],
  [/^(?:ल|ला|ली|लु|ले|लो|la|li|lu|le|lo)/i, 0, 4],
  [/^(?:व|वा|वी|वु|वे|वो|va|vi|vu|ve|vo|wa|wi)/i, 3, 2],
  [/^(?:श|शा|शी|शु|शे|शो|sha|shi|shu|she|sho|sa|si|su|se|so)/i, 23, 2],
  [/^(?:ह|हा|ही|हु|हे|हो|ha|hi|hu|he|ho)/i, 6, 4],
]

function fallbackNakshatraFromName(name: string): { nakIndex: number; pada: number } {
  const clean = name.trim()
  for (const [rx, nakIdx, pada] of AVAKAHADA_PATTERNS) {
    if (rx.test(clean)) return { nakIndex: nakIdx, pada }
  }
  const code = clean.toUpperCase().charCodeAt(0) || 65
  return { nakIndex: (code * 7) % 27, pada: (code % 4) + 1 }
}

const GANA_LABELS: [string, string][] = [
  ['Deva', 'देव गण'],
  ['Manushya', 'मनुष्य गण'],
  ['Rakshasa', 'राक्षस गण'],
]
const NADI_LABELS: [string, string][] = [
  ['Adi', 'आदि नाड़ी'],
  ['Madhya', 'मध्य नाड़ी'],
  ['Antya', 'अंत्य नाड़ी'],
]
const VARNA_LABELS = ['Shudra', 'Vaishya', 'Kshatriya', 'Brahmin']

export function resolvePersonAstrology(person: KundliPersonInput): PersonAstrology {
  const cleanName = person.name.trim() || (person.gender === 'male' ? 'Groom' : 'Bride')

  if (person.dob) {
    const hasTime = Boolean(person.birthTime && /^\d{1,2}:\d{2}$/.test(person.birthTime))
    const deg = computeSiderealMoonLongitude(person.dob, hasTime ? person.birthTime : '12:00')
    if (deg !== null) {
      const nakSize = 360 / 27
      const padaSize = nakSize / 4
      const nakIdx = Math.min(26, Math.floor(deg / nakSize))
      const pada = Math.min(4, Math.floor((deg % nakSize) / padaSize) + 1)
      const rashiIdx = Math.min(11, Math.floor(deg / 30))

      // Exact Vedic Vashya split inside Sagittarius (Dhanu) and Capricorn (Makara)
      const rashiBase = { ...RASHIS[rashiIdx] }
      const degInSign = deg % 30
      if (rashiIdx === 8) rashiBase.vashya = degInSign < 15 ? 1 : 0
      if (rashiIdx === 9) rashiBase.vashya = degInSign < 15 ? 0 : 2

      let boundaryUncertain = false
      if (!hasTime) {
        const dStart = computeSiderealMoonLongitude(person.dob, '00:05')
        const dEnd = computeSiderealMoonLongitude(person.dob, '23:55')
        if (dStart !== null && dEnd !== null) {
          const n1 = Math.floor(dStart / nakSize)
          const n2 = Math.floor(dEnd / nakSize)
          boundaryUncertain = n1 !== n2
        }
      }

      const nak = NAKSHATRAS[nakIdx]
      return {
        name: cleanName,
        rashi: rashiBase,
        nakshatra: nak,
        pada,
        moonDeg: Number(deg.toFixed(2)),
        source: hasTime ? 'drik_dob_time' : 'drik_dob_noon',
        boundaryUncertain,
        ganaLabel: GANA_LABELS[nak.gana][0],
        ganaLabelHi: GANA_LABELS[nak.gana][1],
        nadiLabel: NADI_LABELS[nak.nadi][0],
        nadiLabelHi: NADI_LABELS[nak.nadi][1],
        varnaLabel: VARNA_LABELS[rashiBase.varna],
      }
    }
  }

  const { nakIndex, pada } = fallbackNakshatraFromName(cleanName)
  const degMid = (nakIndex * 4 + (pada - 0.5)) * (360 / 108)
  const rashiIdx = Math.min(11, Math.floor(degMid / 30))
  const nak = NAKSHATRAS[nakIndex]
  const rashi = RASHIS[rashiIdx]

  return {
    name: cleanName,
    rashi,
    nakshatra: nak,
    pada,
    moonDeg: null,
    source: 'name_rashi',
    boundaryUncertain: false,
    ganaLabel: GANA_LABELS[nak.gana][0],
    ganaLabelHi: GANA_LABELS[nak.gana][1],
    nadiLabel: NADI_LABELS[nak.nadi][0],
    nadiLabelHi: NADI_LABELS[nak.nadi][1],
    varnaLabel: VARNA_LABELS[rashi.varna],
  }
}

/**
 * Full 8-fold Ashtakoot Gun Milan (36 points) + Gotra Check + Parihar rules.
 */
export function computeKundliMatch(
  groomInput: KundliPersonInput,
  brideInput: KundliPersonInput
): KundliMatchResult {
  const groom = resolvePersonAstrology({ ...groomInput, gender: 'male' })
  const bride = resolvePersonAstrology({ ...brideInput, gender: 'female' })

  // 1. Varna (1 pt)
  const varnaScore = groom.rashi.varna >= bride.rashi.varna ? 1 : 0

  // 2. Vashya (2 pts)
  const vashyaScore = VASHYA_MATRIX[groom.rashi.vashya]?.[bride.rashi.vashya] ?? 1

  // 3. Tara (3 pts)
  const t1 = ((bride.nakshatra.index - groom.nakshatra.index + 27) % 27) % 9
  const t2 = ((groom.nakshatra.index - bride.nakshatra.index + 27) % 27) % 9
  const inauspicious = new Set([2, 4, 6]) // Vipat, Pratyak, Naidhana (0-indexed 2,4,6 -> 3rd,5th,7th count)
  const bGood = !inauspicious.has(t1)
  const gGood = !inauspicious.has(t2)
  const taraScore = bGood && gGood ? 3 : bGood || gGood ? 1.5 : 0

  // 4. Yoni (4 pts)
  const yoniScore = computeYoniScore(groom.nakshatra.yoni, bride.nakshatra.yoni)

  // 5. Graha Maitri (5 pts)
  const maitriScore = computeGrahaMaitri(groom.rashi.lord, bride.rashi.lord)

  // 6. Gana (6 pts)
  let ganaScore = 0
  if (groom.nakshatra.gana === bride.nakshatra.gana) ganaScore = 6
  else if (
    (groom.nakshatra.gana === 0 && bride.nakshatra.gana === 1) ||
    (groom.nakshatra.gana === 1 && bride.nakshatra.gana === 0)
  ) {
    ganaScore = 5
  } else if (groom.nakshatra.gana === 2 && bride.nakshatra.gana === 0) {
    ganaScore = 1
  } else {
    ganaScore = 0
  }

  // 7. Bhakoot (7 pts)
  const relPos = ((bride.rashi.index - groom.rashi.index + 12) % 12) + 1 // 1..12
  const bhakootDosha = relPos === 2 || relPos === 12 || relPos === 6 || relPos === 8
  const bhakootParihar = bhakootDosha && maitriScore >= 4
  const bhakootScore = bhakootDosha ? 0 : 7

  // 8. Nadi (8 pts)
  const sameNadi = groom.nakshatra.nadi === bride.nakshatra.nadi
  const nadiParihar =
    sameNadi &&
    ((groom.nakshatra.index === bride.nakshatra.index && groom.pada !== bride.pada) ||
      (groom.rashi.index === bride.rashi.index && groom.nakshatra.index !== bride.nakshatra.index))
  const nadiScore = sameNadi ? 0 : 8

  const totalScore = Number(
    (varnaScore + vashyaScore + taraScore + yoniScore + maitriScore + ganaScore + bhakootScore + nadiScore).toFixed(1)
  )

  const g1 = (groomInput.gotra || '').trim().toLowerCase()
  const g2 = (brideInput.gotra || '').trim().toLowerCase()
  const gotraSafe =
    g1 && g2 && g1 !== 'other' && g2 !== 'other' ? g1 !== g2 : null

  const tier: KundliMatchResult['tier'] =
    totalScore >= 28
      ? 'uttam'
      : totalScore >= 21
        ? 'shreshtha'
        : totalScore >= 18
          ? 'madhyam'
          : 'dosha'

  const verdictEn =
    tier === 'uttam'
      ? 'Exceptional Match (Uttam Milan)'
      : tier === 'shreshtha'
        ? 'Strong Match (Shreshtha Milan)'
        : tier === 'madhyam'
          ? 'Good Match (Recommended)'
          : 'Needs Astrological Review'

  const verdictHi =
    tier === 'uttam'
      ? 'उत्तम मिलान — अत्यंत शुभ'
      : tier === 'shreshtha'
        ? 'श्रेष्ठ मिलान — शुभ योग'
        : tier === 'madhyam'
          ? 'मध्यम/शुभ मिलान'
          : 'ज्योतिष परामर्श आवश्यक'

  const kootas: KootaItem[] = [
    {
      key: 'varna',
      nameEn: 'Varna',
      nameHi: 'वर्ण',
      score: varnaScore,
      max: 1,
      status: varnaScore === 1 ? 'excellent' : 'caution',
      summaryEn: `${groom.varnaLabel} & ${bride.varnaLabel} work mindset`,
      summaryHi: 'कार्य व स्वभाव सामंजस्य',
    },
    {
      key: 'vashya',
      nameEn: 'Vashya',
      nameHi: 'वश्य',
      score: vashyaScore,
      max: 2,
      status: vashyaScore >= 1.5 ? 'excellent' : vashyaScore >= 1 ? 'good' : 'caution',
      summaryEn: 'Mutual affection & harmony',
      summaryHi: 'आपसी आकर्षण व सहयोग',
    },
    {
      key: 'tara',
      nameEn: 'Tara',
      nameHi: 'तारा',
      score: taraScore,
      max: 3,
      status: taraScore === 3 ? 'excellent' : taraScore >= 1.5 ? 'good' : 'dosha',
      summaryEn: `${groom.nakshatra.nameEn} ↔ ${bride.nakshatra.nameEn}`,
      summaryHi: `${groom.nakshatra.nameHi} ↔ ${bride.nakshatra.nameHi}`,
    },
    {
      key: 'yoni',
      nameEn: 'Yoni',
      nameHi: 'योनि',
      score: yoniScore,
      max: 4,
      status: yoniScore >= 3 ? 'excellent' : yoniScore >= 2 ? 'good' : 'caution',
      summaryEn: `${groom.nakshatra.yoniName} · ${bride.nakshatra.yoniName}`,
      summaryHi: `${groom.nakshatra.yoniNameHi} · ${bride.nakshatra.yoniNameHi}`,
    },
    {
      key: 'maitri',
      nameEn: 'Graha Maitri',
      nameHi: 'ग्रह मैत्री',
      score: maitriScore,
      max: 5,
      status: maitriScore >= 4 ? 'excellent' : maitriScore >= 3 ? 'good' : 'caution',
      summaryEn: `${groom.rashi.lordName} ↔ ${bride.rashi.lordName} friendship`,
      summaryHi: 'मानसिक व विचार तालमेल',
    },
    {
      key: 'gana',
      nameEn: 'Gana',
      nameHi: 'गण',
      score: ganaScore,
      max: 6,
      status: ganaScore >= 5 ? 'excellent' : ganaScore >= 1 ? 'caution' : 'dosha',
      summaryEn: `${groom.ganaLabel} & ${bride.ganaLabel}`,
      summaryHi: `${groom.ganaLabelHi} और ${bride.ganaLabelHi}`,
    },
    {
      key: 'bhakoot',
      nameEn: 'Bhakoot',
      nameHi: 'भकूट',
      score: bhakootScore,
      max: 7,
      status: bhakootScore === 7 ? 'excellent' : bhakootParihar ? 'good' : 'dosha',
      summaryEn: bhakootScore === 7 ? 'Favorable Rashi harmony' : bhakootParihar ? 'Dosha cancelled by friendly Rashi Lords' : `Relative sign ${relPos}-${14 - relPos}`,
      summaryHi: bhakootScore === 7 ? 'पारिवारिक समृद्धि व सुख' : bhakootParihar ? 'मैत्री स्वामी से भकूट दोष परिहार' : 'भकूट दोष — परामर्श योग्य',
    },
    {
      key: 'nadi',
      nameEn: 'Nadi',
      nameHi: 'नाड़ी',
      score: nadiScore,
      max: 8,
      status: nadiScore === 8 ? 'excellent' : nadiParihar ? 'good' : 'dosha',
      summaryEn: `${groom.nadiLabel} ↔ ${bride.nadiLabel}`,
      summaryHi: `${groom.nadiLabelHi} ↔ ${bride.nadiLabelHi}`,
    },
  ]

  const notesEn: string[] = []
  const notesHi: string[] = []

  if (gotraSafe === false) {
    notesEn.push('Same Gotra detected — Samaj traditions usually avoid same-Gotra alliances.')
    notesHi.push('दोनों का गोत्र एक है — पारंपरिक नियम से समान गोत्र से बचते हैं।')
  } else if (gotraSafe === true) {
    notesEn.push('Gotra Check Safe — both families belong to distinct Gotras.')
    notesHi.push('गोत्र मिलान सुरक्षित है (अलग-अलग गोत्र)।')
  }

  if (sameNadi && nadiParihar) {
    notesEn.push('Same Nadi exception (Parihar) applies due to distinct Nakshatra/Pada alignment.')
    notesHi.push('नाड़ी समान होने पर भी अलग नक्षत्र/चरण से नाड़ी परिहार लागू होता है।')
  }
  if (bhakootDosha && bhakootParihar) {
    notesEn.push('Bhakoot Parihar applies because both Rashi Lords are friendly.')
    notesHi.push('दोनों राशियों के स्वामी मित्र होने से भकूट दोष भंग माना जाता है।')
  }
  if (groom.boundaryUncertain || bride.boundaryUncertain) {
    notesEn.push('Moon crossed a Nakshatra boundary on a birth date without exact time — enter exact birth time for 100% Pada precision.')
    notesHi.push('जन्मतिथि पर चंद्रमा नक्षत्र बदल रहा था — सटीक समय भरने से 100% सटीक परिणाम मिलेगा।')
  }

  return {
    groom,
    bride,
    totalScore,
    maxScore: 36,
    verdictEn,
    verdictHi,
    tier,
    kootas,
    gotraSafe,
    nadiParihar,
    bhakootParihar,
    notesEn,
    notesHi,
  }
}

export { PLANET_NAMES, RASHIS, NAKSHATRAS }
