import { useEffect, useState } from 'react'
import Brand from '../../shared/Brand.tsx'
import { readSharedProject, statusLabels, type Project } from './projectsApi.ts'
import './projects.css'

const dateLabel = (value: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(value))

export default function SharedProjectPage() {
  const token = window.location.hash.slice(1)
  const [project, setProject] = useState<Project | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  useEffect(() => {
    let active = true
    const load = async () => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) { setState('missing'); return }
      try { const result = await readSharedProject(token); if (active) { setProject(result); setState(result ? 'ready' : 'missing') } }
      catch { if (active) setState('error') }
    }
    void load()
    return () => { active = false }
  }, [token])
  return <main className="shared-project-page"><header><Brand /></header><div className="shared-project-card">{state === 'loading' ? <p role="status">Загружаем проект…</p> : state === 'missing' ? <><h1>Проект недоступен</h1><p>Ссылка неверна или её отозвали.</p></> : state === 'error' ? <><h1>Не удалось загрузить проект</h1><p>Проверьте подключение и обновите страницу.</p></> : project && <><span className="shared-project-badge">{statusLabels[project.status]}</span><h1>{project.title}</h1>{project.description && <p className="shared-project-description">{project.description}</p>}<dl><div><dt>Создан</dt><dd>{dateLabel(project.createdAt)}</dd></div>{project.deadline && <div><dt>Дедлайн</dt><dd>{dateLabel(project.deadline)}</dd></div>}</dl><p className="shared-project-caption">Доступ только для просмотра</p></>}</div></main>
}
