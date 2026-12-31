import { NextRequest, NextResponse } from 'next/server'
import { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseAdmin, readRuntimeEnv, verifyUser } from '@/lib/supabase/admin'
import { getEffectivePlan } from '@/lib/subscriptions'
import {
  dispatchUserAlert,
  runBatchSubscriptionLifecycle,
  safeUpdateProfile,
} from '@/lib/subscriptionServer'

export const dynamic = 'force-dynamic'

async function verifyAdminCaller(req: NextRequest) {
  const user = await verifyUser(req)
  if (!user) return null
  const envAdminId = readRuntimeEnv('NEXT_PUBLIC_ADMIN_USER_ID') || process.env.NEXT_PUBLIC_ADMIN_USER_ID
  if (envAdminId && user.id === envAdminId) return user

  const admin = getSupabaseAdmin()
  const { data: row } = await admin.from('admin_users').select('id').eq('user_id', user.id).maybeSingle()
  return row ? user : null
}

async function grantSingleProfilePlan(
  admin: SupabaseClient,
  profileId: string,
  plan: 'silver' | 'gold',
  months: number,
  isTrial: boolean,
  notify = true
) {
  const nowIso = new Date().toISOString()
  const until = new Date()
  if (isTrial) until.setDate(until.getDate() + 7)
  else until.setMonth(until.getMonth() + months)
  const untilIso = until.toISOString()

  await safeUpdateProfile(
    admin,
    profileId,
    {
      plan,
      is_premium: true,
      is_trial: isTrial,
      premium_until: untilIso,
      ...(isTrial ? { trial_used_at: nowIso } : {}),
      sub_notif_stage: null,
      sub_notif_at: nowIso,
    },
    {
      plan,
      is_premium: true,
      premium_until: untilIso,
    }
  )

  if (notify) {
    await dispatchUserAlert(
      admin,
      profileId,
      'plan_upgraded',
      isTrial ? `🎁 7-Day ${plan.toUpperCase()} Trial Active!` : `👑 ${plan.toUpperCase()} Plan Activated!`,
      isTrial
        ? 'आपका 7-दिन का मुफ्त ट्रायल शुरू हो गया है — संपर्क व असीमित प्रोफ़ाइल देखें!'
        : `${months} माह के लिए ${plan.toUpperCase()} प्लान सक्रिय हो गया है!`,
      '/profiles'
    )
  }

  return untilIso
}

async function revokeSingleProfilePlan(
  admin: SupabaseClient,
  profileId: string,
  reason = '',
  notify = true
) {
  const nowIso = new Date().toISOString()
  await safeUpdateProfile(
    admin,
    profileId,
    {
      plan: 'free',
      is_premium: false,
      is_trial: false,
      premium_until: null,
      sub_notif_stage: 'expired',
      sub_notif_at: nowIso,
    },
    {
      plan: 'free',
      is_premium: false,
      premium_until: null,
    }
  )

  // Close out any active provisional queue items for this profile
  await admin
    .from('payment_requests')
    .update({
      status: 'revoked',
      admin_note: reason || 'Revoked by Admin',
      reviewed_at: nowIso,
    })
    .eq('profile_id', profileId)
    .eq('status', 'provisional')
    .then(() => undefined, () => undefined)

  if (notify) {
    await dispatchUserAlert(
      admin,
      profileId,
      'plan_expired',
      'ℹ️ Plan Status Updated',
      reason
        ? `आपका प्लान जांच के बाद Free टियर में बदला गया: ${reason}। सही UTR/सहायता के लिए संपर्क करें।`
        : 'आपका सब्सक्रिप्शन Free टियर में अपडेट किया गया है। जारी रखने के लिए नया प्लान चुनें।',
      '/premium'
    )
  }
}

async function runInChunks<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn))
  }
}

/**
 * Admin Subscriptions, UPI Verification Queue, Subscriber Directory & Analytics API.
 */
