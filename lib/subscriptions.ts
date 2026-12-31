export const MILESTONE_TRIAL_DAYS = 7
export const MILESTONE_MIN_COMPLETENESS = 80
export const PROVISIONAL_HOURS = 24

export interface EffectivePlanState {
  plan: 'free' | 'silver' | 'gold'
  isPremium: boolean
  isTrial: boolean
  isProvisional: boolean
  isExpired: boolean
  expiresAt: string | null
  daysLeft: number | null
  hoursLeft: number | null
}

const COMPLETENESS_CHECKS: [string, string, string][] = [
  ['photo_url', 'Photo', 'फोटो'],
  ['gotra', 'Gotra', 'गोत्र'],
  ['education', 'Education', 'शिक्षा'],
  ['occupation', 'Job', 'व्यवसाय'],
  ['about_me', 'Bio', 'परिचय'],
  ['city', 'City', 'शहर'],
  ['father_name', 'Family', 'परिवार'],
  ['date_of_birth', 'DOB', 'जन्मतिथि'],
]

export function computeProfileCompleteness(
  profile: Record<string, any> | null | undefined,
  lang: 'en' | 'hi' = 'en'
): { pct: number; missing: string[]; missingEn: string[]; hasPhoto: boolean } {
  if (!profile) {
    return { pct: 0, missing: [], missingEn: [], hasPhoto: false }
  }
  const done = COMPLETENESS_CHECKS.filter(([k]) => Boolean(profile[k] && String(profile[k]).trim() !== ''))
  const missingPairs = COMPLETENESS_CHECKS.filter(([k]) => !profile[k] || String(profile[k]).trim() === '')
  return {
    pct: Math.round((done.length / COMPLETENESS_CHECKS.length) * 100),
    missing: missingPairs.map(([, en, hi]) => (lang === 'hi' ? hi : en)),
    missingEn: missingPairs.map(([, en]) => en),
    hasPhoto: Boolean(profile.photo_url && String(profile.photo_url).trim() !== ''),
  }
}

export function getEffectivePlan(profile: Record<string, any> | null | undefined): EffectivePlanState {
  if (!profile) {
    return {
      plan: 'free',
      isPremium: false,
      isTrial: false,
      isProvisional: false,
      isExpired: false,
      expiresAt: null,
      daysLeft: null,
      hoursLeft: null,
    }
  }

  const rawPlan = profile.plan === 'silver' || profile.plan === 'gold' ? profile.plan : 'free'
  const expiresAt: string | null = profile.premium_until || null
  const expMs = expiresAt ? new Date(expiresAt).getTime() : null
  const nowMs = Date.now()
  const isExpired = Boolean(expMs && expMs <= nowMs)

  if (!profile.is_premium || rawPlan === 'free' || isExpired) {
    return {
      plan: 'free',
      isPremium: false,
      isTrial: false,
      isProvisional: false,
      isExpired: Boolean(expMs && expMs <= nowMs),
      expiresAt,
      daysLeft: 0,
      hoursLeft: 0,
    }
  }

  const msLeft = expMs ? Math.max(0, expMs - nowMs) : null
  const daysLeft = msLeft !== null ? Math.ceil(msLeft / (1000 * 60 * 60 * 24)) : null
  const hoursLeft = msLeft !== null ? Math.ceil(msLeft / (1000 * 60 * 60)) : null
  const isProvisional =
    !profile.is_trial &&
    hoursLeft !== null &&
    hoursLeft <= PROVISIONAL_HOURS + 1 &&
    Boolean(profile.provisional_used_at)

  return {
    plan: rawPlan,
    isPremium: true,
    isTrial: Boolean(profile.is_trial),
    isProvisional,
    isExpired: false,
    expiresAt,
    daysLeft,
    hoursLeft,
  }
}

export function generateUpiOrderRef(): string {
  const code = Math.floor(1000 + Math.random() * 9000)
  return `WD-${code}`
}

export function buildUpiDeepLink(params: {
  upiId: string
  amountInr: number
  plan: string
  months: number
  orderRef?: string
}): string {
  const refPart = params.orderRef ? ` ${params.orderRef}` : ''
  const note = `Wedly ${params.plan.toUpperCase()} ${params.months}mo${refPart}`
  return `upi://pay?pa=${encodeURIComponent(params.upiId)}&pn=${encodeURIComponent('Wedly')}&am=${params.amountInr}&cu=INR&tn=${encodeURIComponent(note)}`
}
