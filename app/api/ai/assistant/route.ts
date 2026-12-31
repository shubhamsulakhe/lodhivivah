import { NextRequest, NextResponse } from 'next/server'
import { unstable_noStore as noStore } from 'next/cache'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import {
  callFreeLlm,
  ExtractedSearchCriteria,
  extractSearchCriteria,
  parseLlmJson,
  rankMatchesForQuery,
} from '@/lib/wedlyAi'
import { COMMUNITIES, getCommunityLabel } from '@/lib/communities'
import { PLAN_PRICING } from '@/lib/pricing'
import { getEffectivePlan } from '@/lib/subscriptions'

export const dynamic = 'force-dynamic'

type AssistantIntent = 'chat' | 'stats' | 'event' | 'plan' | 'profile_help' | 'search'

function classifyIntent(message: string, hasPreviousCriteria: boolean): AssistantIntent {
  const m = message.trim()
  const explicitlyLookingForPartner = /(matches?|partner|bride|groom|dulhan|dulha|लड़की|लडकी|लड़का|लडका|वधू|वर|युवती|युवक|रिश्ते|रिश्ता|जीवनसाथी|gotra|गोत्र|teacher|engineer|doctor|govt|bank|software|business|mba|mbbs|bhopal|indore|jabalpur|nagpur|rewa|sagar|pune|delhi|lucknow|under\s*\d|below\s*\d|above\s*\d|up\s*to\s*\d|\d+\s*(?:to|-|–|से)\s*\d+|\d+\s*(?:से\s*कम|से\s*ज्यादा|yrs|years|वर्ष|साल)|all\s*cit|everywhere|sammelan\s*verified|remove\s*job)/i.test(
    m
  )

  if (/(how\s*many|total|count|kitn[ei]|कितनी|कितने).*(profile|verified|member|प्रोफाइल|प्रोफ़ाइल|सदस्य|समाज|communit|live)/i.test(m)) {
    return 'stats'
  }
  if (!explicitlyLookingForPartner && /(free\s*vs|silver|gold|plan|pricing|price|cost|upgrade|प्लान|फ्री|मुफ्त|सिल्वर|गोल्ड|कीमत|₹)/i.test(m)) {
    return 'plan'
  }
  if (!explicitlyLookingForPartner && /(sammelan|सम्मेलन|कार्यक्रम|google\s*meet|youtube\s*live|पंजीयन|next\s*event|\bevent\b)/i.test(m)) {
    return 'event'
  }
  if (!explicitlyLookingForPartner && /(my\s*profile|completeness|how\s*does|how\s*to|biodata|कैसे|प्रोफ़ाइल\s*कैसे)/i.test(m)) {
    return 'profile_help'
  }
  if (explicitlyLookingForPartner || (hasPreviousCriteria && /^(only|in\s+|up\s*to|under|without|remove|expand|try)\b/i.test(m))) {
    return 'search'
  }
  return 'chat'
}

async function resolveCallerProfile(req: NextRequest, userId: string) {
  const admin = getSupabaseAdmin()
  const { data: aProf } = await admin
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()
  if (aProf) return aProf

  const token = extractBearerToken(req)
  const db = token ? getSupabasePublic(token) : await createServerClient().catch(() => null)
  if (!db) return null

  const { data: uProf } = await db
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()
  return uProf || null
}

