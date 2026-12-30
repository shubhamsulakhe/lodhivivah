'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { Notifications } from '@/lib/notifications'
import { parseBiodataText, ParsedBiodata } from '@/lib/biodataParser'
import { useLang } from '@/components/LanguageProvider'
import {
  ArrowRight, Check, CheckCircle2, Crown, FileText,
  Heart, Loader2, Mic, MicOff, RotateCcw, ShieldCheck, Sparkles, X
} from 'lucide-react'
import toast from 'react-hot-toast'

interface AiMatchCard {
  id: string
  name: string
  age: number | null
  city: string
  state: string
  education: string
  occupation: string
  gotra: string
  photo_url: string
  plan: string
  sammelan_verified?: boolean
  score: number
  gotraSafe: boolean | null
  reasons: string[]
}

interface ChatMessage {
  from: 'user' | 'bot'
  text: string
  matches?: AiMatchCard[]
  filterTags?: string[]
  suggestions?: string[]
  appliedCriteria?: any
  requiresAuth?: boolean
  needsOnboard?: boolean
  quotaReached?: boolean
}

interface WedlyAiClientProps {
  variant?: 'full' | 'widget'
  initialMode?: 'chat' | 'biodata'
  onClose?: () => void
}

export default function WedlyAiClient({
  variant = 'full',
  initialMode = 'chat',
  onClose,
}: WedlyAiClientProps) {
  const { lang, t } = useLang()
  const [mode, setMode] = useState<'chat' | 'biodata'>(initialMode)
  const [myProfile, setMyProfile] = useState<any>(null)
  const [sentIds, setSentIds] = useState<Set<string>>(new Set())
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)
  const [listening, setListening] = useState(false)
  const [micSupported, setMicSupported] = useState(false)
  const [biodataText, setBiodataText] = useState('')
  const [parsedBiodata, setParsedBiodata] = useState<ParsedBiodata | null>(null)

  const initialGreeting = lang === 'hi'
    ? 'नमस्ते 🙏 मैं Wedly AI सहायक हूँ। शहर, उम्र या नौकरी बोलकर/लिखकर सीधे लाइव रिश्ते पूछें — या WhatsApp बायोडाटा पेस्ट करें!'
    : 'Namaste 🙏 I am Wedly AI Sahayak. Ask by voice or text for verified matches by city, age, job, or Gotra!'

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      from: 'bot',
      text: initialGreeting,
    },
  ])

  const scrollRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<any>(null)

  useEffect(() => {
    setMode(initialMode)
  }, [initialMode])

  useEffect(() => {
    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null
    setMicSupported(Boolean(SpeechRec))

    async function loadViewer() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) return
      const { data: prof } = await supabase
        .from('profiles')
        .select('id, name, gender, community, plan, gotra')
        .eq('user_id', session.user.id)
        .maybeSingle()
      if (prof) {
        setMyProfile(prof)
        const { data: sentRows } = await supabase
          .from('interests')
          .select('receiver_id')
          .eq('sender_id', prof.id)
        if (sentRows) {
          setSentIds(new Set(sentRows.map((r: any) => r.receiver_id)))
        }
      }
    }
    loadViewer()
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, thinking])

  function resetConversation() {
    setMessages([{ from: 'bot', text: initialGreeting }])
    setInput('')
  }

  async function sendMessage(override?: string) {
    const text = (override ?? input).trim()
    if (!text || thinking) return

    const recentHistory = messages.slice(-6).map(m => ({
      role: (m.from === 'bot' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: m.text,
    }))
    const lastCriteria = [...messages].reverse().find(m => m.appliedCriteria)?.appliedCriteria

    setMessages(prev => [...prev, { from: 'user', text }])
    if (!override) setInput('')
    setThinking(true)

    try {
      const { data: { session } } = await supabase.auth.getSession()
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`
      }

      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: text,
          lang,
          history: recentHistory,
          previousCriteria: lastCriteria,
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data?.error || 'Assistant unavailable')
      }

      setMessages(prev => [
        ...prev,
        {
          from: 'bot',
          text: data.reply,
          matches: Array.isArray(data.matches) ? data.matches : [],
          filterTags: Array.isArray(data.filterTags) ? data.filterTags : [],
          suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
          appliedCriteria: data.appliedCriteria || undefined,
          requiresAuth: Boolean(data.requiresAuthForMatches),
          needsOnboard: Boolean(data.needsOnboard),
          quotaReached: Boolean(data.quotaReached),
        },
      ])
    } catch {
      setMessages(prev => [
        ...prev,
        {
          from: 'bot',
          text: t(
            'Sorry, could not reach Wedly AI right now. Please try again in a moment.',
            'क्षमा करें, अभी AI सहायक से संपर्क नहीं हो सका। कृपया पुनः प्रयास करें।'
          ),
        },
      ])
    } finally {
      setThinking(false)
    }
  }

  function toggleVoiceMic() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop()
      setListening(false)
      return
    }
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRec) {
      toast.error(t('Voice input is not supported in this browser.', 'इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है।'))
      return
    }

    const rec = new SpeechRec()
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'
    rec.interimResults = false
    rec.maxAlternatives = 1

    rec.onstart = () => setListening(true)
    rec.onerror = () => {
      setListening(false)
      toast.error(t('Could not capture voice — please speak clearly or type.', 'आवाज़ स्पष्ट नहीं आई — कृपया फिर से बोलें या टाइप करें।'))
    }
    rec.onend = () => setListening(false)
    rec.onresult = (event: any) => {
      const spoken = event?.results?.[0]?.[0]?.transcript?.trim()
      if (spoken) {
        setInput(spoken)
        sendMessage(spoken)
      }
    }

    recognitionRef.current = rec
    rec.start()
  }

  async function sendInterestFromAi(match: AiMatchCard) {
    if (!myProfile) {
      toast.error(t('Please complete your profile first.', 'कृपया पहले अपनी प्रोफ़ाइल पूरी करें।'))
      return
    }
    if (sentIds.has(match.id) || sendingId) return
    setSendingId(match.id)
    try {
      const { error } = await supabase.from('interests').insert({
        sender_id: myProfile.id,
        receiver_id: match.id,
        status: 'pending',
      })
      if (error) throw error
      setSentIds(prev => new Set(Array.from(prev).concat(match.id)))
      toast.success(t(`Interest sent to ${match.name}! 💝`, `${match.name} को प्रस्ताव भेजा गया! 💝`))
      await Notifications.interestReceived(match.id, myProfile.name, myProfile.id)
    } catch (e: any) {
      if (e?.message?.includes('unique')) {
        setSentIds(prev => new Set(Array.from(prev).concat(match.id)))
      } else {
        toast.error(t('Could not send interest', 'प्रस्ताव भेजने में समस्या आई'))
      }
    } finally {
      setSendingId(null)
    }
  }

  function handleParseBiodata() {
    const clean = biodataText.trim()
    if (!clean) return
    const parsed = parseBiodataText(clean)
    setParsedBiodata(parsed)
    try {
      sessionStorage.setItem('wedly_prefill', JSON.stringify(parsed))
    } catch {}
  }

  const starterPrompts = myProfile
    ? [
        t('Matches under 28 years', '28 वर्ष से कम रिश्ते दिखाओ'),
        t('Gotra-safe matches in Bhopal or Jabalpur', 'भोपाल या जबलपुर में गोत्र-सुरक्षित रिश्ते'),
        t('Govt job or Teacher matches', 'सरकारी नौकरी या शिक्षक वाले रिश्ते'),
        t('Next Samaj Sammelan details?', 'अगला परिचय सम्मेलन कब है?'),
      ]
    : [
        t('How many verified profiles are live?', 'अभी कितनी प्रोफ़ाइल लाइव हैं?'),
        t('When is the next Samaj Sammelan?', 'अगला परिचय सम्मेलन कब है?'),
        t('Show Free vs Silver plan details', 'Free vs Silver प्लान देखें'),
        t('Matches in Madhya Pradesh', 'मध्य प्रदेश के रिश्ते दिखाओ'),
      ]

  const lastBotMsg = [...messages].reverse().find(m => m.from === 'bot')
  const visibleSuggestions =
    messages.length <= 1
      ? starterPrompts
      : Array.isArray(lastBotMsg?.suggestions) && lastBotMsg.suggestions.length > 0
        ? lastBotMsg.suggestions
        : []

  const isFull = variant === 'full'

  return (
    <div className={`bg-white flex flex-col overflow-hidden ${isFull ? 'rounded-3xl border border-orange-200/80 shadow-sm max-h-[calc(100dvh-185px)]' : 'rounded-3xl shadow-2xl border border-orange-200 h-[500px]'}`}>
      {/* Header */}
      <div className="bg-gradient-to-r from-[#fff3e6] via-[#fffaf6] to-[#ffedd5] border-b border-orange-200/70 px-4 py-3 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#ea580c] to-[#c2410c] text-white flex items-center justify-center shadow-sm flex-shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-black text-[#431407] truncate" style={{ fontFamily: 'Georgia,serif' }}>
                {t('Wedly AI Sahayak', 'Wedly AI सहायक')}
              </h2>
              <span className="text-[9px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full">
                {t('Live DB', 'लाइव')}
              </span>
            </div>
            <p className="text-[10px] text-[#9a3412]/80 truncate">
              {t('Voice search · Gotra-safe AI matching · Biodata fill', 'बोलकर रिश्ते खोजें · गोत्र व बायोडाटा सहायता')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {messages.length > 1 && mode === 'chat' && (
            <button
              type="button"
              onClick={resetConversation}
              title={t('New Chat', 'नई खोज शुरू करें')}
              aria-label={t('Reset chat', 'नई खोज')}
              className="w-8 h-8 rounded-xl bg-white/80 hover:bg-orange-100 text-[#9a3412] flex items-center justify-center border border-orange-200/70"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
          {!isFull && (
            <Link
              href="/assistant"
              onClick={onClose}
              className="text-[10px] font-bold text-[#c2410c] bg-white border border-orange-200 px-2.5 py-1 rounded-lg hover:bg-orange-50"
            >
              {t('Full View', 'बड़ा करें')}
            </Link>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t('Close', 'बंद करें')}
              className="w-8 h-8 rounded-xl bg-white/80 hover:bg-orange-100 text-stone-600 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 border-b border-orange-100 bg-[#fffaf6] p-1.5 gap-1.5 flex-shrink-0">
        <button
          type="button"
          onClick={() => setMode('chat')}
          className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5
            ${mode === 'chat' ? 'bg-[#c2410c] text-white shadow-sm' : 'text-stone-600 hover:bg-orange-50'}`}
        >
          <Sparkles className="w-3.5 h-3.5" /> {t('AI Match Finder', 'AI रिश्ता खोज')}
        </button>
        <button
          type="button"
          onClick={() => setMode('biodata')}
          className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5
            ${mode === 'biodata' ? 'bg-[#c2410c] text-white shadow-sm' : 'text-stone-600 hover:bg-orange-50'}`}
        >
          <FileText className="w-3.5 h-3.5" /> {t('WhatsApp Biodata Fill', 'बायोडाटा ऑटो-फिल')}
        </button>
      </div>

      {mode === 'chat' ? (
        <>
          {/* Conversation & Live Match Cards */}
          <div ref={scrollRef} className={`flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-[#fffaf6] ${isFull ? 'min-h-[150px] sm:min-h-[200px]' : ''}`}>
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.from === 'user' ? 'items-end' : 'items-start'} gap-2`}>
                <div
                  className={`max-w-[90%] sm:max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-sm
                    ${m.from === 'user'
                      ? 'bg-[#c2410c] text-white rounded-tr-sm'
                      : 'bg-white border border-orange-100 text-stone-800 rounded-tl-sm'}`}
                >
                  {m.text}

                  {m.filterTags && m.filterTags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {m.filterTags.map((tag, tIdx) => (
                        <span
                          key={tIdx}
                          className="text-[10px] font-bold bg-orange-50 text-[#9a3412] border border-orange-200/80 px-2 py-0.5 rounded-full"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {m.requiresAuth && (
                    <div className="mt-2.5 pt-2.5 border-t border-orange-100 flex flex-wrap gap-2">
                      <Link
                        href="/login?next=/assistant"
                        onClick={onClose}
                        className="inline-flex items-center gap-1 bg-[#c2410c] text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                      >
                        {t('Sign In Free →', 'मुफ्त लॉगिन करें →')}
                      </Link>
                      <Link
                        href="/onboard"
                        onClick={onClose}
                        className="inline-flex items-center gap-1 bg-orange-50 border border-orange-200 text-[#9a3412] text-xs font-bold px-3 py-1.5 rounded-xl"
                      >
                        {t('Register in 2 Mins', '2 मिनट में जुड़ें')}
                      </Link>
                    </div>
                  )}

                  {m.needsOnboard && (
                    <div className="mt-2">
                      <Link
                        href="/onboard"
                        onClick={onClose}
                        className="inline-flex items-center gap-1 bg-[#c2410c] text-white text-xs font-bold px-3 py-1.5 rounded-xl"
                      >
                        {t('Finish Profile →', 'प्रोफ़ाइल पूरी करें →')}
                      </Link>
                    </div>
                  )}

                  {m.quotaReached && (
                    <div className="mt-2">
                      <Link
                        href="/premium"
                        onClick={onClose}
                        className="inline-flex items-center gap-1 bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold px-3 py-1.5 rounded-xl"
                      >
                        <Crown className="w-3.5 h-3.5" /> {t('Unlock Unlimited AI →', 'असीमित AI लें →')}
                      </Link>
                    </div>
                  )}
                </div>

                {/* Live Interactive Match Cards inside AI Chat */}
                {m.matches && m.matches.length > 0 && (
                  <div className={`w-full grid gap-2.5 ${isFull ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                    {m.matches.map(match => {
                      const isSent = sentIds.has(match.id)
                      const busy = sendingId === match.id
                      return (
                        <div
                          key={match.id}
                          className="bg-white rounded-2xl border border-orange-200/80 p-3 shadow-sm flex flex-col justify-between gap-2.5 animate-fade-up"
                        >
                          <div className="flex items-start gap-3">
                            <Link
                              href={`/profiles/${match.id}`}
                              onClick={onClose}
                              className="w-14 h-14 rounded-xl overflow-hidden bg-orange-50 border border-orange-100 flex-shrink-0"
                            >
                              {match.photo_url ? (
                                <img src={match.photo_url} alt={match.name} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-lg font-black text-[#c2410c]">
                                  {match.name?.charAt(0)}
                                </div>
                              )}
                            </Link>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1.5">
                                <Link
                                  href={`/profiles/${match.id}`}
                                  onClick={onClose}
                                  className="font-bold text-[#431407] text-sm truncate hover:text-[#c2410c]"
                                >
                                  {match.name}
                                </Link>
                                <span className="text-[10px] font-black bg-orange-50 border border-orange-200 text-[#9a3412] px-2 py-0.5 rounded-full flex-shrink-0">
                                  {match.score}%
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-500 truncate mt-0.5">
                                {match.age ? `${match.age} ${t('yrs', 'वर्ष')}` : ''}
                                {match.city ? ` · ${match.city}` : ''}
                                {match.occupation ? ` · ${match.occupation}` : ''}
                              </p>
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {match.reasons.slice(0, 2).map((r, rIdx) => (
                                  <span
                                    key={rIdx}
                                    className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full font-semibold truncate max-w-full"
                                  >
                                    {r}
                                  </span>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pt-2 border-t border-orange-50">
                            <Link
                              href={`/profiles/${match.id}`}
                              onClick={onClose}
                              className="flex-1 text-center py-1.5 rounded-xl bg-[#fffaf6] hover:bg-orange-50 border border-orange-200 text-[#7c2d12] text-xs font-bold transition-colors"
                            >
                              {t('View Profile', 'प्रोफ़ाइल देखें')}
                            </Link>
                            <button
                              type="button"
                              disabled={isSent || busy}
                              onClick={() => sendInterestFromAi(match)}
                              className={`flex-1 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition-colors
                                ${isSent
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-[#c2410c] hover:bg-[#9a3412] text-white'}`}
                            >
                              {isSent ? (
                                <><Check className="w-3.5 h-3.5" /> {t('Sent', 'भेजा गया')}</>
                              ) : busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <><Heart className="w-3.5 h-3.5" /> {t('Interest', 'प्रस्ताव')}</>
                              )}
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            ))}

            {thinking && (
              <div className="flex items-center gap-2 text-xs text-[#9a3412] bg-white border border-orange-100 rounded-2xl px-3.5 py-2.5 w-fit shadow-sm">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#c2410c]" />
                <span>{t('Searching live verified profiles…', 'लाइव सत्यापित प्रोफ़ाइल खोज रहे हैं…')}</span>
              </div>
            )}
          </div>

          {/* Starter prompts ONLY on first message; dynamic contextual follow-ups thereafter */}
          {!thinking && visibleSuggestions.length > 0 && (
            <div className="px-3 py-2 flex sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-orange-100 bg-white flex-shrink-0">
              {messages.length > 1 && (
                <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider whitespace-nowrap mr-0.5">
                  {t('Next:', 'सुझाव:')}
                </span>
              )}
              {visibleSuggestions.map(q => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="text-[11px] bg-[#fffaf6] hover:bg-orange-50 border border-orange-200/80 text-[#7c2d12] font-semibold px-3 py-1.5 rounded-full whitespace-nowrap transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Voice + Text Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendMessage()
            }}
            className="p-3 bg-white border-t border-orange-100 flex items-center gap-2 flex-shrink-0"
          >
            {micSupported && (
              <button
                type="button"
                onClick={toggleVoiceMic}
                aria-label={t('Speak Hindi or English', 'बोलकर पूछें')}
                title={t('Tap and speak in Hindi or English', 'माइक दबाकर हिंदी या अंग्रेजी में बोलें')}
                className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-all
                  ${listening
                    ? 'bg-red-500 text-white animate-pulse shadow-md'
                    : 'bg-orange-50 hover:bg-orange-100 text-[#c2410c] border border-orange-200'}`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={
                listening
                  ? t('Listening… speak now', 'सुन रहे हैं… अभी बोलें')
                  : t('Ask e.g. "Gotra-safe teacher bride in Bhopal"…', 'लिखें या बोलें: "भोपाल में सरकारी/शिक्षिका लड़की दिखाओ"…')
              }
              className="flex-1 min-w-0 bg-[#fffaf6] border border-orange-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-stone-800 outline-none focus:border-[#c2410c] focus:bg-white transition-all"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              className="w-10 h-10 bg-[#c2410c] hover:bg-[#9a3412] disabled:opacity-45 text-white rounded-xl flex items-center justify-center flex-shrink-0 transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </>
      ) : (
        /* WhatsApp Biodata Extractor Tab */
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#fffaf6]">
          <div className="bg-white rounded-2xl border border-orange-100 p-3.5">
            <p className="text-xs font-bold text-[#431407] mb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              {t('Turn WhatsApp Biodata into a Wedly Profile in 10 Seconds', 'WhatsApp बायोडाटा से 10 सेकंड में प्रोफ़ाइल बनाएं')}
            </p>
            <p className="text-[11px] text-stone-500 leading-relaxed">
              {t(
                'Paste any Hindi/English biodata text forwarded in family groups — name, DOB, height, Gotra, father/mother name, job, income, city & mobile fill automatically.',
                'परिवार ग्रुप में आया कोई भी हिंदी/अंग्रेजी बायोडाटा नीचे पेस्ट करें — सभी जानकारी अपने आप अलग होकर भर जाएगी।'
              )}
            </p>
          </div>

          <textarea
            value={biodataText}
            onChange={e => setBiodataText(e.target.value)}
            rows={5}
            placeholder={t(
              'Name: Priya Lodhi\nDOB: 12/05/1999\nHeight: 5\'4"\nGotra: Kashyap\nEducation: M.Sc, B.Ed\nJob: Govt Teacher\nFather: Ramesh Lodhi\nCity: Jabalpur\nMobile: 98XXXXXXXX',
              'नाम: प्रिया लोधी\nजन्मतिथि: 12/05/1999\nऊंचाई: 5\'4"\nगोत्र: कश्यप\nशिक्षा: M.Sc, B.Ed\nकार्य: सरकारी शिक्षिका\nपिता: रमेश लोधी\nशहर: जबलपुर'
            )}
            className="w-full bg-white border border-orange-200 rounded-2xl p-3 text-xs sm:text-sm text-stone-800 outline-none focus:border-[#c2410c] resize-none"
          />

          <button
            type="button"
            onClick={handleParseBiodata}
            disabled={!biodataText.trim()}
            className="w-full bg-[#c2410c] hover:bg-[#9a3412] disabled:opacity-50 text-white text-xs sm:text-sm font-bold py-3 rounded-xl transition-colors"
          >
            ✨ {t('Extract & Auto-Fill Details', 'जानकारी अलग करें व तैयार करें')}
          </button>

          {parsedBiodata && (
            <div className="bg-white border border-emerald-200 rounded-2xl p-3.5 space-y-2.5 animate-fade-up">
              <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                {Object.keys(parsedBiodata).length > 0
                  ? t(`${Object.keys(parsedBiodata).length} fields detected & ready!`, `${Object.keys(parsedBiodata).length} जानकारी सफलतापूर्वक पढ़ी गई!`)
                  : t('Could not detect labeled lines — you can register cleanly in 2 mins.', 'स्पष्ट लाइनें नहीं मिलीं — सीधे आगे बढ़ें।')}
              </div>
              {Object.keys(parsedBiodata).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(parsedBiodata).map(([k, v]) => (
                    <span key={k} className="text-[11px] bg-orange-50 border border-orange-100 text-stone-700 px-2.5 py-0.5 rounded-full">
                      <b>{k.replace(/_/g, ' ')}:</b> {v}
                    </span>
                  ))}
                </div>
              )}
              <Link
                href={myProfile ? '/profile/edit' : '/onboard'}
                onClick={onClose}
                className="flex items-center justify-center gap-1.5 w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2.5 rounded-xl transition-colors"
              >
                {myProfile
                  ? t('Go to Profile Edit →', 'प्रोफ़ाइल सुधारने जाएं →')
                  : t('Start Registration with These →', 'इन विवरणों के साथ जुड़ें →')}
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
