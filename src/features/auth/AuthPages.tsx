import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import Brand from '../../shared/Brand.tsx'
import { routePaths } from '../../shared/routePaths.ts'
import { supabase } from '../../shared/supabase.ts'
import { useAuth } from './authContext.ts'
import { consumeAuthLink, type LinkResult } from './authCallbacks.ts'
import { authErrorText } from './authErrors.ts'
import './auth.css'

// Use the deployment base path; Pages serves directory entry documents.
const authRedirect = (route: string) => {
  const base = import.meta.env.BASE_URL
  const url = new URL(`${base}${route.replace(/^\//, '')}`, window.location.origin)
  if (base !== '/') url.pathname += '/'
  return url.href
}
const confirmationRedirect = () => authRedirect(routePaths.confirmationResult)
const recoveryRedirect = () => authRedirect(routePaths.newPassword)

function AuthFrame({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle: string; children: ReactNode }) {
  return <main className="auth-shell">
    <section className="auth-story" aria-label="Orca">
      <Brand />
      <div className="auth-story__body">
        <p className="auth-story__eyebrow">ЛИЧНОЕ ПРОСТРАНСТВО</p>
        <h2>Всё важное<br />в одном месте.</h2>
        <p>Спокойный ритм для ваших задач: записывайте, завершайте и возвращайтесь к ним, когда нужно.</p>
        <div className="auth-story__art" aria-hidden="true"><span /><span /><span /></div>
      </div>
      <p className="auth-story__foot">Orca · личные задачи</p>
    </section>
    <section className="auth-area">
      <div className="auth-mobile-brand"><Brand compact /></div>
      <div className="auth-card">
        <p className="auth-eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="auth-subtitle">{subtitle}</p>
        {children}
      </div>
    </section>
  </main>
}

