import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import Brand from '../../shared/Brand.tsx'
import { readSharedProject, readSharedProjectTasks, statusLabels, type Project, type SharedTask } from './projectsApi.ts'
import '../tasks/tasks.css'
import './projects.css'

const dateLabel = (value: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))

export default function SharedProjectPage() {
  const token = useLocation().hash.slice(1)
  return <SharedProjectLoader key={token} token={token} />
}

function SharedProjectLoader({ token }: { token: string }) {
  const [project, setProject] = useState<Project | null>(null)
  const [tasks, setTasks] = useState<SharedTask[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  useEffect(() => {
    let active = true
    const load = async () => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) { setState('missing'); return }
      try {
        const result = await readSharedProject(token)
        if (!result) { if (active) setState('missing'); return }
        const items = await readSharedProjectTasks(token)
        if (active) { setProject(result); setTasks(items); setState('ready') }
      } catch { if (active) setState('error') }
    }
    void load()
    return () => { active = false }
  }, [token])
  const section = (completed: boolean) => {
    const items = tasks.filter(task => task.completed === completed)
    return <section className="shared-project-tasks__section" key={String(completed)}><h2>{completed ? 'Выполненные' : 'Активные'} <span className="task-count">{items.length}</span></h2>{items.length ? <div className="shared-project-tasks__list">{items.map(task => <article className="shared-project-task" key={task.id}><h3>{task.title}</h3>{task.description && <p>{task.description}</p>}<small>Создано {dateLabel(task.createdAt)}</small></article>)}</div> : <p className="shared-project-tasks__empty">Пока нет задач.</p>}</section>
  }
  return <main className="shared-project-page"><header><Brand /></header><div className="shared-project-card">{state === 'loading' ? <p role="status">Загружаем проект…</p> : state === 'missing' ? <><h1>Проект недоступен</h1><p>Ссылка неверна или её отозвали.</p></> : state === 'error' ? <><h1>Не удалось загрузить проект</h1><p>Проверьте подключение и обновите страницу.</p></> : project && <><span className="shared-project-badge">{statusLabels[project.status]}</span><h1>{project.title}</h1>{project.description && <p className="shared-project-description">{project.description}</p>}<dl><div><dt>Создан</dt><dd>{dateLabel(project.createdAt)}</dd></div>{project.deadline && <div><dt>Дедлайн</dt><dd>{dateLabel(project.deadline)}</dd></div>}</dl><div className="shared-project-tasks">{section(false)}{section(true)}</div><p className="shared-project-caption">Доступ только для просмотра</p></>}</div></main>
}
