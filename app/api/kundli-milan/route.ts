import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin, getSupabasePublic } from '@/lib/supabase/admin'
import { computeKundliMatch, KundliPersonInput } from '@/lib/vedicKundli'
import { callFreeLlm } from '@/lib/wedlyAi'

export const dynamic = 'force-dynamic'

/**
 * Computes Astronomical Sidereal 36-Gun Ashtakoot + Gotra safety check,
 * enriches with real Wedly community availability count & optional concise AI summary.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const g = body?.groom || {}
    const b = body?.bride || {}

    const groomInput: KundliPersonInput = {
      name: String(g.name || '').trim().slice(0, 60),
      gender: 'male',
      dob: typeof g.dob === 'string' ? g.dob.trim().slice(0, 10) : '',
      birthTime: typeof g.birthTime === 'string' ? g.birthTime.trim().slice(0, 5) : '',
      gotra: typeof g.gotra === 'string' ? g.gotra.trim().slice(0, 40) : '',
      community: typeof g.community === 'string' ? g.community.trim().slice(0, 40) : '',
    }

    const brideInput: KundliPersonInput = {
      name: String(b.name || '').trim().slice(0, 60),
      gender: 'female',
      dob: typeof b.dob === 'string' ? b.dob.trim().slice(0, 10) : '',
      birthTime: typeof b.birthTime === 'string' ? b.birthTime.trim().slice(0, 5) : '',
      gotra: typeof b.gotra === 'string' ? b.gotra.trim().slice(0, 40) : '',
      community: typeof b.community === 'string' ? b.community.trim().slice(0, 40) : '',
    }

    if ((!groomInput.name && !groomInput.dob) || (!brideInput.name && !brideInput.dob)) {
      return NextResponse.json(
        { error: 'Please enter name or birth date for both Groom and Bride.' },
        { status: 400 }
      )
    }

    const lang = body?.lang === 'hi' ? 'hi' : 'en'
    const result = computeKundliMatch(groomInput, brideInput)

    // Query real Wedly verified profile density matching the seeker's community & Gotra safely
    let liveMatchingCount = 0
    try {
      const seekerCommunity = groomInput.community || brideInput.community || 'lodhi_kshatriya'
      const seekerGotra = (groomInput.gotra || brideInput.gotra || '').trim()
      const admin = getSupabaseAdmin()
      const pub = getSupabasePublic()

      let q = admin
        .from('profiles')
        .select('id, gotra', { count: 'exact' })
        .eq('status', 'approved')
        .eq('community', seekerCommunity)
        .limit(300)

      let res = await q
      if (res.error) {
        res = await pub
          .from('profiles')
          .select('id, gotra', { count: 'exact' })
          .eq('status', 'approved')
          .eq('community', seekerCommunity)
          .limit(300)
      }

      const rows = res.data || []
      if (seekerGotra && seekerGotra.toLowerCase() !== 'other') {
        const sg = seekerGotra.toLowerCase()
        liveMatchingCount = rows.filter(
          (r: any) => !r.gotra || String(r.gotra).trim().toLowerCase() !== sg
        ).length
      } else {
        liveMatchingCount = res.count || rows.length
      }
    } catch {
      liveMatchingCount = 0
    }

    // Concise optional AI summary grounded in exact Ashtakoot metrics (fast 2-sentence cap)
    let aiSummary: string | null = null
    try {
      const prompt = `Groom=${result.groom.rashi.nameEn}/${result.groom.nakshatra.nameEn} (${result.groom.ganaLabel}), Bride=${result.bride.rashi.nameEn}/${result.bride.nakshatra.nameEn} (${result.bride.ganaLabel}), Score=${result.totalScore}/36, GotraSafe=${result.gotraSafe}, Bhakoot=${result.kootas[6].score}/7 (Parihar=${result.bhakootParihar}), Nadi=${result.kootas[7].score}/8 (Parihar=${result.nadiParihar}).`
      aiSummary = await callFreeLlm({
        systemPrompt:
          lang === 'hi'
            ? 'You are an experienced Indian Vedic family advisor. In MAX 28 Hindi (Devanagari) words, summarize this exact 36-Gun Ashtakoot match warmly and clearly. No headings or markdown.'
            : 'You are an experienced Indian Vedic family advisor. In MAX 28 words in clear natural English, summarize this exact 36-Gun Ashtakoot match warmly. No headings or markdown.',
        userPrompt: prompt,
        maxTokens: 90,
      })
      if (aiSummary) aiSummary = aiSummary.replace(/^["']|["']$/g, '').trim()
    } catch {
      aiSummary = null
    }

    return NextResponse.json({
      result,
      liveMatchingCount,
      aiSummary,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not calculate Kundli match'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