function buildSearchFollowUps(
  criteria: ExtractedSearchCriteria,
  totalMatching: number,
  relaxedAgeCount: number,
  relaxedCityCount: number,
  lang: 'en' | 'hi'
): string[] {
  const list: string[] = []
  const whoEn = criteria.gender === 'male' ? 'grooms' : 'brides'
  const whoHi = criteria.gender === 'male' ? 'लड़के' : 'लड़कियां'

  if (totalMatching === 0) {
    if (relaxedAgeCount > 0 && criteria.maxAge) {
      const nextAge = criteria.maxAge + 2
      list.push(lang === 'hi' ? `${nextAge} वर्ष तक ${whoHi} दिखाएं` : `Show ${whoEn} up to ${nextAge} yrs`)
    }
    if (relaxedCityCount > 0 && criteria.cities.length > 0) {
      list.push(lang === 'hi' ? 'सभी शहरों में दिखाएं' : 'Search all cities')
    }
    if (criteria.keywords.length > 0) {
      list.push(lang === 'hi' ? 'बिना नौकरी फ़िल्टर के खोजें' : 'Remove job filter')
    }
    if (list.length < 3) {
      list.push(lang === 'hi' ? 'गोत्र-सुरक्षित रिश्ते दिखाएं' : 'Show Gotra-safe matches')
    }
    return list.slice(0, 3)
  }

  if (criteria.cities.length === 0) {
    list.push(lang === 'hi' ? 'सिर्फ भोपाल या इंदौर में' : 'In Bhopal or Indore only')
  }
  if (criteria.keywords.length === 0) {
    list.push(lang === 'hi' ? 'सरकारी नौकरी / इंजीनियर' : 'Govt job or Engineer only')
  }
  if (!criteria.maxAge) {
    list.push(lang === 'hi' ? `28 वर्ष से कम ${whoHi}` : `${whoEn.charAt(0).toUpperCase() + whoEn.slice(1)} under 28`)
  } else if (totalMatching < 4) {
    const wider = criteria.maxAge + 2
    list.push(lang === 'hi' ? `${wider} वर्ष तक बढ़ाएं` : `Expand up to ${wider} yrs`)
  }
  if (!criteria.sammelanOnly) {
    list.push(lang === 'hi' ? 'सम्मेलन सत्यापित प्रोफ़ाइल' : 'Sammelan verified only')
  }
  return list.slice(0, 3)
}

/**
 * Unified AI Vivah Sahayak & Matchmaker endpoint.
 * Combines strict bilingual query extraction, live Supabase filtering,
 * and optional free-tier LLM reasoning (Groq/Gemini) with dynamic follow-ups.
 */
