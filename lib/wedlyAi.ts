import { readRuntimeEnv } from '@/lib/supabase/admin'
import { computeMatchInsight } from '@/lib/matchScore'
import { getCommunityLabel } from '@/lib/communities'
import { getAge } from '@/lib/utils'

export interface ExtractedSearchCriteria {
  gender?: 'male' | 'female'
  cities: string[]
  states: string[]
  keywords: string[]
  excludeGotras: string[]
  preferGotraSafe: boolean
  community?: string
  minAge?: number
  maxAge?: number
  minHeightCm?: number
}

export interface RankedAiMatch {
  id: string
  name: string
  gender: string
  age: number | null
  city: string
  state: string
  education: string
  occupation: string
  gotra: string
  community: string
  photo_url: string
  plan: string
  sammelan_verified?: boolean
  score: number
  gotraSafe: boolean | null
  reasons: string[]
}

export interface CompatibilityPillar {
  title: string
  status: 'strong' | 'good' | 'attention'
  summary: string
}

export interface CompatibilityReport {
  overallScore: number
  headline: string
  pillars: CompatibilityPillar[]
  conversationQuestions: string[]
  aiEnhanced: boolean
}

const CITY_SYNONYMS: [RegExp, string][] = [
  [/भोपाल|bhopal/i, 'bhopal'],
  [/इंदौर|इन्दौर|indore/i, 'indore'],
  [/जबलपुर|jabalpur/i, 'jabalpur'],
  [/ग्वालियर|gwalior/i, 'gwalior'],
  [/रीवा|rewa/i, 'rewa'],
  [/सागर|sagar/i, 'sagar'],
  [/दमोह|damoh/i, 'damoh'],
  [/बालाघाट|balaghat/i, 'balaghat'],
  [/उज्जैन|ujjain/i, 'ujjain'],
  [/सतना|satna/i, 'satna'],
  [/कटनी|katni/i, 'katni'],
  [/नरसिंहपुर|narsinghpur/i, 'narsinghpur'],
  [/छिंदवाड़ा|chhindwara/i, 'chhindwara'],
  [/बैतूल|betul/i, 'betul'],
  [/विदिशा|vidisha/i, 'vidisha'],
  [/नागपुर|nagpur/i, 'nagpur'],
  [/पुणे|pune/i, 'pune'],
  [/मुंबई|mumbai/i, 'mumbai'],
  [/गोंदिया|gondia/i, 'gondia'],
  [/झांसी|झाँसी|jhansi/i, 'jhansi'],
  [/लखनऊ|lucknow/i, 'lucknow'],
  [/कानपुर|kanpur/i, 'kanpur'],
  [/महोबा|mahoba/i, 'mahoba'],
  [/ललितपुर|lalitpur/i, 'lalitpur'],
  [/आगरा|agra/i, 'agra'],
  [/इटावा|etawah/i, 'etawah'],
  [/रायपुर|raipur/i, 'raipur'],
  [/बिलासपुर|bilaspur/i, 'bilaspur'],
  [/दुर्ग|durg|भिलाई|bhilai/i, 'durg'],
  [/दिल्ली|delhi|noida|ncr|गुरुग्राम|gurgaon/i, 'delhi'],
  [/जयपुर|jaipur/i, 'jaipur'],
  [/धौलपुर|dholpur/i, 'dholpur'],
]

const STATE_SYNONYMS: [RegExp, string][] = [
  [/madhya\s*pradesh|\bmp\b|मध्य\s*प्रदेश|एमपी/i, 'madhya pradesh'],
  [/uttar\s*pradesh|\bup\b|उत्तर\s*प्रदेश|यूपी/i, 'uttar pradesh'],
  [/chhattisgarh|\bcg\b|छत्तीसगढ़/i, 'chhattisgarh'],
  [/maharashtra|महाराष्ट्र/i, 'maharashtra'],
  [/rajasthan|राजस्थान/i, 'rajasthan'],
  [/delhi|दिल्ली/i, 'delhi'],
]

