import { NextRequest } from 'next/server'
import { createClient, type User } from '@supabase/supabase-js'
import { createClient as createServerClient } from '@/lib/supabase/server'

/**
 * Reads an environment variable dynamically at runtime so Webpack DefinePlugin
 * cannot freeze NEXT_PUBLIC_* values from a stale build cache.
 */
export function readRuntimeEnv(...names: string[]): string | null {
  const runtimeEnv = process['env'] as Record<string, string | undefined>
  for (const target of names) {
    const direct = runtimeEnv[target]
    if (direct && direct.trim()) {
      return direct.trim().replace(/^["']|["']$/g, '')
    }
    const matchedKey = Object.keys(runtimeEnv).find(
      (k) => k.trim().toUpperCase() === target.toUpperCase()
    )
    const matchedVal = matchedKey ? runtimeEnv[matchedKey] : undefined
    if (matchedVal && matchedVal.trim()) {
      return matchedVal.trim().replace(/^["']|["']$/g, '')
    }
  }
  return null
}

/**
 * Extracts a Bearer token from the Authorization header when present.
 */
export function extractBearerToken(req: NextRequest): string | undefined {
  const authHeader = req.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    return token || undefined
  }
  return undefined
}

/**
 * Creates an anon-key Supabase client (optionally scoped to a user's JWT)
 * for tables like `profiles` where RLS grants access to anon/authenticated.
 */
export function getSupabasePublic(accessToken?: string) {
  const url = readRuntimeEnv('NEXT_PUBLIC_SUPABASE_URL') || process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey =
    readRuntimeEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY') || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error('Missing Supabase public environment variables')
  }

  return createClient(url, anonKey, {
    global: {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  })
}

/**
 * Lazily creates a Supabase client using the service role key.
 * Disables Next.js fetch caching so counts and admin reads always reflect live DB state.
 */
export function getSupabaseAdmin() {
  const url = readRuntimeEnv('NEXT_PUBLIC_SUPABASE_URL') || process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = readRuntimeEnv('SUPABASE_SERVICE_ROLE_KEY')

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
  const token = extractBearerToken(req)
  if (token) {
    const { data: { user } } = await getSupabaseAdmin().auth.getUser(token)
    if (user) return user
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
