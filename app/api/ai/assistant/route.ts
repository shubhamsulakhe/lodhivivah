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
  extractSearchCriteria,
  rankMatchesForQuery,
} from '@/lib/wedlyAi'
import { COMMUNITIES, getCommunityLabel } from '@/lib/communities'
import { PLAN_PRICING } from '@/lib/pricing'

export const dynamic = 'force-dynamic'

function isMatchSearchIntent(message: string): boolean {
  return /(match|find|search|show|profile|bride|groom|girl|boy|engineer|doctor|teacher|govt|bank|bhopal|indore|jabalpur|nagpur|rewa|sagar|jhansi|gotra|रिश्ते|रिश्ता|प्रोफ़ाइल|प्रोफाइल|लड़की|लड़का|वधू|वर|इंजीनियर|डॉक्टर|शिक्षक|सरकारी|भोपाल|इंदौर|जबलपुर|गोत्र|दिखा|खोज|चाहिए|बताओ|सुझाव)/i.test(
    message
  )
}

function isHelpOnlyIntent(message: string): boolean {
  return /^(register|plan|pricing|price|cost|free|how|event|sammelan|सम्मेलन|कार्यक्रम|प्लान|रजिस्टर|फ्री|मुफ्त)\b/i.test(
    message.trim()
  ) || /(सम्मेलन|कार्यक्रम|google\s*meet|event|plan|price|₹|मुफ्त|रजिस्टर|पंजीयन)/i.test(message)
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

/**
 * Unified AI Vivah Sahayak & Matchmaker endpoint.
 * Combines live Supabase queries, deterministic bilingual semantic NLP,
 * and optional free-tier LLM reasoning (Groq/Gemini).
 */
export async function POST(req: NextRequest) {
  noStore()
  try {
    const body = await req.json().catch(() => ({}))
    const message = String(body?.message || '').trim()
    const lang: 'en' | 'hi' = body?.lang === 'en' ? 'en' : 'hi'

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

    // Case 1: Logged-out visitor — live platform & event advisor + biodata guidance
    if (!user) {
      const eventInfo = nextEvent
        ? lang === 'hi'
          ? `आगामी कार्यक्रम: ${nextEvent.title_hindi || nextEvent.title} (${nextEvent.event_date}) — आयोजक: ${nextEvent.organizer}। /events पर निःशुल्क पंजीयन करें!`
          : `Upcoming event: ${nextEvent.title} on ${nextEvent.event_date} by ${nextEvent.organizer}. Register free at /events!`
        : lang === 'hi'
          ? 'आगामी समाज सम्मेलन की जानकारी /events पेज पर देखी जा सकती है।'
          : 'Check upcoming Samaj Sammelans anytime on /events.'

      const liveContext = `Wedly currently has ${liveTotal} verified live profiles across ${COMMUNITIES.filter(c => c.active).map(c => c.label).join(', ')}. Plans: Free (₹0 profile, Gotra check, biodata PNG, events, chat on match), Silver (₹${PLAN_PRICING.silver[1]}/mo for direct contacts & unlimited interests), Gold (₹${PLAN_PRICING.gold[1]}/mo for voice calls & all 11+ communities). ${eventInfo}`

      let reply = await callFreeLlm({
        systemPrompt: `You are Wedly AI Sahayak, a warm, concise assistant for Indian families on Wedly.co.in. Reply in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'} in under 80 words using ONLY these live facts: ${liveContext}. Suggest signing in / creating a free profile or pasting WhatsApp biodata when searching matches.`,
        userPrompt: message,
        maxTokens: 240,
      })

      if (!reply) {
        if (/(सम्मेलन|event|meet|कार्यक्रम)/i.test(message)) {
          reply = eventInfo
        } else if (/(plan|price|₹|silver|gold|मुफ्त|free)/i.test(message)) {
          reply = lang === 'hi'
            ? `Wedly पर प्रोफ़ाइल बनाना, गोत्र जाँच, बायोडाटा कार्ड और सम्मेलन बिल्कुल मुफ्त (₹0) हैं! संपर्क नंबर व असीमित प्रस्ताव के लिए Silver (₹${PLAN_PRICING.silver[1]}/माह) और वॉइस कॉल व सभी समाजों के लिए Gold (₹${PLAN_PRICING.gold[1]}/माह) उपलब्ध हैं।`
            : `Joining Wedly, Gotra checks, biodata cards, and Samaj events are free (₹0)! Silver is ₹${PLAN_PRICING.silver[1]}/mo (contacts & unlimited interests) and Gold is ₹${PLAN_PRICING.gold[1]}/mo (voice calls & all communities).`
        } else if (isMatchSearchIntent(message)) {
          reply = lang === 'hi'
            ? `अभी Wedly पर ${liveTotal}+ सत्यापित प्रोफ़ाइल लाइव हैं! आपकी पसंद (${message}) के अनुसार सटीक लाइव रिश्ते देखने के लिए कृपया 1 क्लिक में मुफ्त लॉगिन या WhatsApp बायोडाटा से प्रोफ़ाइल शुरू करें।`
            : `There are ${liveTotal}+ verified profiles live on Wedly right now! Sign in or create a free profile in 2 mins so our AI can shortlist matching profiles for "${message}" privately.`
        } else {
          reply = lang === 'hi'
            ? `नमस्ते 🙏 Wedly पर अभी ${liveTotal}+ सत्यापित प्रोफ़ाइल सक्रिय हैं। ${eventInfo} प्रोफ़ाइल शुरू करने के लिए मुफ्त रजिस्टर करें या "WhatsApp बायोडाटा पेस्ट" इस्तेमाल करें!`
            : `Namaste 🙏 Wedly currently has ${liveTotal}+ verified profiles live. ${eventInfo} You can register free in 2 mins or paste your WhatsApp biodata to auto-fill.`
        }
      }

      return NextResponse.json({
        reply,
        matches: [],
        requiresAuthForMatches: isMatchSearchIntent(message),
        liveTotal,
        nextEvent,
      })
    }

    // Case 2: Signed-in User — Personalized AI Matchmaker + Live Profile & Account Concierge
    const myProfile = await resolveCallerProfile(req, user.id)
    if (!myProfile) {
      return NextResponse.json({
        reply: lang === 'hi'
          ? 'नमस्ते 🙏 आपकी लॉगिन सक्रिय है, कृपया 2 मिनट में अपनी प्रोफ़ाइल जानकारी पूरी करें ताकि AI आपके लिए सटीक रिश्ते खोज सके!'
          : 'You are signed in! Please finish your quick onboarding (/onboard) so Wedly AI can find Gotra-safe matches for you.',
        matches: [],
        needsOnboard: true,
      })
    }

    const wantSearch = isMatchSearchIntent(message) || !isHelpOnlyIntent(message)

    // Event / Plan / Profile completeness answer if not searching matches
    if (!wantSearch) {
      const eventLine = nextEvent
        ? lang === 'hi'
          ? `अगला कार्यक्रम "${nextEvent.title_hindi || nextEvent.title}" ${nextEvent.event_date} को निर्धारित है (${nextEvent.organizer})।`
          : `Next event "${nextEvent.title}" is scheduled on ${nextEvent.event_date} by ${nextEvent.organizer}.`
        : ''

      const reply = lang === 'hi'
        ? `नमस्ते ${myProfile.name} जी 🙏 आपकी प्रोफ़ाइल ${myProfile.completeness || 0}% पूर्ण है (${myProfile.plan?.toUpperCase() || 'FREE'} प्लान)। अभी ${liveTotal}+ सत्यापित प्रोफ़ाइल लाइव हैं। ${eventLine} मुझसे बोलकर या लिखकर किसी भी शहर/शिक्षा के रिश्ते पूछें!`
        : `Namaste ${myProfile.name} 🙏 Your profile is ${myProfile.completeness || 0}% complete (${myProfile.plan?.toUpperCase() || 'FREE'} plan), with ${liveTotal}+ verified profiles live. ${eventLine} Ask me for matches by city, profession, age, or Gotra anytime!`

      return NextResponse.json({ reply, matches: [], liveTotal, nextEvent })
    }

    // Enforce gentle daily AI search quota for Free users when ai_query_logs table exists
    const isSilverOrGold = myProfile.plan === 'silver' || myProfile.plan === 'gold'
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
              ? 'आपने आज के 5 मुफ्त AI मैच सर्च उपयोग कर लिए हैं। असीमित AI मैचमेकिंग व संपर्क नंबर अनलॉक करने के लिए Silver या Gold प्लान लें!'
              : 'You have used your 5 free AI match searches for today. Upgrade to Silver or Gold for unlimited AI searches and direct contact numbers!',
            matches: [],
            quotaReached: true,
          })
        }
      } catch {
        // Table not yet created — allow gracefully
      }
    }

    const criteria = await extractSearchCriteria(message, myProfile.gender)
    const targetGender = criteria.gender || (myProfile.gender === 'male' ? 'female' : 'male')
    const isGold = myProfile.plan === 'gold'

    // Check cross-community request notice for non-Gold accounts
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
      query.order('is_premium', { ascending: false }).order('completeness', { ascending: false }).limit(120),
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
    const ranked = rankMatchesForQuery(myProfile, unblocked, criteria, lang)
    const topMatches = ranked.slice(0, 6)

    // Log query best-effort
    admin
      .from('ai_query_logs')
      .insert({
        user_id: user.id,
        intent: 'search',
        query_text: message.slice(0, 300),
        results: topMatches.length,
        used_llm: Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY),
      })
      .then(() => undefined, () => undefined)

    let reply: string | null = null
    if (topMatches.length > 0) {
      const matchSummary = topMatches
        .slice(0, 3)
        .map(m => `${m.name} (${m.age || '?'}y, ${m.city}, ${m.occupation || m.education}, ${m.score}% match)`)
        .join('; ')

      reply = await callFreeLlm({
        systemPrompt: `You are Wedly AI Sahayak helping ${myProfile.name} (${myProfile.community}, Gotra: ${myProfile.gotra || 'unknown'}). Reply warmly in ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'} in 2 concise sentences summarizing these top live matches: ${matchSummary}. Never invent people not listed.`,
        userPrompt: message,
        maxTokens: 200,
      })
    }

    if (!reply) {
      if (topMatches.length === 0) {
        reply = lang === 'hi'
          ? `क्षमा करें, "${message}" के अनुसार अभी कोई नया मिलान नहीं मिला। शहर या शिक्षा थोड़ा व्यापक करके पूछें (जैसे "जबलपुर या भोपाल में रिश्ते दिखाओ")।`
          : `No active matches matched "${message}" strictly. Try broadening the city or profession (e.g. "Show Gotra-safe matches in Madhya Pradesh").`
      } else {
        const samajNote = requestedOtherSamaj
          ? lang === 'hi'
            ? ` (नोट: अभी आपका ${getCommunityLabel(myProfile.community)} समाज खोजा गया है — अन्य समाज के लिए Gold प्लान देखें।)`
            : ` (Note: Showing ${getCommunityLabel(myProfile.community)} matches on your current plan — Gold unlocks all communities.)`
          : ''
        reply = lang === 'hi'
          ? `${myProfile.name} जी, आपकी पसंद के अनुसार ${topMatches.length} सबसे उपयुक्त व सत्यापित रिश्ते नीचे चुने गए हैं (गोत्र व प्राथमिकता के आधार पर):${samajNote}`
          : `Found ${topMatches.length} top verified matches ranked by your criteria, Samaj, and Gotra compatibility:${samajNote}`
      }
    }

    return NextResponse.json({
      reply,
      matches: topMatches,
      criteria,
      requestedOtherSamaj,
      liveTotal,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