const KEYWORD_GROUPS: [RegExp, string[]][] = [
  [/govt|government|सरकारी|teacher|शिक्षक|शिक्षिका|प्राध्यापक|lecturer|bank|बैंक|officer|अधिकारी|ias|ips|police|पुलिस|army/i, ['govt', 'government', 'teacher', 'bank', 'officer', 'police', 'army', 'ias', 'lecturer', 'professor', 'सरकारी', 'शिक्षक']],
  [/engineer|इंजीनियर|software|सॉफ्टवेयर|\bit\b|tech|टेक|developer|b\.?tech|b\.?e\.?|mca|computer/i, ['engineer', 'software', 'it', 'developer', 'tech', 'b.tech', 'be', 'mca', 'computer']],
  [/doctor|डॉक्टर|medical|मेडिकल|mbbs|bams|bhms|nurse|नर्स|pharma|फार्मा|dentist/i, ['doctor', 'medical', 'mbbs', 'bams', 'bhms', 'nurse', 'pharma', 'dentist']],
  [/business|व्यापार|बिजनेस|trader|shop|owner|entrepreneur|कृषि|किसान|farming/i, ['business', 'trader', 'shop', 'owner', 'self', 'entrepreneur', 'farm']],
  [/m\.?sc|एमएससी|b\.?sc|बीएससी|b\.?ed|बीएड|mba|एमबीए|ca|चार्टर्ड|graduate|ग्रेजुएट|post\s*graduate|स्नातकोत्तर/i, ['msc', 'm.sc', 'bsc', 'b.sc', 'bed', 'b.ed', 'mba', 'ca', 'graduate', 'master']],
]

const COMMUNITY_SYNONYMS: [RegExp, string][] = [
  [/lodhi|लोधी/i, 'lodhi_kshatriya'],
  [/pawar|पवार/i, 'pawar'],
  [/kurmi|कुर्मी/i, 'kurmi'],
  [/kirar|किरार/i, 'kirar'],
  [/yadav|यादव/i, 'yadav'],
  [/teli|तेली/i, 'teli'],
  [/gond|गोंड/i, 'gond'],
  [/rajput|राजपूत/i, 'rajput'],
  [/brahmin|ब्राह्मण/i, 'brahmin'],
]

/**
 * Calls free-tier Groq (Llama 3.3) or Google Gemini Flash when API keys are configured;
 * returns null cleanly when unconfigured or timed out so deterministic AI always runs smoothly.
 */
export async function callFreeLlm(params: {
  systemPrompt: string
  userPrompt: string
  jsonMode?: boolean
  maxTokens?: number
}): Promise<string | null> {
  const groqKey = readRuntimeEnv('GROQ_API_KEY')
  const geminiKey = readRuntimeEnv('GEMINI_API_KEY', 'GOOGLE_AI_API_KEY')

  if (!groqKey && !geminiKey) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8500)

  try {
    if (groqKey) {
      const body: Record<string, unknown> = {
        model: 'llama-3.3-70b-versatile',
        messages: [
          { role: 'system', content: params.systemPrompt },
          { role: 'user', content: params.userPrompt },
        ],
        temperature: 0.4,
        max_tokens: params.maxTokens || 500,
      }
      if (params.jsonMode) {
        body.response_format = { type: 'json_object' }
      }
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      })
      if (res.ok) {
        const data = await res.json()
        const content = data?.choices?.[0]?.message?.content
        if (typeof content === 'string' && content.trim()) return content.trim()
      }
    }

    if (geminiKey) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: params.maxTokens || 500,
            ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
          },
        }),
        signal: controller.signal,
      })
      if (res.ok) {
        const data = await res.json()
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
        if (typeof text === 'string' && text.trim()) return text.trim()
      }
    }
  } catch {
    // Clean silent fallback to local semantic engine
  } finally {
    clearTimeout(timer)
  }

  return null
}

