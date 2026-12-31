'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import Logo from './Logo'
import NotificationBell from './NotificationBell'
import { useLang } from './LanguageProvider'
import { Menu, X, Crown, LogOut, Settings, MessageCircle, Heart, Languages, Sparkles } from 'lucide-react'

export default function Navbar() {
  const router   = useRouter()
  const pathname = usePathname()
  const { lang, toggleLang, t } = useLang()
  const [user, setUser]         = useState<any>(null)
  const [profile, setProfile]   = useState<any>(null)
  const [dropdown, setDropdown] = useState(false)
  const [mobileOpen, setMobile] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user)
      if (user) {
        supabase.from('profiles').select('name,photo_url,plan,is_premium,id')
          .eq('user_id', user.id).maybeSingle()
          .then(({ data }) => setProfile(data))
      }
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null)
      if (!session?.user) setProfile(null)
    })
    const handleScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', handleScroll)
    return () => { subscription.unsubscribe(); window.removeEventListener('scroll', handleScroll) }
  }, [])

  async function signOut() {
    await supabase.auth.signOut()
    setUser(null); setProfile(null); setDropdown(false)
    router.push('/')
  }

  function isActive(href: string) {
    return pathname === href
  }

  const NAV_LINKS = [
    { href:'/',          label: t('Home', 'होम')              },
    { href:'/profiles',  label: t('Find Match', 'रिश्ते खोजें') },
    { href:'/assistant', label: t('AI Match ✨', 'AI सहायक ✨') },
    { href:'/events',    label: t('Events 🎊', 'सम्मेलन 🎊')  },
    { href:'/premium',   label: t('Premium ✦', 'प्रीमियम ✦')  },
  ]

  if (user) NAV_LINKS.splice(2, 0, { href:'/chat', label: t('Messages', 'संदेश') })

  return (
    <>
      <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300
        ${scrolled
          ? 'bg-white/95 backdrop-blur-xl shadow-sm border-b border-orange-100'
          : 'bg-[#fffaf6]/90 backdrop-blur-md border-b border-orange-100/50'}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">

          {/* Logo (points to app dashboard when signed in) */}
          <Logo size="md" href={user ? '/dashboard' : '/'} />

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map(l => (
              <Link key={l.href} href={l.href}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-all
                  ${isActive(l.href)
                    ? 'bg-orange-50 text-orange-700'
                    : 'text-stone-500 hover:text-stone-800 hover:bg-stone-50'}`}>
                {l.label}
              </Link>
            ))}
          </div>

          {/* Right side */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {pathname !== '/assistant' && (
              <Link
                href="/assistant"
                className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl
                           bg-gradient-to-r from-[#fff3e6] to-[#ffe4e6] border border-orange-200/90
                           text-[#c2410c] text-xs font-extrabold shadow-sm active:scale-95 transition-transform"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI</span>
              </Link>
            )}
            {/* Bilingual language switch */}
            <button
              onClick={toggleLang}
              aria-label="Switch language"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-orange-200/80
                         bg-white/80 hover:bg-orange-50 text-[#7c2d12] text-xs font-bold transition-colors"
            >
              <Languages className="w-3.5 h-3.5 text-[#c2410c]" />
              <span>{lang === 'hi' ? 'EN' : 'हिंदी'}</span>
            </button>

            {user ? (
              <>
                <NotificationBell/>

                {/* User dropdown */}
                <div className="relative">
                  <button onClick={() => setDropdown(d => !d)}
                    className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-2xl
                               hover:bg-stone-100 transition-colors">
                    {profile?.photo_url ? (
                      <img src={profile.photo_url}
                        className="w-8 h-8 rounded-full object-cover border-2 border-orange-200"
                        alt=""/>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-200 to-orange-100
                                      flex items-center justify-center text-sm font-bold text-orange-700">
                        {profile?.name?.charAt(0) || '?'}
                      </div>
                    )}
                    <div className="hidden sm:block text-left">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-stone-800 max-w-[80px] truncate">
                          {profile?.name?.split(' ')[0] || t('Profile', 'प्रोफ़ाइल')}
                        </span>
                        {profile?.is_premium && (
                          <Crown className="w-3 h-3 text-yellow-500 fill-yellow-400"/>
                        )}
                      </div>
                    </div>
                  </button>

                  {dropdown && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setDropdown(false)}/>
                      <div className="absolute right-0 top-12 w-56 bg-white rounded-2xl border
                                      border-stone-200 shadow-xl z-20 py-1.5 overflow-hidden">
                        <div className="px-4 py-3 border-b border-stone-100">
                          <p className="text-sm font-semibold text-stone-800 truncate">{profile?.name}</p>
                          <p className="text-xs text-stone-400 flex items-center gap-1 mt-0.5">
                            {profile?.is_premium
                              ? <><Crown className="w-3 h-3 text-yellow-500 fill-yellow-400"/> {profile?.plan?.toUpperCase()}</>
                              : t('Free Account', 'मुफ्त अकाउंट')}
                          </p>
                        </div>
                        {[
                          { href:'/dashboard',    icon:Heart,         label: t('My Dashboard', 'मेरा डैशबोर्ड') },
                          { href:'/profile/edit', icon:Settings,      label: t('Edit Profile', 'प्रोफ़ाइल सुधारें') },
                          { href:'/chat',         icon:MessageCircle, label: t('Messages', 'संदेश')             },
                          { href:'/premium',      icon:Crown,         label: t('Upgrade Plan', 'प्रीमियम प्लान') },
                        ].map(item => (
                          <Link key={item.href} href={item.href}
                            onClick={() => setDropdown(false)}
                            className="flex items-center gap-3 px-4 py-2.5 text-sm text-stone-600
                                       hover:bg-stone-50 transition-colors">
                            <item.icon className="w-4 h-4 text-stone-400"/>
                            {item.label}
                          </Link>
                        ))}
                        <div className="h-px bg-stone-100 mx-3 my-1"/>
                        <button onClick={signOut}
                          className="w-full flex items-center gap-3 px-4 py-2.5 text-sm
                                     text-red-600 hover:bg-red-50 transition-colors">
                          <LogOut className="w-4 h-4"/>
                          {t('Sign Out', 'लॉग आउट')}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link href="/login"
                  className="hidden sm:block text-sm font-medium text-stone-500
                             hover:text-stone-800 px-3 py-2 transition-colors">
                  {t('Login', 'लॉगिन')}
                </Link>
                <Link href="/login?next=/onboard"
                  className="bg-gradient-to-r from-[#c2410c] to-rose-600 hover:from-[#9a3412] hover:to-rose-700 text-white text-xs sm:text-sm font-semibold
                             px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl transition-all hover:-translate-y-0.5
                             shadow-sm shadow-orange-200 whitespace-nowrap flex-shrink-0">
                  <span className="sm:hidden">{t('Join Free', 'जुड़ें')}</span>
                  <span className="hidden sm:inline">{t('Register Free', 'मुफ्त जुड़ें')}</span>
                </Link>
              </>
            )}

            {/* Mobile menu toggle (for logged-out browsing; logged-in uses bottom tab bar) */}
            {!user && (
              <button onClick={() => setMobile(p => !p)}
                aria-label="Toggle menu"
                className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center
                           hover:bg-stone-100 text-stone-500 transition-colors">
                {mobileOpen ? <X className="w-5 h-5"/> : <Menu className="w-5 h-5"/>}
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Mobile menu */}
      {mobileOpen && !user && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={() => setMobile(false)}>
          <div className="absolute top-16 left-0 right-0 bg-white border-b border-stone-200
                          shadow-xl px-4 py-4"
            onClick={e => e.stopPropagation()}>
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map(l => (
                <Link key={l.href} href={l.href}
                  onClick={() => setMobile(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors
                    ${isActive(l.href) ? 'bg-orange-50 text-orange-700' : 'text-stone-600 hover:bg-stone-50'}`}>
                  {l.label}
                </Link>
              ))}
              <div className="h-px bg-stone-100 my-1"/>
              <Link href="/login" onClick={() => setMobile(false)}
                className="px-4 py-3 rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-50">
                {t('Login', 'लॉगिन')}
              </Link>
              <Link href="/login?next=/onboard" onClick={() => setMobile(false)}
                className="flex items-center justify-center gap-2 bg-[#c2410c] text-white
                           text-sm font-bold px-4 py-3 rounded-xl mt-1">
                {t('Register Free →', 'मुफ्त रजिस्टर करें →')}
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
