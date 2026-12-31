import * as webpush from 'web-push'
import { SupabaseClient } from '@supabase/supabase-js'
import { getSupabaseAdmin, readRuntimeEnv } from '@/lib/supabase/admin'
import { callFreeLlm } from '@/lib/wedlyAi'
import {
  computeProfileCompleteness,
  MILESTONE_MIN_COMPLETENESS,
  MILESTONE_TRIAL_DAYS,
} from '@/lib/subscriptions'

export async function safeUpdateProfile(
  admin: SupabaseClient,
  profileId: string,
  fullFields: Record<string, any>,
  coreFallbackFields: Record<string, any>
) {
  const res = await admin.from('profiles').update(fullFields).eq('id', profileId)
  if (!res.error) return res
  // If optional automation columns have not yet been migrated, fall back to core schema columns cleanly
  if (Object.keys(coreFallbackFields).length > 0) {
    return await admin.from('profiles').update(coreFallbackFields).eq('id', profileId)
  }
  return res
}

export async function sendPushNotification(
  admin: SupabaseClient,
  filter: { profileId?: string; userId?: string },
  title: string,
  body: string,
  link: string,
  tag: string
) {
  const publicKey = readRuntimeEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PUBLIC_KEY', 'NEXT_PUBLIC_VAPID_KEY')
  const privateKey = readRuntimeEnv('VAPID_PRIVATE_KEY')
  const subject = readRuntimeEnv('VAPID_SUBJECT') || 'mailto:support@wedly.co.in'
  if (!publicKey || !privateKey) return 0

  let query = admin.from('push_subscriptions').select('id, endpoint, p256dh, auth')
  if (filter.profileId) query = query.eq('profile_id', filter.profileId)
  else if (filter.userId) query = query.eq('user_id', filter.userId)
  else return 0

  const { data: subs } = await query
  if (!subs || subs.length === 0) return 0

  webpush.setVapidDetails(subject, publicKey, privateKey)
  const payload = JSON.stringify({
    title: title.slice(0, 120),
    body: body.slice(0, 200),
    url: link.startsWith('/') ? link : '/dashboard',
    tag,
  })

  let sent = 0
  const staleIds: string[] = []
  await Promise.all(
    subs.map(async (sub: any) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload
        )
        sent++
      } catch (err: unknown) {
        const code = (err as { statusCode?: number })?.statusCode
        if (code === 404 || code === 410) staleIds.push(sub.id)
      }
    })
  )

  if (staleIds.length > 0) {
    await admin.from('push_subscriptions').delete().in('id', staleIds)
  }
  return sent
}

export async function dispatchUserAlert(
  admin: SupabaseClient,
  profileId: string,
  type: string,
  title: string,
  body: string,
  link: string,
  tag = type
) {
  await admin
    .from('notifications')
    .insert({ user_id: profileId, type, title, body, link, read: false })
    .then(() => undefined, () => undefined)

  await sendPushNotification(admin, { profileId }, title, body, link, tag)
}

export async function dispatchAdminAlert(
  admin: SupabaseClient,
  type: string,
  title: string,
  body: string,
  link = '/admin'
) {
  const adminUserId = readRuntimeEnv('NEXT_PUBLIC_ADMIN_USER_ID') || process.env.NEXT_PUBLIC_ADMIN_USER_ID
  if (!adminUserId) return

  const { data: adminProf } = await admin
    .from('profiles')
    .select('id')
    .eq('user_id', adminUserId)
    .maybeSingle()

  const targetId = adminProf?.id || adminUserId
  await admin
    .from('notifications')
    .insert({ user_id: targetId, type, title, body, link, read: false })
    .then(() => undefined, () => undefined)

  await sendPushNotification(admin, { userId: adminUserId }, title, body, link, 'wedly-admin')
}

export async function grantMilestoneTrial(admin: SupabaseClient, prof: any) {
  const until = new Date()
  until.setDate(until.getDate() + MILESTONE_TRIAL_DAYS)
  const untilIso = until.toISOString()
  const nowIso = new Date().toISOString()

  await safeUpdateProfile(
    admin,
    prof.id,
    {
      plan: 'silver',
      is_premium: true,
      is_trial: true,
      premium_until: untilIso,
      trial_used_at: nowIso,
      sub_notif_stage: null,
      sub_notif_at: nowIso,
    },
    {
      plan: 'silver',
      is_premium: true,
      premium_until: untilIso,
    }
  )

  await admin
    .from('payment_requests')
    .insert({
      user_id: prof.user_id,
      profile_id: prof.id,
      plan: 'silver',
      months: 1,
      amount_inr: 0,
      request_type: 'trial',
      utr: 'AUTO_MILESTONE_80',
      status: 'approved',
      admin_note: 'Auto-granted on 80%+ profile completion',
      reviewed_at: nowIso,
    })
    .then(() => undefined, () => undefined)

  await dispatchUserAlert(
    admin,
    prof.id,
    'plan_upgraded',
    `🎁 7-Day Free Silver Unlocked!`,
    `${prof.name || 'Namaste'} जी, आपकी प्रोफ़ाइल 80%+ पूर्ण हो गई — 7 दिन तक असीमित प्रोफ़ाइल व संपर्क नंबर देखें!`,
    '/profiles',
    'wedly-trial-start'
  )

  return untilIso
}