/**
 * Extracts structured match search parameters from natural Hindi, Hinglish, or English queries.
 */
export async function extractSearchCriteria(
  query: string,
  viewerGender?: string | null
): Promise<ExtractedSearchCriteria> {
  const criteria: ExtractedSearchCriteria = {
    cities: [],
    states: [],
    keywords: [],
    excludeGotras: [],
    preferGotraSafe: false,
  }

  const lower = query.toLowerCase()

  // Gender intent (default to opposite gender of logged-in viewer if unspecified)
  if (/(लड़की|लडकी|युवती|कन्या|वधू|बहू|bride|girl|female|dulhan)/i.test(query)) {
    criteria.gender = 'female'
  } else if (/(लड़का|लडका|युवक|वर|दूल्हा|groom|boy|male)/i.test(query)) {
    criteria.gender = 'male'
  } else if (viewerGender === 'male') {
    criteria.gender = 'female'
  } else if (viewerGender === 'female') {
    criteria.gender = 'male'
  }

  for (const [rx, cityName] of CITY_SYNONYMS) {
    if (rx.test(query) && !criteria.cities.includes(cityName)) {
      criteria.cities.push(cityName)
    }
  }

  for (const [rx, stateName] of STATE_SYNONYMS) {
    if (rx.test(query) && !criteria.states.includes(stateName)) {
      criteria.states.push(stateName)
    }
  }

  for (const [rx, kws] of KEYWORD_GROUPS) {
    if (rx.test(query)) {
      for (const k of kws) {
        if (!criteria.keywords.includes(k)) criteria.keywords.push(k)
      }
    }
  }

  for (const [rx, comm] of COMMUNITY_SYNONYMS) {
    if (rx.test(query)) {
      criteria.community = comm
      break
    }
  }

  if (/(gotra\s*safe|gotra\s*alag|different\s*gotra|गोत्र\s*सुरक्षित|गोत्र\s*अलग|समान\s*गोत्र\s*न)/i.test(lower)) {
    criteria.preferGotraSafe = true
  }

  const exclMatch = query.match(/(?:gotra|गोत्र)\s+([a-zA-Z\u0900-\u097F]+)\s+(?:न\s*हो|ना\s*हो|nahi|mat|exclude|not)/i)
  if (exclMatch?.[1]) {
    criteria.excludeGotras.push(exclMatch[1].toLowerCase())
  }

  const rangeMatch = query.match(/\b(1[89]|[2-4]\d)\s*(?:to|se|-|से)\s*(1[89]|[2-4]\d)\b/i)
  if (rangeMatch) {
    criteria.minAge = Number(rangeMatch[1])
    criteria.maxAge = Number(rangeMatch[2])
  } else {
    const maxAgeMatch = query.match(/(?:under|below|max|कम\s*से\s*कम|नीचे)\s*(2\d|3\d|4\d)/i)
    if (maxAgeMatch) criteria.maxAge = Number(maxAgeMatch[1])
  }

  // Enrich with free LLM if configured (especially helpful for novel synonyms / complex sentences)
  const llmJson = await callFreeLlm({
    systemPrompt:
      'Extract Indian matrimony search filters as JSON ONLY: {"gender":"female"|"male"|null,"cities":string[],"states":string[],"keywords":string[],"excludeGotras":string[],"preferGotraSafe":boolean,"minAge":number|null,"maxAge":number|null}. Lowercase English keywords and city names.',
    userPrompt: query,
    jsonMode: true,
    maxTokens: 220,
  })

  if (llmJson) {
    try {
      const parsed = JSON.parse(llmJson)
      if ((parsed.gender === 'male' || parsed.gender === 'female') && !criteria.gender) {
        criteria.gender = parsed.gender
      }
      if (Array.isArray(parsed.cities)) {
        for (const c of parsed.cities) {
          const clean = String(c).trim().toLowerCase()
          if (clean && !criteria.cities.includes(clean)) criteria.cities.push(clean)
        }
      }
      if (Array.isArray(parsed.keywords)) {
        for (const k of parsed.keywords) {
          const clean = String(k).trim().toLowerCase()
          if (clean && !criteria.keywords.includes(clean)) criteria.keywords.push(clean)
        }
      }
      if (Array.isArray(parsed.excludeGotras)) {
        for (const g of parsed.excludeGotras) {
          const clean = String(g).trim().toLowerCase()
          if (clean && !criteria.excludeGotras.includes(clean)) criteria.excludeGotras.push(clean)
        }
      }
      if (parsed.preferGotraSafe) criteria.preferGotraSafe = true
      if (typeof parsed.minAge === 'number' && !criteria.minAge) criteria.minAge = parsed.minAge
      if (typeof parsed.maxAge === 'number' && !criteria.maxAge) criteria.maxAge = parsed.maxAge
    } catch {
      // Ignore malformed JSON from LLM
    }
  }

  return criteria
}

