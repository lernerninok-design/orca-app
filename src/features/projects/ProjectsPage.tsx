import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AddIcon } from '@solar-icons/react/linear/add'
import { BellIcon } from '@solar-icons/react/linear/bell'
import { FolderIcon } from '@solar-icons/react/linear/folder'
import { Grid2x2Icon } from '@solar-icons/react/linear/grid-2x2'
import { ListUnorderedIcon } from '@solar-icons/react/linear/list-unordered'
import { MagnifierIcon } from '@solar-icons/react/linear/magnifier'
import { PanelLeftIcon } from '@solar-icons/react/linear/panel-left'
import { SettingsIcon } from '@solar-icons/react/linear/settings'
import { TargetIcon } from '@solar-icons/react/linear/target'
import Brand from '../../shared/Brand.tsx'
import { routePaths } from '../../shared/routePaths.ts'
import { supabase } from '../../shared/supabase.ts'
import { useAuth } from '../auth/authContext.ts'
import { Modal } from '../tasks/TaskDialogs.tsx'
import { ProjectDeleteDialog, ProjectFormDialog, type ProjectInput } from './ProjectDialogs.tsx'
import { createProject, createShareToken, duplicateProject, editProject, getShareToken, listProjects, projectErrorText, projectStatuses, removeProject, revokeShareToken, setProjectStatus, statusLabels, type Project, type ProjectStatus } from './projectsApi.ts'
import '../tasks/tasks.css'
import './projects.css'

type Filter = 'all' | ProjectStatus
const filterLabels: Record<Filter, string> = { all: 'Все проекты', ...statusLabels }
const dateLabel = (value: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))
const sortNewest = (items: Project[]) => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))

