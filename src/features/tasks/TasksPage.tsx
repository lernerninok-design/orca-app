import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import Brand from '../../shared/Brand.tsx'
import { routePaths } from '../../shared/routePaths.ts'
import { supabase } from '../../shared/supabase.ts'
import { useAuth } from '../auth/authContext.ts'
import { DeleteDialog, TaskFormDialog } from './TaskDialogs.tsx'
import { createTask, editTask, listTasks, removeTask, setTaskCompleted, taskErrorText, type Task } from './tasksApi.ts'
import './tasks.css'

type View = 'all' | 'active' | 'completed'
type FormMode = { kind: 'create' } | { kind: 'edit'; task: Task } | null
type LoadState = 'loading' | 'ready' | 'error'
const viewLabels: Record<View, string> = { all: 'Все задачи', active: 'Активные', completed: 'Выполненные' }

function MenuIcon({ kind }: { kind: 'list' | 'projects' | 'goals' }) {
  return <svg className="tasks-sidebar__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'list' && <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>}
    {kind === 'projects' && <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />}
    {kind === 'goals' && <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" /></>}
  </svg>
}

function sortNewest(tasks: Task[]) {
  return [...tasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
}

function createdLabel(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'дата неизвестна'
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
  const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(date)
  if (sameDay(date, today)) return `сегодня, ${time}`
  if (sameDay(date, yesterday)) return `вчера, ${time}`
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date)
}

export default function TasksPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [tasks, setTasks] = useState<Task[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const loadRequest = useRef(0)
  const [view, setView] = useState<View>('all')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchTriggerRef = useRef<HTMLButtonElement | null>(null)
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null)
  const [formMode, setFormMode] = useState<FormMode>(null)
  const [deleting, setDeleting] = useState<Task | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [formError, setFormError] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [message, setMessage] = useState('')
  const [messageIsError, setMessageIsError] = useState(false)

  const load = useCallback(async () => {
    const request = ++loadRequest.current
    setLoadState('loading')
    try {
      const rows = await listTasks()
      if (request !== loadRequest.current) return
      setTasks(rows)
      setLoadState('ready')
    } catch {
      if (request !== loadRequest.current) return
      setTasks([])
      setLoadState('error')
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => { window.clearTimeout(timer); loadRequest.current += 1 }
  }, [load, user?.id])

  useEffect(() => { if (searchOpen) searchInputRef.current?.focus() }, [searchOpen])

  useEffect(() => {
    if (!mobileMenuOpen) return
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMobileMenuOpen(false); mobileMenuTriggerRef.current?.focus() }
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [mobileMenuOpen])

  const query = searchQuery.trim().toLocaleLowerCase('ru-RU')
  const matchingTasks = query
    ? tasks.filter(task => `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('ru-RU').includes(query))
    : tasks
  const active = sortNewest(matchingTasks.filter(task => !task.completed))
  const completed = sortNewest(matchingTasks.filter(task => task.completed))

  const closeSearch = () => {
    setSearchOpen(false)
    setSearchQuery('')
    searchTriggerRef.current?.focus()
  }

  const toggleSearch = (button: HTMLButtonElement) => {
    if (searchOpen) { closeSearch(); return }
    searchTriggerRef.current = button
    setMobileMenuOpen(false)
    setSearchOpen(true)
  }

  const signOut = async () => {
    if (busy) return
    setBusy('signout')
    setMessage('')
    try {
      const { error } = await supabase.auth.signOut()
      if (error) { setMessageIsError(true); setMessage('Не удалось выйти. Попробуйте ещё раз.'); return }
      navigate(routePaths.login, { replace: true })
    } catch {
      setMessageIsError(true)
      setMessage('Не удалось выйти. Проверьте подключение и попробуйте ещё раз.')
    } finally {
      setBusy(null)
    }
  }

  const changeStatus = async (task: Task) => {
    if (busy) return
    setBusy(task.id)
    setMessage('')
    try {
      const saved = await setTaskCompleted(task.id, !task.completed)
      setTasks(current => sortNewest(current.map(item => item.id === task.id ? saved : item)))
      setMessageIsError(false)
      setMessage(task.completed ? 'Задача возвращена в активные.' : 'Задача завершена.')
    } catch (error) {
      setMessageIsError(true)
      setMessage(taskErrorText(error, 'Не удалось изменить статус задачи. Проверьте подключение и попробуйте снова.'))
    } finally {
      setBusy(null)
    }
  }

  const saveTask = async (title: string, description: string) => {
    if (busy || !formMode) return
    const mode = formMode
    setBusy('save')
    setFormError('')
    try {
      const saved = mode.kind === 'edit'
        ? await editTask(mode.task.id, title, description)
        : await createTask(title, description)
      setTasks(current => sortNewest(mode.kind === 'edit'
        ? current.map(task => task.id === saved.id ? saved : task)
        : [saved, ...current]))
      setMessageIsError(false)
      setMessage(mode.kind === 'edit' ? 'Изменения сохранены.' : 'Задача добавлена.')
      setFormMode(null)
    } catch (error) {
      setFormError(taskErrorText(error, 'Не удалось сохранить задачу. Проверьте подключение и попробуйте снова.'))
    } finally {
      setBusy(null)
    }
  }

  const deleteTask = async () => {
    if (!deleting || busy) return
    const task = deleting
    setBusy('delete')
    setDeleteError('')
    try {
      await removeTask(task.id)
      setTasks(current => current.filter(item => item.id !== task.id))
      setDeleting(null)
      setMessageIsError(false)
      setMessage('Задача удалена.')
    } catch (error) {
      setDeleteError(taskErrorText(error, 'Не удалось удалить задачу. Проверьте подключение и попробуйте снова.'))
    } finally {
      setBusy(null)
    }
  }

  const navigation = () => <nav className="tasks-filters" aria-label="Фильтр задач">
    {(['all', 'active', 'completed'] as const).map(item => <button key={item} type="button" aria-label={viewLabels[item]} aria-current={view === item ? 'page' : undefined} className={view === item ? 'is-current' : ''} onClick={() => setView(item)}>{viewLabels[item]}</button>)}
  </nav>
  const headerTools = (mobile: boolean) => <div className="tasks-header-tools">
    <button type="button" className={`tasks-icon-button ${searchOpen ? 'is-current' : ''}`} aria-label="Поиск задач" aria-controls="task-search" aria-expanded={searchOpen} title="Поиск задач" onClick={event => toggleSearch(event.currentTarget)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5" /><path d="m16 16 5 5" /></svg></button>
    <button type="button" className="tasks-icon-button" ref={mobile ? mobileMenuTriggerRef : undefined} aria-label={mobile ? (mobileMenuOpen ? 'Закрыть меню' : 'Открыть меню') : (sidebarCollapsed ? 'Развернуть боковую панель' : 'Свернуть боковую панель')} aria-controls="tasks-sidebar" aria-expanded={mobile ? mobileMenuOpen : !sidebarCollapsed} title={mobile ? 'Меню' : 'Боковая панель'} onClick={() => mobile ? setMobileMenuOpen(open => !open) : setSidebarCollapsed(collapsed => !collapsed)}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 3v18" /></svg></button>
  </div>
  const card = (task: Task) => <article className={`task-card ${task.completed ? 'task-card--done' : ''}`} key={task.id}>
    <div className="task-card__info"><span className="task-card__status" aria-hidden="true">{task.completed ? '✓' : ''}</span><div className="task-card__copy"><h3>{task.title}</h3>{task.description && <p>{task.description}</p>}<small>Создано {createdLabel(task.createdAt)}</small></div></div>
    <div className="task-card__actions">
      <button type="button" className="action action--primary" onClick={() => void changeStatus(task)} disabled={Boolean(busy)}>{busy === task.id ? 'Сохраняем…' : task.completed ? '↶ Вернуть в активные' : '✓ Завершить'}</button>
      <button type="button" className="action" onClick={() => setFormMode({ kind: 'edit', task })} disabled={Boolean(busy)}>Изменить</button>
      <button type="button" className="action action--danger" onClick={() => { setDeleteError(''); setDeleting(task) }} disabled={Boolean(busy)}>Удалить</button>
    </div>
  </article>
  const section = (kind: 'active' | 'completed', items: Task[]) => <section className="task-section" aria-labelledby={`${kind}-heading`} key={kind}>
    <div className="task-section__heading"><h2 id={`${kind}-heading`}>{viewLabels[kind]}</h2><span className="task-count">{items.length}</span></div>
    {items.length ? <div className="task-list">{items.map(card)}</div> : <div className="task-empty"><p>{query ? 'Поиск не дал результатов в этом разделе.' : kind === 'active' ? 'Пока нет активных задач.' : 'Пока нет выполненных задач.'}</p>{!query && kind === 'active' && <button type="button" onClick={() => setFormMode({ kind: 'create' })}>Создать задачу</button>}</div>}
  </section>

  return <div className={`tasks-shell ${sidebarCollapsed ? 'tasks-shell--collapsed' : ''}`}>
    {mobileMenuOpen && <button type="button" className="tasks-menu-backdrop" aria-label="Закрыть меню" onClick={() => { setMobileMenuOpen(false); mobileMenuTriggerRef.current?.focus() }} />}
    <aside id="tasks-sidebar" className={`tasks-sidebar ${mobileMenuOpen ? 'tasks-sidebar--open' : ''}`}>
      <div className="tasks-sidebar__header"><Brand />{headerTools(false)}</div>
      <nav className="tasks-sidebar__nav" aria-label="Меню">
        <button type="button" aria-label="Все задачи" aria-current={view === 'all' ? 'page' : undefined} className={view === 'all' ? 'is-current' : ''} onClick={() => { setView('all'); setMobileMenuOpen(false) }}><MenuIcon kind="list" /><span className="nav-label">Все задачи</span></button>
        <span className="tasks-sidebar__item"><MenuIcon kind="projects" /><span className="nav-label">Проекты</span></span>
        <span className="tasks-sidebar__item"><MenuIcon kind="goals" /><span className="nav-label">Цели</span></span>
      </nav>
      <div className="tasks-sidebar__profile"><span className="profile-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? '?'}</span><div><strong>{user?.email}</strong><button type="button" onClick={() => void signOut()} disabled={busy === 'signout'}>{busy === 'signout' ? 'Выходим…' : 'Выйти'}</button></div></div>
    </aside>
    <div className="tasks-body">
      <header className="tasks-mobile-header"><Brand compact />{headerTools(true)}</header>
      <main className="tasks-main">
        {searchOpen && <div id="task-search" className="task-search"><label htmlFor="task-search-input">Поиск задач</label><div className="task-search__row"><input ref={searchInputRef} id="task-search-input" type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') closeSearch() }} placeholder="Название или описание" /><button type="button" onClick={closeSearch} aria-label="Закрыть поиск">Закрыть</button></div></div>}
        <p className="tasks-breadcrumb">ЗАДАЧИ&nbsp; / &nbsp;ЛИЧНОЕ</p>
        <div className="tasks-heading"><div><h1>Мои задачи</h1><p>От общего списка — к следующему действию.</p></div><button className="new-task" type="button" onClick={() => setFormMode({ kind: 'create' })} disabled={loadState !== 'ready' || Boolean(busy)}>+ &nbsp;Новая задача</button></div>
        {navigation()}
        {message && <div className={`task-notice ${messageIsError ? 'task-notice--error' : ''}`} role={messageIsError ? 'alert' : 'status'}>{message}</div>}
        {query && loadState === 'ready' && <p className="task-search__count" role="status">Найдено задач: {matchingTasks.length}</p>}
        {loadState === 'loading' ? <div className="task-state" role="status">Загружаем задачи…</div> : loadState === 'error' ? <div className="task-state task-state--error" role="alert"><strong>Не удалось загрузить задачи.</strong><p>Проверьте подключение и попробуйте ещё раз.</p><button type="button" onClick={() => void load()}>Повторить</button></div> : query && matchingTasks.length === 0 ? <div className="task-state" role="status">По запросу ничего не найдено.</div> : <div className="task-sections">{view !== 'completed' && section('active', active)}{view !== 'active' && section('completed', completed)}</div>}
      </main>
    </div>
    {formMode && <TaskFormDialog key={formMode.kind === 'edit' ? formMode.task.id : 'create'} task={formMode.kind === 'edit' ? formMode.task : undefined} busy={busy === 'save'} saveError={formError} onClose={() => { setFormMode(null); setFormError('') }} onChange={() => setFormError('')} onSave={saveTask} />}
    {deleting && <DeleteDialog task={deleting} busy={busy === 'delete'} error={deleteError} onClose={() => { setDeleting(null); setDeleteError('') }} onConfirm={() => void deleteTask()} />}
  </div>
}