/**
 * Scores and explains live database candidates against both viewer compatibility and natural query intent.
 */
export function rankMatchesForQuery(
  viewerProfile: any,
  candidates: any[],
  criteria: ExtractedSearchCriteria,
  lang: 'en' | 'hi'
): RankedAiMatch[] {
  const ranked: RankedAiMatch[] = []

  for (const c of candidates) {
    const baseInsight = computeMatchInsight(viewerProfile, c)
    let score = baseInsight.score
    const reasons: string[] = []

    const cCity = String(c.city || '').trim().toLowerCase()
    const cState = String(c.state || '').trim().toLowerCase()
    const cGotra = String(c.gotra || '').trim().toLowerCase()
    const cEduOcc = `${c.education || ''} ${c.occupation || ''} ${c.about_me || ''}`.toLowerCase()
    const age = c.date_of_birth ? getAge(c.date_of_birth) : null

    if (criteria.excludeGotras.length > 0 && cGotra && criteria.excludeGotras.some(g => cGotra.includes(g))) {
      continue
    }

    if (criteria.preferGotraSafe && baseInsight.gotraSafe === false) {
      score -= 22
    }

    if (baseInsight.gotraSafe === true) {
      score += 6
      reasons.push(lang === 'hi' ? `✓ गोत्र भिन्न (${c.gotra || 'सुरक्षित'})` : `✓ Gotra Safe (${c.gotra || 'Different Gotra'})`)
    }

    if (criteria.cities.length > 0) {
      const matchedCity = criteria.cities.find(qCity => cCity.includes(qCity))
      if (matchedCity) {
        score += 18
        reasons.push(lang === 'hi' ? `📍 पसंदीदा शहर: ${c.city}` : `📍 Matches city: ${c.city}`)
      }
    } else if (baseInsight.sameCity) {
      reasons.push(lang === 'hi' ? `📍 एक ही शहर: ${c.city}` : `📍 Same city: ${c.city}`)
    }

    if (criteria.states.length > 0 && criteria.states.some(st => cState.includes(st))) {
      score += 10
      reasons.push(lang === 'hi' ? `🗺️ राज्य: ${c.state}` : `🗺️ State: ${c.state}`)
    }

    if (criteria.keywords.length > 0) {
      const matchedKw = criteria.keywords.find(kw => cEduOcc.includes(kw))
      if (matchedKw) {
        score += 18
        reasons.push(
          lang === 'hi'
            ? `💼 प्रोफ़ाइल मिलान: ${c.occupation || c.education}`
            : `💼 Career/Edu fit: ${c.occupation || c.education}`
        )
      }
    }

    if (age !== null && (criteria.minAge || criteria.maxAge)) {
      const aboveMin = !criteria.minAge || age >= criteria.minAge
      const belowMax = !criteria.maxAge || age <= criteria.maxAge
      if (aboveMin && belowMax) {
        score += 10
        reasons.push(lang === 'hi' ? `✓ उम्र: ${age} वर्ष` : `✓ Age fit: ${age} yrs`)
      } else {
        score -= 14
      }
    }

    if (baseInsight.sameCommunity) {
      reasons.push(
        lang === 'hi'
          ? `🏘️ समान समाज (${getCommunityLabel(c.community)})`
          : `🏘️ Same Samaj (${getCommunityLabel(c.community)})`
      )
    }

    if (c.sammelan_verified) {
      score += 4
      reasons.push(lang === 'hi' ? '🎊 सम्मेलन सत्यापित' : '🎊 Sammelan Verified')
    }

    if (reasons.length === 0 && (c.occupation || c.education)) {
      reasons.push([c.occupation, c.education].filter(Boolean).join(' · '))
    }

    ranked.push({
      id: c.id,
      name: c.name,
      gender: c.gender,
      age,
      city: c.city || '',
      state: c.state || '',
      education: c.education || '',
      occupation: c.occupation || '',
      gotra: c.gotra || '',
      community: c.community || '',
      photo_url: c.photo_url || '',
      plan: c.plan || 'free',
      sammelan_verified: Boolean(c.sammelan_verified),
      score: Math.max(45, Math.min(99, score)),
      gotraSafe: baseInsight.gotraSafe,
      reasons: reasons.slice(0, 3),
    })
  }

  ranked.sort((a, b) => b.score - a.score)
  return ranked
}

