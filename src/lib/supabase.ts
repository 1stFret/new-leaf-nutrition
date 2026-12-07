import { createClient } from '@supabase/supabase-js'
import { normalizeSupabaseUrl } from './auth'

// Both values are PUBLIC by design (publishable key). Never add a service_role key here.
const url = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined)
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

export const authConfigured = Boolean(url && key)

/**
 * The only thing saved on the device is the sign-in session, under `newleaf.auth.v1`.
 * `detectSessionInUrl` is off because we sign in with typed codes, so nothing sensitive is ever in a URL.
 */
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          storageKey: 'newleaf.auth.v1',
        },
      })
    : null