function Feedback({ tone = 'info', children }: { tone?: 'info' | 'success' | 'error'; children: ReactNode }) {
  return <div className={`auth-feedback auth-feedback--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
}

export function LoginPage() {
  const navigate = useNavigate()
  const { status, refresh } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (status === 'confirmed') navigate(routePaths.tasks, { replace: true }) }, [navigate, status])

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    setBusy(true)
    setError('')
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) {
        if (authError.code === 'email_not_confirmed') navigate(routePaths.confirmationPending, { state: { email } })
        else setError(authErrorText(authError, 'Не удалось войти. Попробуйте ещё раз.'))
        return
      }
      if (!data.user?.email_confirmed_at) {
        await supabase.auth.signOut()
        navigate(routePaths.confirmationPending, { state: { email } })
        return
      }
      await refresh()
      navigate(routePaths.tasks, { replace: true })
    } catch {
      setError('Не удалось связаться с сервисом. Проверьте подключение и попробуйте снова.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthFrame eyebrow="С ВОЗВРАЩЕНИЕМ" title="Войти в Orca" subtitle="Ваши задачи ждут вас.">
    <form className="auth-form" onSubmit={onSubmit}>
      <label>Email<input type="email" name="email" autoComplete="email" placeholder="you@example.com" required disabled={busy} /></label>
      <label>Пароль<input type="password" name="password" autoComplete="current-password" placeholder="Введите пароль" required disabled={busy} /></label>
      <div className="auth-form__link"><Link to={routePaths.recoveryRequest}>Забыли пароль?</Link></div>
      <button className="button button--primary" type="submit" disabled={busy || status === 'loading'}>{busy ? 'Входим…' : 'Войти'}</button>
    </form>
    {error && <Feedback tone="error">{error}</Feedback>}
    <p className="auth-bottom">Нет аккаунта? <Link to={routePaths.register}>Зарегистрироваться</Link></p>
  </AuthFrame>
}

export function RegisterPage() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: confirmationRedirect() } })
      if (authError) { setError(authErrorText(authError, 'Не удалось зарегистрироваться. Проверьте данные и попробуйте снова.')); return }
      navigate(routePaths.confirmationPending, { state: { email } })
    } catch {
      setError('Не удалось связаться с сервисом. Проверьте подключение и попробуйте снова.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthFrame eyebrow="НОВЫЙ АККАУНТ" title="Начните с Orca" subtitle="Создайте аккаунт, чтобы хранить свои задачи.">
    <form className="auth-form" onSubmit={onSubmit}>
      <label>Email<input type="email" name="email" autoComplete="email" placeholder="you@example.com" required disabled={busy} /></label>
      <label>Пароль<input type="password" name="password" autoComplete="new-password" placeholder="Придумайте пароль" required disabled={busy} /></label>
      <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Создаём аккаунт…' : 'Зарегистрироваться'}</button>
    </form>
    {error && <Feedback tone="error">{error}</Feedback>}
    <p className="auth-bottom">Уже есть аккаунт? <Link to={routePaths.login}>Войти</Link></p>
  </AuthFrame>
}

export function ConfirmationPendingPage() {
  const location = useLocation()
  const suggestedEmail = (location.state as { email?: string } | null)?.email ?? ''
  const [email, setEmail] = useState(suggestedEmail)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setSent(false)
    setError('')
    try {
      const { error: authError } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: confirmationRedirect() } })
      if (authError) { setError(authErrorText(authError, 'Не удалось запросить письмо. Попробуйте ещё раз позже.')); return }
      setSent(true)
    } catch {
      setError('Не удалось связаться с сервисом. Попробуйте ещё раз позже.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthFrame eyebrow="ПОДТВЕРЖДЕНИЕ EMAIL" title="Проверьте почту" subtitle="Для доступа к задачам подтвердите адрес по ссылке из письма.">
    <Feedback>Если письмо не пришло или ссылка недействительна, запросите новое письмо.</Feedback>
    <form className="auth-form" onSubmit={onSubmit}>
      <label>Email<input type="email" name="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required disabled={busy} /></label>
      <button className="button button--secondary" type="submit" disabled={busy}>{busy ? 'Отправляем…' : 'Отправить письмо ещё раз'}</button>
    </form>
    {sent && <Feedback tone="success">Если адресу требуется подтверждение, новое письмо отправлено.</Feedback>}
    {error && <Feedback tone="error">{error}</Feedback>}
    <p className="auth-bottom"><Link to={routePaths.login}>Вернуться ко входу</Link></p>
  </AuthFrame>
}

export function ConfirmationResultPage() {
  const [result, setResult] = useState<LinkResult | 'loading'>('loading')
  const attempt = useRef<Promise<LinkResult> | null>(null)
  useEffect(() => {
    if (!attempt.current) attempt.current = consumeAuthLink('confirmation')
    let mounted = true
    void attempt.current.then(value => { if (mounted) setResult(value) })
    return () => { mounted = false }
  }, [])

  if (result === 'loading') return <AuthFrame eyebrow="ПОДТВЕРЖДЕНИЕ EMAIL" title="Проверяем ссылку" subtitle="Это может занять несколько секунд."><Feedback>Проверяем подтверждение…</Feedback></AuthFrame>
  if (result === 'valid') return <AuthFrame eyebrow="ПОДТВЕРЖДЕНИЕ EMAIL" title="Email подтверждён" subtitle="Теперь можно войти в Orca."><Feedback tone="success">Адрес подтверждён.</Feedback><Link className="button button--primary" to={routePaths.login}>Перейти ко входу</Link></AuthFrame>
  return <AuthFrame eyebrow="ПОДТВЕРЖДЕНИЕ EMAIL" title="Ссылка не работает" subtitle={result === 'error' ? 'Не удалось проверить ссылку. Попробуйте открыть её снова.' : 'Она могла устареть или уже быть использована.'}><Feedback tone="error">Запросите новое письмо с подтверждением.</Feedback><Link className="button button--primary" to={routePaths.confirmationPending}>Запросить новую ссылку</Link></AuthFrame>
}

export function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: recoveryRedirect() })
      if (authError && !['user_not_found', 'email_not_confirmed'].includes(authError.code ?? '')) {
        setError(authErrorText(authError, 'Не удалось обработать запрос. Попробуйте ещё раз позже.'))
        return
      }
      setSubmitted(true)
    } catch {
      setError('Не удалось связаться с сервисом. Попробуйте ещё раз позже.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthFrame eyebrow="ВОССТАНОВЛЕНИЕ ДОСТУПА" title="Забыли пароль?" subtitle="Укажите email, и мы покажем следующий шаг.">
    {!submitted && <form className="auth-form" onSubmit={onSubmit}>
      <label>Email<input type="email" name="email" autoComplete="email" placeholder="you@example.com" required disabled={busy} /></label>
      <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Отправляем…' : 'Получить ссылку'}</button>
    </form>}
    {submitted && <Feedback tone="success">Если аккаунт с таким email существует, письмо со ссылкой для восстановления будет отправлено.</Feedback>}
    {error && <Feedback tone="error">{error}</Feedback>}
    <p className="auth-bottom"><Link to={routePaths.login}>Вернуться ко входу</Link></p>
  </AuthFrame>
}

export function ResetPasswordPage() {
  const [link, setLink] = useState<LinkResult | 'loading'>('loading')
  const attempt = useRef<Promise<LinkResult> | null>(null)
  const [finished, setFinished] = useState(false)
  const [mismatch, setMismatch] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!attempt.current) attempt.current = consumeAuthLink('recovery')
    let mounted = true
    void attempt.current.then(value => { if (mounted) setLink(value) })
    return () => { mounted = false }
  }, [])

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    if (password !== form.get('confirmPassword')) { setMismatch(true); return }
    setMismatch(false)
    setError('')
    setBusy(true)
    try {
      const { error: authError } = await supabase.auth.updateUser({ password })
      if (authError) { setError(authErrorText(authError, 'Не удалось сохранить пароль. Попробуйте ещё раз.')); return }
      await supabase.auth.signOut()
      setFinished(true)
    } catch {
      setError('Не удалось связаться с сервисом. Попробуйте ещё раз.')
    } finally {
      setBusy(false)
    }
  }

  if (link === 'loading') return <AuthFrame eyebrow="НОВЫЙ ПАРОЛЬ" title="Проверяем ссылку" subtitle="Это может занять несколько секунд."><Feedback>Проверяем ссылку восстановления…</Feedback></AuthFrame>
  if (finished) return <AuthFrame eyebrow="НОВЫЙ ПАРОЛЬ" title="Пароль обновлён" subtitle="Теперь можно войти с новым паролем."><Feedback tone="success">Новый пароль сохранён.</Feedback><Link className="button button--primary" to={routePaths.login}>Перейти ко входу</Link></AuthFrame>
  if (link !== 'valid') return <AuthFrame eyebrow="НОВЫЙ ПАРОЛЬ" title="Ссылка не работает" subtitle={link === 'error' ? 'Не удалось проверить ссылку. Попробуйте открыть её снова.' : 'Она могла устареть или уже быть использована.'}><Feedback tone="error">Запросите новую ссылку для восстановления пароля.</Feedback><Link className="button button--primary" to={routePaths.recoveryRequest}>Запросить новую ссылку</Link></AuthFrame>
  return <AuthFrame eyebrow="НОВЫЙ ПАРОЛЬ" title="Создайте новый пароль" subtitle="Введите и подтвердите новый пароль.">
    <form className="auth-form" onSubmit={onSubmit}>
      <label>Новый пароль<input type="password" name="password" autoComplete="new-password" required disabled={busy} /></label>
      <label>Подтвердите пароль<input type="password" name="confirmPassword" autoComplete="new-password" required disabled={busy} /></label>
      {mismatch && <Feedback tone="error">Пароли не совпадают.</Feedback>}
      {error && <Feedback tone="error">{error}</Feedback>}
      <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить пароль'}</button>
    </form>
  </AuthFrame>
}
