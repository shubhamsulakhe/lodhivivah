'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { useLang } from '@/components/LanguageProvider'
import {
  ACTIVE_PROMO,
  BILLING_DISCOUNTS,
  BillingMonths,
  getPlanAmountInr,
  getPlanDiscountPct,
  getRegularPlanAmountInr,
  PaidPlanId,
  PLAN_PRICING,
  WEDLY_WHATSAPP_NUMBER,
} from '@/lib/pricing'
import {
  Check, Crown, Phone, MessageCircle, Eye, Heart, Star, Zap,
  ShieldCheck, Sparkles, X, Loader2, Copy, ExternalLink, FileCheck2, QrCode, Clock, Gift
} from 'lucide-react'
import { getEffectivePlan, EffectivePlanState } from '@/lib/subscriptions'
import toast from 'react-hot-toast'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, any>) => { open: () => void }
  }
}

interface CheckoutState {
  plan: PaidPlanId
  months: BillingMonths
  mode: 'razorpay' | 'manual_upi'
  amountInr: number
  orderRef?: string
  keyId?: string
  orderId?: string
  amountPaise?: number
  upiId?: string | null
  upiDeepLink?: string | null
  qrDataUrl?: string | null
  email?: string
}

const PLANS = [
  {
    id: 'free' as const,
    name: 'Free',
    hindi: 'मुफ्त',
    color: 'bg-white',
    border: 'border-orange-100',
    cta: 'Start Free',
    ctaHi: 'मुफ्त शुरू करें',
    features: [
      { icon: Heart, text: 'Verified profile & 5-photo gallery', hindi: 'सत्यापित प्रोफ़ाइल और 5 फोटो गैलरी' },
      { icon: Sparkles, text: 'Gotra & compatibility match score', hindi: 'गोत्र मिलान व तालमेल स्कोर' },
      { icon: FileCheck2, text: 'Shareable PNG & WhatsApp biodata card', hindi: 'डाउनलोड होने वाला बायोडाटा कार्ड' },
      { icon: Eye, text: '10 profiles/day & 2 interests/day', hindi: '10 प्रोफ़ाइल व 2 प्रस्ताव / दिन' },
      { icon: MessageCircle, text: 'Live chat on mutual match & Samaj events', hindi: 'मैच पर लाइव चैट व समाज सम्मेलन' },
    ],
    locked: [
      { en: 'View contact numbers', hi: 'संपर्क नंबर देखना' },
      { en: 'Unlimited interests & full HD photos', hi: 'असीमित प्रस्ताव व साफ फोटो' },
      { en: 'Voice calls & all communities', hi: 'वॉइस कॉल व सभी समाज' },
    ],
  },
  {
    id: 'silver' as const,
    name: 'Silver',
    hindi: 'सिल्वर',
    color: 'bg-gradient-to-b from-white via-[#fff9f5] to-[#fff1e6]',
    border: 'border-[#ea580c]',
    highlight: true,
    badge: 'Most Popular',
    badgeHi: 'सबसे लोकप्रिय',
    cta: 'Upgrade to Silver',
    ctaHi: 'सिल्वर प्लान लें',
    features: [
      { icon: Check, text: 'Everything in Free plan', hindi: 'Free प्लान की सभी सुविधाएँ' },
      { icon: Heart, text: 'Unlimited matches in your Samaj', hindi: 'अपने समाज की असीमित प्रोफ़ाइल' },
      { icon: Phone, text: 'View verified contact numbers', hindi: 'सत्यापित संपर्क नंबर देखें' },
      { icon: Eye, text: 'See all 5 HD photos clearly', hindi: 'सभी 5 HD फोटो साफ देखें' },
      { icon: Star, text: 'Unlimited daily interests & priority rank', hindi: 'असीमित प्रस्ताव व प्राथमिकता लिस्टिंग' },
    ],
    locked: [
      { en: 'Browse all 11+ communities', hi: 'सभी 11+ समाज देखना' },
      { en: 'Direct voice calls & profile viewers', hi: 'सीधी वॉइस कॉल व विजिटर लिस्ट' },
    ],
  },
  {
    id: 'gold' as const,
    name: 'Gold',
    hindi: 'गोल्ड',
    color: 'bg-gradient-to-br from-[#fffbeb] via-[#fff4d6] to-[#ffedd5]',
    border: 'border-amber-400',
    dark: false,
    goldGlow: true,
    badge: 'Best Value',
    badgeHi: 'सर्वश्रेष्ठ विकल्प',
    cta: 'Upgrade to Gold',
    ctaHi: 'गोल्ड प्लान लें',
    features: [
      { icon: Zap, text: 'Browse ALL 11+ communities across India', hindi: 'सभी 11+ समाजों की प्रोफ़ाइल देखें' },
      { icon: Check, text: 'Everything in Silver plan', hindi: 'सिल्वर की सभी सुविधाएँ' },
      { icon: Phone, text: 'Direct in-app voice calls', hindi: 'ऐप से सीधी वॉइस कॉल करें' },
      { icon: Eye, text: 'See who viewed your profile', hindi: 'जानें किसने आपकी प्रोफ़ाइल देखी' },
      { icon: Crown, text: 'Featured Gold Crown badge & top boost', hindi: 'गोल्ड क्राउन बैज व टॉप प्राथमिकता' },
    ],
    locked: [],
  },
]

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

function PremiumContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t } = useLang()

  const [months, setMonths] = useState<BillingMonths>(3)
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null)
  const [currentPlan, setCurrentPlan] = useState<string | null>(null)
  const [effectiveState, setEffectiveState] = useState<EffectivePlanState | null>(null)
  const [pendingUpgrade, setPendingUpgrade] = useState<any | null>(null)
  const [trialUsed, setTrialUsed] = useState(false)
  const [trialMissingInfo, setTrialMissingInfo] = useState<{ pct: number; missing: string[] } | null>(null)
  const [profileName, setProfileName] = useState<string>('')
  const [checkout, setCheckout] = useState<CheckoutState | null>(null)
  const [utr, setUtr] = useState('')
  const [submittingRequest, setSubmittingRequest] = useState(false)
  const [requestSent, setRequestSent] = useState(false)

  useEffect(() => {
    async function loadUserPlan() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) return
      const { data: prof } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle()
      if (prof) {
        const eff = getEffectivePlan(prof)
        setEffectiveState(eff)
        setCurrentPlan(eff.plan)
        setTrialUsed(Boolean(prof.trial_used_at || prof.is_trial || eff.isExpired))
        setProfileName(prof.name || '')

        // Background sync (auto-expires overdue plans & loads pending UPI requests)
        try {
          const syncRes = await fetch('/api/subscriptions/sync', {
            method: 'POST',
            headers: { Authorization: `Bearer ${session.access_token}` },
          })
          if (syncRes.ok) {
            const syncData = await syncRes.json()
            if (syncData.pendingRequests?.[0]) setPendingUpgrade(syncData.pendingRequests[0])
            if (syncData.expiredNow) {
              setCurrentPlan('free')
              setEffectiveState(prev => (prev ? { ...prev, plan: 'free', isPremium: false, isExpired: true } : prev))
            }
            if (syncData.trialGranted) {
              setCurrentPlan('silver')
              setTrialUsed(true)
              toast.success(t('🎁 7-Day Free Silver Unlocked!', '🎁 7-दिन का मुफ्त Silver ट्रायल सक्रिय!'))
            }
          }
        } catch {}
      }
    }
    loadUserPlan()
  }, [])

  useEffect(() => {
    const requested = searchParams.get('plan')
    if (requested === 'silver' || requested === 'gold') {
      const el = document.getElementById(`plan-${requested}`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [searchParams])

  async function handleSelectPaidPlan(planId: PaidPlanId) {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) {
      router.push('/login')
      return
    }

    setLoadingPlan(planId)
    setRequestSent(false)
    setUtr('')

    try {
      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ plan: planId, months }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error || 'Could not initiate payment')
      }

      if (data.mode === 'razorpay' && data.keyId && data.orderId) {
        const scriptLoaded = await loadRazorpayScript()
        if (!scriptLoaded || !window.Razorpay) {
          throw new Error(t('Could not load Razorpay checkout. Try again.', 'पेमेंट पेज लोड नहीं हो सका।'))
        }

        const rzp = new window.Razorpay({
          key: data.keyId,
          amount: data.amountPaise,
          currency: data.currency || 'INR',
          name: 'Wedly',
          description: `${planId.toUpperCase()} Membership (${months} mo)`,
          order_id: data.orderId,
          prefill: {
            name: profileName,
            email: data.email || session.user.email || '',
          },
          theme: { color: '#c2410c' },
          handler: async (response: Record<string, string>) => {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                ...response,
                plan: planId,
                months,
              }),
            })
            if (verifyRes.ok) {
              setCurrentPlan(planId)
              toast.success(t(`Welcome to ${planId.toUpperCase()}! 👑`, `${planId.toUpperCase()} प्लान सक्रिय हो गया! 👑`), { duration: 5000 })
              router.push('/dashboard')
            } else {
              const errData = await verifyRes.json().catch(() => ({}))
              toast.error(errData?.error || t('Payment verification pending', 'भुगतान सत्यापन प्रतीक्षारत है'))
            }
          },
        })
        rzp.open()
      } else {
        setTrialMissingInfo(null)
        setCheckout({
          plan: planId,
          months,
          mode: 'manual_upi',
          amountInr: data.amountInr,
          orderRef: data.orderRef || '',
          upiId: data.upiId || process.env.NEXT_PUBLIC_WEDLY_UPI_ID || null,
          upiDeepLink: data.upiDeepLink || null,
          qrDataUrl: data.qrDataUrl || null,
          email: data.email || session.user.email || '',
        })
      }
    } catch (e: any) {
      toast.error(e.message || t('Something went wrong', 'कुछ गड़बड़ हुई'))
    } finally {
      setLoadingPlan(null)
    }
  }

  async function logUpgradeRequest(requestType: 'upi' | 'trial', openWhatsAppAfter = false) {
    if (!checkout) return
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) {
      router.push('/login')
      return
    }

    setSubmittingRequest(true)
    try {
      const res = await fetch('/api/payments/request-upgrade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          plan: checkout.plan,
          months: checkout.months,
          utr: utr.trim(),
          orderRef: checkout.orderRef || '',
          type: requestType,
        }),
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'Could not submit request')
      }

      if (data.trialActivated) {
        setCurrentPlan('silver')
        setTrialUsed(true)
        setCheckout(null)
        toast.success(t('🎁 7-Day Free Silver Activated immediately!', '🎁 7-दिन का मुफ्त Silver प्लान तुरंत सक्रिय हो गया!'), { duration: 5000 })
        router.push('/dashboard')
        return
      }

      if (data.provisionalActivated) {
        const refTag = data.orderRef ? ` (${data.orderRef})` : ''
        setCurrentPlan(checkout.plan)
        setEffectiveState({
          plan: checkout.plan,
          isPremium: true,
          isTrial: false,
          isProvisional: true,
          isExpired: false,
          expiresAt: data.premium_until || null,
          daysLeft: 1,
          hoursLeft: 24,
        })
        setCheckout(null)
        toast.success(
          t(
            `⏳ 24h Provisional ${checkout.plan.toUpperCase()} Unlocked!${refTag} Contacts open immediately while Admin verifies payment.`,
            `⏳ 24 घंटे का अस्थायी ${checkout.plan.toUpperCase()} पास चालू!${refTag} एडमिन पुष्टि के दौरान भी आप अभी संपर्क नंबर देख सकते हैं।`
          ),
          { duration: 6000 }
        )
        router.push('/profiles')
        return
      }

      if (data.needsProfileCompletion) {
        setTrialMissingInfo({ pct: data.pct || 0, missing: data.missing || [] })
        toast(
          t(
            `Complete 80% + photo (${data.pct || 0}% now) to unlock 7-day trial instantly!`,
            `7-दिन का मुफ्त ट्रायल पाने के लिए 80% प्रोफ़ाइल + फोटो पूरी करें (${data.pct || 0}% पूर्ण)!`
          ),
          { icon: '🎁', duration: 5000 }
        )
        return
      }

      setRequestSent(true)
      toast.success(
        requestType === 'trial'
          ? t('7-day Silver trial requested! Admin notified 🔔', '7-दिन का Silver ट्रायल अनुरोध भेज दिया गया! 🔔')
          : t(`Payment logged${checkout.orderRef ? ` (${checkout.orderRef})` : ''}! Admin notified 🔔`, `भुगतान दर्ज हो गया! टीम जल्द ही सक्रिय करेगी 🔔`),
        { duration: 4000 }
      )

      if (openWhatsAppAfter) {
        const waText = `Namaste! Please activate Wedly ${checkout.plan.toUpperCase()} (${checkout.months} mo - ₹${checkout.amountInr}) for ${profileName || checkout.email}.${checkout.orderRef ? ` Ref: ${checkout.orderRef}` : ''}${utr ? ` UTR: ${utr}` : ''}`
        window.open(`https://wa.me/${WEDLY_WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`, '_blank', 'noopener,noreferrer')
      }
    } catch (e: any) {
      toast.error(e.message || t('Request failed', 'अनुरोध विफल रहा'))
    } finally {
      setSubmittingRequest(false)
    }
  }

  const upiDeepLink = checkout?.upiDeepLink || (checkout?.upiId
    ? `upi://pay?pa=${encodeURIComponent(checkout.upiId)}&pn=Wedly&am=${checkout.amountInr}&cu=INR&tn=${encodeURIComponent(`Wedly ${checkout.plan} ${checkout.months}m`)}`
    : null)

  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />
      <div className="pt-20 pb-28 md:pb-16 px-4 sm:px-8">

        {/* Header */}
        <div className="text-center max-w-2xl mx-auto pt-6 pb-6 sm:py-9 animate-fade-up">
          <div className="inline-flex items-center gap-2 bg-gradient-to-r from-[#fff3e6] to-[#ffe4e6] border border-orange-300
                          px-4 py-1.5 rounded-full mb-4 shadow-sm">
            <Crown className="w-4 h-4 text-[#c2410c] fill-orange-400" />
            <span className="text-xs font-extrabold text-[#9a3412]">
              {ACTIVE_PROMO.active
                ? `🎉 ${t(ACTIVE_PROMO.nameEn, ACTIVE_PROMO.nameHi)}`
                : t('Simple & Transparent Plans', 'सरल और पारदर्शी प्लान')}
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black text-[#431407] leading-tight mb-3"
            style={{ fontFamily: 'Georgia,serif', letterSpacing: '-1px' }}>
            {t('Connect Faster,', 'सही जीवनसाथी से')}<br />
            <em className="text-[#c2410c]" style={{ fontStyle: 'italic', fontWeight: 300 }}>
              {t('With Complete Trust.', 'सीधे व सुरक्षित जुड़ें।')}
            </em>
          </h1>
          <p className="text-stone-500 text-sm sm:text-base leading-relaxed max-w-md mx-auto">
            {t(
              'Profile creation, Gotra match, PNG biodata card & events are free forever. Upgrade only for phone contacts or direct calling.',
              'प्रोफ़ाइल, गोत्र जाँच, बायोडाटा कार्ड और सम्मेलन हमेशा मुफ्त हैं। नंबर देखने व वॉइस कॉल के लिए प्लान चुनें।'
            )}
          </p>

        {/* Billing cycle switcher */}
          <div className="mt-6 inline-flex items-center bg-white border border-orange-200 rounded-2xl p-1 shadow-sm gap-1 max-w-full">
            {([1, 3, 6] as BillingMonths[]).map((m) => {
              const info = BILLING_DISCOUNTS[m]
              const active = months === m
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonths(m)}
                  className={`px-3 sm:px-5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 whitespace-nowrap
                    ${active
                      ? 'bg-[#c2410c] text-white shadow-sm'
                      : 'text-stone-600 hover:text-[#7c2d12]'}`}
                >
                  <span>{t(info.labelEn, info.labelHi)}</span>
                  {info.tagEn && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold whitespace-nowrap
                      ${active ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-700'}`}>
                      {t(info.tagEn, info.tagHi!)}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Live Plan / Trial / Provisional / Pending Banner */}
        {(effectiveState?.isPremium || effectiveState?.isExpired || pendingUpgrade) && (
          <div className="max-w-3xl mx-auto mb-6 animate-fade-up">
            {effectiveState?.isProvisional ? (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-amber-900 font-semibold">
                  <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>
                    {t(
                      `24h Provisional ${effectiveState.plan.toUpperCase()} Active (${effectiveState.hoursLeft ?? 24}h left)${pendingUpgrade?.order_ref ? ` · Ref: ${pendingUpgrade.order_ref}` : ''}. Full plan locks in once Admin confirms UPI receipt.`,
                      `24 घंटे का अस्थायी ${effectiveState.plan.toUpperCase()} पास सक्रिय है${pendingUpgrade?.order_ref ? ` (${pendingUpgrade.order_ref})` : ''} — UPI पुष्टि के बाद पूरा प्लान पक्का हो जाएगा।`
                    )}
                  </span>
                </div>
              </div>
            ) : pendingUpgrade ? (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-amber-900 font-semibold">
                  <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>
                    {t(
                      `Payment verification pending for ${String(pendingUpgrade.plan || '').toUpperCase()} (${pendingUpgrade.months} mo · ₹${pendingUpgrade.amount_inr})${pendingUpgrade.order_ref ? ` · Ref: ${pendingUpgrade.order_ref}` : ''}. Team activates right after UPI check.`,
                      `${String(pendingUpgrade.plan || '').toUpperCase()} प्लान (₹${pendingUpgrade.amount_inr}) की पुष्टि प्रतीक्षारत है — UPI जाँच के तुरंत बाद सक्रिय होगा।`
                    )}
                  </span>
                </div>
              </div>
            ) : effectiveState?.isExpired ? (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs text-rose-800 font-semibold">
                <Clock className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>
                  {t('Your trial or previous plan ended — choose Silver or Gold below to unlock contacts immediately.', 'आपका पिछला ट्रायल/प्लान समाप्त हो गया है — संपर्क अनलॉक रखने के लिए नीचे से नया प्लान चुनें।')}
                </span>
              </div>
            ) : effectiveState?.isPremium && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900 font-bold">
                <span className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-emerald-600" />
                  {effectiveState.isTrial
                    ? t(`Silver Free Trial Active · ${effectiveState.daysLeft ?? 0} days left`, `Silver मुफ्त ट्रायल सक्रिय · ${effectiveState.daysLeft ?? 0} दिन शेष`)
                    : t(`${effectiveState.plan.toUpperCase()} Plan Active${effectiveState.daysLeft !== null ? ` · ${effectiveState.daysLeft} days left` : ''}`, `${effectiveState.plan.toUpperCase()} प्लान सक्रिय`)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Plan cards */}
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 animate-fade-up">
          {PLANS.map(plan => {
            const isFree = plan.id === 'free'
            const isActivePlan = currentPlan === plan.id
            const totalInr = isFree ? 0 : getPlanAmountInr(plan.id, months)
            const regularInr = isFree ? 0 : getRegularPlanAmountInr(plan.id, months)
            const discountPct = isFree ? 0 : getPlanDiscountPct(plan.id, months)
            const monthlyEquiv = isFree ? 0 : Math.round(totalInr / months)

            return (
              <div
                key={plan.id}
                id={`plan-${plan.id}`}
                className={`${plan.color} ${plan.dark ? '' : 'border-2'} ${plan.border}
                            rounded-3xl overflow-hidden card-interactive flex flex-col
                            ${plan.highlight ? 'shadow-lg shadow-orange-100' : ''}`}
              >
                {plan.badge && (
                  <div className={`text-center py-2 text-[11px] font-bold tracking-wide
                    ${(plan as any).goldGlow
                      ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white'
                      : 'bg-gradient-to-r from-[#c2410c] to-rose-600 text-white'}`}>
                    ✦ {t(plan.badge, plan.badgeHi)}
                    {!isFree && discountPct > 0 ? ` · ${discountPct}% ${t('OFF', 'छूट')}` : ''}
                  </div>
                )}

                <div className={`p-6 flex-1 flex flex-col ${!plan.badge ? 'pt-7' : ''}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-[11px] font-bold uppercase tracking-widest
                      ${plan.dark ? 'text-orange-300' : 'text-[#c2410c]'}`}>
                      {plan.name} · {plan.hindi}
                    </span>
                    {isActivePlan ? (
                      <span className="text-[10px] font-bold bg-emerald-500 text-white px-2 py-0.5 rounded-full">
                        {t('Active ✓', 'सक्रिय ✓')}
                      </span>
                    ) : !isFree && discountPct > 0 ? (
                      <span className="text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                        {discountPct}% {t('OFF', 'छूट')}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-end gap-2 mb-1 flex-wrap">
                    <span className={`text-4xl font-black ${plan.dark ? 'text-white' : 'text-[#431407]'}`}
                      style={{ fontFamily: 'Georgia,serif' }}>
                      ₹{totalInr}
                    </span>
                    {!isFree && regularInr > totalInr && (
                      <span className="text-base line-through text-stone-400 font-semibold pb-1">
                        ₹{regularInr}
                      </span>
                    )}
                    <span className={`text-sm pb-1 ${plan.dark ? 'text-orange-200/70' : 'text-stone-400'}`}>
                      {isFree
                        ? t('forever', 'हमेशा मुफ्त')
                        : t(`/ ${months} mo`, `/ ${months} माह`)}
                    </span>
                  </div>
                  {!isFree ? (
                    <p className={`text-[11px] mb-5 ${plan.dark ? 'text-amber-300/85' : 'text-emerald-700 font-semibold'}`}>
                      {months > 1
                        ? t(`Only ₹${monthlyEquiv}/mo · Save ₹${regularInr - totalInr}`, `केवल ₹${monthlyEquiv}/माह · ₹${regularInr - totalInr} बचत`)
                        : regularInr > totalInr
                          ? t(`New Year price · Save ₹${regularInr - totalInr}`, `नववर्ष ऑफर · ₹${regularInr - totalInr} की सीधी बचत`)
                          : ''}
                    </p>
                  ) : (
                    <div className="mb-5" />
                  )}

                  <div className="space-y-3 mb-6 flex-1">
                    {plan.features.map((f, i) => (
                      <div key={i} className="flex items-start gap-2.5">
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5
                          ${plan.dark ? 'bg-white/15' : 'bg-emerald-50'}`}>
                          <Check className={`w-3 h-3 ${plan.dark ? 'text-amber-300' : 'text-emerald-600'}`} />
                        </div>
                        <span className={`text-sm leading-snug ${plan.dark ? 'text-orange-50' : 'text-stone-700'}`}>
                          {t(f.text, f.hindi)}
                        </span>
                      </div>
                    ))}
                    {plan.locked?.map((f, i) => (
                      <div key={i} className="flex items-center gap-2.5 opacity-40">
                        <div className="w-5 h-5 rounded-full border border-stone-300 flex-shrink-0" />
                        <span className={`text-sm line-through ${plan.dark ? 'text-white/60' : 'text-stone-500'}`}>
                          {t(f.en, f.hi)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => isFree ? router.push('/onboard') : handleSelectPaidPlan(plan.id)}
                    disabled={loadingPlan === plan.id || isActivePlan}
                    className={`w-full py-3.5 rounded-2xl text-sm font-bold transition-all flex items-center justify-center gap-2
                      ${isActivePlan
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                        : (plan as any).goldGlow
                          ? 'bg-gradient-to-r from-amber-500 to-[#c2410c] hover:from-amber-600 hover:to-[#9a3412] text-white shadow-md shadow-amber-200/70'
                          : plan.highlight
                            ? 'bg-gradient-to-r from-[#c2410c] to-rose-600 hover:from-[#9a3412] hover:to-rose-700 text-white shadow-md shadow-orange-200'
                            : 'bg-[#fffaf6] border border-orange-200 text-[#9a3412] hover:bg-orange-50'}
                      disabled:opacity-70`}
                  >
                    {loadingPlan === plan.id ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> {t('Preparing…', 'तैयार हो रहा…')}</>
                    ) : isActivePlan ? (
                      t('Current Plan ✓', 'आपका सक्रिय प्लान ✓')
                    ) : (
                      t(plan.cta, plan.ctaHi)
                    )}
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Trust strip */}
        <div className="max-w-3xl mx-auto mt-10 bg-white border border-orange-100 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-center gap-4 sm:gap-8 text-xs text-stone-600">
          <span className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            {t('Zero auto-debit trap', 'कोई छिपा ऑटो-पे नहीं')}
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <Crown className="w-4 h-4 text-amber-500" />
            {t('100% manually verified families', '100% सत्यापित परिवार')}
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <Phone className="w-4 h-4 text-[#c2410c]" />
            {t('Instant UPI / WhatsApp support', 'तुरंत UPI व WhatsApp सहायता')}
          </span>
        </div>

        {/* FAQ strip */}
        <div className="max-w-2xl mx-auto mt-10">
          <h2 className="text-xl font-black text-[#431407] text-center mb-5"
            style={{ fontFamily: 'Georgia,serif' }}>
            {t('Common Questions', 'सामान्य प्रश्न')}
          </h2>
          <div className="space-y-3">
            {[
              {
                q: t('How fast is my membership activated?', 'पेमेंट के बाद प्लान कितनी देर में चालू होता है?'),
                a: t(
                  'Pick Silver or Gold above, choose 1/3/6 months, and complete payment via online checkout or direct UPI / WhatsApp confirmation. Your account upgrades right after confirmation.',
                  'ऊपर Silver या Gold और अवधि चुनकर ऑनलाइन / UPI से भुगतान करें — पुष्टि होते ही प्लान चालू हो जाता है।'
                ),
              },
              {
                q: t('Can I try Silver free before paying?', 'क्या पहले Silver प्लान का ट्रायल मिल सकता है?'),
                a: t(
                  'Yes — select Silver above and tap the 7-Day Free Trial link inside checkout to request instant trial access.',
                  'हाँ! ऊपर Silver चुनकर नीचे "7-दिन का मुफ्त ट्रायल" लिंक पर क्लिक करें।'
                ),
              },
              {
                q: t('Is my mobile number kept private?', 'क्या मेरा मोबाइल नंबर सुरक्षित रहता है?'),
                a: t(
                  'Yes. Your number is never public — only verified mutual matches on Silver or Gold can unlock contact numbers.',
                  'हाँ। आपका मोबाइल नंबर सार्वजनिक नहीं दिखता — केवल दोनों पक्षों के मैच और Silver/Gold प्लान पर ही दिखता है।'
                ),
              },
            ].map((item, i) => (
              <div key={i} className="bg-white rounded-2xl p-5 border border-orange-100">
                <p className="font-bold text-[#431407] text-sm mb-1.5">{item.q}</p>
                <p className="text-stone-500 text-sm leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Zero-Confusion 1-Step Checkout Modal */}
      {checkout && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCheckout(null)}
        >
          <div
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-orange-100 shadow-2xl overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))] animate-fade-up"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#5c1d0c] to-[#c2410c] px-5 py-4 flex items-center justify-between text-white">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[11px] text-orange-200 font-bold uppercase tracking-wider">
                    {t('1-Tap Activation', 'सरल 1-टैप अपग्रेड')}
                  </p>
                  {checkout.orderRef && (
                    <span className="text-[10px] font-mono font-bold bg-white/15 px-2 py-0.5 rounded-full text-amber-100">
                      Ref: {checkout.orderRef}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-black" style={{ fontFamily: 'Georgia,serif' }}>
                  {checkout.plan.toUpperCase()} · {checkout.months} {t('Mo', 'माह')} — ₹{checkout.amountInr}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckout(null)}
                aria-label={t('Close', 'बंद करें')}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {checkout.upiId ? (
                /* Zero-UTR Effort UPI QR + 1-Tap Instant 24h Provisional Pass */
                <>
                  <div className="bg-[#fffaf6] border border-orange-200 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#431407] flex items-center gap-1.5">
                        <QrCode className="w-3.5 h-3.5 text-[#c2410c]" />
                        {t('Pay via Any UPI App', 'किसी भी UPI ऐप से भुगतान करें')}
                      </span>
                      <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">0% fee</span>
                    </div>

                    {checkout.qrDataUrl && (
                      <div className="bg-white border border-orange-100 rounded-2xl p-3 flex flex-col items-center">
                        <img
                          src={checkout.qrDataUrl}
                          alt={`Scan to pay ₹${checkout.amountInr}`}
                          className="w-36 h-36 object-contain rounded-xl"
                        />
                        <p className="text-[10px] text-stone-500 font-semibold mt-1">
                          {t(`Scan QR · ₹${checkout.amountInr} · Auto-fills Ref ${checkout.orderRef || ''}`, `QR स्कैन करें · ₹${checkout.amountInr} · कोई UTR ज़रूरी नहीं`)}
                        </p>
                      </div>
                    )}

                    {upiDeepLink && (
                      <a
                        href={upiDeepLink}
                        className="flex items-center justify-center gap-2 w-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-sm font-bold py-3 rounded-xl transition-colors shadow-sm"
                      >
                        <ExternalLink className="w-4 h-4" /> {t(`Pay ₹${checkout.amountInr} with UPI App`, `UPI ऐप से ₹${checkout.amountInr} भरें`)}
                      </a>
                    )}
                    <div className="flex items-center justify-between bg-white border border-orange-100 rounded-xl px-3 py-2">
                      <span className="text-xs font-mono font-semibold text-stone-700 truncate">{checkout.upiId}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(checkout.upiId!)
                          toast.success(t('UPI ID copied!', 'UPI ID कॉपी हो गई!'))
                        }}
                        className="text-xs font-bold text-[#c2410c] flex items-center gap-1 flex-shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" /> {t('Copy', 'कॉपी')}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => logUpgradeRequest('upi', false)}
                    disabled={submittingRequest}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-3.5 rounded-2xl transition-colors flex items-center justify-center gap-2 shadow-md shadow-emerald-200/70 disabled:opacity-60"
                  >
                    {submittingRequest && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t("I've Completed Payment ✅", 'मैंने भुगतान कर दिया है ✅')}
                  </button>
                  <p className="text-[11px] text-center text-stone-500 -mt-1">
                    {t('Unlocks 24h access right away — no UTR typing needed. Admin confirms your credit against Ref.', 'UTR लिखे बिना तुरंत एक्सेस शुरू होगा — एडमिन Ref से मिलान कर पक्का करेगा।')}
                  </p>

                  <div>
                    <input
                      value={utr}
                      onChange={e => setUtr(e.target.value)}
                      placeholder={t('Optional: Last 4 digits / UTR (only if paid from family phone)', 'वैकल्पिक: UTR या अंतिम 4 अंक (यदि दूसरे फ़ोन से भरा हो)')}
                      className="w-full bg-[#fffaf6] border border-orange-100 rounded-xl px-3 py-2 text-xs outline-none focus:border-[#c2410c]"
                    />
                  </div>
                </>
              ) : (
                /* Single Clear Primary Action Path (Zero confusion before payment gateway keys are added) */
                <div className="space-y-4">
                  <div className="bg-[#fffaf6] border border-orange-100 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs text-stone-600">
                      <span>{t('Selected Plan', 'चुना गया प्लान')}</span>
                      <span className="font-bold text-[#431407]">{checkout.plan.toUpperCase()} ({checkout.months} {t('mo', 'माह')})</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-stone-600">
                      <span>{t('Payable Amount', 'कुल राशि')}</span>
                      <span className="font-black text-base text-[#c2410c]">₹{checkout.amountInr}</span>
                    </div>
                    <p className="text-[11px] text-stone-500 pt-2 border-t border-orange-100/70">
                      {t(
                        'Tap below to receive our instant UPI QR on WhatsApp and get your account upgraded in minutes.',
                        'नीचे क्लिक करें — आपको WhatsApp पर तुरंत UPI QR मिलेगा और कुछ ही मिनटों में प्लान सक्रिय हो जाएगा।'
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => logUpgradeRequest('upi', true)}
                    disabled={submittingRequest}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-3.5 rounded-2xl transition-colors flex items-center justify-center gap-2 shadow-md shadow-emerald-200/70 disabled:opacity-60"
                  >
                    {submittingRequest ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MessageCircle className="w-4 h-4" />
                    )}
                    {t(`Pay ₹${checkout.amountInr} & Activate on WhatsApp →`, `₹${checkout.amountInr} भरें व WhatsApp पर चालू करें →`)}
                  </button>
                </div>
              )}

              {requestSent && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-800 font-semibold text-center">
                  ✅ {t('Request logged! Our team activates verified upgrades right away.', 'अनुरोध दर्ज हो गया! टीम जल्द ही आपका प्लान सक्रिय कर देगी।')}
                </div>
              )}

              {trialMissingInfo && (
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 text-xs text-[#7c2d12] space-y-2">
                  <p className="font-bold flex items-center gap-1.5">
                    <Gift className="w-4 h-4 text-[#c2410c]" />
                    {t(
                      `Your profile is ${trialMissingInfo.pct}% complete. Reach 80% + photo to auto-unlock 7-Day Free Silver!`,
                      `आपकी प्रोफ़ाइल ${trialMissingInfo.pct}% पूर्ण है। 80% + फोटो पूरा करते ही 7-दिन का Silver ट्रायल अपने-आप सक्रिय होगा!`
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => { setCheckout(null); router.push('/profile/edit') }}
                    className="w-full bg-[#c2410c] text-white font-bold py-2 rounded-lg"
                  >
                    {t(`Add ${trialMissingInfo.missing.slice(0, 3).join(', ')} →`, 'प्रोफ़ाइल पूरी करें →')}
                  </button>
                </div>
              )}

              {checkout.plan === 'silver' && !trialUsed && (
                <button
                  type="button"
                  onClick={() => logUpgradeRequest('trial', false)}
                  disabled={submittingRequest}
                  className="w-full text-center text-xs font-bold text-[#9a3412] hover:text-[#c2410c] py-1.5 transition-colors disabled:opacity-50"
                >
                  🎁 {t('Not sure yet? Unlock 7-Day Free Silver Trial →', 'पहले जांचना है? 7-दिन का मुफ्त Silver ट्रायल पाएं →')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="hidden md:block">
        <Footer />
      </div>
    </div>
  )
}

export default function PremiumPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[#fffaf6] flex items-center justify-center">
        <div className="w-10 h-10 border-2 border-orange-200 border-t-[#c2410c] rounded-full animate-spin" />
      </div>
    }>
      <PremiumContent />
    </Suspense>
  )
}
