import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin, readRuntimeEnv, verifyUser } from '@/lib/supabase/admin'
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

/**
 * Admin Subscriptions, UPI Verification Queue & Product Usage Analytics API.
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
      .select('id, user_id, name, phone, city, community, photo_url, status, plan, is_premium, is_trial, premium_until, trial_used_at, last_active_at, completeness, created_at')
    if (adminUid) pQuery = pQuery.neq('user_id', adminUid)

    const [{ data: profiles }, reqRes] = await Promise.all([
      pQuery.order('created_at', { ascending: false }).limit(1000),
      admin
        .from('payment_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(120)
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
    let expiredCount = 0
    let trialUsedTotal = 0
    let trialConverted = 0
    let milestoneReadyCount = 0

    const expiringSoon: any[] = []
    const expiredUsers: any[] = []

    for (const p of allProfiles) {
      const lastActMs = p.last_active_at ? new Date(p.last_active_at).getTime() : 0
      if (lastActMs && nowMs - lastActMs <= oneDayMs) activeToday++
      if (lastActMs && nowMs - lastActMs <= sevenDayMs) active7d++

      const expMs = p.premium_until ? new Date(p.premium_until).getTime() : null
      const activeNotExpired = Boolean(p.is_premium && (!expMs || expMs > nowMs))

      if (p.trial_used_at || p.is_trial) trialUsedTotal++

      if (activeNotExpired) {
        if (p.is_trial) activeTrials++
        else {
          activePaid++
          if (p.trial_used_at) trialConverted++
        }
        if (expMs && expMs - nowMs <= 3 * oneDayMs) {
          expiringSoon.push({
            id: p.id,
            name: p.name,
            phone: p.phone,
            city: p.city,
            plan: p.plan,
            is_trial: Boolean(p.is_trial),
            premium_until: p.premium_until,
          })
        }
      } else if (expMs && expMs <= nowMs) {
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

      if (!activeNotExpired && !p.trial_used_at && p.status === 'approved' && (p.completeness || 0) >= 50 && (p.completeness || 0) < 80) {
        milestoneReadyCount++
      }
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

    const approvedPaidReqs = enrichedRequests.filter((r: any) => r.status === 'approved' && r.request_type !== 'trial' && r.amount_inr > 0)
    const totalRevenueInr = approvedPaidReqs.reduce((acc: number, r: any) => acc + (Number(r.amount_inr) || 0), 0)

    const analytics = {
      totalUsers: allProfiles.length,
      approvedUsers: allProfiles.filter((p: any) => p.status === 'approved').length,
      activeToday,
      active7d,
      activePaid,
      activeTrials,
      expiredCount,
      milestoneReadyCount,
      totalRevenueInr,
      conversionRatePct: trialUsedTotal > 0 ? Math.round((trialConverted / trialUsedTotal) * 100) : 0,
      hasRequestsTable: !reqRes?.error,
    }

    return NextResponse.json({
      analytics,
      pendingRequests: enrichedRequests.filter((r: any) => r.status === 'pending'),
      recentRequests: enrichedRequests.slice(0, 25),
      expiringSoon: expiringSoon.slice(0, 20),
      expiredUsers: expiredUsers.slice(0, 25),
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

    if (action === 'approve_request' || action === 'reject_request') {
      const requestId = String(body?.requestId || '')
      if (!requestId) return NextResponse.json({ error: 'requestId required' }, { status: 400 })

      const { data: reqRow } = await admin
        .from('payment_requests')
        .select('*')
        .eq('id', requestId)
        .maybeSingle()
      if (!reqRow) return NextResponse.json({ error: 'Request not found' }, { status: 404 })

      const nowIso = new Date().toISOString()

      if (action === 'reject_request') {
        await admin
          .from('payment_requests')
          .update({
            status: 'rejected',
            admin_note: String(body?.reason || 'UPI verification failed'),
            reviewed_at: nowIso,
          })
          .eq('id', requestId)

        if (reqRow.profile_id) {
          await dispatchUserAlert(
            admin,
            reqRow.profile_id,
            'complete_profile',
            '⚠️ Payment Verification Issue',
            body?.reason
              ? String(body.reason)
              : 'आपकी UPI पेमेंट की पुष्टि नहीं हो सकी। सही UTR नंबर के साथ पुनः भेजें या सहायता से संपर्क करें।',
            '/premium'
          )
        }
        return NextResponse.json({ ok: true })
      }

      // Approve request -> calculate new expiry & activate
      const isTrialReq = reqRow.request_type === 'trial'
      const until = new Date()
      if (isTrialReq) {
        until.setDate(until.getDate() + 7)
      } else {
        until.setMonth(until.getMonth() + (Number(reqRow.months) || 1))
      }
      const untilIso = until.toISOString()

      if (reqRow.profile_id) {
        await safeUpdateProfile(
          admin,
          reqRow.profile_id,
          {
            plan: reqRow.plan,
            is_premium: true,
            is_trial: isTrialReq,
            premium_until: untilIso,
            ...(isTrialReq ? { trial_used_at: nowIso } : {}),
            sub_notif_stage: null,
            sub_notif_at: nowIso,
          },
          {
            plan: reqRow.plan,
            is_premium: true,
            premium_until: untilIso,
          }
        )

        await dispatchUserAlert(
          admin,
          reqRow.profile_id,
          'plan_upgraded',
          isTrialReq ? `🎁 7-Day ${reqRow.plan.toUpperCase()} Trial Active!` : `👑 ${reqRow.plan.toUpperCase()} Plan Activated!`,
          isTrialReq
            ? 'आपका 7-दिन का मुफ्त ट्रायल शुरू हो गया है — संपर्क व असीमित प्रोफ़ाइल देखें!'
            : `आपका ${reqRow.plan.toUpperCase()} प्लान (${reqRow.months} माह) सक्रिय हो गया है!`,
          '/profiles'
        )
      }

      await admin
        .from('payment_requests')
        .update({ status: 'approved', reviewed_at: nowIso, admin_note: 'Approved by Admin' })
        .eq('id', requestId)

      return NextResponse.json({ ok: true, premium_until: untilIso })
    }

    if (action === 'grant_trial' || action === 'grant_plan' || action === 'revert_free') {
      const profileId = String(body?.profileId || '')
      if (!profileId) return NextResponse.json({ error: 'profileId required' }, { status: 400 })
      const nowIso = new Date().toISOString()

      if (action === 'revert_free') {
        await safeUpdateProfile(
          admin,
          profileId,
          { plan: 'free', is_premium: false, is_trial: false, premium_until: null, sub_notif_stage: 'expired' },
          { plan: 'free', is_premium: false, premium_until: null }
        )
        return NextResponse.json({ ok: true })
      }

      const plan = body?.plan === 'gold' ? 'gold' : 'silver'
      const months = Math.max(1, Math.min(12, Number(body?.months) || 1))
      const isTrial = action === 'grant_trial'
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

      await dispatchUserAlert(
        admin,
        profileId,
        'plan_upgraded',
        isTrial ? '🎁 7-Day Free Silver Trial Active!' : `👑 ${plan.toUpperCase()} Plan Active!`,
        isTrial
          ? '7-दिन का मुफ्त ट्रायल चालू हो गया है — प्रोफ़ाइल व संपर्क नंबर देखें!'
          : `${months} माह के लिए ${plan.toUpperCase()} प्लान सक्रिय हो गया है!`,
        '/profiles'
      )

      return NextResponse.json({ ok: true, premium_until: untilIso })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Server error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