export async function GET(req: NextRequest) {
  try {
    const adminUser = await verifyAdminCaller(req)
    if (!adminUser) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const admin = getSupabaseAdmin()
    const adminUid = readRuntimeEnv('NEXT_PUBLIC_ADMIN_USER_ID') || process.env.NEXT_PUBLIC_ADMIN_USER_ID

    let pQuery = admin
      .from('profiles')
      .select('id, user_id, name, phone, city, community, gender, photo_url, status, plan, is_premium, is_trial, provisional_used_at, premium_until, trial_used_at, last_active_at, completeness, created_at')
    if (adminUid) pQuery = pQuery.neq('user_id', adminUid)

    const [{ data: profiles }, reqRes] = await Promise.all([
      pQuery.order('created_at', { ascending: false }).limit(1000),
      admin
        .from('payment_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150)
        .then(
          res => res,
          () => ({ data: null, error: true })
        ),
    ])

    const allProfiles = profiles || []
    const byProfileId = new Map(allProfiles.map((p: any) => [p.id, p]))
    const nowMs = Date.now()
    const oneDayMs = 24 * 60 * 60 * 1000
    const sevenDayMs = 7 * oneDayMs

    let activeToday = 0
    let active7d = 0
    let activePaid = 0
    let activeTrials = 0
    let activeProvisional = 0
    let expiredCount = 0
    let trialUsedTotal = 0
    let trialConverted = 0
    let milestoneReadyCount = 0

    const expiringSoon: any[] = []
    const expiredUsers: any[] = []
    const subscribers: any[] = []

    for (const p of allProfiles) {
      const lastActMs = p.last_active_at ? new Date(p.last_active_at).getTime() : 0
      if (lastActMs && nowMs - lastActMs <= oneDayMs) activeToday++
      if (lastActMs && nowMs - lastActMs <= sevenDayMs) active7d++

      const eff = getEffectivePlan(p)
      if (p.trial_used_at || p.is_trial) trialUsedTotal++

      const statusTag = eff.isProvisional
        ? 'provisional'
        : eff.isTrial
          ? 'trial'
          : eff.isPremium
            ? 'paid'
            : eff.isExpired
              ? 'expired'
              : 'free'

      if (eff.isPremium) {
        if (eff.isProvisional) activeProvisional++
        else if (eff.isTrial) activeTrials++
        else {
          activePaid++
          if (p.trial_used_at) trialConverted++
        }
        const expMs = p.premium_until ? new Date(p.premium_until).getTime() : null
        if (expMs && expMs - nowMs <= 3 * oneDayMs) {
          expiringSoon.push({
            id: p.id,
            name: p.name,
            phone: p.phone,
            city: p.city,
            plan: p.plan,
            is_trial: Boolean(p.is_trial),
            is_provisional: eff.isProvisional,
            premium_until: p.premium_until,
          })
        }
      } else if (eff.isExpired) {
        expiredCount++
        expiredUsers.push({
          id: p.id,
          name: p.name,
          phone: p.phone,
          city: p.city,
          plan: p.plan,
          trial_used_at: p.trial_used_at,
          premium_until: p.premium_until,
          last_active_at: p.last_active_at,
        })
      }

      if (!eff.isPremium && !p.trial_used_at && p.status === 'approved' && (p.completeness || 0) >= 50 && (p.completeness || 0) < 80) {
        milestoneReadyCount++
      }

      subscribers.push({
        id: p.id,
        user_id: p.user_id,
        name: p.name || 'Member',
        phone: p.phone || '',
        city: p.city || '',
        community: p.community || '',
        gender: p.gender || '',
        photo_url: p.photo_url || '',
        status: p.status || 'pending',
        plan: p.plan || 'free',
        effectivePlan: eff.plan,
        statusTag,
        is_premium: eff.isPremium,
        is_trial: eff.isTrial,
        is_provisional: eff.isProvisional,
        premium_until: p.premium_until || null,
        daysLeft: eff.daysLeft,
        hoursLeft: eff.hoursLeft,
        trial_used_at: p.trial_used_at || null,
        provisional_used_at: p.provisional_used_at || null,
        last_active_at: p.last_active_at || null,
        completeness: p.completeness || 0,
        created_at: p.created_at,
      })
    }

    const rawRequests = reqRes?.data || []
    const enrichedRequests = rawRequests.map((r: any) => {
      const prof = r.profile_id ? byProfileId.get(r.profile_id) : null
      return {
        ...r,
        profile_name: prof?.name || 'Member',
        profile_phone: prof?.phone || '',
        profile_city: prof?.city || '',
        profile_photo: prof?.photo_url || '',
        profile_community: prof?.community || '',
      }
    })

    const pendingRequests = enrichedRequests.filter((r: any) => r.status === 'pending' || r.status === 'provisional')
    const approvedPaidReqs = enrichedRequests.filter((r: any) => r.status === 'approved' && r.request_type !== 'trial' && r.amount_inr > 0)
    const totalRevenueInr = approvedPaidReqs.reduce((acc: number, r: any) => acc + (Number(r.amount_inr) || 0), 0)

    const analytics = {
      totalUsers: allProfiles.length,
      approvedUsers: allProfiles.filter((p: any) => p.status === 'approved').length,
      activeToday,
      active7d,
      activePaid,
      activeTrials,
      activeProvisional,
      pendingCount: pendingRequests.length,
      expiredCount,
      milestoneReadyCount,
      totalRevenueInr,
      conversionRatePct: trialUsedTotal > 0 ? Math.round((trialConverted / trialUsedTotal) * 100) : 0,
      hasRequestsTable: !reqRes?.error,
    }

    return NextResponse.json({
      analytics,
      pendingRequests,
      recentRequests: enrichedRequests.slice(0, 30),
      expiringSoon: expiringSoon.slice(0, 20),
      expiredUsers: expiredUsers.slice(0, 25),
      subscribers: subscribers.slice(0, 600),
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const adminUser = await verifyAdminCaller(req)
    if (!adminUser) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const action = String(body?.action || '')
    const admin = getSupabaseAdmin()

    if (action === 'run_lifecycle') {
      const result = await runBatchSubscriptionLifecycle()
      return NextResponse.json({ ok: true, ...result })
    }

    if (action === 'approve_request' || action === 'reject_request' || action === 'revoke_request') {
      const requestId = String(body?.requestId || '')
      if (!requestId) return NextResponse.json({ error: 'requestId required' }, { status: 400 })

      const { data: reqRow } = await admin
        .from('payment_requests')
        .select('*')
        .eq('id', requestId)
        .maybeSingle()
      if (!reqRow) return NextResponse.json({ error: 'Request not found' }, { status: 404 })

      const nowIso = new Date().toISOString()

      if (action === 'reject_request' || action === 'revoke_request') {
        const nextReqStatus = action === 'revoke_request' ? 'revoked' : 'rejected'
        const reason = String(body?.reason || (nextReqStatus === 'revoked' ? 'Payment not received — provisional access revoked' : 'UPI verification failed'))

        await admin
          .from('payment_requests')
          .update({
            status: nextReqStatus,
            admin_note: reason,
            reviewed_at: nowIso,
          })
          .eq('id', requestId)

        if (reqRow.profile_id) {
          if (reqRow.status === 'provisional' || action === 'revoke_request') {
            await revokeSingleProfilePlan(admin, reqRow.profile_id, reason, true)
          } else {
            await dispatchUserAlert(
              admin,
              reqRow.profile_id,
              'complete_profile',
              '⚠️ Payment Verification Issue',
              reason,
              '/premium'
            )
          }
        }
        return NextResponse.json({ ok: true })
      }

      const isTrialReq = reqRow.request_type === 'trial'
      const plan = reqRow.plan === 'gold' ? 'gold' : 'silver'
      const months = Math.max(1, Math.min(12, Number(reqRow.months) || 1))
      const untilIso = reqRow.profile_id
        ? await grantSingleProfilePlan(admin, reqRow.profile_id, plan, months, isTrialReq, true)
        : nowIso

      await admin
        .from('payment_requests')
        .update({ status: 'approved', reviewed_at: nowIso, admin_note: 'Verified & Approved by Admin' })
        .eq('id', requestId)

      return NextResponse.json({ ok: true, premium_until: untilIso })
    }

    if (action === 'grant_trial' || action === 'grant_plan' || action === 'revert_free') {
      const profileId = String(body?.profileId || '')
      if (!profileId) return NextResponse.json({ error: 'profileId required' }, { status: 400 })
      const notify = body?.notify !== false

      if (action === 'revert_free') {
        await revokeSingleProfilePlan(admin, profileId, String(body?.reason || ''), notify)
        return NextResponse.json({ ok: true })
      }

      const plan = body?.plan === 'gold' ? 'gold' : 'silver'
      const months = Math.max(1, Math.min(12, Number(body?.months) || 1))
      const untilIso = await grantSingleProfilePlan(admin, profileId, plan, months, action === 'grant_trial', notify)
      return NextResponse.json({ ok: true, premium_until: untilIso })
    }

    if (action === 'bulk_grant_trial' || action === 'bulk_grant_plan' || action === 'bulk_revoke') {
      const rawIds: unknown[] = Array.isArray(body?.profileIds) ? body.profileIds : []
      const profileIds = Array.from(
        new Set(rawIds.map(id => String(id || '').trim()).filter(Boolean))
      ).slice(0, 100)

      if (profileIds.length === 0) {
        return NextResponse.json({ error: 'Select at least one subscriber' }, { status: 400 })
      }

      const notify = body?.notify !== false
      const reason = String(body?.reason || '')
      const plan = body?.plan === 'gold' ? 'gold' : 'silver'
      const months = Math.max(1, Math.min(12, Number(body?.months) || 1))

      await runInChunks(profileIds, 10, async pid => {
        if (action === 'bulk_revoke') {
          await revokeSingleProfilePlan(admin, pid, reason, notify)
        } else {
          await grantSingleProfilePlan(admin, pid, plan, months, action === 'bulk_grant_trial', notify)
        }
      })

      return NextResponse.json({ ok: true, count: profileIds.length })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
