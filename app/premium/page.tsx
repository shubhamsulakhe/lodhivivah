'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import { useLang } from '@/components/LanguageProvider'
import {
  BILLING_DISCOUNTS,
  BillingMonths,
  getPlanAmountInr,
  PaidPlanId,
  PLAN_PRICING,
  WEDLY_WHATSAPP_NUMBER,
} from '@/lib/pricing'
import {
  Check, Crown, Phone, MessageCircle, Eye, Heart, Star, Zap,
  ShieldCheck, Sparkles, X, Loader2, Copy, ExternalLink, FileCheck2
} from 'lucide-react'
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
  keyId?: string
  orderId?: string
  amountPaise?: number
  upiId?: string | null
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
    color: 'bg-white',
    border: 'border-[#c2410c]',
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
    color: 'bg-gradient-to-b from-[#431407] to-[#7c2d12]',
    border: 'border-[#431407]',
    dark: true,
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
  const { lang, t } = useLang()

  const [months, setMonths] = useState<BillingMonths>(3)
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null)
  const [currentPlan, setCurrentPlan] = useState<string>('free')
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
        .select('plan, is_premium, name')
        .eq('user_id', session.user.id)
        .maybeSingle()
      if (prof) {
        setCurrentPlan(prof.is_premium ? prof.plan : 'free')
        setProfileName(prof.name || '')
      }
    }
    loadUserPlan()
  }, [])

  // Auto-open highlighted plan when coming from /profiles or upgrade nudge
  useEffect(() => {
    const requested = searchParams.get('plan')
    if (requested === 'silver' || requested === 'gold') {
      // Highlight selection cleanly via scroll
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
        setCheckout({
          plan: planId,
          months,
          mode: 'manual_upi',
          amountInr: data.amountInr,
          upiId: data.upiId || null,
          email: data.email || session.user.email || '',
        })
      }
    } catch (e: any) {
      toast.error(e.message || t('Something went wrong', 'कुछ गड़बड़ हुई'))
    } finally {
      setLoadingPlan(null)
    }
  }

  async function submitManualUpgrade(requestType: 'upi' | 'trial') {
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
          utr,
          type: requestType,
        }),
      })

      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        throw new Error(d?.error || 'Could not submit request')
      }

      setRequestSent(true)
      toast.success(
        requestType === 'trial'
          ? t('7-day Silver trial requested! Admin notified 🔔', '7-दिन का Silver ट्रायल अनुरोध भेज दिया गया! 🔔')
          : t('Upgrade request submitted! Team notified 🔔', 'अपग्रेड अनुरोध भेज दिया गया! टीम को सूचना मिल गई है 🔔'),
        { duration: 5000 }
      )
    } catch (e: any) {
      toast.error(e.message || t('Request failed', 'अनुरोध विफल रहा'))
    } finally {
      setSubmittingRequest(false)
    }
  }

  const upiDeepLink = checkout?.upiId
    ? `upi://pay?pa=${encodeURIComponent(checkout.upiId)}&pn=Wedly&am=${checkout.amountInr}&cu=INR&tn=${encodeURIComponent(`Wedly ${checkout.plan} ${checkout.months}m`)}`
    : null

  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />
      <div className="pt-20 pb-28 md:pb-16 px-4 sm:px-8">

        {/* Header */}
        <div className="text-center max-w-2xl mx-auto pt-8 pb-6 sm:py-10">
          <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200
                          px-4 py-1.5 rounded-full mb-4">
            <Crown className="w-4 h-4 text-[#c2410c] fill-orange-400" />
            <span className="text-xs font-bold text-[#9a3412]">{t('Wedly Membership Plans', 'Wedly प्रीमियम प्लान')}</span>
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
              'Creating your profile, Gotra check, PNG biodata card & events are always free. Upgrade only when you want direct phone numbers or voice calls.',
              'प्रोफ़ाइल बनाना, गोत्र जाँच, बायोडाटा कार्ड और सम्मेलन हमेशा मुफ्त हैं। मोबाइल नंबर या वॉइस कॉल के लिए प्लान चुनें।'
            )}
          </p>

          {/* Billing cycle switcher */}
          <div className="mt-7 inline-flex items-center bg-white border border-orange-200 rounded-2xl p-1 shadow-sm gap-1">
            {([1, 3, 6] as BillingMonths[]).map((m) => {
              const info = BILLING_DISCOUNTS[m]
              const active = months === m
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMonths(m)}
                  className={`px-3.5 sm:px-5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5
                    ${active
                      ? 'bg-[#c2410c] text-white shadow-sm'
                      : 'text-stone-600 hover:text-[#7c2d12]'}`}
                >
                  <span>{t(info.labelEn, info.labelHi)}</span>
                  {info.tagEn && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-extrabold
                      ${active ? 'bg-white/20 text-white' : 'bg-emerald-50 text-emerald-700'}`}>
                      {t(info.tagEn, info.tagHi!)}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Plan cards */}
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {PLANS.map(plan => {
            const isFree = plan.id === 'free'
            const isActivePlan = currentPlan === plan.id
            const totalInr = isFree ? 0 : getPlanAmountInr(plan.id, months)
            const monthlyEquiv = isFree ? 0 : Math.round(totalInr / months)

            return (
              <div
                key={plan.id}
                id={`plan-${plan.id}`}
                className={`${plan.color} ${plan.dark ? '' : 'border-2'} ${plan.border}
                            rounded-3xl overflow-hidden transition-all duration-300
                            hover:shadow-xl md:hover:-translate-y-1 flex flex-col
                            ${plan.highlight ? 'shadow-lg shadow-orange-100' : ''}`}
              >
                {plan.badge && (
                  <div className={`text-center py-2 text-[11px] font-bold tracking-wide
                    ${plan.dark ? 'bg-white/10 text-amber-300' : 'bg-[#c2410c] text-white'}`}>
                    ✦ {t(plan.badge, plan.badgeHi)}
                  </div>
                )}

                <div className={`p-6 flex-1 flex flex-col ${!plan.badge ? 'pt-7' : ''}`}>
                  <div className="flex items-center justify-between mb-1">
                    <span className={`text-[11px] font-bold uppercase tracking-widest
                      ${plan.dark ? 'text-orange-300' : 'text-[#c2410c]'}`}>
                      {plan.name} · {plan.hindi}
                    </span>
                    {isActivePlan && (
                      <span className="text-[10px] font-bold bg-emerald-500 text-white px-2 py-0.5 rounded-full">
                        {t('Active ✓', 'सक्रिय ✓')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-end gap-1.5 mb-1">
                    <span className={`text-4xl font-black ${plan.dark ? 'text-white' : 'text-[#431407]'}`}
                      style={{ fontFamily: 'Georgia,serif' }}>
                      ₹{totalInr}
                    </span>
                    <span className={`text-sm pb-1 ${plan.dark ? 'text-orange-200/70' : 'text-stone-400'}`}>
                      {isFree
                        ? t('forever', 'हमेशा मुफ्त')
                        : t(`/ ${months} mo`, `/ ${months} माह`)}
                    </span>
                  </div>
                  {!isFree && months > 1 ? (
                    <p className={`text-[11px] mb-5 ${plan.dark ? 'text-amber-300/80' : 'text-emerald-700 font-semibold'}`}>
                      {t(`Only ₹${monthlyEquiv}/month · Save ₹${PLAN_PRICING[plan.id][1] * months - totalInr}`, `केवल ₹${monthlyEquiv}/माह · ₹${PLAN_PRICING[plan.id][1] * months - totalInr} बचत`)}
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
                        : plan.dark
                          ? 'bg-orange-500 hover:bg-orange-400 text-white shadow-lg shadow-black/20'
                          : plan.highlight
                            ? 'bg-[#c2410c] hover:bg-[#9a3412] text-white shadow-md shadow-orange-200'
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
            {t('No auto-renewal trap', 'कोई छिपा ऑटो-पे नहीं')}
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <Crown className="w-4 h-4 text-amber-500" />
            {t('100% manual profile verification', '100% सत्यापित परिवार')}
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <Phone className="w-4 h-4 text-[#c2410c]" />
            {t('UPI, Card & Family Support', 'UPI व सीधी सहायता')}
          </span>
        </div>

        {/* FAQ strip */}
        <div className="max-w-2xl mx-auto mt-12">
          <h2 className="text-xl font-black text-[#431407] text-center mb-6"
            style={{ fontFamily: 'Georgia,serif' }}>
            {t('Common Questions', 'सामान्य प्रश्न')}
          </h2>
          <div className="space-y-3">
            {[
              {
                q: t('How does payment & activation work?', 'पेमेंट और प्लान चालू कैसे होता है?'),
                a: t(
                  'Choose Silver or Gold above, pick 1, 3, or 6 months, and complete payment via UPI / Razorpay or submit your transaction ID. Your plan activates immediately upon verification.',
                  'ऊपर Silver या Gold चुनें, 1/3/6 माह की अवधि चुनें और UPI / ऑनलाइन पेमेंट पूरा करें। सत्यापन होते ही आपका प्लान चालू हो जाएगा।'
                ),
              },
              {
                q: t('Can I try Silver before paying?', 'क्या पहले Silver प्लान का ट्रायल मिल सकता है?'),
                a: t(
                  'Yes! Tap Silver above and click "Request 7-Day Free Trial" inside the checkout sheet — our team activates trials for genuine verified profiles.',
                  'हाँ! ऊपर Silver चुनकर चेकआउट बॉक्स में "7-दिन का मुफ्त ट्रायल" का अनुरोध भेज सकते हैं।'
                ),
              },
              {
                q: t('Is my contact number private?', 'क्या मेरा मोबाइल नंबर सुरक्षित रहता है?'),
                a: t(
                  'Yes. Your contact number is never shown publicly and can only be viewed after mutual interest acceptance by verified Silver/Gold members.',
                  'हाँ। आपका मोबाइल नंबर सार्वजनिक नहीं दिखता — केवल दोनों पक्षों की सहमति और Silver/Gold सदस्यता पर ही दिखता है।'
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

      {/* Checkout / UPI & Trial Modal */}
      {checkout && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCheckout(null)}
        >
          <div
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-orange-100 shadow-2xl overflow-hidden pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-[#5c1d0c] to-[#c2410c] px-5 py-4 flex items-center justify-between text-white">
              <div>
                <p className="text-xs text-orange-200 font-semibold uppercase tracking-wide">
                  {t('Wedly Membership', 'Wedly प्रीमियम')}
                </p>
                <h3 className="text-lg font-black" style={{ fontFamily: 'Georgia,serif' }}>
                  {checkout.plan.toUpperCase()} · {checkout.months} {t('Month(s)', 'माह')} — ₹{checkout.amountInr}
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
              {checkout.upiId && (
                <div className="bg-[#fffaf6] border border-orange-200 rounded-2xl p-4 space-y-2.5">
                  <p className="text-xs font-bold text-[#431407]">{t('Pay directly via UPI (₹0 fee)', 'UPI से सीधा भुगतान करें')}</p>
                  <div className="flex items-center justify-between bg-white border border-orange-100 rounded-xl px-3 py-2">
                    <span className="text-xs font-mono font-semibold text-stone-800 truncate">{checkout.upiId}</span>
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
                  {upiDeepLink && (
                    <a
                      href={upiDeepLink}
                      className="flex items-center justify-center gap-2 w-full bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold py-2.5 rounded-xl transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> {t(`Pay ₹${checkout.amountInr} with UPI App`, `UPI ऐप से ₹${checkout.amountInr} भरें`)}
                    </a>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-600 mb-1.5">
                  {t('UPI / Transaction Reference (Optional if paying on WhatsApp)', 'UPI ट्रांज़ैक्शन नंबर / UTR (वैकल्पिक)')}
                </label>
                <input
                  value={utr}
                  onChange={e => setUtr(e.target.value)}
                  placeholder={t('e.g. 432198765432', 'जैसे: 432198765432')}
                  className="w-full bg-[#fffaf6] border border-orange-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#c2410c]"
                />
              </div>

              {requestSent && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-800 font-medium">
                  ✅ {t('Request logged! You can also send a quick message on WhatsApp below for instant activation.', 'अनुरोध दर्ज हो गया! तुरंत सक्रिय करने के लिए नीचे WhatsApp पर भी संदेश भेज सकते हैं।')}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => submitManualUpgrade('upi')}
                  disabled={submittingRequest}
                  className="w-full bg-[#c2410c] hover:bg-[#9a3412] text-white font-bold text-sm py-3 rounded-2xl transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {submittingRequest && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('Notify Team & Request Activation', 'एक्टिवेशन के लिए अनुरोध भेजें')}
                </button>

                <a
                  href={`https://wa.me/${WEDLY_WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    `Namaste! I want to activate Wedly ${checkout.plan.toUpperCase()} (${checkout.months} month(s) - ₹${checkout.amountInr}). Account: ${checkout.email || profileName}${utr ? ` | UTR: ${utr}` : ''}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm py-3 rounded-2xl transition-colors flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  {t('Complete / Confirm on WhatsApp', 'WhatsApp पर भुगतान व पुष्टि करें')}
                </a>

                {checkout.plan === 'silver' && (
                  <button
                    type="button"
                    onClick={() => submitManualUpgrade('trial')}
                    disabled={submittingRequest}
                    className="w-full bg-orange-50 hover:bg-orange-100 text-[#9a3412] border border-orange-200 font-bold text-xs py-2.5 rounded-xl transition-colors"
                  >
                    🎁 {t('Want to test first? Request 7-Day Free Silver Trial', 'पहले जांचना चाहते हैं? 7-दिन का मुफ्त ट्रायल मांगें')}
                  </button>
                )}
              </div>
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