export default function ProjectsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const request = useRef(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [layout, setLayout] = useState<'list' | 'grid'>('list')
  const [collapsed, setCollapsed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState<Project | 'create' | null>(null)
  const [deleting, setDeleting] = useState<Project | null>(null)
  const [sharing, setSharing] = useState<Project | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [shareLoading, setShareLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [noticeError, setNoticeError] = useState(false)
  const report = (text: string, isError = false) => { setNotice(text); setNoticeError(isError) }
  const load = useCallback(async () => {
    const id = ++request.current
    setLoading(true); setLoadError('')
    try { const rows = await listProjects(); if (id === request.current) setProjects(rows) }
    catch (cause) { if (id === request.current) setLoadError(projectErrorText(cause, 'Не удалось загрузить проекты. Проверьте подключение.')) }
    finally { if (id === request.current) setLoading(false) }
  }, [])
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => { window.clearTimeout(timer); request.current += 1 } }, [load, user?.id])
  useEffect(() => { if (searchOpen) searchRef.current?.focus() }, [searchOpen])
  useEffect(() => { if (!menuOpen) return; const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false) }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey) }, [menuOpen])
  const run = async (action: () => Promise<void>, fallback: string) => { if (busy) return; setBusy(true); setError(''); try { await action() } catch (cause) { setError(projectErrorText(cause, fallback)) } finally { setBusy(false) } }
  const save = (input: ProjectInput) => void run(async () => {
    const saved = form && form !== 'create'
      ? await editProject(form.id, input.title, input.description, input.deadline, input.status)
      : await createProject(input.title, input.description, input.deadline)
    setProjects(current => sortNewest(current.some(item => item.id === saved.id) ? current.map(item => item.id === saved.id ? saved : item) : [saved, ...current]))
    report(form === 'create' ? 'Проект создан.' : 'Проект сохранён.'); setForm(null)
  }, 'Не удалось сохранить проект. Попробуйте ещё раз.')
  const changeStatus = (project: Project, status: ProjectStatus) => void run(async () => {
    const saved = await setProjectStatus(project, status)
    setProjects(current => current.map(item => item.id === saved.id ? saved : item)); report('Статус проекта изменён.')
  }, 'Не удалось изменить статус проекта.')
  const duplicate = (project: Project) => void run(async () => {
    const copy = await duplicateProject(project); setProjects(current => sortNewest([copy, ...current])); report('Копия проекта создана как черновик.')
  }, 'Не удалось дублировать проект.')
  const remove = () => { if (!deleting) return; void run(async () => {
    await removeProject(deleting.id); setProjects(current => current.filter(item => item.id !== deleting.id)); setDeleting(null); report('Проект удалён.')
  }, 'Не удалось удалить проект.') }
  const openShare = async (project: Project) => {
    setSharing(project); setShareLoading(true); setError(''); setToken(null)
    try { setToken(await getShareToken(project.id)) } catch (cause) { setError(projectErrorText(cause, 'Не удалось проверить ссылку.')) }
    finally { setShareLoading(false) }
  }
  const createLink = () => { if (!sharing) return; void run(async () => { setToken(await createShareToken(sharing.id)); report('Публичная ссылка создана.') }, 'Не удалось создать ссылку.') }
  const revokeLink = () => { if (!sharing) return; void run(async () => { await revokeShareToken(sharing.id); setToken(null); report('Публичная ссылка отозвана.') }, 'Не удалось отозвать ссылку.') }
  const shareUrl = token ? `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}${routePaths.sharedProject}#${token}` : ''
  const copyLink = async () => { try { await navigator.clipboard.writeText(shareUrl); report('Ссылка скопирована.') } catch { setError('Не удалось скопировать ссылку. Выделите её и скопируйте вручную.') } }
  const signOut = () => void run(async () => { const { error: authError } = await supabase.auth.signOut(); if (authError) throw authError; navigate(routePaths.login, { replace: true }) }, 'Не удалось выйти. Попробуйте ещё раз.')
  const visible = projects.filter(project => (filter === 'all' || project.status === filter) && `${project.title} ${project.description}`.toLocaleLowerCase('ru-RU').includes(query.trim().toLocaleLowerCase('ru-RU')))
  const card = (project: Project) => <article className="project-card task-card" key={project.id}>
    <Link className="project-card__open" to={`${routePaths.projectTasks}?id=${encodeURIComponent(project.id)}`} aria-label={`Открыть задачи проекта ${project.title}`} />
    <div className="task-card__info"><FolderIcon className="project-card__icon" size={22} aria-hidden="true" /><div className="task-card__copy"><h3>{project.title}</h3>{project.description && <p>{project.description}</p>}<div className="project-card__dates"><span>Создан {dateLabel(project.createdAt)}</span>{project.deadline && <span>Дедлайн {dateLabel(project.deadline)}</span>}</div></div></div>
    <div className="task-card__actions project-card__actions"><label className="project-status-select">Статус <select aria-label={`Статус проекта ${project.title}`} value={project.status} onChange={event => changeStatus(project, event.target.value as ProjectStatus)} disabled={busy}>{projectStatuses.map(item => <option key={item} value={item}>{statusLabels[item]}</option>)}</select></label><button className="action" type="button" onClick={() => { setError(''); setForm(project) }} disabled={busy}>Изменить</button><button className="action" type="button" onClick={() => void openShare(project)} disabled={busy}>Поделиться</button><button className="action" type="button" onClick={() => duplicate(project)} disabled={busy}>Дублировать</button><button className="action action--danger" type="button" onClick={() => { setError(''); setDeleting(project) }} disabled={busy}>Удалить</button></div>
  </article>
  const tools = (mobile: boolean) => <div className="tasks-header-tools"><button type="button" className="tasks-icon-button" aria-label="Поиск проектов" aria-expanded={searchOpen} onClick={() => { setSearchOpen(value => !value); setQuery('') }}><MagnifierIcon size={16} /></button><button type="button" className="tasks-icon-button" aria-label={mobile ? 'Открыть меню' : 'Свернуть боковую панель'} aria-expanded={mobile ? menuOpen : !collapsed} onClick={() => mobile ? setMenuOpen(value => !value) : setCollapsed(value => !value)}><PanelLeftIcon size={16} /></button></div>
  return <div className={`tasks-shell ${collapsed ? 'tasks-shell--collapsed' : ''}`}>
    {menuOpen && <button className="tasks-menu-backdrop" type="button" aria-label="Закрыть меню" onClick={() => setMenuOpen(false)} />}
    <aside id="tasks-sidebar" className={`tasks-sidebar ${menuOpen ? 'tasks-sidebar--open' : ''}`}><div className="tasks-sidebar__header"><Brand />{tools(false)}</div><nav className="tasks-sidebar__nav" aria-label="Меню"><button type="button" onClick={() => navigate(routePaths.tasks)}><ListUnorderedIcon className="tasks-sidebar__icon" size={16} /><span className="nav-label">Все задачи</span></button><button type="button" className="is-current" aria-current="page" onClick={() => setMenuOpen(false)}><FolderIcon className="tasks-sidebar__icon" size={16} /><span className="nav-label">Проекты</span></button><span className="tasks-sidebar__item"><TargetIcon className="tasks-sidebar__icon" size={16} /><span className="nav-label">Цели</span></span><span className="tasks-sidebar__item"><BellIcon className="tasks-sidebar__icon" size={16} /><span className="nav-label">Уведомления</span></span><span className="tasks-sidebar__item"><SettingsIcon className="tasks-sidebar__icon" size={16} /><span className="nav-label">Настройки</span></span></nav><div className="tasks-sidebar__profile"><span className="profile-avatar">{user?.email?.slice(0, 1).toUpperCase() ?? '?'}</span><div><strong>{user?.email}</strong><button type="button" onClick={signOut} disabled={busy}>Выйти</button></div></div></aside>
    <div className="tasks-body"><header className="tasks-mobile-header"><Brand compact />{tools(true)}</header><main className="tasks-main">
      {searchOpen && <div className="task-search"><label htmlFor="project-search">Поиск проектов</label><div className="task-search__row"><input id="project-search" ref={searchRef} type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Название или описание" /><button type="button" onClick={() => { setSearchOpen(false); setQuery('') }}>Закрыть</button></div></div>}
      <p className="tasks-breadcrumb"><span>Главная</span><span aria-hidden="true">/</span><span aria-current="page">Проекты</span></p><div className="tasks-heading"><div><h1>Список проектов</h1><p>Планируйте работу и следите за сроками</p></div><button className="new-task" type="button" onClick={() => { setError(''); setForm('create') }} disabled={loading || Boolean(loadError)}><AddIcon size={16} />Новый проект</button></div>
      <div className="tasks-filters project-filters"><nav className="tasks-filters__views" aria-label="Фильтр проектов">{(['all', ...projectStatuses] as Filter[]).map(item => <button type="button" key={item} className={filter === item ? 'is-current' : ''} aria-current={filter === item ? 'page' : undefined} onClick={() => setFilter(item)}>{filterLabels[item]}</button>)}</nav><div className="tasks-layout-toggle" role="group" aria-label="Вид проектов"><button type="button" className={layout === 'list' ? 'is-current' : ''} aria-label="Показать списком" aria-pressed={layout === 'list'} onClick={() => setLayout('list')}><ListUnorderedIcon size={16} /></button><button type="button" className={layout === 'grid' ? 'is-current' : ''} aria-label="Показать плиткой" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')}><Grid2x2Icon size={16} /></button></div></div>
      {notice && <div className={`task-notice ${noticeError ? 'task-notice--error' : ''}`} role={noticeError ? 'alert' : 'status'}>{notice}</div>}
      {error && !form && !deleting && !sharing && <div className="task-notice task-notice--error" role="alert">{error}</div>}
      {loading ? <div className="task-state" role="status">Загружаем проекты…</div> : loadError ? <div className="task-state task-state--error" role="alert"><strong>{loadError}</strong><button type="button" onClick={() => void load()}>Повторить</button></div> : <div className="task-sections"><section className="task-section"><div className="task-section__heading"><h2>{filterLabels[filter]}</h2><span className="task-count">{visible.length}</span></div>{visible.length ? <div className={`task-list ${layout === 'grid' ? 'task-list--grid' : ''}`}>{visible.map(card)}</div> : <div className="task-empty"><p>{query ? 'По запросу ничего не найдено.' : filter === 'all' ? 'Пока нет проектов.' : 'В этом статусе пока нет проектов.'}</p>{!query && filter === 'all' && <button type="button" onClick={() => setForm('create')}>Создать проект</button>}</div>}</section></div>}
    </main></div>
    {form && <ProjectFormDialog key={form === 'create' ? 'create' : form.id} project={form === 'create' ? undefined : form} busy={busy} error={error} onChange={() => setError('')} onClose={() => { setForm(null); setError('') }} onSave={save} />}
    {deleting && <ProjectDeleteDialog project={deleting} busy={busy} error={error} onClose={() => { setDeleting(null); setError('') }} onConfirm={remove} />}
    {sharing && <Modal title="Поделиться проектом" onClose={() => { setSharing(null); setError('') }}><p className="task-dialog__copy">Любой, у кого есть ссылка, сможет просмотреть информацию о проекте и его задачи. Редактирование недоступно.</p>{shareLoading ? <p role="status">Проверяем ссылку…</p> : token ? <><label className="project-share-label">Публичная ссылка<input type="text" readOnly value={shareUrl} onFocus={event => event.target.select()} /></label><div className="task-dialog__actions"><button className="dialog-button dialog-button--secondary" type="button" onClick={revokeLink} disabled={busy}>Отозвать ссылку</button><button className="dialog-button dialog-button--primary" type="button" onClick={() => void copyLink()} disabled={busy}>Скопировать</button></div></> : <div className="task-dialog__actions"><button className="dialog-button dialog-button--secondary" type="button" onClick={() => setSharing(null)}>Отмена</button><button className="dialog-button dialog-button--primary" type="button" onClick={createLink} disabled={busy}>Создать ссылку</button></div>}{error && <p className="field-error" role="alert">{error}</p>}</Modal>}
  </div>
}
