import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authConfigured, supabase } from '../lib/supabase'
import {
  friendlySendError,
  friendlyVerifyError,
  isUnknownUserError,
  normalizeCode,
  normalizeEmail,
  parseRole,
  type Role,
} from '../lib/auth'

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn'
export type AuthResult = { ok: true } | { ok: false; message: string }
export type ProfileStatus = 'loading' | 'ready' | 'missing'

interface AuthContextValue {
  status: AuthStatus
  configured: boolean
  email: string | null
  role: Role | null
  displayName: string | null
  /** 'ready' once this person's profile row has loaded; 'missing' if there is none or it couldn't be read. */
  profileStatus: ProfileStatus
  saveDisplayName: (name: string) => Promise<AuthResult>
  sendCode: (email: string) => Promise<AuthResult>
  verifyCode: (email: string, code: string) => Promise<AuthResult>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(authConfigured ? 'loading' : 'signedOut')
  const [userId, setUserId] = useState<string | null>(null)
  const [email, setEmail] = useState<string | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [displayName, setDisplayName] = useState<string | null>(null)
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('loading')

  // Follow the saved session. Keep this callback light: no other Supabase calls inside it.
  useEffect(() => {
    if (!supabase) return
    let active = true
    const apply = (user: { id: string; email?: string } | null) => {
      setUserId(user?.id ?? null)
      setEmail(user?.email ?? null)
      setStatus(user ? 'signedIn' : 'signedOut')
      if (!user) {
        setRole(null)
        setDisplayName(null)
      }
    }
    supabase.auth.getSession().then(({ data }) => {
      if (active) apply(data.session?.user ?? null)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) apply(session?.user ?? null)
    })
    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  // Load this person's own profile row (row-level security only returns their own).
  useEffect(() => {
    if (!supabase || !userId) return
    let active = true
    setProfileStatus('loading')
    supabase
      .from('profiles')
      .select('role, display_name')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        setRole(parseRole(data?.role))
        setDisplayName(typeof data?.display_name === 'string' ? data.display_name : null)
        setProfileStatus(!error && data ? 'ready' : 'missing')
      })
    return () => {
      active = false
    }
  }, [userId])

  const sendCode = useCallback(async (rawEmail: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, message: 'Sign-in isn’t set up on this site yet.' }
    const { error } = await supabase.auth.signInWithOtp({
      email: normalizeEmail(rawEmail),
      options: { shouldCreateUser: false },
    })
    // Unknown emails look identical to known ones, so the screen never reveals who is a member.
    if (error && !isUnknownUserError(error.message)) return { ok: false, message: friendlySendError(error.message) }
    return { ok: true }
  }, [])

  const verifyCode = useCallback(async (rawEmail: string, rawCode: string): Promise<AuthResult> => {
    if (!supabase) return { ok: false, message: 'Sign-in isn’t set up on this site yet.' }
    const { error } = await supabase.auth.verifyOtp({
      email: normalizeEmail(rawEmail),
      token: normalizeCode(rawCode),
      type: 'email',
    })
    if (error) return { ok: false, message: friendlyVerifyError(error.message) }
    return { ok: true }
  }, [])

  const saveDisplayName = useCallback(
    async (name: string): Promise<AuthResult> => {
      if (!supabase || !userId) return { ok: false, message: 'You need to be signed in.' }
      const { data, error } = await supabase.from('profiles').update({ display_name: name }).eq('id', userId).select('display_name')
      if (error || !data || data.length === 0) return { ok: false, message: 'We couldn’t save that right now. Please try again.' }
      setDisplayName(name)
      return { ok: true }
    },
    [userId],
  )

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({ status, configured: authConfigured, email, role, displayName, profileStatus, saveDisplayName, sendCode, verifyCode, signOut }),
    [status, email, role, displayName, profileStatus, saveDisplayName, sendCode, verifyCode, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
