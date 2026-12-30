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
  maskPhoneNumber,
  parseHeightToCm,
  parseLocationFromAddress,
  verifyClaimToken,
} from '@/lib/eventClaim'

export const dynamic = 'force-dynamic'

async function resolveScopedDb(req: NextRequest) {
  const token = extractBearerToken(req)
  if (token) return getSupabasePublic(token)
  try {
    return await createServerClient()
  } catch {
    return null
  }
}

/**
 * Returns public preview & smart prefill data for an admin-signed event claim link.
 */
export async function GET(req: NextRequest) {
  noStore()
  try {
    const regId = req.nextUrl.searchParams.get('id')?.trim() || ''
    const sig = req.nextUrl.searchParams.get('k')?.trim() || ''

    if (!verifyClaimToken(regId, sig)) {
      return NextResponse.json({ error: 'Invalid or expired claim link' }, { status: 403 })
    }

    const admin = getSupabaseAdmin()
    const { data: reg, error: regErr } = await admin
      .from('event_registrations')
      .select('*')
      .eq('id', regId)
      .maybeSingle()

    if (regErr || !reg) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 })
    }

    if (reg.status === 'rejected') {
      return NextResponse.json({ error: 'This event registration is not active' }, { status: 410 })
    }

    const { data: event } = await admin
      .from('events')
      .select('id, title, title_hindi, organizer, community, event_date, banner_url')
      .eq('id', reg.event_id)
      .maybeSingle()

    const viewer = await verifyUser(req)
    let viewerProfile: { id: string; name: string; completeness: number } | null = null

    if (viewer) {
      const { data: pAdmin } = await admin
        .from('profiles')
        .select('id, name, completeness')
        .eq('user_id', viewer.id)
        .maybeSingle()
      if (pAdmin) {
        viewerProfile = pAdmin
      } else {
        const scoped = await resolveScopedDb(req)
        if (scoped) {
          const { data: pScoped } = await scoped
            .from('profiles')
            .select('id, name, completeness')
            .eq('user_id', viewer.id)
            .maybeSingle()
          if (pScoped) viewerProfile = pScoped
        }
      }
    }

    const loc = parseLocationFromAddress(reg.address)
    const heightCm = parseHeightToCm(reg.height)

    return NextResponse.json({
      registration: {
        id: reg.id,
        candidate_type: reg.candidate_type,
        gender: reg.candidate_type === 'युवती' ? 'female' : 'male',
        name: reg.name,
        father_name: reg.father_name,
        mother_name: reg.mother_name,
        date_of_birth: reg.date_of_birth,
        height: reg.height,
        height_cm: heightCm,
        education: reg.education,
        occupation: reg.occupation,
        siblings_detail: reg.siblings_detail,
        address: reg.address,
        city: loc.city,
        state: loc.state,
        mobile_masked: maskPhoneNumber(reg.mobile),
        mobile: viewer ? reg.mobile : undefined,
        status: reg.status,
        claimed_profile_id: reg.claimed_profile_id || null,
      },
      event: event || null,
      viewerProfile,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

/**
 * Claims an event registration into a full Wedly matrimony profile for the authenticated user.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUser(req)
    if (!user) {
      return NextResponse.json({ error: 'Please sign in first to claim this profile' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const regId = String(body?.regId || '').trim()
    const sig = String(body?.sig || '').trim()

    if (!verifyClaimToken(regId, sig)) {
      return NextResponse.json({ error: 'Invalid claim signature' }, { status: 403 })
    }

    const admin = getSupabaseAdmin()
    const { data: reg, error: regErr } = await admin
      .from('event_registrations')
      .select('*')
      .eq('id', regId)
      .maybeSingle()

    if (regErr || !reg) {
      return NextResponse.json({ error: 'Registration not found' }, { status: 404 })
    }

    if (reg.status === 'rejected') {
      return NextResponse.json({ error: 'Rejected registrations cannot be claimed' }, { status: 400 })
    }

    if (reg.claimed_profile_id) {
      return NextResponse.json(
        { error: 'This event biodata has already been claimed on Wedly', alreadyClaimed: true },
        { status: 409 }
      )
    }

    const { data: event } = await admin
      .from('events')
      .select('id, community, organizer, title_hindi, title')
      .eq('id', reg.event_id)
      .maybeSingle()

    const loc = parseLocationFromAddress(reg.address)
    const cleanPhone = String(body?.phone || reg.mobile || '').replace(/\D/g, '').slice(-10)
    const community = String(body?.community || event?.community || 'lodhi_kshatriya').trim()
    const gotra = String(body?.gotra || '').trim()
    const city = String(body?.city || loc.city || '').trim()
    const state = String(body?.state || loc.state || 'Madhya Pradesh').trim()
    const photoUrl = String(body?.photoUrl || '').trim()
    const customAbout = String(body?.about_me || '').trim()
    const maritalStatus = String(body?.marital_status || 'never_married').trim()
    const heightCm = parseHeightToCm(reg.height)

    const fallbackAbout = [
      `${reg.education ? `Education: ${reg.education}.` : ''}`,
      `${reg.occupation ? `Profession: ${reg.occupation}.` : ''}`,
      `${reg.siblings_detail ? `Family: ${reg.siblings_detail}.` : ''}`,
      `${event?.organizer ? `Registered via ${event.organizer} Parichay Sammelan.` : ''}`,
    ]
      .filter(Boolean)
      .join(' ')

    const aboutMe = customAbout || fallbackAbout
    const completenessFields = [
      reg.name,
      reg.date_of_birth,
      reg.education,
      reg.occupation,
      city,
      reg.father_name,
      gotra,
      photoUrl,
      aboutMe,
    ]
    const completeness = Math.min(
      100,
      Math.max(60, Math.round((completenessFields.filter(Boolean).length / completenessFields.length) * 100))
    )

    const basePayload: Record<string, unknown> = {
      user_id: user.id,
      name: reg.name,
      gender: reg.candidate_type === 'युवती' ? 'female' : 'male',
      date_of_birth: reg.date_of_birth,
      height_cm: heightCm || 165,
      marital_status: maritalStatus,
      education: reg.education || '',
      occupation: reg.occupation || '',
      father_name: reg.father_name || '',
      mother_name: reg.mother_name || '',
      gotra: gotra || '',
      city: city || '',
      state: state || 'Madhya Pradesh',
      community,
      phone: cleanPhone || reg.mobile,
      whatsapp: cleanPhone || reg.mobile,
      about_me: aboutMe,
      photo_url: photoUrl || '',
      status: reg.status === 'approved' && Boolean(photoUrl) ? 'approved' : 'pending',
      plan: 'free',
      is_premium: false,
      completeness,
      onboarding_tier: 3,
    }

    const extendedPayload: Record<string, unknown> = {
      ...basePayload,
      sammelan_verified: true,
      event_source_id: reg.id,
    }

    const scopedDb = await resolveScopedDb(req)

    const upsertProfile = async (client: ReturnType<typeof getSupabaseAdmin>, payload: Record<string, unknown>) => {
      const { data: existing } = await client
        .from('profiles')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle()

      if (existing?.id) {
        return client
          .from('profiles')
          .update(payload)
          .eq('id', existing.id)
          .select('id, status')
          .single()
      }
      return client
        .from('profiles')
        .insert(payload)
        .select('id, status')
        .single()
    }

    let profileResult = await upsertProfile(admin, extendedPayload)
    // Fallback 1: optional migration columns not added yet
    if (profileResult.error?.message?.includes('sammelan_verified') || profileResult.error?.message?.includes('event_source_id')) {
      profileResult = await upsertProfile(admin, basePayload)
    }
    // Fallback 2: service_role lacks profiles GRANT -> use caller JWT client
    if (profileResult.error && scopedDb) {
      profileResult = await upsertProfile(scopedDb as unknown as ReturnType<typeof getSupabaseAdmin>, extendedPayload)
      if (profileResult.error?.message?.includes('sammelan_verified') || profileResult.error?.message?.includes('event_source_id')) {
        profileResult = await upsertProfile(scopedDb as unknown as ReturnType<typeof getSupabaseAdmin>, basePayload)
      }
    }

    if (profileResult.error || !profileResult.data?.id) {
      return NextResponse.json(
        { error: profileResult.error?.message || 'Could not create Wedly profile' },
        { status: 500 }
      )
    }

    const profileId = profileResult.data.id

    // Save photo in multi-photo gallery table if provided
    if (photoUrl) {
      await admin
        .from('profile_photos')
        .insert({
          profile_id: profileId,
          photo_url: photoUrl,
          is_primary: true,
          sort_order: 0,
        })
        .then(() => undefined, () => undefined)
    }

    // Link event registration -> claimed profile (gracefully skip if migration not run yet)
    await admin
      .from('event_registrations')
      .update({
        claimed_profile_id: profileId,
        claimed_at: new Date().toISOString(),
      })
      .eq('id', reg.id)
      .then(() => undefined, () => undefined)

    // Notify user & admin
    await admin.from('notifications').insert([
      {
        user_id: profileId,
        type: 'system',
        title: '🎊 Sammelan Profile Claimed!',
        body: `Welcome ${reg.name}! Your ${event?.organizer || 'Samaj Sammelan'} profile is now live on Wedly.`,
        link: '/dashboard',
        read: false,
      },
      ...(process.env.NEXT_PUBLIC_ADMIN_USER_ID
        ? [{
            user_id: process.env.NEXT_PUBLIC_ADMIN_USER_ID,
            type: 'system',
            title: `🎊 Event Profile Claimed: ${reg.name}`,
            body: `Claimed from ${event?.title_hindi || event?.title || 'Samaj Event'} (${city || cleanPhone}).`,
            link: '/admin/events',
            read: false,
          }]
        : []),
    ]).then(() => undefined, () => undefined)

    return NextResponse.json({
      success: true,
      profileId,
      status: profileResult.data.status,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
