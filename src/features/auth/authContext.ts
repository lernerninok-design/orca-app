import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'

export type AuthStatus = 'loading' | 'signed_out' | 'unconfirmed' | 'confirmed' | 'error'
export type AuthState = { status: AuthStatus; user: User | null }
export type AuthContextValue = AuthState & { refresh: () => Promise<void> }

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthProvider is missing')
  return value
}
