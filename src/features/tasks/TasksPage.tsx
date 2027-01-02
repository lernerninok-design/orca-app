import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { AddIcon } from '@solar-icons/react/linear/add'
import { BellIcon } from '@solar-icons/react/linear/bell'
import { CheckIcon } from '@solar-icons/react/linear/check'
import { FolderIcon } from '@solar-icons/react/linear/folder'
import { Grid2x2Icon } from '@solar-icons/react/linear/grid-2x2'
import { ListUnorderedIcon } from '@solar-icons/react/linear/list-unordered'
import { MagnifierIcon } from '@solar-icons/react/linear/magnifier'
import { PanelLeftIcon } from '@solar-icons/react/linear/panel-left'
import { SettingsIcon } from '@solar-icons/react/linear/settings'
import { TargetIcon } from '@solar-icons/react/linear/target'
import { UndoLeftIcon } from '@solar-icons/react/linear/undo-left'
import Brand from '../../shared/Brand.tsx'
import { routePaths } from '../../shared/routePaths.ts'
import { supabase } from '../../shared/supabase.ts'
import { useAuth } from '../auth/authContext.ts'
import type { Project } from '../projects/projectsApi.ts'
import { DeleteDialog, TaskFormDialog } from './TaskDialogs.tsx'
import { createTask, editTask, listTasks, removeTask, setTaskCompleted, taskErrorText, type Task } from './tasksApi.ts'
import './tasks.css'

type View = 'all' | 'active' | 'completed'
type Layout = 'list' | 'grid'
type FormMode = { kind: 'create' } | { kind: 'edit'; task: Task } | null
type LoadState = 'loading' | 'ready' | 'error'
const viewLabels: Record<View, string> = { all: 'Все задачи', active: 'Активные', completed: 'Выполненные' }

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

