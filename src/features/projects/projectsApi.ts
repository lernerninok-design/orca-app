import { supabase } from '../../shared/supabase.ts'

export const projectStatuses = ['draft', 'in_progress', 'completed', 'cancelled'] as const
export type ProjectStatus = typeof projectStatuses[number]
export const statusLabels: Record<ProjectStatus, string> = { draft: 'Черновик', in_progress: 'В работе', completed: 'Завершён', cancelled: 'Отменён' }
export type Project = { id: string; title: string; description: string; status: ProjectStatus; deadline: string | null; createdAt: string }
type Row = { id: string; title: string; description: string | null; status: ProjectStatus; deadline: string | null; created_at: string }
const columns = 'id,title,description,status,deadline,created_at'
const toProject = (row: Row): Project => ({ id: row.id, title: row.title, description: row.description ?? '', status: row.status, deadline: row.deadline, createdAt: row.created_at })
export class ProjectNotFoundError extends Error {}
export function projectErrorText(error: unknown, fallback: string): string {
  if (error instanceof ProjectNotFoundError) return 'Проект не найден или доступ к нему закрыт. Обновите список.'
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String(error.code)
    if (code === '42501') return 'Нет доступа к проекту.'
    if (code === '23514' || code === '22001') return 'Проверьте длину и содержимое полей.'
    if (code === '42P01' || code === 'PGRST205') return 'Раздел проектов пока недоступен: база данных ещё не обновлена.'
  }
  return fallback
}
export async function listProjects(): Promise<Project[]> {
  const { data, error } = await supabase.from('projects').select(columns).order('created_at', { ascending: false }).order('id', { ascending: false })
  if (error) throw error
  return ((data ?? []) as Row[]).map(toProject)
}
export async function getProject(id: string): Promise<Project> {
  const { data, error } = await supabase.from('projects').select(columns).eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) throw new ProjectNotFoundError()
  return toProject(data as Row)
}
export async function createProject(title: string, description: string, deadline: string | null): Promise<Project> {
  const { data, error } = await supabase.from('projects').insert({ title, description: description || null, deadline }).select(columns).single()
  if (error) throw error
  return toProject(data as Row)
}
export async function editProject(id: string, title: string, description: string, deadline: string | null, status: ProjectStatus): Promise<Project> {
  const { data, error } = await supabase.from('projects').update({ title, description: description || null, deadline, status }).eq('id', id).select(columns).maybeSingle()
  if (error) throw error
  if (!data) throw new ProjectNotFoundError()
  return toProject(data as Row)
}
export async function setProjectStatus(project: Project, status: ProjectStatus): Promise<Project> {
  return editProject(project.id, project.title, project.description, project.deadline, status)
}
export async function removeProject(id: string): Promise<void> {
  const { data, error } = await supabase.from('projects').delete().eq('id', id).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw new ProjectNotFoundError()
}
export async function duplicateProject(project: Project): Promise<Project> {
  return createProject(`${project.title.slice(0, 192)} (копия)`, project.description, project.deadline)
}
export async function getShareToken(id: string): Promise<string | null> {
  const { data, error } = await supabase.from('project_public_links').select('token').eq('project_id', id).maybeSingle()
  if (error) throw error
  return data?.token ?? null
}
export async function createShareToken(id: string): Promise<string> {
  const { data, error } = await supabase.from('project_public_links').insert({ project_id: id }).select('token').single()
  if (error) {
    if (error.code === '23505') { const existing = await getShareToken(id); if (existing) return existing }
    throw error
  }
  return data.token
}
export async function revokeShareToken(id: string): Promise<void> {
  const { data, error } = await supabase.from('project_public_links').delete().eq('project_id', id).select('project_id').maybeSingle()
  if (error) throw error
  if (!data) throw new ProjectNotFoundError()
}
export async function readSharedProject(token: string): Promise<Project | null> {
  const { data, error } = await supabase.rpc('read_shared_project', { share_token: token })
  if (error) throw error
  const row = (data as Row[] | null)?.[0]
  return row ? toProject(row) : null
}
export type SharedTask = { id: string; title: string; description: string; completed: boolean; createdAt: string }
export async function readSharedProjectTasks(token: string): Promise<SharedTask[]> {
  const { data, error } = await supabase.rpc('read_shared_project_tasks', { share_token: token })
  if (error) throw error
  return ((data ?? []) as Array<{ id: string; title: string; description: string | null; completed: boolean; created_at: string }>).map(row => ({ id: row.id, title: row.title, description: row.description ?? '', completed: row.completed, createdAt: row.created_at }))
}
