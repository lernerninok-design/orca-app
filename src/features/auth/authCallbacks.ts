import { supabase } from '../../shared/supabase.ts'

export type LinkResult = 'valid' | 'invalid' | 'error'
type LinkKind = 'confirmation' | 'recovery'

function classify(status?: number): LinkResult {
  return !status || status === 429 || status >= 500 ? 'error' : 'invalid'
}

export async function consumeAuthLink(kind: LinkKind): Promise<LinkResult> {
  const query = new URLSearchParams(window.location.search)
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  const tokenHash = query.get('token_hash')
  const accessToken = fragment.get('access_token')
  const refreshToken = fragment.get('refresh_token')
  const type = query.get('type') ?? fragment.get('type')
  const linkError = query.get('error') ?? fragment.get('error') ?? query.get('error_code') ?? fragment.get('error_code')

  // The URL may contain credentials. Remove them before awaiting any network request.
  window.history.replaceState(window.history.state, '', window.location.pathname)
  if (linkError) return 'invalid'
  if (kind === 'recovery' && type !== 'recovery') return 'invalid'
  if (kind === 'confirmation' && type && type !== 'signup' && type !== 'email') return 'invalid'

  try {
    if (tokenHash) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: kind === 'recovery' ? 'recovery' : 'email' })
      if (error) return classify(error.status)
    } else if (accessToken && refreshToken) {
      const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
      if (error) return classify(error.status)
    } else {
      return 'invalid'
    }

    const { data, error } = await supabase.auth.getUser()
    if (error) return classify(error.status)
    if (!data.user) return 'invalid'
    if (kind === 'confirmation') {
      if (!data.user.email_confirmed_at) return 'invalid'
      await supabase.auth.signOut()
    }
    return 'valid'
  } catch {
    return 'error'
  }
}
