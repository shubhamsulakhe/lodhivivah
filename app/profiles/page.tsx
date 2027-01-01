'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { Notifications } from '@/lib/notifications'
import { computeMatchInsight } from '@/lib/matchScore'
import { getEffectivePlan } from '@/lib/subscriptions'
import { useLang } from '@/components/LanguageProvider'
import { useOnlineUsers } from '@/components/PresenceProvider'
import MatchCardDeck, { DeckMatchItem } from '@/components/MatchCardDeck'
import Navbar from '@/components/Navbar'
import Footer from '@/components/Footer'
import Link from 'next/link'
import {
  Search, SlidersHorizontal, Heart, Crown, X,
  Check, ShieldCheck, MessageCircle, Layers, LayoutGrid, Sparkles
} from 'lucide-react'
import { getAge } from '@/lib/utils'
import { UpgradeBar } from '@/components/PremiumNudge'
import { PLAN_PRICING } from '@/lib/pricing'
import toast from 'react-hot-toast'

const COMMUNITIES = [
  { value: 'all', label: 'All Communities' },
  { value: 'lodhi_kshatriya', label: 'Lodhi Kshatriya' },
  { value: 'pawar', label: 'Pawar Samaj' },
  { value: 'kirar', label: 'Kirar Samaj' },
  { value: 'kurmi', label: 'Kurmi Samaj' },
  { value: 'teli', label: 'Teli Samaj' },
  { value: 'yadav', label: 'Yadav Samaj' },
  { value: 'gond', label: 'Gond Samaj' },
  { value: 'rajput', label: 'Rajput Samaj' },
  { value: 'brahmin', label: 'Brahmin Samaj' },
]

type QuickChip = 'all' | 'same_city' | 'same_state' | 'gotra_safe' | 'govt' | 'tech' | 'medical' | 'business'
type SortMode = 'best' | 'online'

