'use client'
import { supabase } from '@/lib/supabase/client'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

export async function hasActivePushSubscription(): Promise<boolean> {
  if (!isPushSupported() || Notification.permission !== 'granted') return false
  try {
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    return Boolean(sub)
  } catch {
    return false
  }
}

function cleanVapidKey(raw?: string | null): string | null {
  if (!raw) return null
  const cleaned = raw.trim().replace(/^["']|["']$/g, '')
  return cleaned || null
}

async function resolveVapidPublicKey(): Promise<string | null> {
  const embedded = cleanVapidKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
  if (embedded) return embedded

  try {
    const res = await fetch('/api/push/subscribe', { cache: 'no-store' })
    if (res.ok) {
      const data = await res.json()
      return cleanVapidKey(data?.publicKey)
    }
  } catch {
    // Ignore network error
  }
  return null
}

export async function subscribeToPush(): Promise<{ ok: boolean; reason?: string; detail?: string }> {
  if (!isPushSupported()) {
    return { ok: false, reason: 'unsupported' }
  }

  const publicKey = await resolveVapidPublicKey()
  if (!publicKey) {
    return { ok: false, reason: 'missing_vapid' }
  }

  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      return { ok: false, reason: permission }
    }

    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    await navigator.serviceWorker.ready

    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      })
    }

    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) {
      return { ok: false, reason: 'not_logged_in' }
    }

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    })

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}))
      return { ok: false, reason: 'server_error', detail: errData?.error }
    }

    return { ok: true }
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : undefined
    return { ok: false, reason: 'error', detail }
  }
}

export function getPushErrorMessage(
  res: { reason?: string; detail?: string },
  lang: 'en' | 'hi' = 'en'
): string {
  const hi = lang === 'hi'
  switch (res.reason) {
    case 'missing_vapid':
      return hi
        ? 'सर्वर पर Push Key सेट नहीं है — कृपया Vercel में VAPID Key जोड़कर Redeploy करें।'
        : 'Push key missing on server — add NEXT_PUBLIC_VAPID_PUBLIC_KEY in Vercel & redeploy.'
    case 'denied':
      return hi
        ? 'ब्राउज़र सेटिंग में नोटिफिकेशन ब्लॉक हैं — कृपया अनुमति दें।'
        : 'Notifications are blocked in browser settings. Please allow notifications.'
    case 'unsupported':
      return hi
        ? 'iPhone पर Home Screen ऐप से खोलें, या Android Chrome का उपयोग करें।'
        : 'Notifications require Chrome on Android, or the Home Screen app on iPhone (iOS 16.4+).'
    case 'not_logged_in':
      return hi ? 'कृपया पहले लॉगिन करें।' : 'Please log in first.'
    case 'server_error':
      return res.detail
        ? `${hi ? 'सर्वर त्रुटि' : 'Server error'}: ${res.detail}`
        : hi
          ? 'अलर्ट सेव करने में समस्या आई।'
          : 'Could not save push subscription on server.'
    default:
      return res.detail || (hi ? 'इस डिवाइस पर नोटिफिकेशन चालू नहीं हो सके।' : 'Could not enable alerts on this device.')
  }
}
