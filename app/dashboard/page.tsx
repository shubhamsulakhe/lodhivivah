'use client'
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { Notifications } from '@/lib/notifications'
import { computeMatchInsight } from '@/lib/matchScore'
import { isPushSupported, hasActivePushSubscription, subscribeToPush, getPushErrorMessage } from '@/lib/pushClient'
import { useLang } from '@/components/LanguageProvider'
import { useOnlineUsers } from '@/components/PresenceProvider'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import OnboardingBanner from '@/components/OnboardingBanner'
import Link from 'next/link'
import {
  Heart, CheckCircle, Crown, Edit,
  AlertCircle, Users, ArrowRight, Clock,
  MessageCircle, Sparkles, TrendingUp, Check, X,
  BellRing, CalendarHeart, ShieldCheck, Download
} from 'lucide-react'
import { getAge } from '@/lib/utils'
import toast from 'react-hot-toast'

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
  const [recommended, setRecommended] = useState<any[]>([])
  const [tab, setTab] = useState<'received' | 'sent'>('received')
  const [showPushCard, setShowPushCard] = useState(false)
  const [enablingPush, setEnablingPush] = useState(false)

  useEffect(() => {
    if (params.get('new')) toast.success(t('Profile submitted! Under review 🎉', 'प्रोफ़ाइल सबमिट हो गई! जाँच में है 🎉'), { duration: 5000 })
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

    const [{ data: recv }, { data: sentData }, { data: chatData }] = await Promise.all([
      supabase.from('interests')
        .select('*, sender:sender_id(id,name,photo_url,education,city,date_of_birth,gender,community,occupation)')
        .eq('receiver_id', prof.id).order('created_at', { ascending: false }).limit(20),
      supabase.from('interests')
        .select('*, receiver:receiver_id(id,name,photo_url,education,city,date_of_birth,gender,community,occupation)')
        .eq('sender_id', prof.id).order('created_at', { ascending: false }).limit(20),
      supabase.from('chats')
        .select('id,last_message,last_message_at')
        .or(`user1_id.eq.${prof.id},user2_id.eq.${prof.id}`)
        .order('last_message_at', { ascending: false }).limit(3),
    ])

    setInterests(recv || [])
    setSent(sentData || [])
    setChats(chatData || [])

    // Recommended opposite-gender verified matches for App Home Feed
    const oppositeGender = prof.gender === 'male' ? 'female' : 'male'
    let recQuery = supabase
      .from('profiles')
      .select('id,name,photo_url,date_of_birth,city,state,education,occupation,gotra,community,is_premium,plan,gender,completeness')
      .eq('status', 'approved')
      .eq('gender', oppositeGender)
      .neq('user_id', user.id)
      .order('is_premium', { ascending: false })
      .order('completeness', { ascending: false })
      .limit(8)

    if (prof.plan !== 'gold' && prof.community) {
      recQuery = recQuery.eq('community', prof.community)
    }

    const { data: recProfiles } = await recQuery
    if (recProfiles) {
      const scored = recProfiles
        .map(p => ({ ...p, _insight: computeMatchInsight(prof, p) }))
        .sort((a, b) => b._insight.score - a._insight.score)
        .slice(0, 6)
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

  async function respondToInterest(interestId: string, status: 'accepted' | 'rejected', senderId?: string) {
    const { error } = await supabase.from('interests').update({ status }).eq('id', interestId)
    if (error) { toast.error(t('Error occurred', 'कुछ गड़बड़ हुई')); return }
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

        if (!chatErr) toast.success(t('💬 Chat unlocked! Go to Chat to say hello.', '💬 चैट खुल गई! नमस्ते लिखें।'), { duration: 4000 })
        await Notifications.interestAccepted(senderId, profile.name, chatData?.id || '')
      }
    }
    loadData()
  }

  function getCompleteness() {
    if (!profile) return 0
    const fields = ['name', 'date_of_birth', 'education', 'occupation', 'city', 'father_name', 'gotra', 'photo_url', 'about_me']
    return Math.round((fields.filter(f => profile[f] && profile[f] !== '').length / fields.length) * 100)
  }

  function getAvatarStyle(gender: string) {
    if (gender === 'female') return { background: '#fce7f3', color: '#9d174d' }
    return { background: '#dbeafe', color: '#1e40af' }
  }

  if (loading) return (
    <><Navbar />
      <div className="min-h-screen flex items-center justify-center pt-20 bg-[#fffaf6]">
        <div className="w-10 h-10 border-2 border-orange-200 border-t-orange-500 rounded-full animate-spin" />
      </div></>
  )

  const completeness = getCompleteness()
  const pendingReceived = interests.filter(i => i.status === 'pending')
  const acceptedCount = interests.filter(i => i.status === 'accepted').length

  return (
    <div className="min-h-screen bg-[#fffaf6] pb-24 md:pb-8">
      <Navbar />

      {/* App Hero Header */}
      <div className="pt-16 bg-gradient-to-br from-[#5c1d0c] via-[#7c2d12] to-[#9a3412] relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'radial-gradient(circle,rgba(255,255,255,0.5) 1px,transparent 1px)', backgroundSize: '22px 22px' }} />
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7 relative z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 sm:gap-4">
              {profile.photo_url ? (
                <img src={profile.photo_url}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-amber-200/50 shadow-md flex-shrink-0"
                  alt="" />
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/20 flex items-center justify-center
                                text-2xl font-black text-white flex-shrink-0"
                  style={{ fontFamily: 'Georgia,serif' }}>
                  {profile.name?.charAt(0)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-orange-200/80 text-xs">{t('Namaste,', 'नमस्ते,')}</p>
                <h1 className="text-white font-black text-xl sm:text-2xl truncate" style={{ fontFamily: 'Georgia,serif' }}>
                  {profile.name}
                </h1>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  {profile.is_premium ? (
                    <span className="flex items-center gap-1 bg-yellow-400/20 text-yellow-300
                                     text-xs font-bold px-2.5 py-0.5 rounded-full">
                      <Crown className="w-3 h-3 fill-yellow-300" />{profile.plan?.toUpperCase()}
                    </span>
                  ) : (
                    <span className="bg-white/20 text-white/80 text-xs px-2.5 py-0.5 rounded-full">
                      {t('Free Plan', 'मुफ्त प्लान')}
                    </span>
                  )}
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold
                    ${profile.status === 'approved' ? 'bg-emerald-500/25 text-emerald-200'
                      : profile.status === 'pending' ? 'bg-yellow-500/25 text-yellow-200'
                        : 'bg-red-500/25 text-red-200'}`}>
                    {profile.status === 'approved' ? t('✓ Verified', '✓ सत्यापित')
                      : profile.status === 'pending' ? t('⏳ Under Review', '⏳ समीक्षा में')
                        : t('✗ Action Needed', '✗ सुधार आवश्यक')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={`/api/biodata-card/${profile.id}`}
                download={`${profile.name?.replace(/\s+/g, '-') || 'wedly'}-biodata.png`}
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white
                           text-xs sm:text-sm font-semibold px-3.5 py-2.5 rounded-xl border border-white/20 transition-colors"
              >
                <Download className="w-4 h-4" /> {t('Biodata Card', 'बायोडाटा कार्ड')}
              </a>
              <Link href="/profile/edit"
                className="flex items-center gap-1.5 bg-white text-[#7c2d12] hover:bg-orange-50
                           text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition-colors shadow-sm">
                <Edit className="w-4 h-4" /> {t('Edit', 'सुधारें')}
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">

        {/* Push Notification Opt-in Strip */}
        {showPushCard && (
          <div className="bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 border border-orange-200 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#c2410c] text-white flex items-center justify-center flex-shrink-0">
                <BellRing className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[#431407] truncate">
                  {t('Get Instant Match & Chat Alerts', 'नए रिश्ते व चैट के अलर्ट तुरंत पाएं')}
                </p>
                <p className="text-[11px] text-stone-500 truncate">
                  {t('Never miss an interest or message on your phone', 'फोन स्क्रीन पर सीधे सूचना पाएं — बिल्कुल मुफ्त')}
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

        {/* Action Spotlight: Pending Received Interests right at the top */}
        {pendingReceived.length > 0 && (
          <div className="bg-gradient-to-r from-pink-50 via-rose-50/70 to-orange-50 border-2 border-pink-200 rounded-2xl p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-pink-500 animate-pulse" />
                <p className="text-sm font-black text-[#431407]">
                  {t(
                    `${pendingReceived.length} family waiting for your reply`,
                    `${pendingReceived.length} परिवार आपके जवाब की प्रतीक्षा में हैं`
                  )}
                </p>
              </div>
              <Heart className="w-4 h-4 text-pink-500 fill-pink-500" />
            </div>

            <div className="space-y-2.5">
              {pendingReceived.slice(0, 2).map((item) => {
                const person = item.sender
                if (!person) return null
                return (
                  <div key={item.id} className="bg-white rounded-xl p-3 border border-pink-100 flex items-center gap-3">
                    <Link href={`/profiles/${item.sender_id}`} className="flex-shrink-0">
                      {person.photo_url ? (
                        <img src={person.photo_url} className="w-11 h-11 rounded-xl object-cover" alt="" />
                      ) : (
                        <div className="w-11 h-11 rounded-xl flex items-center justify-center text-base font-bold"
                          style={getAvatarStyle(person.gender)}>
                          {person.name?.charAt(0)}
                        </div>
                      )}
                    </Link>
                    <Link href={`/profiles/${item.sender_id}`} className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-stone-900 truncate">{person.name}</p>
                      <p className="text-xs text-stone-500 truncate">
                        {person.date_of_birth ? `${getAge(person.date_of_birth)} ${t('yrs', 'वर्ष')}` : ''}
                        {person.city ? ` · ${person.city}` : ''}
                        {person.occupation ? ` · ${person.occupation}` : ''}
                      </p>
                    </Link>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        onClick={() => respondToInterest(item.id, 'accepted', item.sender_id)}
                        className="px-3 py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold rounded-xl transition-colors"
                      >
                        {t('Accept', 'स्वीकारें')}
                      </button>
                      <button
                        onClick={() => respondToInterest(item.id, 'rejected', item.sender_id)}
                        aria-label="Decline"
                        className="w-8 h-8 bg-stone-100 hover:bg-red-100 text-stone-500 hover:text-red-600 rounded-xl flex items-center justify-center transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Today's Recommended Matches Carousel — Action First */}
        {recommended.length > 0 && (
          <div className="bg-white rounded-2xl border border-orange-100 p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3.5">
              <div>
                <h2 className="font-black text-[#431407] text-sm sm:text-base flex items-center gap-2"
                  style={{ fontFamily: 'Georgia,serif' }}>
                  <Sparkles className="w-4 h-4 text-orange-500" />
                  {t('Recommended Matches', 'आपके लिए उपयुक्त रिश्ते')}
                </h2>
                <p className="text-[11px] text-stone-400">
                  {t('Sorted by community, gotra & compatibility', 'समाज, गोत्र और प्राथमिकता के आधार पर')}
                </p>
              </div>
              <Link href="/profiles"
                className="text-xs font-bold text-[#c2410c] hover:text-[#9a3412] flex items-center gap-1 flex-shrink-0">
                {t('See all', 'सभी देखें')} <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-1 px-1 snap-x">
              {recommended.map((p) => {
                const avStyle = getAvatarStyle(p.gender)
                return (
                  <Link
                    key={p.id}
                    href={`/profiles/${p.id}`}
                    className="w-40 sm:w-44 flex-shrink-0 snap-start bg-[#fffaf6] rounded-2xl border border-orange-100 overflow-hidden hover:border-orange-300 hover:shadow-md transition-all group"
                  >
                    <div className="relative h-36 bg-stone-100">
                      {p.photo_url ? (
                        <img src={p.photo_url} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-3xl font-black" style={avStyle}>
                          {p.name?.charAt(0)}
                        </div>
                      )}
                      <div className="absolute top-2 left-2 bg-white/95 backdrop-blur-sm text-[#7c2d12] text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                        {p._insight.score}% {t('Match', 'मिलान')}
                      </div>
                      {onlineUsers.has(p.id) && (
                        <div className="absolute top-2 right-2 bg-emerald-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-white" /> {t('Live', 'ऑनलाइन')}
                        </div>
                      )}
                      {p._insight.gotraSafe === true && (
                        <div className="absolute bottom-2 left-2 bg-emerald-600/90 text-white text-[9px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                          <ShieldCheck className="w-2.5 h-2.5" /> {t('Gotra Safe', 'गोत्र सुरक्षित')}
                        </div>
                      )}
                    </div>
                    <div className="p-2.5">
                      <p className="font-bold text-stone-900 text-xs truncate">{p.name}</p>
                      <p className="text-[10px] text-stone-500 truncate mt-0.5">
                        {p.date_of_birth ? `${getAge(p.date_of_birth)}y` : ''}{p.city ? ` · ${p.city}` : ''}
                      </p>
                      <p className="text-[10px] text-orange-700 font-medium truncate mt-1">
                        {p.occupation || p.education || t('Verified Profile', 'सत्यापित')}
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        {/* Status Alerts */}
        {profile.status === 'pending' && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-4 flex items-start gap-3">
            <Clock className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-stone-800 text-sm">{t('Profile Under Review', 'प्रोफ़ाइल समीक्षा में है')}</p>
              <p className="text-stone-500 text-xs mt-0.5">
                {t('Your profile will be reviewed within 24 hours. We will notify you once approved.', '24 घंटे के भीतर प्रोफ़ाइल सत्यापित होकर लाइव हो जाएगी।')}
              </p>
            </div>
          </div>
        )}
        {profile.status === 'rejected' && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-stone-800 text-sm">{t('Profile Needs Update', 'प्रोफ़ाइल में सुधार आवश्यक')}</p>
              <p className="text-stone-500 text-xs mt-0.5 mb-2">
                {t('Please upload a clear face photo and complete details.', 'कृपया स्पष्ट चेहरे की फोटो और सही विवरण जोड़ें।')}
              </p>
              <Link href="/profile/edit" className="text-xs font-bold text-red-600 hover:underline">
                {t('Edit Profile →', 'प्रोफ़ाइल सुधारें →')}
              </Link>
            </div>
          </div>
        )}

        {/* Full-width Onboarding Banner */}
        <OnboardingBanner profile={profile} completeness={profile.completeness || completeness} />

        {/* Compact Stats */}
        <div className="grid grid-cols-4 gap-2.5 sm:gap-3">
          {[
            { icon: Heart, label: t('Received', 'आए प्रस्ताव'), value: interests.length, color: 'text-pink-600', bg: 'bg-pink-50' },
            { icon: CheckCircle, label: t('Accepted', 'स्वीकृत'), value: acceptedCount, color: 'text-emerald-600', bg: 'bg-emerald-50' },
            { icon: Users, label: t('Sent', 'भेजे गए'), value: sent.length, color: 'text-purple-600', bg: 'bg-purple-50' },
            { icon: MessageCircle, label: t('Chats', 'चैट'), value: chats.length, color: 'text-orange-600', bg: 'bg-orange-50' },
          ].map(({ icon: Icon, label, value, color, bg }) => (
            <div key={label} className="bg-white rounded-2xl p-3 sm:p-4 border border-orange-100 text-center">
              <div className={`w-8 h-8 sm:w-9 sm:h-9 ${bg} rounded-xl flex items-center justify-center mx-auto mb-1.5`}>
                <Icon className={`w-4 h-4 ${color}`} />
              </div>
              <div className="text-lg sm:text-2xl font-black text-stone-900"
                style={{ fontFamily: 'Georgia,serif' }}>{value}</div>
              <div className="text-stone-400 text-[10px] sm:text-xs mt-0.5 truncate">{label}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

          {/* Left — Interests & Completeness */}
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-2xl border border-orange-100 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-orange-500" />
                  <h2 className="font-bold text-stone-900 text-sm">{t('Profile Completeness', 'प्रोफ़ाइल पूर्णता')}</h2>
                </div>
                <span className="text-orange-600 font-black text-sm">{completeness}%</span>
              </div>
              <div className="h-2 bg-stone-100 rounded-full overflow-hidden mb-3">
                <div className="h-full bg-gradient-to-r from-[#c2410c] to-orange-400 rounded-full transition-all duration-700"
                  style={{ width: `${completeness}%` }} />
              </div>
              {completeness < 100 && (
                <div className="flex items-center justify-between">
                  <p className="text-stone-400 text-xs">{t('Complete profile for 3x more responses', 'पूरी प्रोफ़ाइल पर 3x ज्यादा प्रस्ताव आते हैं')}</p>
                  <Link href="/profile/edit"
                    className="text-orange-600 text-xs font-bold hover:underline flex items-center gap-1">
                    {t('Complete', 'पूरा करें')} <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              )}
            </div>

            {/* Interests tabs */}
            <div className="bg-white rounded-2xl border border-orange-100 overflow-hidden">
              <div className="flex border-b border-stone-100">
                {[
                  { id: 'received', label: `${t('Received', 'आए प्रस्ताव')} (${interests.length})`, badge: pendingReceived.length },
                  { id: 'sent', label: `${t('Sent', 'भेजे गए')} (${sent.length})` },
                ].map(item => (
                  <button key={item.id} onClick={() => setTab(item.id as 'received' | 'sent')}
                    className={`flex-1 py-3.5 text-sm font-semibold transition-all relative
                      ${tab === item.id ? 'text-orange-600 border-b-2 border-orange-500' : 'text-stone-400 hover:text-stone-600'}`}>
                    {item.label}
                    {item.badge && item.badge > 0 && (
                      <span className="ml-2 bg-red-100 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        {item.badge} {t('new', 'नए')}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-stone-50">
                {(tab === 'received' ? interests : sent).length === 0 ? (
                  <div className="text-center py-12">
                    <Heart className="w-8 h-8 text-stone-200 mx-auto mb-3" />
                    <p className="text-stone-400 text-sm font-medium">
                      {tab === 'received' ? t('No interests received yet', 'अभी कोई प्रस्ताव नहीं आया है') : t('No interests sent yet', 'अभी कोई प्रस्ताव नहीं भेजा गया')}
                    </p>
                    <Link href="/profiles"
                      className="text-orange-600 text-xs font-semibold hover:underline mt-2 block">
                      {t('Browse matches →', 'रिश्ते देखें →')}
                    </Link>
                  </div>
                ) : (tab === 'received' ? interests : sent).map((interest) => {
                  const person = tab === 'received' ? interest.sender : interest.receiver
                  const personId = tab === 'received' ? interest.sender_id : interest.receiver_id
                  if (!person) return null
                  const avStyle = getAvatarStyle(person.gender)

                  return (
                    <div key={interest.id} className="flex items-center gap-3 p-4">
                      <Link href={`/profiles/${personId}`} className="flex-shrink-0">
                        {person.photo_url ? (
                          <img src={person.photo_url}
                            className="w-11 h-11 rounded-xl object-cover" alt="" />
                        ) : (
                          <div className="w-11 h-11 rounded-xl flex items-center justify-center text-base font-bold" style={avStyle}>
                            {person.name?.charAt(0)}
                          </div>
                        )}
                      </Link>

                      <Link href={`/profiles/${personId}`} className="flex-1 min-w-0 group">
                        <p className="font-bold text-stone-900 text-sm truncate group-hover:text-orange-700 transition-colors">
                          {person.name}
                        </p>
                        <p className="text-stone-400 text-xs truncate">
                          {person.date_of_birth ? `${getAge(person.date_of_birth)} ${t('yrs', 'वर्ष')}` : '?'}
                          {person.city ? ` · ${person.city}` : ''}
                          {person.community ? ` · ${person.community.replace(/_/g, ' ')}` : ''}
                        </p>
                      </Link>

                      {tab === 'received' ? (
                        interest.status === 'pending' ? (
                          <div className="flex gap-2 flex-shrink-0">
                            <button
                              onClick={() => respondToInterest(interest.id, 'accepted', interest.sender_id)}
                              aria-label="Accept"
                              className="w-9 h-9 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl flex items-center justify-center transition-colors">
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => respondToInterest(interest.id, 'rejected', interest.sender_id)}
                              aria-label="Decline"
                              className="w-9 h-9 bg-red-100 hover:bg-red-200 text-red-600 rounded-xl flex items-center justify-center transition-colors">
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className={`text-xs px-2.5 py-1.5 rounded-xl font-bold
                              ${interest.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>
                              {interest.status === 'accepted' ? t('✓ Accepted', '✓ स्वीकृत') : t('✗ Declined', '✗ अस्वीकृत')}
                            </span>
                            {interest.status === 'accepted' && (
                              <Link href="/chat"
                                className="w-8 h-8 bg-orange-100 hover:bg-orange-200 text-orange-600 rounded-lg flex items-center justify-center transition-colors">
                                <MessageCircle className="w-4 h-4" />
                              </Link>
                            )}
                          </div>
                        )
                      ) : (
                        <span className={`text-xs px-2.5 py-1.5 rounded-xl font-bold flex-shrink-0
                          ${interest.status === 'accepted' ? 'bg-emerald-100 text-emerald-700'
                            : interest.status === 'rejected' ? 'bg-red-100 text-red-600'
                              : 'bg-yellow-100 text-yellow-700'}`}>
                          {interest.status === 'accepted' ? t('✓ Accepted', '✓ स्वीकृत')
                            : interest.status === 'rejected' ? t('✗ Declined', '✗ अस्वीकृत')
                              : t('⏳ Pending', '⏳ प्रतीक्षारत')}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Right sidebar */}
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-orange-100 p-5">
              <h3 className="font-bold text-stone-900 text-sm mb-3">{t('Quick Actions', 'त्वरित विकल्प')}</h3>
              <div className="space-y-1.5">
                {[
                  { href: '/profiles', icon: Heart, label: t('Browse Matches', 'रिश्ते देखें'), sub: t('Find compatible profiles', 'उपयुक्त जीवनसाथी खोजें') },
                  { href: '/chat', icon: MessageCircle, label: t('Messages', 'संदेश'), sub: t('Chat with matches', 'सीधे बातचीत करें') },
                  { href: '/events', icon: CalendarHeart, label: t('Samaj Events', 'परिचय सम्मेलन'), sub: t('Upcoming community meets', 'आगामी समाज कार्यक्रम') },
                  { href: '/profile/edit', icon: Edit, label: t('Edit Profile', 'प्रोफ़ाइल सुधारें'), sub: t('Update photo & bio', 'फोटो और विवरण अपडेट करें') },
                  { href: '/premium', icon: Crown, label: t('Upgrade Plan', 'प्रीमियम प्लान'), sub: t('Contacts & voice calls', 'नंबर व वॉइस कॉल पाएं') },
                ].map(item => (
                  <Link key={item.href} href={item.href}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-orange-50 transition-colors group">
                    <div className="w-8 h-8 bg-orange-50 group-hover:bg-orange-100 rounded-lg flex items-center justify-center transition-colors flex-shrink-0">
                      <item.icon className="w-4 h-4 text-orange-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-stone-700">{item.label}</div>
                      <div className="text-[11px] text-stone-400 truncate">{item.sub}</div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-stone-300 group-hover:text-orange-400 transition-colors" />
                  </Link>
                ))}
              </div>
            </div>

            {chats.length > 0 && (
              <div className="bg-white rounded-2xl border border-orange-100 p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-stone-900 text-sm">{t('Recent Chats', 'हाल की बातचीत')}</h3>
                  <Link href="/chat" className="text-xs text-orange-600 font-semibold hover:underline">
                    {t('View all', 'सभी')}
                  </Link>
                </div>
                <div className="space-y-3">
                  {chats.slice(0, 3).map(chat => (
                    <Link key={chat.id} href={`/chat/${chat.id}`}
                      className="flex items-center gap-3 hover:opacity-80 transition-opacity">
                      <div className="w-9 h-9 bg-orange-100 rounded-xl flex items-center justify-center flex-shrink-0">
                        <MessageCircle className="w-4 h-4 text-orange-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-stone-500 truncate">{chat.last_message || t('Start chatting…', 'बातचीत शुरू करें…')}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {!profile.is_premium && (
              <div className="bg-gradient-to-br from-orange-50 to-amber-50 border-2 border-orange-200 rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-2">
                  <Crown className="w-5 h-5 text-yellow-500 fill-yellow-400" />
                  <h3 className="font-black text-stone-900 text-sm">{t('Go Premium', 'प्रीमियम लें')}</h3>
                </div>
                <p className="text-stone-600 text-xs leading-relaxed mb-4">
                  {t('Unlock unlimited interests, view contacts, and direct voice calls.', 'असीमित प्रस्ताव, संपर्क नंबर और सीधी वॉइस कॉल अनलॉक करें।')}
                </p>
                <Link href="/premium"
                  className="flex items-center justify-center gap-2 bg-[#c2410c] hover:bg-[#9a3412] text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-colors">
                  <Sparkles className="w-3.5 h-3.5" /> {t('Upgrade — ₹199/mo', 'अपग्रेड — ₹199/माह')}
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
