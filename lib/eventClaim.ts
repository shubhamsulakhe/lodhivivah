import crypto from 'crypto'
import { readRuntimeEnv } from '@/lib/supabase/admin'

function getClaimSecret(): string {
  return (
    readRuntimeEnv('EVENT_CLAIM_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PRIVATE_KEY') ||
    'wedly-event-claim-fallback'
  )
}

/**
 * Generates an HMAC-SHA256 signature for an event registration claim URL.
 */
export function signClaimToken(registrationId: string): string {
  return crypto
    .createHmac('sha256', getClaimSecret())
    .update(`claim:${registrationId}`)
    .digest('hex')
    .slice(0, 24)
}

/**
 * Constant-time check for an event registration claim token.
 */
export function verifyClaimToken(registrationId: string, token: string): boolean {
  if (!registrationId || !token) return false
  const expected = signClaimToken(registrationId)
  if (expected.length !== token.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))
}

/**
 * Parses Hindi/English height strings (e.g. `5'6"`, `5 ft 4`, `165 cm`, `5.5`) into cm.
 */
export function parseHeightToCm(raw?: string | null): number | null {
  if (!raw) return null
  const str = String(raw).trim()
  const cmMatch = str.match(/\b(1[3-9]\d|2[01]\d)\s*(?:cm|सेमी)?\b/i)
  if (cmMatch) return Number(cmMatch[1])

  const ftIn = str.match(/(\d)\s*(?:ft|feet|फुट|'|’|\.)\s*(\d{1,2})?/i)
  if (ftIn) {
    const feet = Number(ftIn[1])
    const inches = Number(ftIn[2] || 0)
    if (feet >= 4 && feet <= 7 && inches >= 0 && inches < 12) {
      return Math.round((feet * 12 + inches) * 2.54)
    }
  }
  return null
}

/**
 * Extracts likely city/state hints from a free-text address string.
 */
export function parseLocationFromAddress(address?: string | null): { city: string; state: string } {
  const clean = (address || '').trim()
  if (!clean) return { city: '', state: 'Madhya Pradesh' }

  const lower = clean.toLowerCase()
  const stateMap: [RegExp, string][] = [
    [/madhya\s*pradesh|m\.?\s*p\.?|मध्य\s*प्रदेश|bhopal|indore|jabalpur|gwalior|rewa|sagar|damoh|balaghat|ujjain|narmadapuram|hoshangabad|betul|chhindwara|vidisha|satna|katni/i, 'Madhya Pradesh'],
    [/uttar\s*pradesh|u\.?\s*p\.?|उत्तर\s*प्रदेश|jhansi|kanpur|lucknow|agra|etawah|farrukhabad|mahoba|hamirpur|lalitpur|banda|mainpuri|aligarh|varanasi|prayagraj/i, 'Uttar Pradesh'],
    [/chhattisgarh|c\.?\s*g\.?|छत्तीसगढ़|raipur|bilaspur|durg|bhilai|korba|rajnandgaon/i, 'Chhattisgarh'],
    [/maharashtra|महाराष्ट्र|nagpur|pune|mumbai|amravati|gondia|bhandara|wardha|nashik/i, 'Maharashtra'],
    [/rajasthan|राजस्थान|jaipur|kota|dholpur|bharatpur|udaipur|alwar/i, 'Rajasthan'],
    [/delhi|ncr|दिल्ली|noida|gurgaon|gurugram|faridabad/i, 'Delhi NCR'],
  ]

  let detectedState = 'Madhya Pradesh'
  for (const [rx, stateName] of stateMap) {
    if (rx.test(lower)) {
      detectedState = stateName
      break
    }
  }

  const parts = clean.split(/[,|\-\n]+/).map(s => s.trim()).filter(Boolean)
  const city = parts[parts.length >= 2 ? parts.length - 2 : 0]?.slice(0, 48) || ''

  return { city, state: detectedState }
}

/**
 * Masks the leading digits of a 10-digit Indian phone number for public previews.
 */
export function maskPhoneNumber(mobile?: string | null): string {
  const digits = String(mobile || '').replace(/\D/g, '')
  if (digits.length < 4) return '******'
  return `${'*'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`
}

/**
 * Builds an organizer WhatsApp invitation message containing the one-tap claim link.
 */
export function buildClaimWhatsAppUrl(params: {
  mobile: string
  name: string
  organizer: string
  claimUrl: string
}): string {
  const digits = params.mobile.replace(/\D/g, '').slice(-10)
  const phone = digits.length === 10 ? `91${digits}` : digits
  const msg = `नमस्ते ${params.name} जी 🙏\n\n*${params.organizer}* में आपका पंजीयन स्वीकृत हो गया है ✅\n\nअपनी प्रोफाइल को Wedly ऐप पर लाइव करने (फोटो जोड़ने, सुरक्षित चैट व उपयुक्त रिश्ते देखने) के लिए नीचे दिए निजी लिंक पर क्लिक करें:\n${params.claimUrl}\n\n(आपकी जानकारी पहले से भरी हुई है — बस 1 फोटो जोड़ें!)\n— Team Wedly`
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
}
