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

  const active = sortNewest(tasks.filter(task => !task.completed))
  const completed = sortNewest(tasks.filter(task => task.completed))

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

  const navigation = (className: string) => <nav className={className} aria-label="Разделы задач">
    {(['all', 'active', 'completed'] as const).map(item => <button key={item} type="button" aria-current={view === item ? 'page' : undefined} className={view === item ? 'is-current' : ''} onClick={() => setView(item)}>{viewLabels[item]}</button>)}
  </nav>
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
    {items.length ? <div className="task-list">{items.map(card)}</div> : <div className="task-empty"><p>{kind === 'active' ? 'Пока нет активных задач.' : 'Пока нет выполненных задач.'}</p>{kind === 'active' && <button type="button" onClick={() => setFormMode({ kind: 'create' })}>Создать задачу</button>}</div>}
  </section>

  return <div className="tasks-shell">
    <aside className="tasks-sidebar"><Brand /><div className="tasks-sidebar__nav-title">РАЗДЕЛЫ</div>{navigation('tasks-sidebar__nav')}<div className="tasks-sidebar__profile"><span className="profile-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? '?'}</span><div><strong>{user?.email}</strong><button type="button" onClick={() => void signOut()} disabled={busy === 'signout'}>{busy === 'signout' ? 'Выходим…' : 'Выйти'}</button></div></div></aside>
    <div className="tasks-body">
      <header className="tasks-mobile-header"><Brand compact /><button type="button" onClick={() => void signOut()} disabled={busy === 'signout'}>{busy === 'signout' ? 'Выходим…' : 'Выйти'}</button></header>
      <main className="tasks-main">
        <p className="tasks-breadcrumb">ЗАДАЧИ&nbsp; / &nbsp;ЛИЧНОЕ</p>
        <div className="tasks-heading"><div><h1>Мои задачи</h1><p>От общего списка — к следующему действию.</p></div><button className="new-task" type="button" onClick={() => setFormMode({ kind: 'create' })} disabled={loadState !== 'ready' || Boolean(busy)}>+ &nbsp;Новая задача</button></div>
        {navigation('tasks-filters')}
        {message && <div className={`task-notice ${messageIsError ? 'task-notice--error' : ''}`} role={messageIsError ? 'alert' : 'status'}>{message}</div>}
        {loadState === 'loading' ? <div className="task-state" role="status">Загружаем задачи…</div> : loadState === 'error' ? <div className="task-state task-state--error" role="alert"><strong>Не удалось загрузить задачи.</strong><p>Проверьте подключение и попробуйте ещё раз.</p><button type="button" onClick={() => void load()}>Повторить</button></div> : <div className="task-sections">{view !== 'completed' && section('active', active)}{view !== 'active' && section('completed', completed)}</div>}
      </main>
    </div>
    {formMode && <TaskFormDialog key={formMode.kind === 'edit' ? formMode.task.id : 'create'} task={formMode.kind === 'edit' ? formMode.task : undefined} busy={busy === 'save'} saveError={formError} onClose={() => { setFormMode(null); setFormError('') }} onChange={() => setFormError('')} onSave={saveTask} />}
    {deleting && <DeleteDialog task={deleting} busy={busy === 'delete'} error={deleteError} onClose={() => { setDeleting(null); setDeleteError('') }} onConfirm={() => void deleteTask()} />}
  </div>
}