/**
 * Generates a 6-pillar family compatibility report + guided conversation prompts.
 */
export async function generateCompatibilityReport(
  me: any,
  candidate: any,
  lang: 'en' | 'hi'
): Promise<CompatibilityReport> {
  const base = computeMatchInsight(me, candidate)
  const myAge = me?.date_of_birth ? getAge(me.date_of_birth) : null
  const candAge = candidate?.date_of_birth ? getAge(candidate.date_of_birth) : null
  const ageGap = myAge !== null && candAge !== null ? Math.abs(myAge - candAge) : null

  const pillars: CompatibilityPillar[] = [
    {
      title: lang === 'hi' ? 'गोत्र व पारंपरिक मिलान' : 'Gotra & Lineage Safety',
      status: base.gotraSafe === true ? 'strong' : base.gotraSafe === false ? 'attention' : 'good',
      summary:
        base.gotraSafe === true
          ? lang === 'hi'
            ? `गोत्र अलग-अलग हैं (${me.gotra} व ${candidate.gotra}) — पारंपरिक दृष्टि से सुरक्षित मिलान।`
            : `Distinct Gotras (${me.gotra} & ${candidate.gotra}) — culturally safe match.`
          : base.gotraSafe === false
            ? lang === 'hi'
              ? `दोनों का गोत्र एक (${candidate.gotra}) दिख रहा है — परिवार के बड़ों से परामर्श अवश्य लें।`
              : `Both profiles share Gotra (${candidate.gotra}) — verify family lineage before proceeding.`
            : lang === 'hi'
              ? 'गोत्र विवरण अधूरा है — चैट में परिवार से गोत्र पूछना उचित रहेगा।'
              : 'One profile has Gotra blank — clarify family lineage during initial family talk.',
    },
    {
      title: lang === 'hi' ? 'समाज व सांस्कृतिक तालमेल' : 'Community & Values',
      status: base.sameCommunity ? 'strong' : 'good',
      summary: base.sameCommunity
        ? lang === 'hi'
          ? `दोनों परिवार ${getCommunityLabel(candidate.community)} समाज से हैं — रीति-रिवाजों में सहज तालमेल रहेगा।`
          : `Both families belong to ${getCommunityLabel(candidate.community)}, ensuring shared customs.`
        : lang === 'hi'
          ? `${getCommunityLabel(candidate.community)} समाज — अंतर-समाज पारिवारिक सहमति पर चर्चा करें।`
          : `Profile is from ${getCommunityLabel(candidate.community)}.`,
    },
    {
      title: lang === 'hi' ? 'शहर व स्थान सुविधा' : 'Location & Settlement',
      status: base.sameCity ? 'strong' : base.sameState ? 'good' : 'attention',
      summary: base.sameCity
        ? lang === 'hi'
          ? `दोनों परिवार ${candidate.city} में ही हैं — मुलाकात व परिवार मिलन बेहद आसान रहेगा।`
          : `Both families live in ${candidate.city}, making in-person family meetings easy.`
        : base.sameState
          ? lang === 'hi'
            ? `दोनों एक ही राज्य (${candidate.state}) में हैं (${me.city || 'आप'} ↔ ${candidate.city || 'वे'})।`
            : `Same state (${candidate.state}): ${me.city || 'Your city'} and ${candidate.city || 'their city'}.`
          : lang === 'hi'
            ? `अंतर-राज्य (${candidate.city}, ${candidate.state}) — कार्य व निवास प्राथमिकता पर बात करें।`
            : `Different states (${candidate.city}, ${candidate.state}) — align early on work relocation.`,
    },
    {
      title: lang === 'hi' ? 'शिक्षा व करियर' : 'Education & Career',
      status: candidate.education && candidate.occupation ? 'strong' : 'good',
      summary:
        lang === 'hi'
          ? `${candidate.education || 'शिक्षित'} · ${candidate.occupation || 'कार्यरत'} — दोनों के भविष्य के लक्ष्यों पर अच्छा संवाद हो सकता है।`
          : `${candidate.education || 'Educated'} · ${candidate.occupation || 'Working'} — strong base for shared lifestyle goals.`,
    },
  ]

  if (ageGap !== null) {
    pillars.push({
      title: lang === 'hi' ? 'उम्र का संतुलन' : 'Age Alignment',
      status: ageGap <= 5 ? 'strong' : ageGap <= 8 ? 'good' : 'attention',
      summary:
        lang === 'hi'
          ? `${ageGap} वर्ष का अंतर (${myAge} व ${candAge} वर्ष) — भारतीय परिवारों के अनुरूप।`
          : `${ageGap}-year age difference (${myAge} vs ${candAge} yrs).`,
    })
  }

  let headline =
    base.score >= 82
      ? lang === 'hi'
        ? `${candidate.name} के साथ ${base.score}% मजबूत पारिवारिक व सांस्कृतिक तालमेल है।`
        : `${base.score}% strong alignment across Samaj, lineage, and location.`
      : lang === 'hi'
        ? `${candidate.name} के साथ ${base.score}% तालमेल — आगे बातचीत के लिए अच्छा विकल्प।`
        : `${base.score}% compatibility — worth exploring via an introductory family chat.`

  const fallbackQuestions = lang === 'hi'
    ? [
        `${candidate.city || 'आपके शहर'} और कार्य के बाद परिवार की भविष्य में कहाँ बसने की योजना है?`,
        `पारिवारिक रीति-रिवाजों व संयुक्त/एकल परिवार को लेकर आपकी क्या प्राथमिकता है?`,
        `क्या अगले सप्ताहांत दोनों माता-पिता की संक्षिप्त फोन/वीडियो परिचय कॉल रखी जा सकती है?`,
      ]
    : [
        `How do both families view future city/relocation around ${candidate.occupation || 'career'}?`,
        `What family traditions and lifestyle balance matter most to your household?`,
        `Would both sets of parents be comfortable scheduling a short introductory call this weekend?`,
      ]

  const llmText = await callFreeLlm({
    systemPrompt:
      'You are Wedly Vivah Concierge, a warm, respectful Indian matrimonial advisor. Return JSON: {"headline":string,"questions":string[3]}. Keep concise, dignified, culturally grounded.',
    userPrompt: `Language: ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'}. Viewer: ${me?.name}, ${myAge}y, ${me?.city}, ${me?.education}, ${me?.occupation}, Gotra: ${me?.gotra}, Samaj: ${me?.community}. Candidate: ${candidate?.name}, ${candAge}y, ${candidate?.city}, ${candidate?.education}, ${candidate?.occupation}, Gotra: ${candidate?.gotra}, Samaj: ${candidate?.community}. Score: ${base.score}%.`,
    jsonMode: true,
    maxTokens: 340,
  })

  let questions = fallbackQuestions
  let aiEnhanced = false

  if (llmText) {
    try {
      const parsed = JSON.parse(llmText)
      if (typeof parsed.headline === 'string' && parsed.headline.trim()) {
        headline = parsed.headline.trim()
        aiEnhanced = true
      }
      if (Array.isArray(parsed.questions) && parsed.questions.length >= 2) {
        questions = parsed.questions.slice(0, 3).map((q: unknown) => String(q))
        aiEnhanced = true
      }
    } catch {
      // Keep fallback
    }
  }

  return {
    overallScore: base.score,
    headline,
    pillars,
    conversationQuestions: questions,
    aiEnhanced,
  }
}

