import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

interface Member { user_id: string; display_name: string; role: string; email: string | null; must_change_pw: boolean }
/** logOnly: this person only records sessions and meals — no plan, coach or suggestions anywhere (tr_settings.log_only) */
interface AuthState { session: Session | null; member: Member | null; logOnly: boolean; loading: boolean; signOut: () => Promise<void>; refresh: () => Promise<void> }
const AuthContext = createContext<AuthState>({ session: null, member: null, logOnly: false, loading: true, signOut: async () => {}, refresh: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const [logOnly, setLogOnly] = useState(false)

  async function load(s: Session | null) {
    if (!s) { setMember(null); setLogOnly(false); return }
    // the project also holds work logins — only people on tr_members get in
    const [{ data }, st] = await Promise.all([
      supabase.from('tr_members').select('*').eq('user_id', s.user.id).maybeSingle(),
      supabase.from('tr_settings').select('log_only').eq('user_id', s.user.id).maybeSingle(),
    ])
    setMember((data as Member) ?? null); setLogOnly(!!(st.data as { log_only?: boolean } | null)?.log_only)
  }
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => { setSession(data.session); await load(data.session); setLoading(false) })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); void load(s) })
    return () => sub.subscription.unsubscribe()
  }, [])

  return <AuthContext.Provider value={{ session, member, logOnly, loading, signOut: async () => { await supabase.auth.signOut() }, refresh: () => load(session) }}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() { return useContext(AuthContext) }
