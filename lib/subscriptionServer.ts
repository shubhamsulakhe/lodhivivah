import * as webpush from 'web-push'
import { SupabaseClient } from '@supabase/supabase-js'
import { readRuntimeEnv } from '@/lib/supabase/admin'
import { getSupabaseAdmin } from '@/lib/supabase/admin'
import { callFreeLlm } from '@/lib/wedlyAi'
import { PLAN_PRICING } from '@/lib/pricing'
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
  link = '/admin?tab=subscriptions'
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

async function getSmartStakeContext(admin: SupabaseClient, prof: any) {
  const oppositeGender = prof.gender === 'male' ? 'female' : 'male'
  const [{ count: pendingRecv }, { count: cityMatches }] = await Promise.all([
    admin
      .from('interests')
      .select('id', { count: 'exact', head: true })
      .eq('receiver_id', prof.id)
      .eq('status', 'pending'),
    prof.city
      ? admin
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'approved')
          .eq('gender', oppositeGender)
          .ilike('city', `%${String(prof.city).trim()}%`)
      : Promise.resolve({ count: 0 }),
  ])
  return {
    pendingRecv: pendingRecv || 0,
    cityMatches: cityMatches || 0,
  }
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
      order_ref: 'MILESTONE-80',
      utr: 'AUTO_MILESTONE_80',
      status: 'approved',
      admin_note: 'Auto-granted on 80%+ profile completion',
      reviewed_at: nowIso,
    })
    .then(() => undefined, () => undefined)

  const ctx = await getSmartStakeContext(admin, prof)
  const firstName = String(prof.name || '').split(' ')[0] || 'Namaste'
  const extraHint =
    ctx.cityMatches > 0
      ? `${prof.city} में ${ctx.cityMatches} और आपके समाज में सभी प्रोफ़ाइल व संपर्क नंबर अनलॉक हैं!`
      : `7 दिन तक असीमित प्रोफ़ाइल व संपर्क नंबर अनलॉक हैं!`

  await dispatchUserAlert(
    admin,
    prof.id,
    'plan_upgraded',
    `🎁 7-Day Free Silver Unlocked, ${firstName}!`,
    `${firstName} जी, आपकी प्रोफ़ाइल 80%+ पूर्ण हो गई — ${extraHint}`,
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
    const firstName = String(prof.name || '').split(' ')[0] || ''
    const ctx = await getSmartStakeContext(admin, prof)
    const fallbackTitle = wasTrial ? '⌛ 7-Day Free Trial Complete' : '⌛ Premium Plan Ended'
    let body =
      ctx.pendingRecv > 0
        ? `${firstName} जी, आपके पास ${ctx.pendingRecv} रिश्ता प्रस्ताव प्रतीक्षा में हैं — सिर्फ ₹${PLAN_PRICING.silver[1]} में संपर्क नंबर अनलॉक रखें।`
        : `${firstName ? `${firstName} जी, ` : ''}आपकी प्रीमियम अवधि समाप्त हो गई है। ₹${PLAN_PRICING.silver[1]} में कभी भी पुनः सक्रिय करें।`

    const aiCopy = await callFreeLlm({
      systemPrompt:
        'Write 1 warm, action-oriented Hinglish/Hindi notification (max 20 words) letting an Indian matrimony user know their trial/plan ended while keeping it personal and helpful (never pushy).',
      userPrompt: `FirstName=${firstName}, WasTrial=${wasTrial}, City=${prof.city || ''}, PendingInterests=${ctx.pendingRecv}, CityMatches=${ctx.cityMatches}`,
      maxTokens: 70,
    })
    if (aiCopy) body = aiCopy.replace(/^["']|["']$/g, '').slice(0, 150)

    await dispatchUserAlert(admin, prof.id, 'complete_profile', fallbackTitle, body, '/premium', 'wedly-plan-expired')
  }
}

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

  if (prof.is_premium && expMs && expMs <= nowMs) {
    await expireOverdueProfile(admin, prof)
    expiredNow = true
    updatedPlan = 'free'
    updatedPremium = false
  } else if (
    prof.is_premium &&
    expMs &&
    expMs > nowMs &&
    expMs - nowMs <= 48 * 60 * 60 * 1000 &&
    prof.sub_notif_stage !== 'expiring_48h'
  ) {
    const hours = Math.max(1, Math.ceil((expMs - nowMs) / (1000 * 60 * 60)))
    const ctx = await getSmartStakeContext(admin, prof)
    const firstName = String(prof.name || '').split(' ')[0] || 'Namaste'
    const timeLabel = hours > 24 ? `${Math.ceil(hours / 24)} दिन` : `${hours} घंटे`

    await safeUpdateProfile(admin, prof.id, { sub_notif_stage: 'expiring_48h', sub_notif_at: now.toISOString() }, {})

    let body =
      ctx.pendingRecv > 0
        ? `${firstName} जी, आपके ${ctx.pendingRecv} प्रस्ताव प्रतीक्षा में हैं और प्लान ${timeLabel} में समाप्त होगा — नंबर अनलॉक रखने के लिए Silver चुनें।`
        : `${firstName} जी, आपका प्लान ${timeLabel} में समाप्त होगा${ctx.cityMatches > 0 ? ` (${prof.city} में ${ctx.cityMatches} रिश्ते सक्रिय हैं)` : ''} — ₹${PLAN_PRICING.silver[1]} से जारी रखें।`

    const aiCopy = await callFreeLlm({
      systemPrompt:
        'Write 1 warm Hinglish/Hindi notification (max 20 words) reminding an Indian matrimony user their trial/plan ends soon with real match stakes.',
      userPrompt: `Name=${firstName}, EndsIn=${timeLabel}, City=${prof.city || ''}, CityMatches=${ctx.cityMatches}, PendingInterests=${ctx.pendingRecv}`,
      maxTokens: 70,
    })
    if (aiCopy) body = aiCopy.replace(/^["']|["']$/g, '').slice(0, 150)

    await dispatchUserAlert(admin, prof.id, 'complete_profile', `⏳ Plan Ending in ${timeLabel}`, body, '/premium', 'wedly-expiring-48h')
  } else if (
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
    provisionalUsed: Boolean(prof.provisional_used_at),
    pct: comp.pct,
    hasPhoto: comp.hasPhoto,
    missing: comp.missingEn,
    trialGranted,
    expiredNow,
  }
}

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
      const label = hours > 24 ? `${Math.ceil(hours / 24)}d` : `${hours}h`
      const ctx = await getSmartStakeContext(admin, prof)
      const firstName = String(prof.name || '').split(' ')[0] || 'Namaste'
      let body =
        ctx.pendingRecv > 0
          ? `${firstName} जी, ${ctx.pendingRecv} रिश्ते प्रतीक्षा में हैं और आपका प्लान ${label} में समाप्त होगा — संपर्क जारी रखें!`
          : `${firstName} जी, आपका प्लान ${label} में समाप्त होगा — अभी ₹${PLAN_PRICING.silver[1]} में समय बढ़ाएं।`

      const aiCopy = await callFreeLlm({
        systemPrompt: 'Write 1 short Hinglish/Hindi push reminder (max 18 words) about plan ending soon using real pending count/city.',
        userPrompt: `Name=${firstName}, Ends=${label}, City=${prof.city || ''}, Pending=${ctx.pendingRecv}, Matches=${ctx.cityMatches}`,
        maxTokens: 65,
      })
      if (aiCopy) body = aiCopy.replace(/^["']|["']$/g, '').slice(0, 145)

      await safeUpdateProfile(admin, prof.id, { sub_notif_stage: 'expiring_48h', sub_notif_at: now.toISOString() }, {})
      await dispatchUserAlert(admin, prof.id, 'complete_profile', `⏳ Plan Expiring (${label} left)`, body, '/premium', 'wedly-expiring-48h')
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

    if (smartNudgesSent < 15 && prof.status === 'approved' && !prof.is_premium) {
      const lastNotifMs = prof.sub_notif_at ? new Date(prof.sub_notif_at).getTime() : 0
      if (nowMs - lastNotifMs < 7 * 24 * 60 * 60 * 1000) continue

      const ctx = await getSmartStakeContext(admin, prof)
      if (ctx.pendingRecv > 0 || ctx.cityMatches >= 3) {
        const firstName = String(prof.name || '').split(' ')[0] || 'Namaste'
        let title = ctx.pendingRecv > 0 ? `💝 ${ctx.pendingRecv} Family Interest Waiting` : `✨ ${ctx.cityMatches} Matches in ${prof.city}`
        let msg =
          ctx.pendingRecv > 0
            ? `${firstName} जी, आपके पास ${ctx.pendingRecv} परिवार का प्रस्ताव है — Silver से सीधे कॉल व नंबर देखें!`
            : `${firstName} जी, ${prof.city} में ${ctx.cityMatches} सत्यापित रिश्ते सक्रिय हैं — अपनी प्रोफ़ाइल देखें!`

        const aiCopy = await callFreeLlm({
          systemPrompt:
            'Write 1 warm Hinglish/Hindi push notification body (under 18 words) notifying a matrimony member of real pending interests or matching profiles in their city.',
          userPrompt: `Name=${firstName}, PendingInterests=${ctx.pendingRecv}, CityMatches=${ctx.cityMatches}, City=${prof.city || ''}`,
          maxTokens: 70,
        })
        if (aiCopy) msg = aiCopy.replace(/^["']|["']$/g, '').slice(0, 145)

        await safeUpdateProfile(admin, prof.id, { sub_notif_stage: 'nudge_sent', sub_notif_at: now.toISOString() }, {})
        await dispatchUserAlert(
          admin,
          prof.id,
          'complete_profile',
          title,
          msg,
          ctx.pendingRecv > 0 ? '/premium' : '/profiles',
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
