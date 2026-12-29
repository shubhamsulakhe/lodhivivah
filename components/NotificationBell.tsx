'use client'
import { useEffect, useState, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Bell, Heart, MessageCircle, CheckCircle, X, User, BellRing } from 'lucide-react'
import Link from 'next/link'
import { useLang } from './LanguageProvider'
import { isPushSupported, hasActivePushSubscription, subscribeToPush, getPushErrorMessage } from '@/lib/pushClient'
import toast from 'react-hot-toast'

interface Notification {
  id: string
  user_id: string
  type: string
  title: string
  body: string
  link: string
  read: boolean
  created_at: string
}

export default function NotificationBell() {
  const { lang, t } = useLang()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [open, setOpen]                   = useState(false)
  const [profileId, setProfileId]         = useState<string | null>(null)
  const [pushSupported, setPushSupported] = useState(false)
  const [pushEnabled, setPushEnabled]     = useState(false)
  const [enablingPush, setEnablingPush]   = useState(false)
  const ref     = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)

  useEffect(() => {
    if (mounted.current) return
    mounted.current = true
    loadProfile()
    if (isPushSupported()) {
      setPushSupported(true)
      hasActivePushSubscription().then(setPushEnabled)
    }
  }, [])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleSync = (e: Event) => {
      const chatId = (e as CustomEvent<{ chatId?: string }>).detail?.chatId
      if (chatId) {
        setNotifications(prev =>
          prev.map(n =>
            n.type === 'new_message' && n.link === `/chat/${chatId}`
              ? { ...n, read: true }
              : n
          )
        )
      } else if (profileId) {
        loadNotifications(profileId)
      }
    }
    document.addEventListener('mousedown', handleClick)
    window.addEventListener('wedly:unread-sync', handleSync)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      window.removeEventListener('wedly:unread-sync', handleSync)
    }
  }, [profileId])

  async function loadProfile() {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) return

    const user = session.user
    const { data: profile } = await supabase
      .from('profiles').select('id').eq('user_id', user.id).maybeSingle()
    if (!profile) return

    setProfileId(profile.id)
    loadNotifications(profile.id)

    const channel = supabase.channel(`notif-${profile.id}-${Date.now()}`)
    channel.on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${profile.id}`,
      },
      payload => {
        setNotifications(prev => [payload.new as Notification, ...prev])
      }
    ).subscribe()

    return () => { supabase.removeChannel(channel) }
  }

  async function loadNotifications(pid: string) {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', pid)
      .order('created_at', { ascending: false })
      .limit(20)
    setNotifications(data || [])
  }

  async function enablePhoneAlerts() {
    setEnablingPush(true)
    const res = await subscribeToPush()
    setEnablingPush(false)
    if (res.ok) {
      setPushEnabled(true)
      toast.success(t('Phone alerts enabled! 🔔', 'फोन अलर्ट चालू हो गए! 🔔'))
    } else {
      toast.error(getPushErrorMessage(res, lang), { duration: 5000 })
    }
  }

  async function markAllRead() {
    if (!profileId) return
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', profileId)
      .eq('read', false)
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
  }

  async function markRead(id: string) {
    await supabase.from('notifications').update({ read: true }).eq('id', id)
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n))
  }

  function formatTime(ts: string) {
    const diff = Date.now() - new Date(ts).getTime()
    if (diff < 60000)    return t('Just now', 'अभी')
    if (diff < 3600000)  return `${Math.floor(diff/60000)}m`
    if (diff < 86400000) return `${Math.floor(diff/3600000)}h`
    return `${Math.floor(diff/86400000)}d`
  }

  function getIcon(type: string) {
    switch(type) {
      case 'interest_received': return <Heart className="w-4 h-4 text-pink-500"/>
      case 'interest_accepted': return <CheckCircle className="w-4 h-4 text-emerald-500"/>
      case 'new_message':       return <MessageCircle className="w-4 h-4 text-orange-500"/>
      case 'profile_approved':  return <User className="w-4 h-4 text-blue-500"/>
      default:                  return <Bell className="w-4 h-4 text-stone-400"/>
    }
  }

  function getIconBg(type: string) {
    switch(type) {
      case 'interest_received': return 'bg-pink-50'
      case 'interest_accepted': return 'bg-emerald-50'
      case 'new_message':       return 'bg-orange-50'
      case 'profile_approved':  return 'bg-blue-50'
      default:                  return 'bg-stone-50'
    }
  }

  const unread = notifications.filter(n => !n.read).length

  if (!profileId) return null

  return (
    <div className="relative" ref={ref}>
      {/* Bell button */}
      <button
        onClick={() => setOpen(p => !p)}
        aria-label="Notifications"
        className="relative w-9 h-9 rounded-full flex items-center justify-center
                   hover:bg-stone-100 transition-colors text-stone-600">
        <Bell className="w-5 h-5"/>
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-orange-500 text-white
                           text-xs font-bold rounded-full flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <>
          <div className="fixed inset-0 z-40 sm:hidden bg-black/20"
            onClick={() => setOpen(false)}/>

          <div className="fixed left-3 right-3 top-16 z-50
                          sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-80
                          bg-white border border-stone-200 rounded-2xl shadow-xl overflow-hidden"
            style={{ maxHeight:'72vh' }}>

            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3
                            border-b border-stone-100 bg-white sticky top-0 z-10">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-stone-900 text-sm">{t('Notifications', 'सूचनाएं')}</h3>
                {unread > 0 && (
                  <span className="bg-orange-100 text-orange-600 text-xs font-bold
                                   px-2 py-0.5 rounded-full">{unread}</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {unread > 0 && (
                  <button onClick={markAllRead}
                    className="text-xs text-orange-500 hover:text-orange-600 font-medium">
                    {t('Mark all read', 'सभी पढ़ें')}
                  </button>
                )}
                <button onClick={() => setOpen(false)}
                  className="w-6 h-6 rounded-full hover:bg-stone-100
                             flex items-center justify-center">
                  <X className="w-3.5 h-3.5 text-stone-500"/>
                </button>
              </div>
            </div>

            {/* Phone Push Alert Opt-in */}
            {pushSupported && !pushEnabled && (
              <div className="px-4 py-2.5 bg-orange-50 border-b border-orange-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BellRing className="w-4 h-4 text-[#c2410c] flex-shrink-0" />
                  <p className="text-[11px] font-medium text-[#7c2d12] truncate">
                    {t('Get alerts on phone screen', 'फोन स्क्रीन पर अलर्ट पाएं')}
                  </p>
                </div>
                <button
                  onClick={enablePhoneAlerts}
                  disabled={enablingPush}
                  className="text-[11px] font-bold bg-[#c2410c] hover:bg-[#9a3412] text-white px-2.5 py-1 rounded-lg flex-shrink-0 disabled:opacity-60"
                >
                  {enablingPush ? '…' : t('Turn On', 'चालू करें')}
                </button>
              </div>
            )}

            {/* List */}
            <div className="overflow-y-auto" style={{ maxHeight:'calc(72vh - 96px)' }}>
              {notifications.length === 0 ? (
                <div className="text-center py-10">
                  <Bell className="w-8 h-8 text-stone-200 mx-auto mb-2"/>
                  <p className="text-stone-400 text-sm">{t('No notifications yet', 'अभी कोई सूचना नहीं')}</p>
                </div>
              ) : (
                notifications.map(n => (
                  <Link
                    key={n.id}
                    href={n.link || '#'}
                    onClick={() => { markRead(n.id); setOpen(false) }}
                    className={`flex items-start gap-3 px-4 py-3 hover:bg-stone-50
                                transition-colors border-b border-stone-50 last:border-0
                                ${!n.read ? 'bg-orange-50/50' : ''}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center
                                     flex-shrink-0 mt-0.5 ${getIconBg(n.type)}`}>
                      {getIcon(n.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm leading-snug
                        ${!n.read ? 'font-semibold text-stone-900' : 'text-stone-700'}`}>
                        {n.title}
                      </p>
                      {n.body && (
                        <p className="text-xs text-stone-400 mt-0.5 truncate">{n.body}</p>
                      )}
                      <p className="text-xs text-stone-300 mt-1">{formatTime(n.created_at)}</p>
                    </div>
                    {!n.read && (
                      <div className="w-2 h-2 bg-orange-500 rounded-full flex-shrink-0 mt-2"/>
                    )}
                  </Link>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