export default function ProfilesPage() {
  const router = useRouter()
  const { t } = useLang()
  const onlineUsers = useOnlineUsers()

  const [profiles, setProfiles] = useState<any[]>([])
  const [filtered, setFiltered] = useState<any[]>([])
  const [myProfile, setMyProfile] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [gender, setGender] = useState<'all' | 'male' | 'female'>('all')
  const [community, setCommunity] = useState('all')
  const [quickChip, setQuickChip] = useState<QuickChip>('all')
  const [sortBy, setSortBy] = useState<SortMode>('best')
  const [viewMode, setViewMode] = useState<'grid' | 'swipe'>('grid')
  const [showFilters, setShowFilters] = useState(false)
  const [sentInterests, setSentInterests] = useState<Set<string>>(new Set())
  const [receivedFrom, setReceivedFrom] = useState<Set<string>>(new Set())
  const [chatByPartner, setChatByPartner] = useState<Record<string, string>>({})
  const [sending, setSending] = useState<string | null>(null)

  useEffect(() => { loadData() }, [])

  useEffect(() => {
    let result = [...profiles]
    if (search) {
      const q = search.toLowerCase()
      result = result.filter(p =>
        p.name?.toLowerCase().includes(q) ||
        p.city?.toLowerCase().includes(q) ||
        p.occupation?.toLowerCase().includes(q) ||
        p.education?.toLowerCase().includes(q)
      )
    }
    if (gender !== 'all') result = result.filter(p => p.gender === gender)
    if (community !== 'all') result = result.filter(p => p.community === community)

    if (quickChip === 'same_city' && myProfile?.city) {
      const myCity = String(myProfile.city).trim().toLowerCase()
      result = result.filter(p => String(p.city || '').trim().toLowerCase() === myCity)
    } else if (quickChip === 'same_state' && myProfile?.state) {
      const myState = String(myProfile.state).trim().toLowerCase()
      result = result.filter(p => String(p.state || '').trim().toLowerCase() === myState)
    } else if (quickChip === 'gotra_safe') {
      result = result.filter(p => p._insight?.gotraSafe === true)
    } else if (quickChip === 'govt') {
      result = result.filter(p => /govt|government|teacher|bank|officer|police|army|ias|ips/i.test(`${p.occupation || ''} ${p.education || ''}`))
    } else if (quickChip === 'tech') {
      result = result.filter(p => /engineer|software|it|developer|tech|mca|b\.?tech/i.test(`${p.occupation || ''} ${p.education || ''}`))
    } else if (quickChip === 'medical') {
      result = result.filter(p => /doctor|nurse|medical|pharma|mbbs|bams|bhms|dentist/i.test(`${p.occupation || ''} ${p.education || ''}`))
    } else if (quickChip === 'business') {
      result = result.filter(p => /business|self|trader|shop|owner|entrepreneur|farm/i.test(`${p.occupation || ''} ${p.education || ''}`))
    }

    if (sortBy === 'best') {
      result.sort((a, b) => (b._insight?.score || 0) - (a._insight?.score || 0))
    } else if (sortBy === 'online') {
      result.sort((a, b) => {
        const aOn = onlineUsers.has(a.id) ? 1 : 0
        const bOn = onlineUsers.has(b.id) ? 1 : 0
        if (bOn !== aOn) return bOn - aOn
        return (b._insight?.score || 0) - (a._insight?.score || 0)
      })
    }

    setFiltered(result)
  }, [search, gender, community, quickChip, sortBy, profiles, myProfile, onlineUsers])

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { router.push('/login'); return }

    const { data: prof } = await supabase
      .from('profiles').select('*').eq('user_id', user.id).maybeSingle()
    if (!prof) { router.push('/onboard'); return }
    const effective = getEffectivePlan(prof)
    setMyProfile({ ...prof, plan: effective.plan, is_premium: effective.isPremium })

    const plan = effective.plan
    const isGold = plan === 'gold'
    const isSilver = plan === 'silver' || isGold
    const showAllCommunities = isGold

    const adminId = process.env.NEXT_PUBLIC_ADMIN_USER_ID
    if (user.id === adminId) {
      setGender('all')
    } else {
      setGender(prof.gender === 'male' ? 'female' : 'male')
    }

    let query = supabase
      .from('profiles')
      .select('id,name,photo_url,date_of_birth,city,state,education,occupation,plan,is_premium,gender,community,gotra,about_me,completeness,height_cm')
      .eq('status', 'approved')
      .neq('user_id', user.id)

    if (adminId) query = (query as any).neq('user_id', adminId)

    const isAdmin = user.id === adminId
    if (!isAdmin && !showAllCommunities && prof?.community) {
      query = (query as any).eq('community', prof.community)
    }

    const [{ data }, { data: allInterests }, { data: myChats }] = await Promise.all([
      (query as any)
        .order('is_premium', { ascending: false })
        .order('completeness', { ascending: false })
        .limit(isSilver ? 200 : 20),
      supabase
        .from('interests')
        .select('sender_id,receiver_id,status')
        .or(`sender_id.eq.${prof.id},receiver_id.eq.${prof.id}`),
      supabase
        .from('chats')
        .select('id,user1_id,user2_id')
        .or(`user1_id.eq.${prof.id},user2_id.eq.${prof.id}`),
    ])

    const enriched = (data || []).map((p: any) => ({
      ...p,
      _insight: computeMatchInsight(prof, p),
    }))
    setProfiles(enriched)

    const sentSet = new Set<string>()
    const recvSet = new Set<string>()
    ;(allInterests || []).forEach((item: any) => {
      if (item.sender_id === prof.id && item.status !== 'rejected') sentSet.add(item.receiver_id)
      if (item.receiver_id === prof.id && item.status === 'pending') recvSet.add(item.sender_id)
    })
    setSentInterests(sentSet)
    setReceivedFrom(recvSet)

    const chatMap: Record<string, string> = {}
    ;(myChats || []).forEach((c: any) => {
      const other = c.user1_id === prof.id ? c.user2_id : c.user1_id
      if (other) chatMap[other] = c.id
    })
    setChatByPartner(chatMap)

    setLoading(false)
  }

  async function sendInterest(receiverId: string): Promise<boolean> {
    if (!myProfile || sending) return false
    if (sentInterests.has(receiverId)) return true

    const plan = myProfile?.plan || 'free'
    const isSilver = plan === 'silver' || plan === 'gold'
    if (!isSilver && sentInterests.size >= 2) {
      toast.error(t('Daily limit reached! Upgrade to Silver for unlimited interests.', 'आज की सीमा पूरी! असीमित प्रस्ताव के लिए Silver लें।'), { duration: 4000 })
      return false
    }

    setSending(receiverId)
    try {
      const { error } = await supabase.from('interests').insert({
        sender_id: myProfile.id, receiver_id: receiverId, status: 'pending'
      })
      if (error) throw error
      setSentInterests(p => new Set(Array.from(p).concat(receiverId)))
      toast.success(t('Interest sent! 💝', 'प्रस्ताव भेजा गया! 💝'))
      await Notifications.interestReceived(receiverId, myProfile.name, myProfile.id)
      return true
    } catch (e: any) {
      if (e.message?.includes('unique')) {
        toast.error(t('Interest already sent!', 'प्रस्ताव पहले ही भेजा जा चुका है!'))
        return true
      }
      toast.error(t('Failed to send interest', 'प्रस्ताव भेजने में समस्या आई'))
      return false
    } finally { setSending(null) }
  }

  const plan = myProfile?.plan || 'free'
  const isGold = plan === 'gold'
  const isSilver = plan === 'silver' || isGold
  const isLimited = !isSilver
  const showAllComms = isGold

  const visibleCount = isLimited ? Math.min(filtered.length, 10) : filtered.length
  const visibleProfiles = filtered.slice(0, visibleCount)
  const onlineCount = filtered.filter(p => onlineUsers.has(p.id)).length

  const deckItems: DeckMatchItem[] = visibleProfiles.map((p, idx) => ({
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
    isSent: sentInterests.has(p.id),
    isBlurred: isLimited && idx >= 6,
  }))

  const avatarColors: Record<string, [string, string]> = {
    A: ['#fce7f3', '#9d174d'], B: ['#ede9fe', '#4c1d95'], C: ['#d1fae5', '#065f46'],
    D: ['#fef9c3', '#713f12'], E: ['#dbeafe', '#1e40af'], M: ['#fce7f3', '#9d174d'],
    P: ['#fce7f3', '#9d174d'], R: ['#ede9fe', '#4c1d95'], S: ['#d1fae5', '#065f46'],
    V: ['#fef9c3', '#713f12'],
  }
  function getAvatar(name: string) {
    const k = name?.charAt(0)?.toUpperCase() || 'A'
    return avatarColors[k] || ['#f1f5f9', '#475569']
  }

  const quickChips: { id: QuickChip; label: string }[] = [
    { id: 'all', label: t('All', 'सभी') },
    ...(myProfile?.city ? [{ id: 'same_city' as QuickChip, label: t('📍 My City', '📍 मेरा शहर') }] : []),
    ...(myProfile?.state ? [{ id: 'same_state' as QuickChip, label: t('🗺️ My State', '🗺️ मेरा राज्य') }] : []),
    { id: 'gotra_safe', label: t('✓ Gotra Safe', '✓ गोत्र सुरक्षित') },
    { id: 'govt', label: t('🏛️ Govt / Teaching', '🏛️ सरकारी / शिक्षक') },
    { id: 'tech', label: t('💻 IT / Engg', '💻 इंजीनियरिंग') },
    { id: 'medical', label: t('⚕️ Medical', '⚕️ मेडिकल') },
    { id: 'business', label: t('🏪 Business', '🏪 व्यापार') },
  ]

  return (
    <div className="min-h-screen bg-[#fffaf6]">
      <Navbar />
      <div className="pt-20 pb-28 md:pb-16 max-w-6xl mx-auto px-4 sm:px-6">

        {/* Header */}
        <div className="py-4 sm:py-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#431407] mb-0.5"
              style={{ fontFamily: 'Georgia,serif' }}>
              {t('Find Your Match', 'उपयुक्त जीवनसाथी खोजें')}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-stone-500 text-xs sm:text-sm">
              <span>
                <strong className="text-[#431407]">{filtered.length}</strong> {t('verified profiles', 'सत्यापित प्रोफ़ाइल')}
              </span>
              {onlineCount > 0 && (
                <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 border border-emerald-200 text-[11px] font-bold px-2 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> {onlineCount} {t('online now', 'ऑनलाइन')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Swipe vs Grid View Switcher */}
            <div className="inline-flex bg-white border border-orange-200 rounded-xl p-0.5 shadow-sm">
              <button
                type="button"
                onClick={() => setViewMode('swipe')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors
                  ${viewMode === 'swipe' ? 'bg-[#c2410c] text-white' : 'text-stone-600 hover:text-[#7c2d12]'}`}
              >
                <Layers className="w-3.5 h-3.5" /> {t('Swipe', 'स्वाइप')}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors
                  ${viewMode === 'grid' ? 'bg-[#c2410c] text-white' : 'text-stone-600 hover:text-[#7c2d12]'}`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> {t('Grid', 'ग्रिड')}
              </button>
            </div>

            {!showAllComms && (
              <Link href="/premium"
                className="hidden sm:inline-flex text-[11px] bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#9a3412] px-3 py-2 rounded-xl font-bold transition-colors">
                🏘️ {myProfile?.community?.replace(/_/g, ' ') || t('Your Community', 'आपका समाज')} · {t('All ↗', 'सभी ↗')}
              </Link>
            )}
          </div>
        </div>

        {/* Search + Sort + Quick Chips */}
        <div className="bg-white rounded-3xl border border-orange-100 shadow-sm p-3.5 sm:p-4 mb-5 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-300" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder={t('Search name, city, education, job…', 'नाम, शहर, शिक्षा या कार्य खोजें…')}
                className="w-full pl-10 pr-4 py-2.5 sm:py-3 bg-[#fffaf6] border border-orange-100 rounded-xl
                           text-sm outline-none focus:border-orange-400 focus:bg-white transition-all" />
            </div>
            <button onClick={() => setShowFilters(p => !p)}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold
                          transition-all flex-shrink-0
                ${showFilters ? 'bg-[#c2410c] border-[#c2410c] text-white' : 'border-orange-200 text-[#7c2d12] hover:bg-orange-50'}`}>
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden sm:inline">{t('Filters', 'फ़िल्टर')}</span>
            </button>
            <Link
              href="/assistant"
              title={t('Ask AI by voice or Hindi/English', 'बोलकर AI से रिश्ते पूछें')}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#ea580c] to-[#c2410c] hover:from-[#c2410c] hover:to-[#9a3412] text-white text-xs sm:text-sm font-bold shadow-sm flex-shrink-0 transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">{t('Ask AI', 'AI खोज')}</span>
            </Link>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 flex-1 min-w-0">
              {quickChips.map(chip => (
                <button
                  key={chip.id}
                  onClick={() => setQuickChip(chip.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all
                    ${quickChip === chip.id
                      ? 'bg-[#c2410c] text-white border-[#c2410c] shadow-sm'
                      : 'bg-[#fffaf6] text-stone-600 border-orange-100 hover:border-orange-300'}`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="inline-flex bg-[#fffaf6] border border-orange-100 rounded-xl p-0.5 flex-shrink-0">
              {[
                { id: 'best' as SortMode, label: t('Best Match', 'सर्वश्रेष्ठ') },
                { id: 'online' as SortMode, label: t('Online', 'ऑनलाइन') },
              ].map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortBy(s.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors
                    ${sortBy === s.id ? 'bg-white text-[#c2410c] shadow-sm' : 'text-stone-500 hover:text-stone-700'}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {showFilters && (
            <div className="pt-3 border-t border-stone-100 space-y-4 animate-fade-up">
              <div>
                <label className="text-xs font-semibold text-stone-500 uppercase tracking-wide block mb-2">
                  {t('Looking for', 'किसे खोज रहे हैं')}
                </label>
                <div className="flex gap-2 flex-wrap">
                  {[
                    { v: 'all', l: t('Everyone', 'सभी') },
                    { v: 'female', l: t('Bride 👰', 'वधू 👰') },
                    { v: 'male', l: t('Groom 🤵', 'वर 🤵') },
                  ].map(g => (
                    <button key={g.v} onClick={() => setGender(g.v as 'all' | 'male' | 'female')}
                      className={`px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-all
                        ${gender === g.v ? 'bg-orange-50 border-orange-400 text-orange-700' : 'border-stone-200 text-stone-600 hover:border-orange-300'}`}>
                      {g.l}
                    </button>
                  ))}
                </div>
              </div>

              {showAllComms ? (
                <div>
                  <label className="text-xs font-semibold text-stone-500 uppercase tracking-wide block mb-2">
                    {t('Community · समाज', 'समाज चुनें')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {COMMUNITIES.map(c => (
                      <button key={c.value} onClick={() => setCommunity(c.value)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all
                          ${community === c.value ? 'bg-orange-50 border-orange-400 text-orange-700' : 'border-stone-200 text-stone-600 hover:border-orange-300'}`}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 flex items-center justify-between gap-3">
                  <p className="text-xs text-amber-900 font-medium flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-600 flex-shrink-0" />
                    <span>{t('Gold lets you browse all 11+ communities across India.', 'Gold प्लान से सभी 11+ समाजों की प्रोफ़ाइल देखें।')}</span>
                  </p>
                  <Link href="/premium?plan=gold"
                    className="text-xs font-bold bg-[#c2410c] text-white px-3 py-1.5 rounded-lg flex-shrink-0">
                    {t('Upgrade', 'अपग्रेड')}
                  </Link>
                </div>
              )}

              {(search || gender !== 'all' || community !== 'all' || quickChip !== 'all') && (
                <button onClick={() => { setSearch(''); setGender('all'); setCommunity('all'); setQuickChip('all') }}
                  className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-700 font-semibold">
                  <X className="w-3.5 h-3.5" /> {t('Clear all filters', 'सभी फ़िल्टर हटाएं')}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Interest limit warning */}
        {isLimited && sentInterests.size >= 2 && (
          <div className="bg-orange-50 border border-orange-200 rounded-2xl p-3.5 mb-5 flex items-center gap-3">
            <Crown className="w-5 h-5 text-orange-500 flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-orange-900">{t('Free plan interest limit reached', 'आज की प्रस्ताव सीमा पूरी हो गई')}</p>
              <p className="text-xs text-orange-700">{t('Upgrade to Silver for unlimited interests & clear photos', 'असीमित प्रस्ताव व साफ फोटो के लिए Silver लें')}</p>
            </div>
            <Link href="/premium?plan=silver"
              className="bg-[#c2410c] text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-[#9a3412] transition-colors flex-shrink-0">
              {t('Upgrade', 'अपग्रेड')}
            </Link>
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="bg-white rounded-3xl border border-stone-100 overflow-hidden animate-pulse">
                <div className="aspect-[4/4.5] bg-stone-100" />
                <div className="p-3.5 space-y-2">
                  <div className="h-3.5 bg-stone-100 rounded w-2/3" />
                  <div className="h-8 bg-stone-100 rounded-xl w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-3xl border border-orange-100">
            <div className="text-5xl mb-3">🔍</div>
            <p className="font-bold text-[#431407] mb-1">{t('No profiles match these filters', 'इस फ़िल्टर में कोई प्रोफ़ाइल नहीं मिली')}</p>
            <p className="text-stone-400 text-xs mb-4">{t('Try clearing filters or switching chip above', 'कृपया फ़िल्टर बदलकर पुनः देखें')}</p>
            <button onClick={() => { setSearch(''); setGender('all'); setCommunity('all'); setQuickChip('all') }}
              className="bg-[#c2410c] text-white text-xs font-bold px-5 py-2.5 rounded-xl">
              {t('Reset Filters', 'फ़िल्टर रीसेट करें')}
            </button>
          </div>
        ) : viewMode === 'swipe' ? (
          <div className="py-2 animate-fade-up">
            <MatchCardDeck
              items={deckItems}
              mode="discover"
              onlineUsers={onlineUsers}
              busyId={sending}
              onPrimaryAction={(item) => sendInterest(item.id)}
              emptyTitle={t('You reviewed all profiles here!', 'आपने सभी प्रोफ़ाइल देख ली हैं!')}
              emptySubtitle={t('Reset filters or switch back to Grid view to revisit any match.', 'फ़िल्टर बदलें या सभी को देखने के लिए ग्रिड चुनें।')}
              onEmptyActionLabel={t('Switch to Grid View', 'ग्रिड देखें')}
              onEmptyAction={() => setViewMode('grid')}
            />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 animate-fade-up">
              {visibleProfiles.map((p, idx) => {
                const [avBg, avColor] = getAvatar(p.name)
                const isSent = sentInterests.has(p.id)
                const hasReceived = receivedFrom.has(p.id)
                const existingChatId = chatByPartner[p.id]
                const isOnline = onlineUsers.has(p.id)
                const isBlurred = isLimited && idx >= 6

                return (
                  <div key={p.id}
                    className="bg-white rounded-3xl border border-orange-100 overflow-hidden
                               hover:border-orange-300 shadow-sm card-interactive group flex flex-col">
                    <Link href={isBlurred ? '/premium' : `/profiles/${p.id}`} className="relative block aspect-[4/4.6] bg-stone-100 overflow-hidden">
                      {p.photo_url ? (
                        <img src={p.photo_url}
                          className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300
                            ${isBlurred ? 'blur-md scale-105' : ''}`}
                          alt={p.name} />
                      ) : (
                        <div className={`w-full h-full flex items-center justify-center text-4xl font-black
                          ${isBlurred ? 'blur-md' : ''}`}
                          style={{ background: `linear-gradient(135deg,${avBg},${avBg}CC)`, color: avColor }}>
                          {p.name?.charAt(0)}
                        </div>
                      )}

                      {!isBlurred && (
                        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/35 to-transparent pointer-events-none" />
                      )}

                      {isBlurred && (
                        <div className="absolute inset-0 backdrop-blur-[2px] bg-white/30 flex flex-col items-center justify-center p-3">
                          <div className="bg-white rounded-2xl p-3 shadow-lg text-center">
                            <Crown className="w-5 h-5 text-orange-500 mx-auto mb-1" />
                            <p className="text-xs font-bold text-stone-800">{t('Upgrade to view', 'देखने के लिए अपग्रेड')}</p>
                            <span className="text-[10px] text-orange-600 font-bold">{t('Go Silver →', 'Silver लें →')}</span>
                          </div>
                        </div>
                      )}

                      {!isBlurred && isOnline ? (
                        <div className="absolute top-2.5 left-2.5 bg-emerald-500 text-white text-[9px] font-bold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> {t('Online', 'ऑनलाइन')}
                        </div>
                      ) : (
                        <div className="absolute top-2.5 left-2.5 w-5 h-5 bg-emerald-500 rounded-full flex items-center justify-center shadow-sm">
                          <Check className="w-3 h-3 text-white" />
                        </div>
                      )}

                      {!isBlurred && (
                        <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                          {p.plan === 'gold' && (
                            <div className="bg-amber-300 rounded-lg px-1.5 py-0.5 flex items-center gap-0.5 shadow-sm">
                              <Crown className="w-2.5 h-2.5 text-amber-950" />
                              <span className="text-[9px] font-black text-amber-950">Gold</span>
                            </div>
                          )}
                          {p._insight && (
                            <div className="bg-white/95 backdrop-blur-sm text-[#7c2d12] rounded-lg px-1.5 py-0.5 text-[10px] font-black shadow-sm">
                              {p._insight.score}%
                            </div>
                          )}
                        </div>
                      )}

                      {!isBlurred && (
                        <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white">
                          {p._insight?.gotraSafe === true && (
                            <span className="inline-flex items-center gap-1 bg-emerald-500/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full mb-1">
                              <ShieldCheck className="w-2.5 h-2.5" /> {t('Gotra Safe', 'गोत्र सुरक्षित')}
                            </span>
                          )}
                          <h3 className="font-bold text-sm truncate drop-shadow-sm">
                            {p.name}
                          </h3>
                          <p className="text-[11px] text-white/85 truncate">
                            {p.date_of_birth ? `${getAge(p.date_of_birth)} ${t('yrs', 'वर्ष')}` : ''}{p.city ? ` · ${p.city}` : ''}
                          </p>
                        </div>
                      )}
                    </Link>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                      <p className="text-[11px] text-stone-600 font-medium truncate">
                        {isBlurred
                          ? t('Complete profile locked', 'प्रोफ़ाइल लॉक है')
                          : ([p.occupation, p.education].filter(Boolean).join(' · ') || t('Verified community member', 'सत्यापित सदस्य'))}
                      </p>

                      {!isBlurred ? (
                        existingChatId ? (
                          <Link href={`/chat/${existingChatId}`}
                            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white transition-colors">
                            <MessageCircle className="w-3.5 h-3.5" /> {t('Open Chat', 'चैट खोलें')}
                          </Link>
                        ) : hasReceived ? (
                          <Link href={`/profiles/${p.id}`}
                            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold bg-pink-600 hover:bg-pink-700 text-white transition-colors">
                            <Heart className="w-3.5 h-3.5 fill-white" /> {t('View & Accept', 'प्रस्ताव देखें')}
                          </Link>
                        ) : (
                          <button onClick={() => sendInterest(p.id)}
                            disabled={isSent || sending === p.id || (isLimited && sentInterests.size >= 2)}
                            className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-xl
                                        text-xs font-bold transition-all
                              ${isSent
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                : (isLimited && sentInterests.size >= 2)
                                  ? 'bg-stone-50 text-stone-400 border border-stone-200 cursor-not-allowed'
                                  : 'bg-[#c2410c] hover:bg-[#9a3412] text-white'}`}>
                            {isSent
                              ? <><Check className="w-3.5 h-3.5" /> {t('Sent', 'भेजा गया')}</>
                              : sending === p.id
                                ? <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                : (isLimited && sentInterests.size >= 2)
                                  ? t('🔒 Limit reached', '🔒 सीमा पूरी')
                                  : <><Heart className="w-3.5 h-3.5" /> {t('Send Interest', 'प्रस्ताव भेजें')}</>}
                          </button>
                        )
                      ) : (
                        <Link href="/premium?plan=silver"
                          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl
                                     text-xs font-bold bg-orange-50 text-[#c2410c] border border-orange-200
                                     hover:bg-orange-100 transition-colors">
                          <Crown className="w-3.5 h-3.5" /> {t('Unlock Profile', 'प्रोफ़ाइल खोलें')}
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Premium upsell */}
            {isLimited && filtered.length > 6 && (
              <div className="mt-8 bg-gradient-to-br from-[#fff5eb] via-white to-amber-50 border-2 border-orange-200 rounded-3xl p-6 sm:p-8 text-center shadow-sm">
                <Crown className="w-8 h-8 text-amber-500 fill-amber-400 mx-auto mb-3" />
                <h3 className="text-[#431407] font-black text-lg mb-2"
                  style={{ fontFamily: 'Georgia,serif' }}>
                  {filtered.length - 6}+ {t('more profiles waiting', 'और प्रोफ़ाइल उपलब्ध हैं')}
                </h3>
                <p className="text-stone-600 text-sm mb-2">
                  {t('Upgrade to Silver — unlimited profiles, clear photos, view contacts.', 'Silver लें — असीमित प्रोफ़ाइल, स्पष्ट फोटो और संपर्क नंबर।')}
                </p>
                <p className="text-stone-400 text-xs mb-5">
                  {t('Gold members browse all 11+ communities across India', 'Gold सदस्य भारत के सभी 11+ समाजों की प्रोफ़ाइल देख सकते हैं')}
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <Link href="/premium?plan=silver"
                    className="inline-flex items-center justify-center gap-2 bg-[#c2410c] text-white
                               font-bold px-6 py-3 rounded-2xl transition-colors text-sm hover:bg-[#9a3412]">
                    💎 Silver — ₹{PLAN_PRICING.silver[1]}/{t('mo', 'माह')}
                  </Link>
                  <Link href="/premium?plan=gold"
                    className="inline-flex items-center justify-center gap-2 bg-amber-100 hover:bg-amber-200
                               text-[#431407] border border-amber-300 font-bold px-6 py-3 rounded-2xl
                               transition-colors text-sm">
                    <Crown className="w-4 h-4 text-amber-700" /> Gold — ₹{PLAN_PRICING.gold[1]}/{t('mo', 'माह')}
                  </Link>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {isLimited && !loading && profiles.length > 0 && viewMode === 'grid' && (
        <UpgradeBar
          message={t(
            `${filtered.length - Math.min(filtered.length, 6)} profiles hidden · Upgrade to Silver to see all`,
            `${filtered.length - Math.min(filtered.length, 6)} प्रोफ़ाइल छिपी हैं · सभी देखने के लिए Silver लें`
          )}
        />
      )}

      <div className="hidden md:block">
        <Footer />
      </div>
    </div>
  )
}
