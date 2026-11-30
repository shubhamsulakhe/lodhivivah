import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/lib/supabase/admin'

const VALID_CANDIDATE_TYPES = new Set(['युवक', 'युवती'])

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const supabaseAdmin = getSupabaseAdmin()

    const {
      event_id, candidate_type, name, father_name, mother_name,
      date_of_birth, birth_place, birth_time, height,
      education, occupation, siblings_detail, address, mobile,
    } = body

    const trimmedName = typeof name === 'string' ? name.trim() : ''
    const trimmedFather = typeof father_name === 'string' ? father_name.trim() : ''
    const trimmedMother = typeof mother_name === 'string' ? mother_name.trim() : ''
    const trimmedEducation = typeof education === 'string' ? education.trim() : ''
    const trimmedOccupation = typeof occupation === 'string' ? occupation.trim() : ''
    const trimmedAddress = typeof address === 'string' ? address.trim() : ''

    // Validate required fields
    if (
      !event_id ||
      !VALID_CANDIDATE_TYPES.has(candidate_type) ||
      !trimmedName ||
      !trimmedFather ||
      !trimmedMother ||
      !date_of_birth ||
      !trimmedEducation ||
      !trimmedOccupation ||
      !trimmedAddress ||
      !mobile
    ) {
      return NextResponse.json(
        { error: 'कृपया सभी आवश्यक जानकारी भरें।' },
        { status: 400 }
      )
    }

    // Validate mobile
    const cleanMobile = String(mobile).replace(/\D/g, '')
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      return NextResponse.json(
        { error: 'कृपया सही मोबाइल नंबर दर्ज करें।' },
        { status: 400 }
      )
    }

    // Check event exists and is active
    const { data: event, error: eventErr } = await supabaseAdmin
      .from('events')
      .select('id, status, max_registrations')
      .eq('id', event_id)
      .maybeSingle()

    if (eventErr || !event) {
      return NextResponse.json(
        { error: 'यह कार्यक्रम उपलब्ध नहीं है।' },
        { status: 404 }
      )
    }

    if (event.status !== 'active') {
      return NextResponse.json(
        { error: 'इस कार्यक्रम का पंजीयन बंद हो चुका है।' },
        { status: 400 }
      )
    }

    // Check max registrations if set
    if (event.max_registrations) {
      const { count } = await supabaseAdmin
        .from('event_registrations')
        .select('id', { count: 'exact', head: true })
        .eq('event_id', event_id)

      if (count !== null && count >= event.max_registrations) {
        return NextResponse.json(
          { error: 'पंजीयन सीमा पूर्ण हो चुकी है।' },
          { status: 400 }
        )
      }
    }

    // Check duplicate registration (same mobile + same event)
    const { data: existing } = await supabaseAdmin
      .from('event_registrations')
      .select('id')
      .eq('event_id', event_id)
      .eq('mobile', cleanMobile)
      .maybeSingle()

    if (existing) {
      return NextResponse.json(
        { error: 'इस मोबाइल नंबर से पहले से पंजीयन हो चुका है।' },
        { status: 400 }
      )
    }

    // Insert registration
    const { data: registration, error: insertErr } = await supabaseAdmin
      .from('event_registrations')
      .insert({
        event_id,
        candidate_type,
        name: trimmedName,
        father_name: trimmedFather,
        mother_name: trimmedMother,
        date_of_birth,
        birth_place: typeof birth_place === 'string' && birth_place.trim() ? birth_place.trim() : null,
        birth_time: typeof birth_time === 'string' && birth_time.trim() ? birth_time.trim() : null,
        height: typeof height === 'string' && height.trim() ? height.trim() : null,
        education: trimmedEducation,
        occupation: trimmedOccupation,
        siblings_detail: typeof siblings_detail === 'string' && siblings_detail.trim() ? siblings_detail.trim() : null,
        address: trimmedAddress,
        mobile: cleanMobile,
      })
      .select('id')
      .single()

    if (insertErr) {
      console.error('Event registration error:', insertErr)
      return NextResponse.json(
        { error: 'पंजीयन में समस्या आई। कृपया पुनः प्रयास करें।' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      registration_id: registration.id,
      message: 'पंजीयन सफल! आपकी जानकारी प्राप्त हो गई है।',
    })
  } catch (error: unknown) {
    console.error('Event register route error:', error)
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json(
      { error: message },
      { status: 500 }
    )
  }
}
