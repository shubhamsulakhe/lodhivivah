import { NextRequest } from 'next/server'
import { createClient, type User } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

/**
 * Lazily creates a Supabase client using the service role key.
 * Disables Next.js fetch caching so counts and admin reads always reflect live DB state.
 */
export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!url || !serviceKey) {
    throw new Error('Missing Supabase environment variables')
  }

  return createClient(url, serviceKey, {
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  })
}

/**
 * Verifies any authenticated Supabase user from Bearer token or SSR auth cookies.
 */
export async function verifyUser(req: NextRequest): Promise<User | null> {
  const authHeader = req.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) {
      const { data: { user } } = await getSupabaseAdmin().auth.getUser(token)
      if (user) return user
    }
  }

  try {
    const serverClient = await createServerClient()
    const { data: { user } } = await serverClient.auth.getUser()
    if (user) return user
  } catch {
    // Ignore cookie read errors
  }

  return null
}

/**
 * Verifies that the incoming request belongs to the configured admin user.
 */
export async function verifyAdmin(req: NextRequest): Promise<User | null> {
  const adminId = process.env.NEXT_PUBLIC_ADMIN_USER_ID
  if (!adminId) return null

  const user = await verifyUser(req)
  if (user && user.id === adminId) return user
  return null
}