export async function POST(req: NextRequest) {
  noStore()
  try {
    const body = await req.json().catch(() => ({}))
    const message = String(body?.message || '').trim()
    const lang: 'en' | 'hi' =
      body?.lang === 'en' ? 'en' : body?.lang === 'hi' ? 'hi' : /[\u0900-\u097F]/.test(message) ? 'hi' : 'en'
    const history: { role: 'user' | 'assistant'; content: string }[] = Array.isArray(body?.history)
      ? body.history
          .slice(-6)
          .map((h: any) => ({
            role: (h?.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
            content: String(h?.content || '').slice(0, 260),
          }))
      : []

    if (!message) {
      return NextResponse.json({ error: 'Message is required' }, { status: 400 })
    }

    const admin = getSupabaseAdmin()
    const pub = getSupabasePublic()
    const user = await verifyUser(req)

    const [{ count: totalApproved }, { data: activeEvents }] = await Promise.all([
      pub.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'approved'),
      admin
        .from('events')
        .select('id, title, title_hindi, organizer, community, event_date, google_meet')
        .eq('status', 'active')
        .order('event_date', { ascending: true })
        .limit(3),
    ])

    const liveTotal = totalApproved || 0
    const nextEvent = activeEvents?.[0] || null
    const intent = classifyIntent(message, Boolean(body?.previousCriteria))
    const activeCommunityCount = COMMUNITIES.filter(c => c.active).length
    const hasLlmKey = Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY)

    const eventLine = nextEvent
      ? lang === 'hi'
        ? `${nextEvent.title_hindi || nextEvent.title} — ${nextEvent.event_date} (${nextEvent.organizer})`
        : `${nextEvent.title} on ${nextEvent.event_date} (${nextEvent.organizer})`
      : lang === 'hi'
        ? 'आगामी कार्यक्रम /events पेज पर देखें'
        : 'Upcoming events are listed on /events'

    const planSummary =
      lang === 'hi'
        ? `Free (₹0): प्रोफ़ाइल, गोत्र जाँच, बायोडाटा कार्ड व सम्मेलन। Silver (₹${PLAN_PRICING.silver[1]}/माह): संपर्क नंबर व असीमित प्रस्ताव। Gold (₹${PLAN_PRICING.gold[1]}/माह): वॉइस कॉल व सभी ${COMMUNITIES.length} समाज।`
        : `Free (₹0): profile, Gotra check, biodata PNG & events. Silver (₹${PLAN_PRICING.silver[1]}/mo): direct contacts & unlimited interests. Gold (₹${PLAN_PRICING.gold[1]}/mo): voice calls & all ${COMMUNITIES.length} communities.`

    // Case 1: Logged-out visitor — distinct answers per intent + optional LLM enrichment
    if (!user) {
      const facts = `Live verified profiles: ${liveTotal}+. Active communities: ${activeCommunityCount} (${COMMUNITIES.length} total supported). Next Sammelan: ${eventLine}. Plans: Free ₹0, Silver ₹${PLAN_PRICING.silver[1]}/mo, Gold ₹${PLAN_PRICING.gold[1]}/mo.`

      let reply = ''
      let suggestions: string[] = []

      const llmJson = await callFreeLlm({
        systemPrompt:
          intent === 'chat'
            ? `You are Wedly AI Sahayak, a warm, friendly Indian matrimony concierge on Wedly.co.in. Respond naturally to the user's message/greeting in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'} in MAX 25 words. Do NOT dump statistics or match lists unless asked. Invite them to share match preferences or ask about Wedly. Return JSON ONLY: {"reply":string,"suggestions":string[3]} (crisp chips under 6 words).`
            : `You are Wedly AI Sahayak for Wedly.co.in (Indian matrimony). Answer strictly in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'} in MAX 35 words (short, warm, zero fluff). Facts: ${facts}. Return JSON ONLY: {"reply":string,"suggestions":string[3]} where each suggestion is a crisp follow-up under 6 words.`,
        userPrompt: message,
        history,
        jsonMode: true,
        maxTokens: 220,
      })

      const parsed = parseLlmJson<{ reply?: string; suggestions?: unknown[] }>(llmJson)
      if (parsed?.reply) {
        reply = String(parsed.reply).trim()
        if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
          suggestions = parsed.suggestions.slice(0, 3).map(s => String(s))
        }
      }

      if (!reply) {
        if (intent === 'chat') {
          reply = lang === 'hi'
            ? 'नमस्ते 🙏 बताइए, मैं आपकी कैसे मदद करूं? आप शहर, उम्र या नौकरी लिखकर रिश्ते पूछ सकते हैं या सम्मेलन की जानकारी ले सकते हैं।'
            : 'Namaste 🙏 How can I help you today? Ask about verified profiles, upcoming Samaj Sammelans, or plans anytime!'
          suggestions = lang === 'hi'
            ? ['अभी कितनी प्रोफ़ाइल लाइव हैं?', 'अगला परिचय सम्मेलन कब है?', 'Free vs Silver प्लान देखें']
            : ['How many verified profiles are live?', 'When is the next Sammelan?', 'Free vs Silver plan details']
        } else if (intent === 'stats') {
          reply = lang === 'hi'
            ? `Wedly पर अभी ${liveTotal}+ सत्यापित प्रोफ़ाइल लाइव हैं (मुख्यतः लोधी समाज व ${COMMUNITIES.length} समुदाय समर्थन)।`
            : `${liveTotal}+ verified profiles are currently live across Wedly, with ${COMMUNITIES.length} communities supported.`
          suggestions = lang === 'hi'
            ? ['अगला परिचय सम्मेलन कब है?', 'Free vs Silver प्लान देखें', 'WhatsApp बायोडाटा पेस्ट करें']
            : ['When is the next Sammelan?', 'Compare Free vs Silver plan', 'Paste WhatsApp biodata']
        } else if (intent === 'event') {
          reply = lang === 'hi'
            ? `अगला कार्यक्रम: ${eventLine}। /events पर 1 मिनट में निःशुल्क पंजीयन करें!`
            : `Next Sammelan: ${eventLine}. Register free in 1 minute on /events.`
          suggestions = lang === 'hi'
            ? ['अभी कितनी प्रोफ़ाइल लाइव हैं?', 'Free vs Silver प्लान देखें', 'लॉगिन करके रिश्ते देखें']
            : ['How many profiles are live?', 'Compare Free vs Silver', 'Sign in to view matches']
        } else if (intent === 'plan') {
          reply = planSummary
          suggestions = lang === 'hi'
            ? ['अभी कितनी प्रोफ़ाइल हैं?', 'अगला सम्मेलन कब है?', 'मुफ्त प्रोफ़ाइल शुरू करें']
            : ['How many profiles are live?', 'When is the next Sammelan?', 'Start free profile']
        } else if (intent === 'profile_help') {
          reply = lang === 'hi'
            ? `2 मिनट में मुफ्त प्रोफ़ाइल बनाएं या सीधे अपना WhatsApp बायोडाटा पेस्ट करके ऑटो-फिल करें।`
            : `Create a free profile in 2 mins or paste any WhatsApp biodata in the Biodata tab to auto-fill.`
          suggestions = lang === 'hi'
            ? ['अभी कितनी प्रोफ़ाइल लाइव हैं?', 'अगला सम्मेलन कब है?', 'प्लान तुलना देखें']
            : ['How many profiles are live?', 'Next Sammelan date?', 'Free vs Silver plan']
        } else {
          reply = lang === 'hi'
            ? `अभी ${liveTotal}+ सत्यापित प्रोफ़ाइल लाइव हैं! आपकी पसंद के सटीक रिश्ते देखने के लिए 1 क्लिक में मुफ्त लॉगिन करें।`
            : `${liveTotal}+ verified profiles are live! Sign in free in 1 tap to filter matches specifically for "${message}".`
          suggestions = lang === 'hi'
            ? ['अगला परिचय सम्मेलन कब है?', 'Free vs Silver प्लान देखें', 'अभी कितनी प्रोफ़ाइल लाइव हैं?']
            : ['When is the next Sammelan?', 'Free vs Silver plan details', 'How many profiles are live?']
        }
      }

      return NextResponse.json({
        reply,
        matches: [],
        suggestions,
        requiresAuthForMatches: intent === 'search',
        liveTotal,
        nextEvent,
        aiPowered: Boolean(parsed?.reply),
        llmConfigured: hasLlmKey,
      })
    }

    // Case 2: Signed-in User
    const myProfile = await resolveCallerProfile(req, user.id)
    if (!myProfile) {
      return NextResponse.json({
        reply: lang === 'hi'
          ? 'लॉगिन सक्रिय है! कृपया 2 मिनट में प्रोफ़ाइल जानकारी पूरी करें ताकि AI सटीक रिश्ते खोज सके।'
          : 'You are signed in! Complete your quick onboarding (/onboard) so AI can find Gotra-safe matches.',
        matches: [],
        suggestions: lang === 'hi'
          ? ['अभी कितनी प्रोफ़ाइल लाइव हैं?', 'अगला परिचय सम्मेलन कब है?']
          : ['How many profiles are live?', 'Next Sammelan date?'],
        needsOnboard: true,
      })
    }

    // Handle non-search questions accurately (never blindly trigger match search!)
    if (intent !== 'search') {
      const accountFacts = `User: ${myProfile.name} (${getCommunityLabel(myProfile.community)}, completeness ${myProfile.completeness || 0}%, plan ${myProfile.plan || 'free'}). Live verified profiles: ${liveTotal}+. Next Sammelan: ${eventLine}. ${planSummary}`

      let reply = ''
      let suggestions: string[] = []

      const llmJson = await callFreeLlm({
        systemPrompt:
          intent === 'chat'
            ? `You are Wedly AI Sahayak talking directly to ${myProfile.name} (${getCommunityLabel(myProfile.community)}). Respond naturally & warmly to their greeting/message in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'} in MAX 25 words. Do NOT dump 6 matches or profile counts unless they ask. Invite them to ask for specific city/age/profession matches. Return JSON ONLY: {"reply":string,"suggestions":string[3]} (under 6 words each).`
            : `You are Wedly AI Sahayak helping ${myProfile.name}. Answer their exact question (${intent}) in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'} in MAX 35 words using facts: ${accountFacts}. Return JSON ONLY: {"reply":string,"suggestions":string[3]} (max 6 words each).`,
        userPrompt: message,
        history,
        jsonMode: true,
        maxTokens: 210,
      })

      const parsed = parseLlmJson<{ reply?: string; suggestions?: unknown[] }>(llmJson)
      if (parsed?.reply) {
        reply = String(parsed.reply).trim()
        if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
          suggestions = parsed.suggestions.slice(0, 3).map(s => String(s))
        }
      }

      if (!reply) {
        if (intent === 'chat') {
          reply = lang === 'hi'
            ? `नमस्ते ${myProfile.name} जी 🙏 बताइए किस शहर, उम्र या कार्यक्षेत्र का रिश्ता देखना चाहते हैं?`
            : `Namaste ${myProfile.name} 🙏 How can I help today? Tell me the age, city, or profession you'd like to filter for.`
          suggestions = lang === 'hi'
            ? ['28 वर्ष से कम रिश्ते दिखाएं', 'मेरे शहर में गोत्र-सुरक्षित रिश्ते', 'अगला सम्मेलन कब है?']
            : ['Matches under 28 years', 'Gotra-safe matches in Bhopal', 'Govt job or Teacher matches']
        } else if (intent === 'stats') {
          reply = lang === 'hi'
            ? `अभी Wedly पर ${liveTotal}+ सत्यापित प्रोफ़ाइल लाइव हैं (${COMMUNITIES.length} समुदाय समर्थन)। आपकी प्रोफ़ाइल ${myProfile.completeness || 0}% पूर्ण है।`
            : `${liveTotal}+ verified profiles are live across Wedly right now (${COMMUNITIES.length} communities). Your profile is ${myProfile.completeness || 0}% complete.`
          suggestions = lang === 'hi'
            ? ['28 वर्ष से कम रिश्ते दिखाएं', 'मेरे शहर में गोत्र-सुरक्षित रिश्ते', 'अगला सम्मेलन कब है?']
            : ['Show matches under 28', 'Gotra-safe matches in Bhopal', 'When is next Sammelan?']
        } else if (intent === 'event') {
          reply = lang === 'hi'
            ? `अगला कार्यक्रम: ${eventLine}। आप /events पर अपना पंजीयन देख सकते हैं।`
            : `Next Samaj Sammelan: ${eventLine}. View details or register on /events.`
          suggestions = lang === 'hi'
            ? ['सम्मेलन सत्यापित रिश्ते दिखाएं', 'मेरे शहर में रिश्ते खोजें', 'अभी कितनी प्रोफ़ाइल हैं?']
            : ['Show Sammelan verified matches', 'Find matches in my city', 'How many profiles are live?']
        } else if (intent === 'plan') {
          reply = `${lang === 'hi' ? `आपका वर्तमान प्लान: ${(myProfile.plan || 'free').toUpperCase()}। ` : `Your plan: ${(myProfile.plan || 'free').toUpperCase()}. `}${planSummary}`
          suggestions = lang === 'hi'
            ? ['असीमित संपर्क अनलॉक करें', '28 वर्ष से कम रिश्ते खोजें', 'मेरी प्रोफ़ाइल स्थिति बताएं']
            : ['Compare Gold features', 'Show matches under 28', 'Check my profile score']
        } else {
          reply = lang === 'hi'
            ? `${myProfile.name} जी, आपकी प्रोफ़ाइल ${myProfile.completeness || 0}% पूर्ण है (${(myProfile.plan || 'free').toUpperCase()} प्लान)। शहर, उम्र या नौकरी लिखकर सीधे रिश्ते खोजें!`
            : `${myProfile.name}, your profile is ${myProfile.completeness || 0}% complete (${(myProfile.plan || 'free').toUpperCase()} plan). Ask me for matches by age, city, or job!`
          suggestions = lang === 'hi'
            ? ['28 वर्ष से कम रिश्ते दिखाएं', 'सरकारी नौकरी / शिक्षक रिश्ते', 'भोपाल या इंदौर में खोजें']
            : ['Matches under 28 years', 'Govt job or Teacher matches', 'Gotra-safe matches in Bhopal']
        }
      }

      return NextResponse.json({
        reply,
        matches: [],
        suggestions,
        liveTotal,
        nextEvent,
        aiPowered: Boolean(parsed?.reply),
        llmConfigured: hasLlmKey,
      })
    }

    // Match Search quota check for Free plan (gentle 5/day limit if ai_query_logs exists)
    const effPlan = getEffectivePlan(myProfile)
    const isSilverOrGold = effPlan.plan === 'silver' || effPlan.plan === 'gold'
    if (!isSilverOrGold) {
      try {
        const startOfDay = new Date()
        startOfDay.setHours(0, 0, 0, 0)
        const { count: todayCount } = await admin
          .from('ai_query_logs')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('intent', 'search')
          .gte('created_at', startOfDay.toISOString())

        if (typeof todayCount === 'number' && todayCount >= 5) {
          return NextResponse.json({
            reply: lang === 'hi'
              ? 'आज के 5 मुफ्त AI सर्च पूरे हो गए हैं। असीमित AI व संपर्क नंबर के लिए Silver या Gold प्लान लें!'
              : 'You have used today’s 5 free AI searches. Upgrade to Silver or Gold for unlimited AI searches!',
            matches: [],
            suggestions: lang === 'hi' ? ['Free vs Silver प्लान देखें'] : ['View Silver plan'],
            quotaReached: true,
          })
        }
      } catch {
        // Table not created yet — continue smoothly
      }
    }

    const previousCriteria = body?.previousCriteria as ExtractedSearchCriteria | undefined
    const criteria = await extractSearchCriteria(message, myProfile.gender, previousCriteria)
    const targetGender = criteria.gender || (myProfile.gender === 'male' ? 'female' : 'male')
    const isGold = effPlan.plan === 'gold'

    const requestedOtherSamaj =
      Boolean(criteria.community && myProfile.community && criteria.community !== myProfile.community) && !isGold

    let query = pub
      .from('profiles')
      .select(
        'id, name, gender, date_of_birth, city, state, education, occupation, gotra, community, photo_url, plan, is_premium, completeness, about_me, sammelan_verified'
      )
      .eq('status', 'approved')
      .eq('gender', targetGender)
      .neq('user_id', user.id)

    if (process.env.NEXT_PUBLIC_ADMIN_USER_ID) {
      query = query.neq('user_id', process.env.NEXT_PUBLIC_ADMIN_USER_ID)
    }

    if (!isGold && myProfile.community) {
      query = query.eq('community', myProfile.community)
    } else if (isGold && criteria.community) {
      query = query.eq('community', criteria.community)
    }

    const [{ data: candidates }, { data: blocks }] = await Promise.all([
      query.order('is_premium', { ascending: false }).order('completeness', { ascending: false }).limit(500),
      admin
        .from('blocks')
        .select('blocker_id, blocked_id')
        .or(`blocker_id.eq.${myProfile.id},blocked_id.eq.${myProfile.id}`),
    ])

    const blockedSet = new Set<string>()
    ;(blocks || []).forEach((b: any) => {
      if (b.blocker_id === myProfile.id) blockedSet.add(b.blocked_id)
      if (b.blocked_id === myProfile.id) blockedSet.add(b.blocker_id)
    })

    const unblocked = (candidates || []).filter((c: any) => !blockedSet.has(c.id))
    const outcome = rankMatchesForQuery(myProfile, unblocked, criteria, lang)
    const topMatches = outcome.matches.slice(0, 6)

    admin
      .from('ai_query_logs')
      .insert({
        user_id: user.id,
        intent: 'search',
        query_text: message.slice(0, 300),
        results: outcome.totalMatching,
        used_llm: hasLlmKey,
      })
      .then(() => undefined, () => undefined)

    let reply = ''
    let suggestions = buildSearchFollowUps(
      criteria,
      outcome.totalMatching,
      outcome.relaxedAgeCount,
      outcome.relaxedCityCount,
      lang
    )
    let aiPowered = false

    const topSummary = topMatches
      .slice(0, 3)
      .map(m => `${m.name} (${m.age ?? '?'}y, ${m.city || '?'}, ${m.occupation || m.education || '?'}, ${m.score}%)`)
      .join('; ')

    const llmJson = await callFreeLlm({
      systemPrompt: `You are Wedly AI Sahayak for ${myProfile.name} (${getCommunityLabel(myProfile.community)}). Reply strictly in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'} in MAX 2 short sentences (under 35 words). Applied filters: ${outcome.filterTags.join(', ') || 'General match'}. Exact matching count: ${outcome.totalMatching}. Top matches returned: ${topSummary || 'None'}. Never invent people or age numbers. Return JSON ONLY: {"reply":string,"suggestions":string[3]} where each suggestion is a crisp follow-up refine query under 6 words.`,
      userPrompt: message,
      history,
      jsonMode: true,
      maxTokens: 220,
    })

    const parsed = parseLlmJson<{ reply?: string; suggestions?: unknown[] }>(llmJson)
    if (parsed?.reply) {
      reply = String(parsed.reply).trim()
      aiPowered = true
      if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
        suggestions = parsed.suggestions.slice(0, 3).map(s => String(s))
      }
    }

    if (!reply) {
      const tagSummary = outcome.filterTags.join(' · ')
      if (outcome.totalMatching === 0) {
        const hint =
          outcome.relaxedAgeCount > 0
            ? lang === 'hi'
              ? ` (${outcome.relaxedAgeCount} प्रोफ़ाइल उम्र में +2 वर्ष बढ़ाने पर उपलब्ध हैं)`
              : ` (${outcome.relaxedAgeCount} close profiles exist if age is widened by 2–3 yrs)`
            : outcome.relaxedCityCount > 0
              ? lang === 'hi'
                ? ` (${outcome.relaxedCityCount} प्रोफ़ाइल अन्य शहरों में उपलब्ध हैं)`
                : ` (${outcome.relaxedCityCount} matching profiles are available in other cities)`
              : ''
        reply = lang === 'hi'
          ? `[${tagSummary}] के अनुसार कोई सटीक प्रोफ़ाइल नहीं मिली${hint}। नीचे दिए सुझाव आज़माएं:`
          : `No exact matches found for [${tagSummary}]${hint}. Try one of the refinements below:`
      } else {
        const countLabel =
          outcome.totalMatching > topMatches.length
            ? lang === 'hi'
              ? `${outcome.totalMatching} में से शीर्ष ${topMatches.length}`
              : `Top ${topMatches.length} of ${outcome.totalMatching}`
            : String(outcome.totalMatching)

        const samajNote = requestedOtherSamaj
          ? lang === 'hi'
            ? ` (${getCommunityLabel(myProfile.community)} समाज; अन्य समाज Gold प्लान पर)`
            : ` (${getCommunityLabel(myProfile.community)}; Gold unlocks other communities)`
          : ''

        reply = lang === 'hi'
          ? `[${tagSummary}] के लिए ${countLabel} सटीक सत्यापित रिश्ते मिले${samajNote}:`
          : `Found ${countLabel} exact verified match${outcome.totalMatching === 1 ? '' : 'es'} for [${tagSummary}]${samajNote}:`
      }
    }

    return NextResponse.json({
      reply,
      matches: topMatches,
      totalMatching: outcome.totalMatching,
      filterTags: outcome.filterTags,
      suggestions,
      appliedCriteria: criteria,
      requestedOtherSamaj,
      liveTotal,
      aiPowered,
      llmConfigured: hasLlmKey,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
