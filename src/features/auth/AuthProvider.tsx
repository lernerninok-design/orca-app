import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { supabase } from '../../shared/supabase.ts'
import { routePaths } from '../../shared/routePaths.ts'
import { AuthContext, useAuth, type AuthState } from './authContext.ts'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null })
  const requestId = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++requestId.current
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (id !== requestId.current) return
      if (sessionError) { setState({ status: 'error', user: null }); return }
      if (!sessionData.session) { setState({ status: 'signed_out', user: null }); return }
      const { data, error } = await supabase.auth.getUser()
      if (id !== requestId.current) return
      if (error || !data.user) { setState({ status: 'error', user: null }); return }
      setState({ status: data.user.email_confirmed_at ? 'confirmed' : 'unconfirmed', user: data.user })
    } catch {
      if (id === requestId.current) setState({ status: 'error', user: null })
    }
  }, [])

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        requestId.current += 1
        setState({ status: 'signed_out', user: null })
      } else if (event !== 'INITIAL_SESSION') {
        window.setTimeout(() => { void refresh() }, 0)
      }
    })
    window.setTimeout(() => { void refresh() }, 0)
    return () => { subscription.unsubscribe(); requestId.current += 1 }
  }, [refresh])

  return <AuthContext.Provider value={{ ...state, refresh }}>{children}</AuthContext.Provider>
}

export function RequireConfirmedAuth({ children }: { children: ReactNode }) {
  const { status, refresh } = useAuth()
  if (status === 'loading') return <main className="auth-route-state" role="status">Проверяем доступ к задачам…</main>
  if (status === 'error') return <main className="auth-route-state" role="alert">Не удалось проверить вход. <button type="button" onClick={() => void refresh()}>Повторить</button></main>
  if (status === 'signed_out') return <Navigate to={routePaths.login} replace />
  if (status === 'unconfirmed') return <Navigate to={routePaths.confirmationPending} replace />
  return children
}
