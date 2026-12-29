import { getAge, cmToFeet } from './utils'
import { getCommunityLabel } from './communities'

export interface MatchInsight {
  score: number
  gotraSafe: boolean | null
  sameCommunity: boolean
  sameState: boolean
  sameCity: boolean
}

/**
 * Computes a zero-cost compatibility & cultural safety summary
 * between the viewer's profile and a candidate profile.
 */
export function computeMatchInsight(me: any, candidate: any): MatchInsight {
  if (!me || !candidate) {
    return { score: 80, gotraSafe: null, sameCommunity: false, sameState: false, sameCity: false }
  }

  let score = 62

  const sameCommunity = Boolean(me.community && candidate.community && me.community === candidate.community)
  if (sameCommunity) score += 14

  let gotraSafe: boolean | null = null
  if (me.gotra && candidate.gotra) {
    const g1 = String(me.gotra).trim().toLowerCase()
    const g2 = String(candidate.gotra).trim().toLowerCase()
    gotraSafe = g1 !== g2
    score += gotraSafe ? 12 : -15
  }

  const sameState = Boolean(
    me.state && candidate.state &&
    String(me.state).trim().toLowerCase() === String(candidate.state).trim().toLowerCase()
  )
  if (sameState) score += 5

  const sameCity = Boolean(
    me.city && candidate.city &&
    String(me.city).trim().toLowerCase() === String(candidate.city).trim().toLowerCase()
  )
  if (sameCity) score += 5

  if (me.date_of_birth && candidate.date_of_birth) {
    const diff = Math.abs(getAge(me.date_of_birth) - getAge(candidate.date_of_birth))
    if (diff <= 5) score += 4
  }

  if (candidate.photo_url) score += 3

  return {
    score: Math.max(45, Math.min(98, score)),
    gotraSafe,
    sameCommunity,
    sameState,
    sameCity,
  }
}

/**
 * Formats a clean, respectful WhatsApp-shareable biodata summary
 * so families can share Wedly profiles directly with relatives.
 */
export function formatWhatsAppBiodata(profile: any, url: string, lang: 'en' | 'hi' = 'hi'): string {
  const age = profile.date_of_birth ? `${getAge(profile.date_of_birth)} ${lang === 'hi' ? 'वर्ष' : 'yrs'}` : ''
  const height = profile.height_cm ? cmToFeet(profile.height_cm) : ''
  const samaj = profile.community ? getCommunityLabel(profile.community) : ''
  const location = [profile.city, profile.state].filter(Boolean).join(', ')

  if (lang === 'hi') {
    return [
      `🙏 *Wedly विवाह परिचय*`,
      `━━━━━━━━━━━━━━━━`,
      `👤 *नाम:* ${profile.name}`,
      samaj ? `🏘️ *समाज:* ${samaj}` : null,
      age || height ? `🎂 *उम्र / ऊँचाई:* ${[age, height].filter(Boolean).join(' · ')}` : null,
      profile.gotra ? `🕉️ *गोत्र:* ${profile.gotra}` : null,
      profile.education ? `🎓 *शिक्षा:* ${profile.education}` : null,
      profile.occupation ? `💼 *कार्य:* ${profile.occupation}` : null,
      location ? `📍 *निवास:* ${location}` : null,
      ``,
      `पूरा प्रोफाइल देखें: ${url}`,
    ].filter(Boolean).join('\n')
  }

  return [
    `🙏 *Wedly Verified Profile*`,
    `━━━━━━━━━━━━━━━━`,
    `👤 *Name:* ${profile.name}`,
    samaj ? `🏘️ *Community:* ${samaj}` : null,
    age || height ? `🎂 *Age / Height:* ${[age, height].filter(Boolean).join(' · ')}` : null,
    profile.gotra ? `🕉️ *Gotra:* ${profile.gotra}` : null,
    profile.education ? `🎓 *Education:* ${profile.education}` : null,
    profile.occupation ? `💼 *Occupation:* ${profile.occupation}` : null,
    location ? `📍 *Location:* ${location}` : null,
    ``,
    `View full profile: ${url}`,
  ].filter(Boolean).join('\n')
}
