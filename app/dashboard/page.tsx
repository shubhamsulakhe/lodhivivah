'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { Notifications } from '@/lib/notifications'
import { computeProfileCompleteness, getEffectivePlan } from '@/lib/subscriptions'
import { ACTIVE_PROMO, PLAN_PRICING } from '@/lib/pricing'
import { computeMatchInsight } from '@/lib/matchScore'
import { isPushSupported, hasActivePushSubscription, subscribeToPush, getPushErrorMessage } from '@/lib/pushClient'
import { useLang } from '@/components/LanguageProvider'
import { useOnlineUsers } from '@/components/PresenceProvider'
import MatchCardDeck, { DeckMatchItem } from '@/components/MatchCardDeck'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Link from 'next/link'
import {
  Heart, CheckCircle, Crown, Edit,
  AlertCircle, Users, ArrowRight, Clock,
  MessageCircle, Sparkles, Check, X,
  BellRing, CalendarHeart, ShieldCheck, Download,
  Search, ChevronRight, Layers, LayoutGrid
} from 'lucide-react'
import { getAge } from '@/lib/utils'
import toast from 'react-hot-toast'

type WorkspaceTab = 'matches' | 'received' | 'sent' | 'chats'

function DashboardContent() {
  const router = useRouter()
  const params = useSearchParams()
  const { lang, t } = useLang()
  const onlineUsers = useOnlineUsers()

  const [profile, setProfile] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [interests, setInterests] = useState<any[]>([])
  const [sent, setSent] = useState<any[]>([])
  const [chats, setChats] = useState<any[]>([])
  const [chatByPartner, setChatByPartner] = useState<Record<string, string>>({})
  const [recommended, setRecommended] = useState<any[]>([])
  const [sentIds, setSentIds] = useState<Set<string>>(new Set())
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('matches')
  const [matchView, setMatchView] = useState<'deck' | 'grid'>('deck')
  const [receivedView, setReceivedView] = useState<'deck' | 'list'>('deck')
  const [showPushCard, setShowPushCard] = useState(false)
  const [enablingPush, setEnablingPush] = useState(false)

  useEffect(() => {
    if (params.get('new')) {
      toast.success(t('Profile submitted! Under review 🎉', 'प्रोफ़ाइल सबमिट हो गई! जाँच में है 🎉'), { duration: 5000 })
    } else if (params.get('claimed')) {
      toast.success(t('🎊 Sammelan profile activated! Swipe matches below.', '🎊 सम्मेलन प्रोफ़ाइल सक्रिय हो गई! नीचे रिश्ते देखें।'), { duration: 5500 })
    }
    loadData()
    if (isPushSupported()) {
      hasActivePushSubscription().then(active => {
        if (!active && Notification.permission !== 'denied') setShowPushCard(true)
      })
    }
  }, [])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }
    const { data: prof } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle()
    if (!prof) { router.push('/onboard'); return }
    setProfile(prof)
    setLoading(false)

    // Non-blocking subscription lifecycle check (auto-expire overdue, milestone 7-day trial, heartbeat)
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session?.access_token) return
      try {
        const res = await fetch('/api/subscriptions/sync', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.access_token}` },
        })
        if (!res.ok) return
        const sync = await res.json()
        if (sync.trialGranted) {
          toast.success(t('🎁 80%+ Profile Complete! 7-Day Free Silver Unlocked!', '🎁 80%+ प्रोफ़ाइल पूर्ण! 7-दिन का मुफ्त Silver सक्रिय हो गया!'), { duration: 6000 })
          const { data: refreshed } = await supabase.from('profiles').select('*').eq('id', prof.id).maybeSingle()
          if (refreshed) setProfile(refreshed)
        } else if (sync.expiredNow) {
          toast(t('Your Silver trial ended — profile is back on Free plan.', 'आपका Silver ट्रायल समाप्त हो गया — प्रोफ़ाइल Free प्लान पर है।'), { icon: '⏳' })
          const { data: refreshed } = await supabase.from('profiles').select('*').eq('id', prof.id).maybeSingle()
          if (refreshed) setProfile(refreshed)
        }
      } catch {}
    })

    const [{ data: recv }, { data: sentData }, { data: chatData }] = await Promise.all([
      supabase.from('interests')
        .select('*, sender:sender_id(id,name,photo_url,education,city,state,date_of_birth,gender,community,occupation,plan,gotra)')
        .eq('receiver_id', prof.id).order('created_at', { ascending: false }).limit(25),
      supabase.from('interests')
        .select('*, receiver:receiver_id(id,name,photo_url,education,city,date_of_birth,gender,community,occupation)')
        .eq('sender_id', prof.id).order('created_at', { ascending: false }).limit(25),
      supabase.from('chats')
        .select('id,user1_id,user2_id,last_message,last_message_at')
        .or(`user1_id.eq.${prof.id},user2_id.eq.${prof.id}`)
        .order('last_message_at', { ascending: false }).limit(12),
    ])

    const recvList = recv || []
    const sentList = sentData || []
    const rawChats = chatData || []

    setInterests(recvList)
    setSent(sentList)
    setSentIds(new Set(sentList.filter((s: any) => s.status !== 'rejected').map((s: any) => s.receiver_id)))

    const partnerMap: Record<string, string> = {}
    const partnerIds = Array.from(new Set(rawChats.map((c: any) => {
      const otherId = c.user1_id === prof.id ? c.user2_id : c.user1_id
      if (otherId) partnerMap[otherId] = c.id
      return otherId
    }).filter(Boolean)))
    setChatByPartner(partnerMap)

    if (partnerIds.length > 0) {
      const { data: partners } = await supabase
        .from('profiles')
        .select('id,name,photo_url,city,gender,date_of_birth,occupation')
        .in('id', partnerIds)
      const byId = new Map((partners || []).map((p: any) => [p.id, p]))
      setChats(rawChats.map((c: any) => {
        const otherId = c.user1_id === prof.id ? c.user2_id : c.user1_id
        return { ...c, partnerId: otherId, partner: byId.get(otherId) || null }
      }))
    } else {
      setChats([])
    }

    const oppositeGender = prof.gender === 'male' ? 'female' : 'male'
    let recQuery = supabase
      .from('profiles')
      .select('id,name,photo_url,date_of_birth,city,state,education,occupation,gotra,community,is_premium,plan,gender,completeness')
      .eq('status', 'approved')
      .eq('gender', oppositeGender)
      .neq('user_id', user.id)
      .order('is_premium', { ascending: false })
      .order('completeness', { ascending: false })
      .limit(16)

    if (prof.plan !== 'gold' && prof.community) {
      recQuery = recQuery.eq('community', prof.community)
    }

    const { data: recProfiles } = await recQuery
    if (recProfiles) {
      const scored = recProfiles
        .map(p => ({ ...p, _insight: computeMatchInsight(prof, p) }))
        .sort((a, b) => b._insight.score - a._insight.score)
        .slice(0, 12)
      setRecommended(scored)
    }
  }

  async function enablePhoneAlerts() {
    setEnablingPush(true)
    const res = await subscribeToPush()
    setEnablingPush(false)
    if (res.ok) {
      setShowPushCard(false)
      toast.success(t('Phone notifications enabled! 🔔', 'फोन नोटिफिकेशन चालू हो गए! 🔔'))
    } else {
      if (res.reason === 'denied') setShowPushCard(false)
      toast.error(getPushErrorMessage(res, lang), { duration: 5000 })
    }
  }

  async function respondToInterest(interestId: string, status: 'accepted' | 'rejected', senderId?: string): Promise<boolean> {
    setSendingId(senderId || interestId)
    try {
      const { error } = await supabase.from('interests').update({ status }).eq('id', interestId)
      if (error) {
        toast.error(t('Error occurred', 'कुछ गड़बड़ हुई'))
        return false
      }
      toast.success(status === 'accepted' ? t('Interest Accepted! 💝', 'प्रस्ताव स्वीकार हुआ! 💝') : t('Interest Declined', 'प्रस्ताव अस्वीकार किया'))

      if (status === 'accepted' && senderId && profile) {
        const { data: existing } = await supabase.from('chats').select('id')
          .or(`and(user1_id.eq.${profile.id},user2_id.eq.${senderId}),and(user1_id.eq.${senderId},user2_id.eq.${profile.id})`)
          .maybeSingle()
        if (!existing) {
          const { data: chatData, error: chatErr } = await supabase.from('chats').insert({
            user1_id: profile.id, user2_id: senderId,
            last_message_at: new Date().toISOString(),
          }).select('id').single()

          if (!chatErr) toast.success(t('💬 Chat unlocked! Say hello now.', '💬 चैट खुल गई! नमस्ते कहें।'), { duration: 4000 })
          await Notifications.interestAccepted(senderId, profile.name, chatData?.id || '')
        }
      }
      await loadData()
      return true
    } finally {
      setSendingId(null)
    }
  }

  async function sendQuickInterest(receiverId: string): Promise<boolean> {
    if (!profile || sendingId) return false
    if (sentIds.has(receiverId)) return true
    const plan = profile?.plan || 'free'
    const isSilver = plan === 'silver' || plan === 'gold'
    if (!isSilver && sentIds.size >= 2) {
      toast.error(t('Free limit reached (2/day) — upgrade for unlimited interests.', 'मुफ्त सीमा पूरी! असीमित प्रस्ताव के लिए Silver लें।'))
      router.push('/premium?plan=silver')
      return false
    }
    setSendingId(receiverId)
    try {
      const { error } = await supabase.from('interests').insert({
        sender_id: profile.id, receiver_id: receiverId, status: 'pending'
      })
      if (error) throw error
      setSentIds(prev => new Set(Array.from(prev).concat(receiverId)))
      toast.success(t('Interest sent! 💝', 'प्रस्ताव भेजा गया! 💝'))
      await Notifications.interestReceived(receiverId, profile.name, profile.id)
      loadData()
      return true
    } catch (e: any) {
      if (e?.message?.includes('unique')) {
        toast.error(t('Interest already sent', 'प्रस्ताव पहले ही भेजा जा चुका है'))
        return true
      }
      toast.error(t('Could not send interest', 'प्रस्ताव भेजने में समस्या आई'))
      return false
    } finally {
      setSendingId(null)
    }
  }

  function getCompleteness() {
    if (!profile) return { pct: 0, missing: [] as string[] }
    const checks: [string, string, string][] = [
      ['photo_url', 'Photo', 'फोटो'],
      ['gotra', 'Gotra', 'गोत्र'],
      ['education', 'Education', 'शिक्षा'],
      ['occupation', 'Job', 'व्यवसाय'],
      ['about_me', 'Bio', 'परिचय'],
      ['city', 'City', 'शहर'],
      ['father_name', 'Family', 'परिवार'],
      ['date_of_birth', 'DOB', 'जन्मतिथि'],
    ]
    const done = checks.filter(([k]) => Boolean(profile[k] && String(profile[k]).trim() !== ''))
    const missing = checks.filter(([k]) => !profile[k] || String(profile[k]).trim() === '').map(([, en, hi]) => t(en, hi))
    return {
      pct: Math.round((done.length / checks.length) * 100),
      missing,
    }
  }

  function getAvatarStyle(gender: string) {
    if (gender === 'female') return { background: '#fce7f3', color: '#9d174d' }
    return { background: '#ffedd5', color: '#9a3412' }
  }

  if (loading) return (
    <><Navbar />
      <div className="min-h-screen flex items-center justify-center pt-20 bg-[#fffaf6]">
        <div className="w-10 h-10 border-2 border-orange-200 border-t-[#c2410c] rounded-full animate-spin" />
      </div></>
  )

  const { pct: completeness, missing: missingFields } = computeProfileCompleteness(profile, lang)
  const effectivePlan = getEffectivePlan(profile)
  const pendingReceived = interests.filter(i => i.status === 'pending')
  const acceptedCount = interests.filter(i => i.status === 'accepted').length + sent.filter(i => i.status === 'accepted').length

  const matchDeckItems: DeckMatchItem[] = recommended.map(p => ({
    id: p.id,
    name: p.name,
    photo_url: p.photo_url,
    gender: p.gender,
    date_of_birth: p.date_of_birth,
    city: p.city,
    state: p.state,
    occupation: p.occupation,
    education: p.education,
    community: p.community,
    plan: p.plan,
    score: p._insight?.score,
    gotraSafe: p._insight?.gotraSafe,
    chatId: chatByPartner[p.id] || null,
    isSent: sentIds.has(p.id),
  }))

  const receivedDeckItems: DeckMatchItem[] = pendingReceived
    .filter(item => Boolean(item.sender))
    .map(item => {
      const s = item.sender
      const ins = computeMatchInsight(profile, s)
      return {
        id: s.id,
        interestId: item.id,
        name: s.name,
        photo_url: s.photo_url,
        gender: s.gender,
        date_of_birth: s.date_of_birth,
        city: s.city,
        state: s.state,
        occupation: s.occupation,
        education: s.education,
        community: s.community,
        plan: s.plan,
        score: ins.score,
        gotraSafe: ins.gotraSafe,
      }
    })

  return (
    <div className="min-h-screen bg-[#fffaf6] pb-24 md:pb-10">
      <Navbar />

      {/* Luminous Warm Ivory-Peach Identity Header (replaces heavy dark banner) */}
      <div className="pt-16 bg-gradient-to-b from-[#fff1e6] via-[#fff7f0] to-[#fffaf6] relative overflow-hidden">
        <div
          className="absolute -top-24 -right-24 w-72 h-72 rounded-full pointer-events-none opacity-55"
          style={{ background: 'radial-gradient(circle, rgba(251,146,60,0.22) 0%, transparent 70%)' }}
        />

        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-2 relative z-10">
          <div className="bg-white/95 backdrop-blur-sm rounded-3xl border border-orange-200/75 shadow-sm p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Avatar + Name + Badges */}
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border-2 border-orange-200 shadow-sm flex-shrink-0 bg-orange-50">
                  {profile.photo_url ? (
                    <img src={profile.photo_url} className="w-full h-full object-cover block" alt={profile.name} />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center text-2xl font-black text-[#c2410c]"
                      style={{ fontFamily: 'Georgia,serif' }}
                    >
                      {profile.name?.charAt(0)}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[#c2410c] text-[11px] font-bold tracking-wide uppercase">
                    {t('Namaste,', 'नमस्ते,')}
                  </p>
                  <h1 className="text-[#431407] font-black text-lg sm:text-2xl truncate leading-tight" style={{ fontFamily: 'Georgia,serif' }}>
                    {profile.name}
                  </h1>
                  <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                    {effectivePlan.isPremium ? (
                      <span className="inline-flex items-center gap-1 bg-amber-100 border border-amber-300 text-amber-900 text-[10px] sm:text-xs font-extrabold px-2.5 py-0.5 rounded-full">
                        <Crown className="w-3 h-3 fill-amber-500 text-amber-700" />
                        {effectivePlan.isTrial
                          ? `${effectivePlan.plan.toUpperCase()} TRIAL${effectivePlan.daysLeft !== null ? ` · ${effectivePlan.daysLeft}d` : ''}`
                          : effectivePlan.plan.toUpperCase()}
                      </span>
                    ) : (
                      <Link href="/premium"
                        className="inline-flex items-center gap-1 bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#c2410c] text-[10px] sm:text-xs font-extrabold px-2.5 py-0.5 rounded-full transition-colors">
                        <Crown className="w-3 h-3" /> {effectivePlan.isExpired ? t('Trial Ended · Renew', 'समाप्त · अपग्रेड') : t('Free · Upgrade', 'मुफ्त · अपग्रेड')}
                      </Link>
                    )}
                    <span className={`text-[10px] sm:text-xs px-2.5 py-0.5 rounded-full font-bold
                      ${profile.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : profile.status === 'pending' ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-red-50 text-red-700 border border-red-200'}`}>
                      {profile.status === 'approved' ? t('✓ Verified', '✓ सत्यापित')
                        : profile.status === 'pending' ? t('⏳ Under Review', '⏳ समीक्षा में')
                          : t('✗ Action Needed', '✗ सुधार आवश्यक')}
                    </span>
                    {profile.sammelan_verified && (
                      <span className="text-[10px] sm:text-xs px-2.5 py-0.5 rounded-full font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        🎊 {t('Sammelan', 'सम्मेलन')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Clean non-overlapping action buttons */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <a
                  href={`/api/biodata-card/${profile.id}`}
                  download={`${profile.name?.replace(/\s+/g, '-') || 'wedly'}-biodata.png`}
                  title={t('Download Biodata Card', 'बायोडाटा कार्ड डाउनलोड')}
                  className="inline-flex items-center gap-1.5 bg-[#fffaf6] hover:bg-orange-50 text-[#7c2d12]
                             text-xs font-bold px-3 py-2.5 rounded-xl border border-orange-200 transition-colors"
                >
                  <Download className="w-4 h-4 text-[#c2410c]" />
                  <span className="hidden sm:inline">{t('Biodata Card', 'बायोडाटा कार्ड')}</span>
                </a>
                <Link href="/profile/edit"
                  className="inline-flex items-center gap-1.5 bg-[#c2410c] hover:bg-[#9a3412] text-white
                             text-xs font-bold px-3.5 py-2.5 rounded-xl transition-colors shadow-sm shadow-orange-200">
                  <Edit className="w-4 h-4" />
                  <span>{t('Edit', 'सुधारें')}</span>
                </Link>
              </div>
            </div>

            {/* Slim Profile Completeness Progress Strip */}
            {completeness < 100 && (
              <Link href="/profile/edit"
                className="mt-3.5 pt-3 border-t border-orange-100/80 flex items-center gap-3 group">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-[#7c2d12] font-semibold truncate">
                      {!effectivePlan.isPremium && !profile?.trial_used_at && !effectivePlan.isExpired
                        ? t(`Profile ${completeness}% — Reach 80% + photo for 7-Day Free Silver 🎁`,
                            `प्रोफ़ाइल ${completeness}% — 80% + फोटो पर 7-दिन मुफ्त Silver पाएं 🎁`)
                        : t(`Profile ${completeness}% — Add ${missingFields.slice(0, 2).join(', ')} for 3x views`,
                            `प्रोफ़ाइल ${completeness}% — बेहतर रिस्पॉन्स के लिए ${missingFields.slice(0, 2).join(', ')} जोड़ें`)}
                    </span>
                    <span className="text-[#c2410c] font-extrabold ml-2 flex-shrink-0 group-hover:translate-x-0.5 transition-transform">
                      {t('Finish →', 'पूरा करें →')}
                    </span>
                  </div>
                  <div className="h-1.5 bg-orange-100 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[#ea580c] to-amber-400 rounded-full transition-all duration-700"
                      style={{ width: `${completeness}%` }} />
                  </div>
                </div>
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 sm:py-4 space-y-4">

        {/* Status Alerts */}
        {profile.status === 'pending' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center gap-3 animate-fade-up">
            <Clock className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <p className="text-xs text-stone-700">
              <strong className="text-amber-900">{t('Under Review:', 'समीक्षा में:')}</strong>{' '}
              {t('We verify profiles within 24 hours so every family stays safe.', 'सुरक्षा के लिए 24 घंटे में प्रोफ़ाइल सत्यापित होकर लाइव होगी।')}
            </p>
          </div>
        )}
        {profile.status === 'rejected' && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 animate-fade-up">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
              <p className="text-xs text-red-800 font-medium truncate">
                {t('Please add a clear face photo & details to go live.', 'लाइव होने के लिए कृपया स्पष्ट फोटो और विवरण जोड़ें।')}
              </p>
            </div>
            <Link href="/profile/edit" className="text-xs font-bold bg-red-600 text-white px-3 py-1.5 rounded-lg flex-shrink-0">
              {t('Fix Now', 'सुधारें')}
            </Link>
          </div>
        )}

        {/* Push Opt-in Strip */}
        {showPushCard && (
          <div className="bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border border-orange-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm animate-fade-up">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#c2410c] text-white flex items-center justify-center flex-shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[#431407] truncate">
                  {t('Instant Match & Chat Alerts', 'नए रिश्ते व चैट के अलर्ट तुरंत पाएं')}
                </p>
                <p className="text-[11px] text-stone-500 truncate">
                  {t('Get notified right on your phone', 'सीधे फोन पर सूचना पाएं — बिल्कुल मुफ्त')}
                </p>
              </div>
            </div>
            <button
              onClick={enablePhoneAlerts}
              disabled={enablingPush}
              className="bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-3.5 py-2 rounded-xl flex-shrink-0 transition-colors disabled:opacity-60"
            >
              {enablingPush ? '…' : t('Turn On', 'चालू करें')}
            </button>
          </div>
        )}

        {/* Compact Incoming Interest Pill (jumps straight to Swipe Reply Deck without taking half a screen) */}
        {pendingReceived.length > 0 && activeTab !== 'received' && (
          <button
            type="button"
            onClick={() => { setActiveTab('received'); setReceivedView('deck') }}
            className="w-full bg-gradient-to-r from-rose-50 via-pink-50 to-orange-50 border border-pink-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-sm hover:border-pink-300 transition-all animate-fade-up text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-pink-500 animate-pulse flex-shrink-0" />
              <p className="text-xs sm:text-sm font-bold text-[#431407] truncate">
                {t(`${pendingReceived.length} family awaiting your reply`, `${pendingReceived.length} परिवार आपके जवाब की प्रतीक्षा में`)}
              </p>
            </div>
            <span className="bg-pink-600 text-white text-[11px] font-bold px-3 py-1 rounded-xl flex-shrink-0">
              {t('Swipe Reply →', 'तुरंत जवाब दें →')}
            </span>
          </button>
        )}

        {/* Interactive Segmented Control Bar */}
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {[
            { id: 'matches' as WorkspaceTab, icon: Sparkles, label: t('Matches', 'रिश्ते'), count: recommended.length, activeCls: 'border-[#c2410c] bg-[#c2410c] text-white shadow-md shadow-orange-200/70', iconCls: 'text-orange-600 bg-orange-50' },
            { id: 'received' as WorkspaceTab, icon: Heart, label: t('Received', 'आए प्रस्ताव'), count: interests.length, badge: pendingReceived.length, activeCls: 'border-pink-600 bg-pink-600 text-white shadow-md shadow-pink-200/70', iconCls: 'text-pink-600 bg-pink-50' },
            { id: 'sent' as WorkspaceTab, icon: Users, label: t('Sent', 'भेजे गए'), count: sent.length, activeCls: 'border-purple-600 bg-purple-600 text-white shadow-md shadow-purple-200/70', iconCls: 'text-purple-600 bg-purple-50' },
            { id: 'chats' as WorkspaceTab, icon: MessageCircle, label: t('Chats', 'चैट'), count: chats.length, activeCls: 'border-emerald-600 bg-emerald-600 text-white shadow-md shadow-emerald-200/70', iconCls: 'text-emerald-600 bg-emerald-50' },
          ].map(tabItem => {
            const Icon = tabItem.icon
            const isActive = activeTab === tabItem.id
            return (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setActiveTab(tabItem.id)}
                className={`relative rounded-2xl p-2.5 sm:p-3.5 border text-left transition-all duration-200 card-interactive
                  ${isActive
                    ? tabItem.activeCls
                    : 'bg-white border-orange-100 hover:border-orange-300 text-stone-800'}`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center flex-shrink-0
                    ${isActive ? 'bg-white/20 text-white' : tabItem.iconCls}`}>
                    <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <span className="text-base sm:text-xl font-black" style={{ fontFamily: 'Georgia,serif' }}>
                    {tabItem.count}
                  </span>
                </div>
                <div className={`text-[10px] sm:text-xs font-bold truncate ${isActive ? 'text-white/95' : 'text-stone-500'}`}>
                  {tabItem.label}
                </div>
                {tabItem.badge && tabItem.badge > 0 ? (
                  <span className={`absolute -top-1.5 -right-1 text-[9px] font-black px-1.5 py-0.5 rounded-full shadow-sm
                    ${isActive ? 'bg-white text-pink-600' : 'bg-pink-500 text-white'}`}>
                    {tabItem.badge}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        {/* Main Two-Column App Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">

          {/* LEFT (2 cols): Active Segmented Workspace */}
          <div className="lg:col-span-2 bg-white rounded-3xl border border-orange-100 shadow-sm overflow-hidden">

            {/* TAB 1: MATCHES — Interactive Swipe Deck or Compact Grid */}
            {activeTab === 'matches' && (
              <div className="p-4 sm:p-5 animate-fade-up">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div className="min-w-0">
                    <h2 className="font-black text-[#431407] text-base sm:text-lg flex items-center gap-2 truncate"
                      style={{ fontFamily: 'Georgia,serif' }}>
                      <Sparkles className="w-4 h-4 text-orange-500 flex-shrink-0" />
                      {t('Recommended For You', 'आपके लिए उपयुक्त रिश्ते')}
                    </h2>
                    <p className="text-[11px] text-stone-400 truncate">
                      {t('Swipe or tap ♥ to connect in 1 tap', 'पसंद के लिए दाएं स्वाइप करें या ♥ दबाएं')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <div className="inline-flex bg-[#fffaf6] border border-orange-100 rounded-xl p-0.5">
                      <button
                        type="button"
                        onClick={() => setMatchView('deck')}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors
                          ${matchView === 'deck' ? 'bg-[#c2410c] text-white shadow-sm' : 'text-stone-500 hover:text-stone-700'}`}
                      >
                        <Layers className="w-3 h-3" /> {t('Swipe', 'स्वाइप')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatchView('grid')}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors
                          ${matchView === 'grid' ? 'bg-[#c2410c] text-white shadow-sm' : 'text-stone-500 hover:text-stone-700'}`}
                      >
                        <LayoutGrid className="w-3 h-3" /> {t('Grid', 'ग्रिड')}
                      </button>
                    </div>
                  </div>
                </div>

                {recommended.length === 0 ? (
                  <div className="text-center py-12">
                    <Sparkles className="w-9 h-9 text-orange-200 mx-auto mb-3" />
                    <p className="text-sm font-semibold text-stone-600 mb-2">
                      {t('Explore verified community matches', 'सत्यापित समाज प्रोफ़ाइल देखें')}
                    </p>
                    <Link href="/profiles"
                      className="inline-flex items-center gap-2 bg-[#c2410c] text-white text-xs font-bold px-5 py-2.5 rounded-xl">
                      {t('Browse Profiles →', 'प्रोफ़ाइल देखें →')}
                    </Link>
                  </div>
                ) : matchView === 'deck' ? (
                  <MatchCardDeck
                    items={matchDeckItems}
                    mode="discover"
                    onlineUsers={onlineUsers}
                    busyId={sendingId}
                    onPrimaryAction={(item) => sendQuickInterest(item.id)}
                    emptyTitle={t('You reviewed all top matches!', 'आपने सभी प्रमुख रिश्ते देख लिए!')}
                    emptySubtitle={t('Browse all verified profiles across your Samaj or switch to Grid view.', 'अपने समाज की सभी प्रोफ़ाइल देखने के लिए ग्रिड या ब्राउज़ खोलें।')}
                    onEmptyActionLabel={t('Browse All Profiles →', 'सभी प्रोफ़ाइल देखें →')}
                    onEmptyAction={() => router.push('/profiles')}
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      {recommended.map(p => {
                        const isSent = sentIds.has(p.id)
                        const isBusy = sendingId === p.id
                        const partnerChatId = chatByPartner[p.id]
                        return (
                          <div key={p.id} className="bg-[#fffaf6] rounded-2xl border border-orange-100 overflow-hidden card-interactive group">
                            <Link href={`/profiles/${p.id}`} className="block relative aspect-[4/4.3] bg-stone-100 overflow-hidden">
                              {p.photo_url ? (
                                <img src={p.photo_url} alt={p.name}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-3xl font-black"
                                  style={getAvatarStyle(p.gender)}>
                                  {p.name?.charAt(0)}
                                </div>
                              )}
                              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
                              <div className="absolute top-2 left-2 bg-white/95 backdrop-blur-sm text-[#7c2d12] text-[10px] font-black px-2 py-0.5 rounded-full shadow-sm">
                                {p._insight.score}%
                              </div>
                              {onlineUsers.has(p.id) && (
                                <div className="absolute top-2 right-2 bg-emerald-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                                  <span className="w-1.5 h-1.5 rounded-full bg-white" /> {t('Online', 'ऑनलाइन')}
                                </div>
                              )}
                              <div className="absolute bottom-2 left-2.5 right-2.5 text-white">
                                <p className="font-bold text-xs sm:text-sm truncate drop-shadow">{p.name}</p>
                                <p className="text-[10px] text-white/85 truncate">
                                  {p.date_of_birth ? `${getAge(p.date_of_birth)} ${t('yrs', 'वर्ष')}` : ''}
                                  {p.city ? ` · ${p.city}` : ''}
                                </p>
                              </div>
                            </Link>
                            <div className="p-2.5 space-y-2">
                              <div className="flex items-center justify-between gap-1 text-[10px]">
                                <span className="text-orange-800 font-semibold truncate">
                                  {p.occupation || p.education || t('Verified', 'सत्यापित')}
                                </span>
                                {p._insight.gotraSafe === true && (
                                  <span className="text-emerald-700 font-bold flex items-center gap-0.5 flex-shrink-0">
                                    <ShieldCheck className="w-3 h-3" /> {t('Gotra', 'गोत्र OK')}
                                  </span>
                                )}
                              </div>
                              {partnerChatId ? (
                                <Link href={`/chat/${partnerChatId}`}
                                  className="w-full py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors">
                                  <MessageCircle className="w-3 h-3" /> {t('Chat', 'चैट करें')}
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSent || isBusy}
                                  onClick={() => sendQuickInterest(p.id)}
                                  className={`w-full py-1.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 transition-colors
                                    ${isSent
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : 'bg-[#c2410c] hover:bg-[#9a3412] text-white'}`}
                                >
                                  {isSent ? <><Check className="w-3 h-3" /> {t('Sent', 'भेजा गया')}</>
                                    : isBusy ? <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                      : <><Heart className="w-3 h-3" /> {t('Send Interest', 'प्रस्ताव भेजें')}</>}
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <div className="text-center pt-1">
                      <Link href="/profiles" className="text-xs font-bold text-[#c2410c] hover:underline inline-flex items-center gap-1">
                        {t('Explore all verified profiles', 'सभी सत्यापित प्रोफ़ाइल देखें')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: RECEIVED — Swipe Deck for Pending + History List */}
            {activeTab === 'received' && (
              <div className="animate-fade-up">
                <div className="px-4 sm:px-5 py-3.5 border-b border-orange-50 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-black text-[#431407] text-sm sm:text-base" style={{ fontFamily: 'Georgia,serif' }}>
                      {t('Interests Received', 'आए हुए प्रस्ताव')} ({interests.length})
                    </h2>
                    <p className="text-[11px] text-stone-400">
                      {acceptedCount} {t('accepted', 'स्वीकृत')} · {pendingReceived.length} {t('pending', 'प्रतीक्षारत')}
                    </p>
                  </div>

                  <div className="inline-flex bg-[#fffaf6] border border-orange-100 rounded-xl p-0.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setReceivedView('deck')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors
                        ${receivedView === 'deck' ? 'bg-pink-600 text-white shadow-sm' : 'text-stone-500 hover:text-stone-700'}`}
                    >
                      <Layers className="w-3 h-3" /> {t('Swipe', 'स्वाइप')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceivedView('list')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors
                        ${receivedView === 'list' ? 'bg-pink-600 text-white shadow-sm' : 'text-stone-500 hover:text-stone-700'}`}
                    >
                      <LayoutGrid className="w-3 h-3" /> {t('All List', 'पूरी सूची')}
                    </button>
                  </div>
                </div>

                {receivedView === 'deck' && pendingReceived.length > 0 ? (
                  <div className="p-4 sm:p-5">
                    <MatchCardDeck
                      items={receivedDeckItems}
                      mode="received"
                      onlineUsers={onlineUsers}
                      busyId={sendingId}
                      onPrimaryAction={(item) => respondToInterest(item.interestId!, 'accepted', item.id)}
                      onSkipAction={(item) => respondToInterest(item.interestId!, 'rejected', item.id)}
                      emptyTitle={t('All requests answered!', 'सभी प्रस्तावों का उत्तर दे दिया!')}
                      emptySubtitle={t('Accepted families move to your Chats tab immediately.', 'स्वीकृत परिवारों के साथ तुरंत चैट शुरू हो जाएगी।')}
                      onEmptyActionLabel={t('View History', 'सूची देखें')}
                      onEmptyAction={() => setReceivedView('list')}
                    />
                  </div>
                ) : (
                  <div className="divide-y divide-stone-50">
                    {interests.length === 0 ? (
                      <div className="text-center py-12 px-4">
                        <Heart className="w-8 h-8 text-stone-200 mx-auto mb-2.5" />
                        <p className="text-stone-500 text-sm font-medium">{t('No interests received yet', 'अभी कोई प्रस्ताव नहीं आया है')}</p>
                        <button onClick={() => setActiveTab('matches')} className="text-[#c2410c] text-xs font-bold hover:underline mt-2">
                          {t('Explore matches →', 'रिश्ते देखें →')}
                        </button>
                      </div>
                    ) : interests.map(interest => {
                      const person = interest.sender
                      if (!person) return null
                      const chatLink = chatByPartner[interest.sender_id]
                      return (
                        <div key={interest.id} className="flex items-center gap-3 p-3.5 sm:p-4 hover:bg-[#fffaf6] transition-colors">
                          <Link href={`/profiles/${interest.sender_id}`} className="relative flex-shrink-0">
                            {person.photo_url ? (
                              <img src={person.photo_url} className="w-12 h-12 rounded-xl object-cover" alt="" />
                            ) : (
                              <div className="w-12 h-12 rounded-xl flex items-center justify-center text-base font-bold"
                                style={getAvatarStyle(person.gender)}>
                                {person.name?.charAt(0)}
                              </div>
                            )}
                            {onlineUsers.has(interest.sender_id) && (
                              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
                            )}
                          </Link>
                          <Link href={`/profiles/${interest.sender_id}`} className="flex-1 min-w-0 group">
                            <p className="font-bold text-stone-900 text-sm truncate group-hover:text-[#c2410c]">{person.name}</p>
                            <p className="text-stone-400 text-xs truncate">
                              {person.date_of_birth ? `${getAge(person.date_of_birth)} ${t('yrs', 'वर्ष')}` : ''}
                              {person.city ? ` · ${person.city}` : ''}
                              {person.occupation ? ` · ${person.occupation}` : ''}
                            </p>
                          </Link>
                          {interest.status === 'pending' ? (
                            <div className="flex gap-1.5 flex-shrink-0">
                              <button
                                onClick={() => respondToInterest(interest.id, 'accepted', interest.sender_id)}
                                className="px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-colors flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" /> {t('Accept', 'स्वीकारें')}
                              </button>
                              <button
                                onClick={() => respondToInterest(interest.id, 'rejected', interest.sender_id)}
                                aria-label="Decline"
                                className="w-9 h-9 bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-600 rounded-xl flex items-center justify-center transition-colors">
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 flex-shrink-0">
                              <span className={`text-[11px] px-2.5 py-1 rounded-xl font-bold
                                ${interest.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-100 text-stone-500'}`}>
                                {interest.status === 'accepted' ? t('✓ Accepted', '✓ स्वीकृत') : t('Declined', 'अस्वीकृत')}
                              </span>
                              {interest.status === 'accepted' && (
                                <Link href={chatLink ? `/chat/${chatLink}` : '/chat'}
                                  className="px-2.5 py-1.5 bg-[#c2410c] text-white rounded-xl text-xs font-bold flex items-center gap-1 hover:bg-[#9a3412]">
                                  <MessageCircle className="w-3.5 h-3.5" /> {t('Chat', 'चैट')}
                                </Link>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: SENT */}
            {activeTab === 'sent' && (
              <div className="animate-fade-up">
                <div className="px-4 sm:px-5 py-3.5 border-b border-orange-50 flex items-center justify-between">
                  <h2 className="font-black text-[#431407] text-sm sm:text-base" style={{ fontFamily: 'Georgia,serif' }}>
                    {t('Interests Sent', 'भेजे गए प्रस्ताव')} ({sent.length})
                  </h2>
                  <Link href="/profiles" className="text-xs font-bold text-[#c2410c] hover:underline">
                    {t('Send more →', 'और भेजें →')}
                  </Link>
                </div>
                <div className="divide-y divide-stone-50">
                  {sent.length === 0 ? (
                    <div className="text-center py-12 px-4">
                      <Users className="w-8 h-8 text-stone-200 mx-auto mb-2.5" />
                      <p className="text-stone-500 text-sm font-medium">{t('No interests sent yet', 'अभी कोई प्रस्ताव नहीं भेजा गया')}</p>
                      <button onClick={() => setActiveTab('matches')} className="text-[#c2410c] text-xs font-bold hover:underline mt-2">
                        {t('Swipe matches →', 'रिश्ते स्वाइप करें →')}
                      </button>
                    </div>
                  ) : sent.map(interest => {
                    const person = interest.receiver
                    if (!person) return null
                    const chatLink = chatByPartner[interest.receiver_id]
                    return (
                      <div key={interest.id} className="flex items-center gap-3 p-3.5 sm:p-4 hover:bg-[#fffaf6] transition-colors">
                        <Link href={`/profiles/${interest.receiver_id}`} className="flex-shrink-0">
                          {person.photo_url ? (
                            <img src={person.photo_url} className="w-12 h-12 rounded-xl object-cover" alt="" />
                          ) : (
                            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-base font-bold"
                              style={getAvatarStyle(person.gender)}>
                              {person.name?.charAt(0)}
                            </div>
                          )}
                        </Link>
                        <Link href={`/profiles/${interest.receiver_id}`} className="flex-1 min-w-0 group">
                          <p className="font-bold text-stone-900 text-sm truncate group-hover:text-[#c2410c]">{person.name}</p>
                          <p className="text-stone-400 text-xs truncate">
                            {person.date_of_birth ? `${getAge(person.date_of_birth)} ${t('yrs', 'वर्ष')}` : ''}
                            {person.city ? ` · ${person.city}` : ''}
                            {person.occupation ? ` · ${person.occupation}` : ''}
                          </p>
                        </Link>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className={`text-[11px] px-2.5 py-1 rounded-xl font-bold
                            ${interest.status === 'accepted' ? 'bg-emerald-100 text-emerald-700'
                              : interest.status === 'rejected' ? 'bg-stone-100 text-stone-500'
                                : 'bg-amber-100 text-amber-800'}`}>
                            {interest.status === 'accepted' ? t('✓ Accepted', '✓ स्वीकृत')
                              : interest.status === 'rejected' ? t('Declined', 'अस्वीकृत')
                                : t('⏳ Pending', '⏳ प्रतीक्षारत')}
                          </span>
                          {interest.status === 'accepted' && chatLink && (
                            <Link href={`/chat/${chatLink}`}
                              className="px-2.5 py-1.5 bg-[#c2410c] text-white rounded-xl text-xs font-bold flex items-center gap-1">
                              <MessageCircle className="w-3.5 h-3.5" /> {t('Chat', 'चैट')}
                            </Link>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: CHATS */}
            {activeTab === 'chats' && (
              <div className="animate-fade-up">
                <div className="px-4 sm:px-5 py-3.5 border-b border-orange-50 flex items-center justify-between">
                  <h2 className="font-black text-[#431407] text-sm sm:text-base" style={{ fontFamily: 'Georgia,serif' }}>
                    {t('Active Conversations', 'हाल की बातचीत')} ({chats.length})
                  </h2>
                  <Link href="/chat" className="text-xs font-bold text-[#c2410c] hover:underline">
                    {t('Open Inbox →', 'सभी चैट →')}
                  </Link>
                </div>
                <div className="divide-y divide-stone-50">
                  {chats.length === 0 ? (
                    <div className="text-center py-12 px-4">
                      <MessageCircle className="w-8 h-8 text-stone-200 mx-auto mb-2.5" />
                      <p className="text-stone-500 text-sm font-medium">{t('No conversations yet', 'अभी कोई चैट शुरू नहीं हुई')}</p>
                      <p className="text-xs text-stone-400 mt-1">
                        {t('Accept or match an interest to unlock private family chat.', 'प्रस्ताव स्वीकार होने पर निजी चैट शुरू होती है।')}
                      </p>
                    </div>
                  ) : chats.map(chat => {
                    const p = chat.partner
                    const isOnline = Boolean(chat.partnerId && onlineUsers.has(chat.partnerId))
                    return (
                      <Link key={chat.id} href={`/chat/${chat.id}`}
                        className="flex items-center gap-3 p-3.5 sm:p-4 hover:bg-[#fffaf6] transition-colors">
                        <div className="relative flex-shrink-0">
                          {p?.photo_url ? (
                            <img src={p.photo_url} className="w-12 h-12 rounded-xl object-cover" alt="" />
                          ) : (
                            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-base font-bold bg-orange-100 text-[#7c2d12]">
                              {p?.name?.charAt(0) || '💬'}
                            </div>
                          )}
                          {isOnline && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-stone-900 text-sm truncate">
                              {p?.name || t('Match Conversation', 'मैच बातचीत')}
                            </p>
                            {isOnline && (
                              <span className="text-[10px] text-emerald-600 font-bold flex-shrink-0">● {t('Online', 'ऑनलाइन')}</span>
                            )}
                          </div>
                          <p className="text-xs text-stone-500 truncate mt-0.5">
                            {chat.last_message || t('Say Namaste to start chatting…', 'नमस्ते कहकर बात शुरू करें…')}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-300 flex-shrink-0" />
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT SIDEBAR: Quick Shortcuts + Luminous Upgrade Card */}
          <div className="space-y-4">
            <div className="bg-white rounded-3xl border border-orange-100 p-4 shadow-sm">
              <h3 className="font-bold text-stone-900 text-xs uppercase tracking-wider mb-3">
                {t('Quick Shortcuts', 'त्वरित विकल्प')}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { href: '/assistant', icon: Sparkles, label: t('AI Match ✨', 'AI सहायक ✨'), bg: 'bg-gradient-to-br from-orange-100 to-amber-100 text-[#c2410c]' },
                  { href: '/profiles', icon: Search, label: t('Find Match', 'रिश्ते खोजें'), bg: 'bg-orange-50 text-[#c2410c]' },
                  { href: '/chat', icon: MessageCircle, label: t('Inbox', 'संदेश'), bg: 'bg-emerald-50 text-emerald-700' },
                  { href: '/events', icon: CalendarHeart, label: t('Events', 'सम्मेलन'), bg: 'bg-amber-50 text-amber-700' },
                ].map(item => (
                  <Link key={item.href} href={item.href}
                    className="rounded-2xl border border-orange-100/80 p-3 hover:border-orange-300 hover:bg-[#fffaf6] transition-all flex flex-col gap-2 card-interactive">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${item.bg}`}>
                      <item.icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold text-stone-800">{item.label}</span>
                  </Link>
                ))}
              </div>
            </div>

            {!profile.is_premium && (
              <div className="bg-gradient-to-br from-[#fff5eb] via-white to-amber-50 rounded-3xl p-5 border-2 border-orange-200 shadow-sm relative overflow-hidden">
                <div className="flex items-center gap-2 mb-2">
                  <Crown className="w-5 h-5 text-amber-500 fill-amber-400" />
                  <h3 className="font-black text-[#431407] text-base" style={{ fontFamily: 'Georgia,serif' }}>
                    {t('Unlock Full Access', 'प्रीमियम अनलॉक करें')}
                  </h3>
                </div>
                <p className="text-stone-600 text-xs leading-relaxed mb-3.5">
                  {t('See clear photos, unlimited interests, phone numbers & voice calling with Silver or Gold.',
                    'स्पष्ट फोटो, असीमित प्रस्ताव, संपर्क नंबर और वॉइस कॉल सुविधा पाएं।')}
                </p>
                <div className="space-y-1.5 text-[11px] text-[#7c2d12] font-medium mb-4">
                  <div className="flex items-center gap-1.5"><CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> {t('Direct contact numbers on match', 'मैच पर सीधा फोन नंबर')}</div>
                  <div className="flex items-center gap-1.5"><CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> {t('Unlimited match interests', 'असीमित प्रस्ताव भेजें')}</div>
                  <div className="flex items-center gap-1.5"><CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> {t(`Starts at ₹${PLAN_PRICING.silver[1]}/mo${ACTIVE_PROMO.active ? ' · Up to 80% OFF' : ' · 7-day trial'}`, `शुरुआत ₹${PLAN_PRICING.silver[1]}/माह${ACTIVE_PROMO.active ? ' · 80% तक छूट' : ' · 7-दिन ट्रायल'}`)}</div>
                </div>
                <Link href="/premium"
                  className="flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-black px-4 py-3 rounded-xl transition-colors shadow-sm shadow-orange-200">
                  <Sparkles className="w-3.5 h-3.5" /> {t('See Plans →', 'प्लान देखें →')}
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="hidden md:block">
        <Footer />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-[#fffaf6]">
        <div className="w-10 h-10 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin" />
      </div>
    }>
      <DashboardContent />
    </Suspense>
  )
}
