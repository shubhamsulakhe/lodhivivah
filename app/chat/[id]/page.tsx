'use client'
import { useEffect, useState, useRef } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { Notifications } from '@/lib/notifications'
import Link from 'next/link'
import {
    ArrowLeft, Phone, MoreVertical, Send,
    Smile, CheckCheck, Check, Crown,
    UserX, HeartOff, X, Sparkles
} from 'lucide-react'
import { getAge } from '@/lib/utils'
import { useLang } from '@/components/LanguageProvider'
import { useOnlineUsers } from '@/components/PresenceProvider'
import toast from 'react-hot-toast'


interface Message {
    id: string
    chat_id: string
    sender_id: string
    content: string
    read: boolean
    created_at: string
}

interface Profile {
    id: string
    name: string
    photo_url: string
    city: string
    state: string
    date_of_birth: string
    plan: string
    is_premium: boolean
    gender: string
    education: string
    occupation: string
    gotra: string
}

export default function ChatPage() {
    const { lang, t } = useLang()
    const onlineUsers = useOnlineUsers()
    const [showEmoji, setShowEmoji] = useState(false)
    const router = useRouter()
    const params = useParams<{ id: string }>()
    const chatId = params?.id as string

    const [messages, setMessages] = useState<Message[]>([])
    const [newMsg, setNewMsg] = useState('')
    const [loading, setLoading] = useState(true)
    const [sending, setSending] = useState(false)
    const [myProfile, setMyProfile] = useState<any>(null)
    const [otherProfile, setOtherProfile] = useState<Profile | null>(null)
    const [showMenu, setShowMenu] = useState(false)
    const [showProfile, setShowProfile] = useState(false)
    const [isBlocked, setIsBlocked] = useState(false)
    const [confirmAction, setConfirmAction] = useState<'unmatch' | 'block' | null>(null)
    const [actionBusy, setActionBusy] = useState(false)
    const [aiStarters, setAiStarters] = useState<string[]>([])
    const [loadingStarters, setLoadingStarters] = useState(false)

    const bottomRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)
    const channelRef = useRef<any>(null)
    const [callStatus, setCallStatus] = useState<'idle' | 'calling' | 'accepted' | 'rejected'>('idle')
    const [activeCallId, setActiveCallId] = useState<string | null>(null)
    const callChannelRef = useRef<any>(null)

    const isOnline = Boolean(otherProfile?.id && onlineUsers.has(otherProfile.id))

    useEffect(() => {
        if (loading || isBlocked || !otherProfile?.id || messages.length > 0) return
        let active = true
        async function fetchIcebreakers() {
            setLoadingStarters(true)
            try {
                const { data: { session } } = await supabase.auth.getSession()
                const headers: Record<string, string> = { 'Content-Type': 'application/json' }
                if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`
                const res = await fetch('/api/ai/insights', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        mode: 'icebreakers',
                        targetProfileId: otherProfile!.id,
                        lang,
                    }),
                })
                if (res.ok) {
                    const data = await res.json()
                    if (active && Array.isArray(data.starters)) setAiStarters(data.starters)
                }
            } catch {
                // Keep empty cleanly
            } finally {
                if (active) setLoadingStarters(false)
            }
        }
        fetchIcebreakers()
        return () => { active = false }
    }, [loading, isBlocked, otherProfile?.id, messages.length, lang])

    async function markChatRead(targetChatId: string) {
        try {
            const { data: { session } } = await supabase.auth.getSession()
            const headers: Record<string, string> = { 'Content-Type': 'application/json' }
            if (session?.access_token) {
                headers.Authorization = `Bearer ${session.access_token}`
            }
            const res = await fetch('/api/chat/mark-read', {
                method: 'POST',
                headers,
                body: JSON.stringify({ chatId: targetChatId }),
            })
            if (res.ok) {
                const data = await res.json().catch(() => ({}))
                window.dispatchEvent(
                    new CustomEvent('wedly:unread-sync', {
                        detail: { chatId: targetChatId, totalUnread: data?.totalUnread },
                    })
                )
                return
            }
        } catch {
            // Fall through to event sync
        }
        window.dispatchEvent(new CustomEvent('wedly:unread-sync', { detail: { chatId: targetChatId } }))
    }

    useEffect(() => {
        if (!chatId) return
        initChat()
        return () => {
            if (channelRef.current) {
                supabase.removeChannel(channelRef.current)
                channelRef.current = null
            }
        }
    }, [chatId])

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages])

    useEffect(() => {
        function handleClick(e: MouseEvent) {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setShowMenu(false)
            }
        }
        document.addEventListener('mousedown', handleClick)
        return () => document.removeEventListener('mousedown', handleClick)
    }, [])

    async function initChat() {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) { router.push('/login'); return }

        const { data: profile } = await supabase
            .from('profiles').select('*').eq('user_id', user.id).maybeSingle()
        if (!profile) { router.push('/onboard'); return }
        setMyProfile(profile)

        const { data: chatData } = await supabase
            .from('chats').select('*').eq('id', chatId).single()
        if (!chatData) { router.push('/chat'); return }

        const otherId = chatData.user1_id === profile.id ? chatData.user2_id : chatData.user1_id
        const { data: other } = await supabase
            .from('profiles').select('*').eq('id', otherId).single()
        setOtherProfile(other)

        const { data: blockData } = await supabase
            .from('blocks')
            .select('id')
            .or(`and(blocker_id.eq.${profile.id},blocked_id.eq.${otherId}),and(blocker_id.eq.${otherId},blocked_id.eq.${profile.id})`)
            .maybeSingle()
        setIsBlocked(!!blockData)

        const { data: msgs } = await supabase
            .from('messages')
            .select('*')
            .eq('chat_id', chatId)
            .order('created_at', { ascending: true })
            .limit(100)
        setMessages(msgs || [])
        setLoading(false)

        await markChatRead(chatId)

        // Setup realtime — only once
        if (channelRef.current) {
            supabase.removeChannel(channelRef.current)
        }

        channelRef.current = supabase
            .channel(`chat-${chatId}-${Date.now()}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
                async (payload) => {
                    const newMessage = payload.new as Message
                    setMessages(prev => {
                        if (prev.find(m => m.id === newMessage.id)) return prev
                        return [...prev, newMessage]
                    })
                    if (newMessage.sender_id !== profile.id) {
                        await markChatRead(chatId)
                    }
                }
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
                (payload) => {
                    const updated = payload.new as Message
                    setMessages(prev => prev.map(m => (m.id === updated.id ? { ...m, read: updated.read } : m)))
                }
            )
            .subscribe()
    }
    async function startCall() {
        if (!myProfile || !otherProfile) return
        if (callStatus === 'calling') {
            toast.error(t('Call already in progress', 'कॉल पहले से चल रही है'))
            return
        }

        const roomName = `wedly-${chatId.slice(0, 8)}-${Date.now()}`
        const roomUrl = `https://meet.jit.si/${roomName}`

        setCallStatus('calling')
        callStatusRef.current = 'calling'

        // Insert call record
        const { data: callData, error } = await supabase.from('calls').insert({
            chat_id: chatId,
            caller_id: myProfile.id,
            receiver_id: otherProfile.id,
            room_url: roomUrl,
            status: 'ringing',
        }).select().single()

        if (error) {
            toast.error(t('Failed to start call', 'कॉल शुरू करने में समस्या आई'))
            setCallStatus('idle')
            callStatusRef.current = 'idle'
            return
        }

        setActiveCallId(callData.id)

        // Send message in chat
        await supabase.from('messages').insert({
            chat_id: chatId,
            sender_id: myProfile.id,
            content: `📞 Voice call started`,
            read: false,
        })

        await supabase.from('chats').update({
            last_message: '📞 Voice call started',
            last_message_at: new Date().toISOString(),
            last_sender_id: myProfile.id,
        }).eq('id', chatId)

        // Open Jitsi
        window.open(roomUrl, '_blank')

        toast.success(t(`📞 Calling ${otherProfile.name}…`, `📞 ${otherProfile.name} को कॉल कर रहे हैं…`), { duration: 4000 })

        // Listen for accept/reject
        if (callChannelRef.current) supabase.removeChannel(callChannelRef.current)

        callChannelRef.current = supabase
            .channel(`call-status-${callData.id}-${Date.now()}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callData.id}` },
                (payload) => {
                    const updated = payload.new as any
                    if (updated.status === 'accepted') {
                        toast.success(t(`${otherProfile.name} accepted the call! ✅`, `${otherProfile.name} ने कॉल उठाई! ✅`))
                        setCallStatus('accepted')
                        callStatusRef.current = 'accepted'
                    } else if (updated.status === 'rejected') {
                        toast.error(t(`${otherProfile.name} declined the call`, `${otherProfile.name} ने कॉल अस्वीकार की`))
                        setCallStatus('idle')
                        callStatusRef.current = 'idle'
                    } else if (updated.status === 'missed') {
                        toast.error(t('Call not answered', 'कॉल का उत्तर नहीं मिला'))
                        setCallStatus('idle')
                        callStatusRef.current = 'idle'
                    }
                }
            )
            .subscribe()

        // Auto end call after 30s if no answer
        setTimeout(async () => {
            if (callStatusRef.current === 'calling' && callData.id) {
                await supabase.from('calls')
                    .update({ status: 'missed' })
                    .eq('id', callData.id)
                    .eq('status', 'ringing')
                setCallStatus('idle')
                callStatusRef.current = 'idle'
            }
        }, 30000)
    }

    const callStatusRef = useRef<string>('idle')

    async function sendMessage() {
        const text = newMsg.trim()
        if (!text || sending || isBlocked || !myProfile) return

        setNewMsg('')
        setSending(true)

        const { error } = await supabase.from('messages').insert({
            chat_id: chatId,
            sender_id: myProfile.id,
            content: text,
            read: false,
        })
        if (!error) {
            try {
                if (otherProfile?.id) {
                    await Notifications.newMessage(
                        otherProfile.id,
                        myProfile.name,
                        chatId as string,
                        text
                    )
                }
            } catch (_) { }
        }

        if (error) {
            toast.error(t('Failed to send message', 'संदेश भेजने में समस्या आई'))
            setNewMsg(text)
            setSending(false)
            return
        }

        await supabase.from('chats').update({
            last_message: text,
            last_message_at: new Date().toISOString(),
            last_sender_id: myProfile.id,
        }).eq('id', chatId)

        setSending(false)
        inputRef.current?.focus()
    }

    async function executeChatAction() {
        if (!confirmAction || actionBusy) return
        const isBlock = confirmAction === 'block'
        setActionBusy(true)
        try {
            const { data: { session } } = await supabase.auth.getSession()
            const headers: Record<string, string> = { 'Content-Type': 'application/json' }
            if (session?.access_token) {
                headers.Authorization = `Bearer ${session.access_token}`
            }
            const res = await fetch('/api/chat/unmatch', {
                method: 'POST',
                headers,
                body: JSON.stringify({ chatId, block: isBlock }),
            })
            const payload = await res.json().catch(() => ({}))
            if (!res.ok) {
                toast.error(payload?.error || t('Could not update match. Please try again.', 'प्रक्रिया पूरी नहीं हो सकी। पुनः प्रयास करें।'))
                return
            }
            window.dispatchEvent(new CustomEvent('wedly:unread-sync', { detail: { chatId } }))
            toast.success(
                isBlock
                    ? t(`${otherProfile?.name || 'Member'} blocked`, `${otherProfile?.name || 'सदस्य'} को ब्लॉक किया गया`)
                    : t('Unmatched successfully', 'सफलतापूर्वक अनमैच किया गया')
            )
            setConfirmAction(null)
            router.replace('/chat')
            router.refresh()
        } catch {
            toast.error(t('Network error. Please try again.', 'नेटवर्क त्रुटि। पुनः प्रयास करें।'))
        } finally {
            setActionBusy(false)
        }
    }

    function formatTime(ts: string) {
        return new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
    }

    function formatDate(ts: string) {
        const d = new Date(ts)
        const today = new Date()
        const yesterday = new Date(today)
        yesterday.setDate(yesterday.getDate() - 1)
        if (d.toDateString() === today.toDateString()) return t('Today', 'आज')
        if (d.toDateString() === yesterday.toDateString()) return t('Yesterday', 'कल')
        return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    }

    function groupByDate() {
        const groups: { date: string; messages: Message[] }[] = []
        messages.forEach(msg => {
            const date = formatDate(msg.created_at)
            const last = groups[groups.length - 1]
            if (last && last.date === date) last.messages.push(msg)
            else groups.push({ date, messages: [msg] })
        })
        return groups
    }

    const avColors: Record<string, [string, string]> = {
        A: ['#fce7f3', '#9d174d'], B: ['#ede9fe', '#4c1d95'], C: ['#d1fae5', '#065f46'],
        D: ['#fef9c3', '#713f12'], E: ['#dbeafe', '#1e40af'], M: ['#fce7f3', '#9d174d'],
        P: ['#fce7f3', '#9d174d'], R: ['#ede9fe', '#4c1d95'], S: ['#d1fae5', '#065f46'],
    }
    const k = otherProfile?.name?.charAt(0)?.toUpperCase() || 'A'
    const [avBg, avColor] = avColors[k] || ['#f1f5f9', '#475569']

    const isGold = myProfile?.plan === 'gold' && otherProfile?.plan === 'gold'

    if (loading) return (
        <div className="min-h-[100dvh] flex items-center justify-center bg-[#fffaf6]">
            <div className="text-center">
                <div className="w-10 h-10 border-2 border-orange-200 border-t-[#c2410c] rounded-full animate-spin mx-auto mb-3" />
                <p className="text-stone-400 text-sm">{t('Loading chat…', 'चैट लोड हो रही है…')}</p>
            </div>
        </div>
    )

    return (
        <div className="min-h-[100dvh] bg-[#fffaf6] md:py-4 md:px-4">
            <div className="flex flex-col h-[100dvh] md:h-[calc(100dvh-2rem)] max-w-3xl mx-auto bg-white md:rounded-3xl md:border md:border-orange-100 md:shadow-lg overflow-hidden">

                {/* HEADER */}
                <div className="flex-shrink-0 bg-white/95 backdrop-blur-xl border-b border-orange-100 px-3 sm:px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]
                          flex items-center gap-2.5 sm:gap-3 z-20">
                    <Link href="/chat"
                        aria-label={t('Back to chats', 'चैट पर वापस')}
                        className="w-9 h-9 rounded-xl hover:bg-orange-50 flex items-center justify-center
                         transition-colors text-stone-700 flex-shrink-0">
                        <ArrowLeft className="w-5 h-5" />
                    </Link>

                    <button onClick={() => setShowProfile(true)}
                        className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0 text-left">
                        <div className="relative flex-shrink-0">
                            {otherProfile?.photo_url ? (
                                <img src={otherProfile.photo_url} className="w-10 h-10 rounded-2xl object-cover border border-orange-100" alt="" />
                            ) : (
                                <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-sm font-bold"
                                    style={{ background: avBg, color: avColor }}>
                                    {otherProfile?.name?.charAt(0)}
                                </div>
                            )}
                            {isOnline && (
                                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white" />
                            )}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                                <span className="font-bold text-[#431407] text-sm truncate">{otherProfile?.name}</span>
                                {otherProfile?.plan === 'gold' && (
                                    <Crown className="w-3.5 h-3.5 text-yellow-500 fill-yellow-400 flex-shrink-0" />
                                )}
                            </div>
                            <p className="text-[11px] text-stone-400 truncate">
                                {isOnline
                                    ? <span className="text-emerald-600 font-semibold">● {t('Online now', 'अभी ऑनलाइन')}</span>
                                    : ([otherProfile?.city, otherProfile?.state].filter(Boolean).join(', ') || t('Verified member', 'सत्यापित सदस्य'))}
                            </p>
                        </div>
                    </button>

                    <div className="flex items-center gap-1 flex-shrink-0">
                        {isGold && (
                            <button
                                onClick={startCall}
                                title={t('Voice call — Gold only', 'वॉइस कॉल — केवल गोल्ड प्लान')}
                                className={`w-9 h-9 rounded-xl flex items-center justify-center
                                   transition-colors flex-shrink-0
                                   ${callStatus === 'calling'
                                        ? 'bg-emerald-100 text-emerald-600 animate-pulse'
                                        : 'hover:bg-orange-50 text-[#7c2d12]'}`}>
                                <Phone className="w-5 h-5" />
                            </button>
                        )}
                        <div className="relative" ref={menuRef}>
                            <button onClick={() => setShowMenu(p => !p)}
                                aria-label={t('Chat options', 'विकल्प')}
                                className="w-9 h-9 rounded-xl hover:bg-orange-50 flex items-center
                             justify-center text-stone-600 transition-colors">
                                <MoreVertical className="w-5 h-5" />
                            </button>
                            {showMenu && (
                                <div className="absolute right-0 top-11 w-52 bg-white rounded-2xl border
                                  border-orange-100 shadow-xl z-50 py-1.5 overflow-hidden">
                                    <button onClick={() => { setShowProfile(true); setShowMenu(false) }}
                                        className="w-full flex items-center gap-3 px-4 py-3 text-sm
                                 text-stone-700 hover:bg-orange-50 transition-colors text-left">
                                        {t('View profile', 'प्रोफाइल देखें')}
                                    </button>
                                    <div className="h-px bg-stone-100 mx-3" />
                                    <button onClick={() => { setConfirmAction('unmatch'); setShowMenu(false) }}
                                        className="w-full flex items-center gap-3 px-4 py-3 text-sm
                                 text-orange-600 hover:bg-orange-50 transition-colors text-left">
                                        <HeartOff className="w-4 h-4" /> {t('Unmatch', 'अनमैच करें')}
                                    </button>
                                    <button onClick={() => { setConfirmAction('block'); setShowMenu(false) }}
                                        className="w-full flex items-center gap-3 px-4 py-3 text-sm
                                 text-red-600 hover:bg-red-50 transition-colors text-left">
                                        <UserX className="w-4 h-4" /> {t('Block and report', 'ब्लॉक व रिपोर्ट')}
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* MATCH BANNER */}
                {messages.length === 0 && !isBlocked && (
                    <div className="flex-shrink-0 bg-gradient-to-r from-orange-50 to-amber-50 border-b border-orange-100 px-4 py-3
                            flex items-center gap-3">
                        <span className="text-xl flex-shrink-0">🎉</span>
                        <div className="min-w-0">
                            <p className="text-sm font-bold text-[#431407] truncate">
                                {t(`You matched with ${otherProfile?.name}!`, `${otherProfile?.name} के साथ आपका रिश्ता जुड़ा!`)}
                            </p>
                            <p className="text-xs text-[#9a3412]/80">{t('Say hello or tap a quick greeting below.', 'नमस्ते कहें या नीचे दिए संदेश से शुरुआत करें।')}</p>
                        </div>
                    </div>
                )}

                {isBlocked && (
                    <div className="flex-shrink-0 bg-red-50 border-b border-red-100 px-4 py-3">
                        <p className="text-sm text-red-700 text-center">{t('This conversation is no longer available.', 'यह बातचीत अब उपलब्ध नहीं है।')}</p>
                    </div>
                )}

                {/* MESSAGES */}
                <div className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-5 py-4 bg-[#fffaf6]">
                    {groupByDate().map(group => (
                        <div key={group.date}>
                            <div className="flex items-center gap-3 my-4">
                                <div className="flex-1 h-px bg-orange-100" />
                                <span className="text-[11px] text-stone-400 font-semibold px-3 py-1
                                   bg-white border border-orange-100 rounded-full flex-shrink-0">{group.date}</span>
                                <div className="flex-1 h-px bg-orange-100" />
                            </div>
                            <div className="space-y-2">
                                {group.messages.map((msg, idx) => {
                                    const isMe = msg.sender_id === myProfile?.id
                                    const prev = group.messages[idx - 1]
                                    const showAv = !isMe && (!prev || prev.sender_id !== msg.sender_id)
                                    return (
                                        <div key={msg.id}
                                            className={`flex items-end gap-2 ${isMe ? 'flex-row-reverse' : ''}`}>
                                            <div className="w-7 h-7 flex-shrink-0">
                                                {!isMe && showAv && (
                                                    otherProfile?.photo_url
                                                        ? <img src={otherProfile.photo_url} className="w-7 h-7 rounded-full object-cover" alt="" />
                                                        : <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold"
                                                            style={{ background: avBg, color: avColor }}>
                                                            {otherProfile?.name?.charAt(0)}
                                                        </div>
                                                )}
                                            </div>
                                            <div className={`max-w-[78%] sm:max-w-[68%] flex flex-col gap-0.5 min-w-0 ${isMe ? 'items-end' : 'items-start'}`}>
                                                <div className={`px-3.5 py-2.5 text-sm leading-relaxed break-words [overflow-wrap:anywhere]
                                                    ${isMe
                                                        ? 'bg-[#c2410c] text-white rounded-2xl rounded-br-sm shadow-sm'
                                                        : 'bg-white text-stone-800 rounded-2xl rounded-bl-sm border border-orange-100 shadow-sm'}`}>
                                                    {msg.content}
                                                </div>
                                                <div className={`flex items-center gap-1 px-1 ${isMe ? 'flex-row-reverse' : ''}`}>
                                                    <span className="text-[10px] text-stone-400">{formatTime(msg.created_at)}</span>
                                                    {isMe && (
                                                        msg.read
                                                            ? <CheckCheck className="w-3.5 h-3.5 text-[#c2410c]" />
                                                            : <Check className="w-3.5 h-3.5 text-stone-400" />
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    ))}

                    {messages.length === 0 && !isBlocked && (
                        <div className="text-center py-8 px-2">
                            <p className="text-stone-400 text-xs sm:text-sm mb-3 flex items-center justify-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-[#c2410c]" />
                                {loadingStarters
                                    ? t('Generating AI family conversation starters…', 'AI से परिचय संदेश तैयार हो रहे हैं…')
                                    : t('AI-Suggested First Messages for Your Families:', 'दोनों परिवारों के लिए AI द्वारा सुझाए परिचय संदेश:')}
                            </p>
                            <div className="flex flex-wrap justify-center gap-2">
                                {aiStarters.map(starter => (
                                    <button
                                        key={starter}
                                        type="button"
                                        onClick={() => {
                                            setNewMsg(starter)
                                            inputRef.current?.focus()
                                        }}
                                        className="text-xs bg-white hover:bg-orange-50 border border-orange-200 text-[#7c2d12] font-medium px-3 py-2 rounded-xl transition-colors shadow-sm text-left max-w-xs"
                                    >
                                        {starter}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                    <div ref={bottomRef} />
                </div>

                {/* INPUT BAR */}
                {!isBlocked ? (
                    <div className="flex-shrink-0 bg-white border-t border-orange-100 pb-[max(0.5rem,env(safe-area-inset-bottom))]">

                        {/* Emoji picker */}
                        {showEmoji && (
                            <div className="px-4 py-2.5 border-b border-orange-50 bg-[#fffaf6]">
                                <div className="flex flex-wrap gap-2">
                                    {['😊', '😍', '🙏', '💑', '❤️', '👍', '😄', '🎉', '💝', '✨', '🌹', '💐',
                                        '😂', '🤗', '😘', '💪', '🙌', '👏', '🥰', '😇', '💫', '🌟', '🎊', '🙈'].map(e => (
                                            <button key={e} type="button" onClick={() => setNewMsg(prev => prev + e)}
                                                className="text-xl hover:scale-125 transition-transform p-0.5">
                                                {e}
                                            </button>
                                        ))}
                                </div>
                            </div>
                        )}

                        <div className="flex items-center gap-2 px-3 sm:px-4 py-2.5">
                            <button
                                type="button"
                                aria-label={t('Emoji', 'इमोजी')}
                                onClick={() => setShowEmoji(p => !p)}
                                className={`w-9 h-9 rounded-full flex items-center justify-center
                                    transition-colors flex-shrink-0
                                    ${showEmoji
                                        ? 'bg-orange-100 text-[#c2410c]'
                                        : 'hover:bg-orange-50 text-stone-400'}`}>
                                <Smile className="w-5 h-5" />
                            </button>
                            <input
                                ref={inputRef}
                                type="text"
                                value={newMsg}
                                onChange={e => setNewMsg(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage() } }}
                                onFocus={() => setShowEmoji(false)}
                                placeholder={t('Type a message…', 'संदेश लिखें…')}
                                className="flex-1 min-w-0 bg-[#fffaf6] border border-orange-100 rounded-2xl px-4 py-2.5
                                           text-sm text-stone-800 outline-none focus:border-[#c2410c] focus:bg-white
                                           transition-all placeholder:text-stone-400"
                            />
                            <button
                                type="button"
                                onClick={sendMessage}
                                disabled={sending || !newMsg.trim()}
                                aria-label={t('Send', 'भेजें')}
                                className="w-10 h-10 bg-[#c2410c] hover:bg-[#9a3412] text-white rounded-full
                                           flex items-center justify-center transition-colors flex-shrink-0 disabled:opacity-35 shadow-sm">
                                {sending
                                    ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                    : <Send className="w-4 h-4" />
                                }
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="flex-shrink-0 bg-stone-100 border-t border-stone-200 px-4 py-4 text-center pb-[max(1rem,env(safe-area-inset-bottom))]">
                        <p className="text-stone-500 text-sm">{t('You can no longer send messages here.', 'अब आप यहाँ संदेश नहीं भेज सकते।')}</p>
                    </div>
                )}

            {/* PROFILE DRAWER */}
            {showProfile && otherProfile && (
                <div className="fixed inset-0 z-50" style={{ background: 'rgba(0,0,0,0.5)' }}
                    onClick={() => setShowProfile(false)}>
                    <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-3xl
                          max-h-[85vh] overflow-y-auto"
                        onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between p-5 border-b border-stone-100">
                            <h3 className="font-bold text-stone-900 text-lg">{t('Profile', 'प्रोफाइल')}</h3>
                            <button onClick={() => setShowProfile(false)}
                                className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center">
                                <X className="w-4 h-4 text-stone-600" />
                            </button>
                        </div>
                        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                            <div className="flex items-start gap-4 mb-5">
                                {otherProfile.photo_url ? (
                                    <img src={otherProfile.photo_url}
                                        className="w-20 h-20 rounded-2xl object-cover flex-shrink-0" alt="" />
                                ) : (
                                    <div className="w-20 h-20 rounded-2xl flex items-center justify-center
                                  text-2xl font-bold flex-shrink-0"
                                        style={{ background: avBg, color: avColor }}>
                                        {otherProfile.name?.charAt(0)}
                                    </div>
                                )}
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h2 className="text-lg font-bold text-stone-900">{otherProfile.name}</h2>
                                        {otherProfile.plan === 'gold' && (
                                            <span className="flex items-center gap-1 text-xs bg-yellow-50 text-yellow-700
                                       border border-yellow-200 px-2 py-0.5 rounded-full font-semibold">
                                                <Crown className="w-3 h-3" /> Gold
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-stone-500 text-sm mt-1">
                                        {otherProfile.date_of_birth ? `${getAge(otherProfile.date_of_birth)} ${t('yrs', 'वर्ष')} · ` : ''}
                                        {otherProfile.city}{otherProfile.state ? `, ${otherProfile.state}` : ''}
                                    </p>
                                    <div className="flex gap-2 mt-2 flex-wrap">
                                        {otherProfile.occupation && (
                                            <span className="text-xs bg-orange-50 text-orange-700 border border-orange-200
                                       px-2.5 py-1 rounded-full font-medium">
                                                {otherProfile.occupation}
                                            </span>
                                        )}
                                        <span className="text-xs bg-green-50 text-green-700 border border-green-200
                                     px-2.5 py-1 rounded-full font-medium">✓ {t('Verified', 'सत्यापित')}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-0 mb-5">
                                {[
                                    { label: t('Education', 'शिक्षा'), val: otherProfile.education },
                                    { label: t('Occupation', 'व्यवसाय'), val: otherProfile.occupation },
                                    { label: t('Gotra', 'गोत्र'), val: otherProfile.gotra },
                                    { label: t('Location', 'स्थान'), val: `${otherProfile.city || ''}${otherProfile.state ? `, ${otherProfile.state}` : ''}` },
                                ].filter(r => r.val).map(({ label, val }) => (
                                    <div key={label} className="flex items-center justify-between py-3
                                              border-b border-stone-100 last:border-0">
                                        <span className="text-sm text-stone-400">{label}</span>
                                        <span className="text-sm font-medium text-stone-800">{val}</span>
                                    </div>
                                ))}
                            </div>

                            <div className="flex gap-3">
                                <Link href={`/profiles/${otherProfile.id}`}
                                    className="flex-1 py-3 bg-stone-100 text-stone-700 text-sm font-semibold
                             rounded-xl text-center hover:bg-stone-200 transition-colors">
                                    {t('Full profile', 'पूरी प्रोफाइल')}
                                </Link>
                                <button onClick={() => setShowProfile(false)}
                                    className="flex-1 py-3 bg-[#c2410c] text-white text-sm font-semibold
                             rounded-xl hover:bg-[#9a3412] transition-colors">
                                    {t('Continue chat →', 'चैट जारी रखें →')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* UNMATCH / BLOCK CONFIRMATION MODAL */}
            {confirmAction && (
                <div className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4"
                    onClick={() => !actionBusy && setConfirmAction(null)}>
                    <div className="bg-white rounded-3xl w-full max-w-sm border border-orange-100 shadow-2xl overflow-hidden animate-fade-up"
                        onClick={e => e.stopPropagation()}>
                        <div className={`h-1.5 ${confirmAction === 'block' ? 'bg-red-500' : 'bg-[#c2410c]'}`} />
                        <div className="p-6">
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4
                                ${confirmAction === 'block' ? 'bg-red-50 text-red-600' : 'bg-orange-50 text-[#c2410c]'}`}>
                                {confirmAction === 'block' ? <UserX className="w-6 h-6" /> : <HeartOff className="w-6 h-6" />}
                            </div>
                            <h3 className="text-lg font-black text-[#431407] mb-1.5" style={{ fontFamily: 'Georgia,serif' }}>
                                {confirmAction === 'block'
                                    ? t(`Block ${otherProfile?.name || 'member'}?`, `${otherProfile?.name || 'सदस्य'} को ब्लॉक करें?`)
                                    : t(`Unmatch ${otherProfile?.name || 'member'}?`, `${otherProfile?.name || 'सदस्य'} से अनमैच करें?`)}
                            </h3>
                            <p className="text-xs text-stone-500 leading-relaxed mb-5">
                                {confirmAction === 'block'
                                    ? t(
                                        'This will delete your conversation, remove the match, and prevent them from contacting you again.',
                                        'इससे आपकी चैट और मैच स्थायी रूप से हट जाएंगे और वे आपसे दोबारा संपर्क नहीं कर पाएंगे।'
                                    )
                                    : t(
                                        'This will permanently remove your match and conversation history for both sides.',
                                        'इससे आप दोनों के बीच का मैच और चैट इतिहास स्थायी रूप से हट जाएगा।'
                                    )}
                            </p>
                            <div className="flex gap-2.5">
                                <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={() => setConfirmAction(null)}
                                    className="flex-1 py-3 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-sm font-bold transition-colors disabled:opacity-50"
                                >
                                    {t('Cancel', 'रद्द करें')}
                                </button>
                                <button
                                    type="button"
                                    disabled={actionBusy}
                                    onClick={executeChatAction}
                                    className={`flex-1 py-3 rounded-xl text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60
                                        ${confirmAction === 'block' ? 'bg-red-600 hover:bg-red-700' : 'bg-[#c2410c] hover:bg-[#9a3412]'}`}
                                >
                                    {actionBusy && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                                    {confirmAction === 'block' ? t('Block', 'ब्लॉक करें') : t('Unmatch', 'अनमैच करें')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            </div>
        </div>
    )
}