export async function expireOverdueProfile(admin: SupabaseClient, prof: any) {
  const wasTrial = Boolean(prof.is_trial)
  const nowIso = new Date().toISOString()

  await safeUpdateProfile(
    admin,
    prof.id,
    {
      plan: 'free',
      is_premium: false,
      is_trial: false,
      sub_notif_stage: 'expired',
      sub_notif_at: nowIso,
    },
    {
      plan: 'free',
      is_premium: false,
    }
  )

  if (prof.sub_notif_stage !== 'expired') {
    const title = wasTrial ? '⌛ Your 7-Day Silver Trial Ended' : '⌛ Premium Plan Expired'
    const body = wasTrial
      ? 'आपका 7-दिन का मुफ्त ट्रायल समाप्त हो गया है। संपर्क नंबर व असीमित रिश्ते देखने के लिए ₹199 से प्लान लें!'
      : 'आपकी प्रीमियम अवधि समाप्त हो गई है — अभी ₹199 से रिचार्ज कर संपर्क जारी रखें।'
    await dispatchUserAlert(admin, prof.id, 'complete_profile', title, body, '/premium', 'wedly-plan-expired')
  }
}

/**
 * Called on dashboard/profile load for a signed-in user:
 * updates activity heartbeat, auto-expires overdue plans, sends 48h pre-expiry alert,
 * and auto-grants 1-time 7-day Silver trial when approved & >=80% complete + photo.
 */
export async function syncSingleProfileLifecycle(userId: string) {
  const admin = getSupabaseAdmin()
  const { data: prof } = await admin.from('profiles').select('*').eq('user_id', userId).maybeSingle()
  if (!prof) return null

  const now = new Date()
  const nowMs = now.getTime()
  const comp = computeProfileCompleteness(prof)
  let expiredNow = false
  let trialGranted = false
  let updatedPlan = prof.plan
  let updatedPremium = Boolean(prof.is_premium)
  let updatedUntil: string | null = prof.premium_until || null

  // 1. Throttled activity heartbeat (> 30 min gap)
  const lastActiveMs = prof.last_active_at ? new Date(prof.last_active_at).getTime() : 0
  if (nowMs - lastActiveMs > 30 * 60 * 1000) {
    safeUpdateProfile(
      admin,
      prof.id,
      { last_active_at: now.toISOString(), completeness: Math.max(prof.completeness || 0, comp.pct) },
      { completeness: Math.max(prof.completeness || 0, comp.pct) }
    ).catch(() => {})
  }

  const expMs = prof.premium_until ? new Date(prof.premium_until).getTime() : null

  // 2. Auto-expire overdue plan / trial
  if (prof.is_premium && expMs && expMs <= nowMs) {
    await expireOverdueProfile(admin, prof)
    expiredNow = true
    updatedPlan = 'free'
    updatedPremium = false
  }
  // 3. One-time 48h pre-expiry gentle reminder
  else if (
    prof.is_premium &&
    expMs &&
    expMs > nowMs &&
    expMs - nowMs <= 48 * 60 * 60 * 1000 &&
    prof.sub_notif_stage !== 'expiring_48h'
  ) {
    const hours = Math.max(1, Math.ceil((expMs - nowMs) / (1000 * 60 * 60)))
    const timeLabel = hours > 24 ? `${Math.ceil(hours / 24)} दिन` : `${hours} घंटे`
    await safeUpdateProfile(
      admin,
      prof.id,
      { sub_notif_stage: 'expiring_48h', sub_notif_at: now.toISOString() },
      {}
    )
    await dispatchUserAlert(
      admin,
      prof.id,
      'complete_profile',
      '⏳ Silver Access Ending Soon',
      `आपका प्लान लगभग ${timeLabel} में समाप्त होगा — संपर्क नंबर अनलॉक रखने के लिए Silver चुनें।`,
      '/premium',
      'wedly-expiring-48h'
    )
  }
  // 4. Auto-grant 1-time 7-day Silver trial when approved + >=80% + photo
  else if (
    prof.status === 'approved' &&
    !prof.is_premium &&
    !prof.trial_used_at &&
    !prof.premium_until &&
    comp.pct >= MILESTONE_MIN_COMPLETENESS &&
    comp.hasPhoto
  ) {
    updatedUntil = await grantMilestoneTrial(admin, prof)
    trialGranted = true
    updatedPlan = 'silver'
    updatedPremium = true
  }

  return {
    profileId: prof.id,
    plan: updatedPlan,
    isPremium: updatedPremium,
    isTrial: trialGranted ? true : expiredNow ? false : Boolean(prof.is_trial),
    expiresAt: updatedUntil,
    trialUsed: Boolean(prof.trial_used_at || trialGranted),
    pct: comp.pct,
    hasPhoto: comp.hasPhoto,
    missing: comp.missingEn,
    trialGranted,
    expiredNow,
  }
}