/**
 * Generates dignified Hindi/English matrimonial profile bios in two styles.
 */
export async function generateBioOptions(form: any, lang: 'en' | 'hi'): Promise<{ style: string; text: string }[]> {
  const name = form?.name || (lang === 'hi' ? 'प्रत्याशी' : 'Member')
  const samaj = getCommunityLabel(form?.community || 'lodhi_kshatriya')
  const edu = form?.education || (lang === 'hi' ? 'उच्च शिक्षित' : 'well-educated')
  const occ = form?.occupation || (lang === 'hi' ? 'सम्मानजनक कार्यक्षेत्र' : 'working professional')
  const city = form?.city || (lang === 'hi' ? 'भारत' : 'India')
  const famType = form?.family_type === 'joint'
    ? (lang === 'hi' ? 'संयुक्त परिवार' : 'close-knit joint family')
    : (lang === 'hi' ? 'सभ्य व संस्कारी परिवार' : 'warm, values-driven family')

  const localOptions = lang === 'hi'
    ? [
        {
          style: 'परिवार व संस्कार (Family-First)',
          text: `नमस्ते! मैं ${name} (${samaj}, ${city}) हूँ। मैंने ${edu} की शिक्षा प्राप्त की है और वर्तमान में ${occ} के रूप में कार्यरत हूँ। हम एक ${famType} से हैं जहाँ पारिवारिक मूल्यों, बड़ों के सम्मान और आधुनिक सोच का सुंदर संतुलन है। जीवनसाथी के रूप में एक समझदार, शिक्षित और परिवार का सम्मान करने वाले साथी की तलाश है।`,
        },
        {
          style: 'संक्षिप्त व आधुनिक (Modern)',
          text: `${city} से ${edu} व ${occ} के क्षेत्र में कार्यरत, शांत स्वभाव और सकारात्मक सोच रखने वाला/वाली व्यक्ति। परिवार व करियर दोनों को समान महत्व देता/देती हूँ। ऐसे जीवनसाथी और परिवार से जुड़ने की अपेक्षा है जो आपसी सम्मान, पारदर्शिता और खुशहाल भविष्य में विश्वास रखते हों।`,
        },
      ]
    : [
        {
          style: 'Warm & Family-Oriented',
          text: `Namaste! I am ${name} from a ${famType} in ${city} (${samaj}). I have completed ${edu} and work in ${occ}. Our family blends traditional values and mutual respect with a modern outlook. We are seeking an understanding, well-educated partner from a grounded family background.`,
        },
        {
          style: 'Crisp & Career-Focused',
          text: `Based in ${city}, I hold a ${edu} background and currently work as a ${occ}. Calm, grounded, and family-oriented, I value honesty, steady growth, and warmth at home. Looking forward to connecting with a compatible partner and welcoming family.`,
        },
      ]

  const llmRes = await callFreeLlm({
    systemPrompt:
      'Generate 2 dignified Indian matrimony About Me paragraphs (under 75 words each) as JSON: {"options":[{"style":string,"text":string},{"style":string,"text":string}]}. Warm, family-respectful tone.',
    userPrompt: `Language: ${lang === 'hi' ? 'Hindi (Devanagari)' : 'English'}. Details: Name=${name}, Samaj=${samaj}, City=${city}, Education=${edu}, Occupation=${occ}, Family=${form?.family_type || 'nuclear'}, Siblings=${form?.brothers || 0}B/${form?.sisters || 0}S, Gotra=${form?.gotra || ''}.`,
    jsonMode: true,
    maxTokens: 420,
  })

  if (llmRes) {
    try {
      const parsed = JSON.parse(llmRes)
      if (Array.isArray(parsed.options) && parsed.options.length > 0) {
        return parsed.options.slice(0, 2).map((o: any, idx: number) => ({
          style: String(o?.style || localOptions[idx]?.style || 'Option'),
          text: String(o?.text || ''),
        })).filter((o: { text: string }) => Boolean(o.text))
      }
    } catch {
      // Fallback
    }
  }

  return localOptions
}

