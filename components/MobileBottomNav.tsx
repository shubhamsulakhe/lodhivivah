'use client'
import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { Home, Heart, MessageCircle, CalendarHeart, UserCircle2 } from 'lucide-react'
import { useLang } from './LanguageProvider'

const HIDDEN_PREFIXES = ['/login', '/onboard', '/admin', '/register']

export default function MobileBottomNav() {
  const pathname = usePathname()
  const { t } = useLang()
  const [loggedIn, setLoggedIn] = useState(false)
  const [pendingCount, setPendingCount] = useState(0)
  const [unreadChats, setUnreadChats] = useState(0)

  const loadBadges = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.user) {
      setLoggedIn(false)
      setPendingCount(0)
      setUnreadChats(0)
      return
    }
    setLoggedIn(true)

    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('user_id', session.user.id)
      .maybeSingle()
    if (!profile) return

    const { data: myChats } = await supabase
      .from('chats')
      .select('id')
      .or(`user1_id.eq.${profile.id},user2_id.eq.${profile.id}`)

    const myChatIds = (myChats || []).map((c) => c.id)

    const [{ count: interestCount }, msgRes] = await Promise.all([
      supabase
        .from('interests')
        .select('id', { count: 'exact', head: true })
        .eq('receiver_id', profile.id)
        .eq('status', 'pending'),
      myChatIds.length > 0
        ? supabase
            .from('messages')
            .select('id', { count: 'exact', head: true })
            .in('chat_id', myChatIds)
            .eq('read', false)
            .neq('sender_id', profile.id)
        : Promise.resolve({ count: 0 }),
    ])

    setPendingCount(interestCount || 0)
    setUnreadChats(msgRes.count || 0)
  }, [])

  useEffect(() => {
    loadBadges()
  }, [pathname, loadBadges])

  useEffect(() => {
    const handleUnreadSync = (e: Event) => {
      const detail = (e as CustomEvent<{ totalUnread?: number }>).detail
      if (typeof detail?.totalUnread === 'number') {
        setUnreadChats(detail.totalUnread)
      } else {
        loadBadges()
      }
    }
    const handleFocus = () => {
      loadBadges()
    }

    window.addEventListener('wedly:unread-sync', handleUnreadSync)
    window.addEventListener('focus', handleFocus)

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setLoggedIn(Boolean(session?.user))
      if (session?.user) loadBadges()
    })

    const msgChannel = supabase
      .channel('mobile-nav-unread-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        loadBadges()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'interests' }, () => {
        loadBadges()
      })
      .subscribe()

    return () => {
      window.removeEventListener('wedly:unread-sync', handleUnreadSync)
      window.removeEventListener('focus', handleFocus)
      subscription.unsubscribe()
      supabase.removeChannel(msgChannel)
    }
  }, [loadBadges])

  // Hide inside individual chat thread so message input bar stays unobstructed
  const isChatThread = Boolean(pathname?.startsWith('/chat/') && pathname !== '/chat')
  const isHiddenRoute = HIDDEN_PREFIXES.some(p => pathname?.startsWith(p)) || isChatThread

  if (!loggedIn || isHiddenRoute) return null

  const tabs = [
    { href: '/dashboard', icon: Home, label: t('Home', 'होम'), badge: pendingCount },
    { href: '/profiles', icon: Heart, label: t('Matches', 'रिश्ते'), badge: 0 },
    { href: '/chat', icon: MessageCircle, label: t('Chat', 'चैट'), badge: unreadChats },
    { href: '/events', icon: CalendarHeart, label: t('Events', 'सम्मेलन'), badge: 0 },
    { href: '/profile/edit', icon: UserCircle2, label: t('Profile', 'प्रोफ़ाइल'), badge: 0 },
  ]

  return (
    <nav
      aria-label="Mobile app navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl
                 border-t border-orange-100 shadow-[0_-4px_24px_rgba(67,20,7,0.06)]
                 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
        {tabs.map((tab) => {
          const active = pathname === tab.href || (tab.href !== '/dashboard' && pathname?.startsWith(tab.href + '/'))
          const Icon = tab.icon
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 transition-colors
                ${active ? 'text-[#c2410c]' : 'text-stone-400 hover:text-stone-700'}`}
            >
              {active && (
                <span className="absolute top-0 w-8 h-0.5 rounded-full bg-[#c2410c]" />
              )}
              <div className={`relative px-3 py-1 rounded-full transition-all duration-200 ${
                active ? 'bg-gradient-to-r from-orange-100 to-rose-100 shadow-sm' : ''
              }`}>
                <Icon className={`w-5 h-5 transition-transform ${active ? 'scale-105 text-[#c2410c]' : ''}`} />
                {tab.badge > 0 && (
                  <span className="absolute -top-0.5 right-0.5 min-w-[16px] h-4 px-1 bg-gradient-to-r from-[#c2410c] to-rose-600
                                   text-white text-[9px] font-bold rounded-full flex items-center justify-center shadow-sm">
                    {tab.badge > 9 ? '9+' : tab.badge}
                  </span>
                )}
              </div>
              <span className={`text-[10px] leading-none mt-0.5 ${active ? 'font-extrabold text-[#c2410c]' : 'font-medium'}`}>
                {tab.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