/**
 * Batch automation executed daily via Vercel Cron or on-demand from Admin Panel:
 * 1) Expires overdue trials & paid plans
 * 2) Sends single 48h pre-expiry alerts
 * 3) Auto-grants milestone 7-day Silver trials to newly eligible 80%+ approved users
 * 4) Sends frequency-capped (max 1 per 7 days) smart renewal nudges to active free users with pending interests
 */
export async function runBatchSubscriptionLifecycle() {
  const admin = getSupabaseAdmin()
  const now = new Date()
  const nowMs = now.getTime()
  const adminId = readRuntimeEnv('NEXT_PUBLIC_ADMIN_USER_ID') || process.env.NEXT_PUBLIC_ADMIN_USER_ID

  let q = admin.from('profiles').select('*')
  if (adminId) q = q.neq('user_id', adminId)
  const { data: profiles } = await q.limit(1000)
  const list = profiles || []

  let expiredCount = 0
  let expiringWarnedCount = 0
  let trialsGrantedCount = 0
  let smartNudgesSent = 0

  for (const prof of list) {
    const expMs = prof.premium_until ? new Date(prof.premium_until).getTime() : null

    if (prof.is_premium && expMs && expMs <= nowMs) {
      await expireOverdueProfile(admin, prof)
      expiredCount++
      continue
    }

    if (
      prof.is_premium &&
      expMs &&
      expMs > nowMs &&
      expMs - nowMs <= 48 * 60 * 60 * 1000 &&
      prof.sub_notif_stage !== 'expiring_48h'
    ) {
      const hours = Math.max(1, Math.ceil((expMs - nowMs) / (1000 * 60 * 60)))
      const label = hours > 24 ? `${Math.ceil(hours / 24)} days` : `${hours}h`
      await safeUpdateProfile(
        admin,
        prof.id,
        { sub_notif_stage: 'expiring_48h', sub_notif_at: now.toISOString() },
        {}
      )
      await dispatchUserAlert(
        admin,
        prof.id,
        'complete_profile',
        `⏳ Plan Expiring in ${label}`,
        `Keep viewing contacts & unlimited matches smoothly — renew anytime for ₹199.`,
        '/premium',
        'wedly-expiring-48h'
      )
      expiringWarnedCount++
      continue
    }

    const comp = computeProfileCompleteness(prof)
    if (
      prof.status === 'approved' &&
      !prof.is_premium &&
      !prof.trial_used_at &&
      !prof.premium_until &&
      comp.pct >= MILESTONE_MIN_COMPLETENESS &&
      comp.hasPhoto
    ) {
      await grantMilestoneTrial(admin, prof)
      trialsGrantedCount++
      continue
    }

    // Frequency-capped smart behavioral nudge (max 15 per batch, cooldown >= 7 days)
    if (smartNudgesSent < 15 && prof.status === 'approved' && !prof.is_premium) {
      const lastNotifMs = prof.sub_notif_at ? new Date(prof.sub_notif_at).getTime() : 0
      if (nowMs - lastNotifMs < 7 * 24 * 60 * 60 * 1000) continue

      const { count: pendingRecv } = await admin
        .from('interests')
        .select('id', { count: 'exact', head: true })
        .eq('receiver_id', prof.id)
        .eq('status', 'pending')

      if ((pendingRecv || 0) > 0) {
        const firstName = String(prof.name || '').split(' ')[0] || 'Namaste'
        let msg = `${firstName} जी, आपके पास ${pendingRecv} परिवार का रिश्ता प्रतीक्षा में है — Silver प्लान से सीधे संपर्क देखें!`
        const aiCopy = await callFreeLlm({
          systemPrompt:
            'Write 1 warm Hinglish/Hindi push notification body (under 18 words) telling a matrimony user they have pending family interests waiting and Silver plan unlocks direct contacts. No emojis spam, warm family tone.',
          userPrompt: `Name: ${firstName}, Pending interests: ${pendingRecv}, Had expired trial before: ${Boolean(prof.trial_used_at)}`,
          maxTokens: 70,
        })
        if (aiCopy) msg = aiCopy.replace(/^["']|["']$/g, '').slice(0, 140)

        await safeUpdateProfile(
          admin,
          prof.id,
          { sub_notif_stage: 'nudge_sent', sub_notif_at: now.toISOString() },
          {}
        )
        await dispatchUserAlert(
          admin,
          prof.id,
          'complete_profile',
          `💝 ${pendingRecv} Interest${(pendingRecv || 0) > 1 ? 's' : ''} Waiting`,
          msg,
          '/premium',
          'wedly-smart-nudge'
        )
        smartNudgesSent++
      }
    }
  }

  return {
    scanned: list.length,
    expiredCount,
    expiringWarnedCount,
    trialsGrantedCount,
    smartNudgesSent,
  }
}