export default function TasksPage({ project }: { project?: Project }) {
  const navigate = useNavigate()
  const projectId = project?.id
  const { user } = useAuth()
  const [tasks, setTasks] = useState<Task[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const loadRequest = useRef(0)
  const [view, setView] = useState<View>('all')
  const [layout, setLayout] = useState<Layout>('list')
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
      const rows = await listTasks(projectId)
      if (request !== loadRequest.current) return
      setTasks(rows)
      setLoadState('ready')
    } catch {
      if (request !== loadRequest.current) return
      setTasks([])
      setLoadState('error')
    }
  }, [projectId])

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
        : await createTask(title, description, projectId)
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

  const navigation = () => <div className="tasks-filters">
    <nav className="tasks-filters__views" aria-label={project ? 'Фильтр задач проекта' : 'Фильтр задач'}>
      {(['all', 'active', 'completed'] as const).map(item => <button key={item} type="button" aria-label={viewLabels[item]} aria-current={view === item ? 'page' : undefined} className={view === item ? 'is-current' : ''} onClick={() => setView(item)}>{viewLabels[item]}</button>)}
    </nav>
    <div className="tasks-layout-toggle" role="group" aria-label="Вид задач">
      <button type="button" className={layout === 'list' ? 'is-current' : ''} aria-label="Показать списком" aria-pressed={layout === 'list'} title="Список" onClick={() => setLayout('list')}><ListUnorderedIcon size={16} aria-hidden="true" /></button>
      <button type="button" className={layout === 'grid' ? 'is-current' : ''} aria-label="Показать плиткой" aria-pressed={layout === 'grid'} title="Плитка" onClick={() => setLayout('grid')}><Grid2x2Icon size={16} aria-hidden="true" /></button>
    </div>
  </div>
  const headerTools = (mobile: boolean) => <div className="tasks-header-tools">
    <button type="button" className={`tasks-icon-button ${searchOpen ? 'is-current' : ''}`} aria-label="Поиск задач" aria-controls="task-search" aria-expanded={searchOpen} title="Поиск задач" onClick={event => toggleSearch(event.currentTarget)}><MagnifierIcon size={16} aria-hidden="true" /></button>
    <button type="button" className="tasks-icon-button" ref={mobile ? mobileMenuTriggerRef : undefined} aria-label={mobile ? (mobileMenuOpen ? 'Закрыть меню' : 'Открыть меню') : (sidebarCollapsed ? 'Развернуть боковую панель' : 'Свернуть боковую панель')} aria-controls="tasks-sidebar" aria-expanded={mobile ? mobileMenuOpen : !sidebarCollapsed} title={mobile ? 'Меню' : 'Боковая панель'} onClick={() => mobile ? setMobileMenuOpen(open => !open) : setSidebarCollapsed(collapsed => !collapsed)}><PanelLeftIcon size={16} aria-hidden="true" /></button>
  </div>
  const card = (task: Task) => <article className={`task-card ${task.completed ? 'task-card--done' : ''}`} key={task.id}>
    <div className="task-card__info"><span className="task-card__status" aria-hidden="true">{task.completed && <CheckIcon size={14} />}</span><div className="task-card__copy"><h3>{task.title}</h3>{task.description && <p>{task.description}</p>}<small>Создано {createdLabel(task.createdAt)}</small></div></div>
    <div className="task-card__actions">
      <button type="button" className="action action--primary" onClick={() => void changeStatus(task)} disabled={Boolean(busy)}>{busy === task.id ? 'Сохраняем…' : task.completed ? <><UndoLeftIcon size={16} aria-hidden="true" />Вернуть в активные</> : <><CheckIcon size={16} aria-hidden="true" />Завершить</>}</button>
      <button type="button" className="action" onClick={() => setFormMode({ kind: 'edit', task })} disabled={Boolean(busy)}>Изменить</button>
      <button type="button" className="action action--danger" onClick={() => { setDeleteError(''); setDeleting(task) }} disabled={Boolean(busy)}>Удалить</button>
    </div>
  </article>
  const section = (kind: 'active' | 'completed', items: Task[]) => <section className="task-section" aria-labelledby={`${kind}-heading`} key={kind}>
    <div className="task-section__heading"><h2 id={`${kind}-heading`}>{viewLabels[kind]}</h2><span className="task-count">{items.length}</span></div>
    {items.length ? <div className={`task-list ${layout === 'grid' ? 'task-list--grid' : ''}`}>{items.map(card)}</div> : <div className="task-empty"><p>{query ? 'Поиск не дал результатов в этом разделе.' : kind === 'active' ? 'Пока нет активных задач.' : 'Пока нет выполненных задач.'}</p>{!query && kind === 'active' && <button type="button" onClick={() => setFormMode({ kind: 'create' })}>Создать задачу</button>}</div>}
  </section>

  return <div className={`tasks-shell ${sidebarCollapsed ? 'tasks-shell--collapsed' : ''}`}>
    {mobileMenuOpen && <button type="button" className="tasks-menu-backdrop" aria-label="Закрыть меню" onClick={() => { setMobileMenuOpen(false); mobileMenuTriggerRef.current?.focus() }} />}
    <aside id="tasks-sidebar" className={`tasks-sidebar ${mobileMenuOpen ? 'tasks-sidebar--open' : ''}`}>
      <div className="tasks-sidebar__header"><Brand />{headerTools(false)}</div>
      <nav className="tasks-sidebar__nav" aria-label="Меню">
        <button type="button" aria-label="Все задачи" aria-current={!project && view === 'all' ? 'page' : undefined} className={!project && view === 'all' ? 'is-current' : ''} onClick={() => { if (project) navigate(routePaths.tasks); else { setView('all'); setMobileMenuOpen(false) } }}><ListUnorderedIcon className="tasks-sidebar__icon" size={16} aria-hidden="true" /><span className="nav-label">Все задачи</span></button>
        <button type="button" className={project ? 'is-current' : ''} aria-current={project ? 'page' : undefined} onClick={() => navigate(routePaths.projects)}><FolderIcon className="tasks-sidebar__icon" size={16} aria-hidden="true" /><span className="nav-label">Проекты</span></button>
        <span className="tasks-sidebar__item"><TargetIcon className="tasks-sidebar__icon" size={16} aria-hidden="true" /><span className="nav-label">Цели</span></span>
        <span className="tasks-sidebar__item"><BellIcon className="tasks-sidebar__icon" size={16} aria-hidden="true" /><span className="nav-label">Уведомления</span></span>
        <span className="tasks-sidebar__item"><SettingsIcon className="tasks-sidebar__icon" size={16} aria-hidden="true" /><span className="nav-label">Настройки</span></span>
      </nav>
      <div className="tasks-sidebar__profile"><span className="profile-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? '?'}</span><div><strong>{user?.email}</strong><button type="button" onClick={() => void signOut()} disabled={busy === 'signout'}>{busy === 'signout' ? 'Выходим…' : 'Выйти'}</button></div></div>
    </aside>
    <div className="tasks-body">
      <header className="tasks-mobile-header"><Brand compact />{headerTools(true)}</header>
      <main className="tasks-main">
        {searchOpen && <div id="task-search" className="task-search"><label htmlFor="task-search-input">{project ? 'Поиск задач проекта' : 'Поиск задач'}</label><div className="task-search__row"><input ref={searchInputRef} id="task-search-input" type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') closeSearch() }} placeholder="Название или описание" /><button type="button" onClick={closeSearch} aria-label="Закрыть поиск">Закрыть</button></div></div>}
        <p className="tasks-breadcrumb"><span>Главная</span><span aria-hidden="true">/</span>{project ? <><button type="button" onClick={() => navigate(routePaths.projects)}>Проекты</button><span aria-hidden="true">/</span><span aria-current="page">{project.title}</span></> : <span aria-current="page">Все задачи</span>}</p>
        <div className="tasks-heading"><div><h1>{project ? project.title : 'Список всех задач'}</h1><p>{project ? project.description || 'Управляйте задачами проекта' : 'Планируйте дела и следите за их выполнением'}</p></div><button className="new-task" type="button" onClick={() => setFormMode({ kind: 'create' })} disabled={loadState !== 'ready' || Boolean(busy)}><AddIcon size={16} aria-hidden="true" />Новая задача</button></div>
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
