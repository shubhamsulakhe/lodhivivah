import { NextRequest, NextResponse } from 'next/server'
import {
  extractBearerToken,
  getSupabaseAdmin,
  getSupabasePublic,
  verifyUser,
} from '@/lib/supabase/admin'
import { createClient as createServerClient } from '@/lib/supabase/server'
import {
  generateBioOptions,
  generateCompatibilityReport,
  generateIcebreakers,
} from '@/lib/wedlyAi'

export const dynamic = 'force-dynamic'

async function loadProfileByUserId(req: NextRequest, userId: string) {
  const admin = getSupabaseAdmin()
  const { data: adminProf } = await admin.from('profiles').select('*').eq('user_id', userId).maybeSingle()
  if (adminProf) return adminProf

  const token = extractBearerToken(req)
  const db = token ? getSupabasePublic(token) : await createServerClient().catch(() => null)
  if (!db) return null
  const { data: scoped } = await db.from('profiles').select('*').eq('user_id', userId).maybeSingle()
  return scoped || null
}

/**
 * Generates live AI Compatibility Dossiers, Dignified Profile Bios, and Personalized Chat Starters.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const mode = String(body?.mode || '')
    const lang: 'en' | 'hi' = body?.lang === 'en' ? 'en' : 'hi'

    const myProfile = await loadProfileByUserId(req, user.id)
    if (!myProfile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    if (mode === 'bio') {
      const options = await generateBioOptions(body?.form || myProfile, lang)
      return NextResponse.json({ options })
    }

    const targetProfileId = String(body?.targetProfileId || '').trim()
    if (!targetProfileId) {
      return NextResponse.json({ error: 'targetProfileId required' }, { status: 400 })
    }

    const pub = getSupabasePublic(extractBearerToken(req))
    const { data: targetProfile } = await pub
      .from('profiles')
      .select('id, name, gender, date_of_birth, city, state, education, occupation, gotra, community, about_me, family_type')
      .eq('id', targetProfileId)
      .maybeSingle()

    if (!targetProfile) {
      return NextResponse.json({ error: 'Target profile not found' }, { status: 404 })
    }

    if (mode === 'compatibility') {
      const report = await generateCompatibilityReport(myProfile, targetProfile, lang)
      return NextResponse.json({ report })
    }

    if (mode === 'icebreakers') {
      const starters = await generateIcebreakers(myProfile, targetProfile, lang)
      return NextResponse.json({ starters })
    }

    return NextResponse.json({ error: 'Unsupported AI mode' }, { status: 400 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
