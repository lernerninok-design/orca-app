import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import Brand from '../../shared/Brand.tsx'
import { routePaths } from '../../shared/routePaths.ts'
import TasksPage from '../tasks/TasksPage.tsx'
import { getProject, ProjectNotFoundError, type Project } from './projectsApi.ts'
import './projects.css'

export default function ProjectTasksPage() {
  const [params] = useSearchParams()
  const id = params.get('id') ?? ''
  return <ProjectTasksLoader key={id} id={id} />
}

function ProjectTasksLoader({ id }: { id: string }) {
  const [project, setProject] = useState<Project | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return
    const load = async () => {
      try { const result = await getProject(id); if (active) { setProject(result); setState('ready') } }
      catch (error) { if (active) setState(error instanceof ProjectNotFoundError ? 'missing' : 'error') }
    }
    void load()
    return () => { active = false }
  }, [id, retry])
  if (state === 'ready' && project?.id === id) return <TasksPage key={id} project={project} />
  const missing = !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) || state === 'missing'
  const pending = (state === 'loading' || (state === 'ready' && project?.id !== id)) && !missing
  return <main className="project-detail-fallback"><Brand /><div>{pending ? <p role="status">Загружаем проект…</p> : <><h1>{missing ? 'Проект не найден' : 'Не удалось открыть проект'}</h1><p>{missing ? 'Возможно, проект удалён или доступ к нему закрыт.' : 'Проверьте подключение и попробуйте ещё раз.'}</p>{!missing && <button type="button" onClick={() => { setState('loading'); setRetry(value => value + 1) }}>Повторить</button>}<Link to={routePaths.projects}>К списку проектов</Link></>}</div></main>
}
