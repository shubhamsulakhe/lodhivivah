'use client'
import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'

const PresenceContext = createContext<Set<string>>(new Set())

export function PresenceProvider({ children }: { children: React.ReactNode }) {
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null
    let active = true

    async function connectPresence() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user || !active) return

      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', session.user.id)
        .maybeSingle()

      if (!profile?.id || !active) return

      channel = supabase.channel('wedly-online-presence', {
        config: { presence: { key: profile.id } },
      })

      const syncOnline = () => {
        if (!channel || !active) return
        const state = channel.presenceState()
        setOnlineIds(new Set(Object.keys(state)))
      }

      channel
        .on('presence', { event: 'sync' }, syncOnline)
        .on('presence', { event: 'join' }, syncOnline)
        .on('presence', { event: 'leave' }, syncOnline)
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED' && channel) {
            await channel.track({
              profile_id: profile.id,
              online_at: new Date().toISOString(),
            })
          }
        })
    }

    connectPresence()

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      if (channel) {
        supabase.removeChannel(channel)
        channel = null
      }
      if (!session?.user) {
        setOnlineIds(new Set())
      } else {
        connectPresence()
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
      if (channel) supabase.removeChannel(channel)
    }
  }, [])

  return (
    <PresenceContext.Provider value={onlineIds}>
      {children}
    </PresenceContext.Provider>
  )
}

/**
 * Returns the live Set of profile IDs currently connected to Wedly.
 */
export function useOnlineUsers(): Set<string> {
  return useContext(PresenceContext)
}
