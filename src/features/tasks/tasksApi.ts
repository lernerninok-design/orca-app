import { supabase } from '../../shared/supabase.ts'

export type Task = {
  id: string
  title: string
  description: string
  completed: boolean
  projectId: string | null
  createdAt: string
}

type TaskRow = {
  id: string
  title: string
  description: string | null
  completed: boolean
  project_id: string | null
  created_at: string
}

const columns = 'id,title,description,completed,project_id,created_at'

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? '',
    completed: row.completed,
    projectId: row.project_id,
    createdAt: row.created_at,
  }
}

export class TaskNotFoundError extends Error {
  constructor() {
    super('The task is not accessible or no longer exists.')
  }
}

export function taskErrorText(error: unknown, fallback: string): string {
  if (error instanceof TaskNotFoundError) return 'Задача не найдена или доступ к ней закрыт. Обновите список и попробуйте снова.'
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String(error.code)
    if (code === '42501') return 'Нет доступа к этой задаче. Обновите список и попробуйте снова.'
    if (code === '23514' || code === '22001') return 'Проверьте длину и содержимое полей задачи.'
  }
  return fallback
}

export async function listTasks(projectId?: string): Promise<Task[]> {
  let query = supabase.from('tasks').select(columns)
  if (projectId) query = query.eq('project_id', projectId)
  const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
  if (error) throw error
  return ((data ?? []) as TaskRow[]).map(toTask)
}

export async function createTask(title: string, description: string, projectId?: string): Promise<Task> {
  const { data, error } = await supabase.from('tasks')
    .insert({ title, description: description || null, ...(projectId ? { project_id: projectId } : {}) }).select(columns).single()
  if (error) throw error
  return toTask(data as TaskRow)
}

export async function editTask(id: string, title: string, description: string): Promise<Task> {
  const { data, error } = await supabase.from('tasks')
    .update({ title, description: description || null }).eq('id', id).select(columns).maybeSingle()
  if (error) throw error
  if (!data) throw new TaskNotFoundError()
  return toTask(data as TaskRow)
}

export async function setTaskCompleted(id: string, completed: boolean): Promise<Task> {
  const { data, error } = await supabase.from('tasks')
    .update({ completed }).eq('id', id).select(columns).maybeSingle()
  if (error) throw error
  if (!data) throw new TaskNotFoundError()
  return toTask(data as TaskRow)
}

export async function removeTask(id: string): Promise<void> {
  const { data, error } = await supabase.from('tasks').delete().eq('id', id).select('id').maybeSingle()
  if (error) throw error
  if (!data) throw new TaskNotFoundError()
}
