'use client'
import { createContext, useContext, useEffect, useState } from 'react'

export type Lang = 'en' | 'hi'

interface LanguageContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  toggleLang: () => void
  t: (en: string, hi: string) => string
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (en) => en,
})

const STORAGE_KEY = 'wedly_lang'

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en')

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved === 'hi' || saved === 'en') {
        setLangState(saved)
      } else if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('hi')) {
        setLangState('hi')
      }
    } catch {
      // Ignore storage access errors
    }
  }, [])

  function setLang(next: Lang) {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage access errors
    }
  }

  function toggleLang() {
    setLang(lang === 'en' ? 'hi' : 'en')
  }

  function t(en: string, hi: string) {
    return lang === 'hi' ? hi : en
  }

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLang() {
  return useContext(LanguageContext)
}