/**
 * Generates personalized conversation starters for two matched profiles.
 */
export async function generateIcebreakers(me: any, other: any, lang: 'en' | 'hi'): Promise<string[]> {
  const otherFirst = String(other?.name || '').split(' ')[0] || (lang === 'hi' ? 'जी' : 'there')
  const sameCity = Boolean(me?.city && other?.city && String(me.city).toLowerCase() === String(other.city).toLowerCase())

  const localStarters: string[] = lang === 'hi'
    ? [
        sameCity
          ? `नमस्ते ${otherFirst} जी 🙏 देखा आप भी ${other.city} से ही हैं — क्या दोनों परिवार परिचय के लिए बात कर सकते हैं?`
          : `नमस्ते ${otherFirst} जी 🙏 आपकी प्रोफाइल व ${other?.occupation || other?.education || 'पृष्ठभूमि'} बहुत अच्छी लगी — आगे परिचय करें?`,
        `नमस्ते 🙏 ${other?.city ? `${other.city} और ` : ''}आपके कार्य व परिवार के बारे में थोड़ा और जानना चाहेंगे।`,
        `नमस्ते! यदि दोनों परिवार सहज हों तो क्या इस सप्ताह संक्षिप्त परिचय कॉल कर सकते हैं?`,
      ]
    : [
        sameCity
          ? `Namaste ${otherFirst} 🙏 Glad to connect from ${other.city} itself — would your family like to introduce and chat?`
          : `Namaste ${otherFirst} 🙏 Really liked your background in ${other?.occupation || other?.education || 'your profile'} — glad we matched!`,
        `Namaste 🙏 We appreciated your family profile — would love to know more about your plans and preferences.`,
        `Hello ${otherFirst}! If both families are comfortable, would you like to plan a brief parent intro call this week?`,
      ]

  const llmRes = await callFreeLlm({
    systemPrompt:
      'Generate 3 respectful, natural Indian matrimony opening messages as JSON: {"starters":string[3]}. Under 110 characters each.',
    userPrompt: `Language: ${lang === 'hi' ? 'Hindi' : 'English'}. Sender: ${me?.name}, ${me?.city}, ${me?.occupation}. Recipient: ${other?.name}, ${other?.city}, ${other?.education}, ${other?.occupation}.`,
    jsonMode: true,
    maxTokens: 250,
  })

  if (llmRes) {
    try {
      const parsed = JSON.parse(llmRes)
      if (Array.isArray(parsed.starters) && parsed.starters.length >= 2) {
        return parsed.starters.slice(0, 3).map((s: unknown) => String(s))
      }
    } catch {
      // Fallback
    }
  }

  return localStarters
}
