import { useState, type FormEvent } from 'react'
import { Modal } from '../tasks/TaskDialogs.tsx'
import { projectStatuses, statusLabels, type Project, type ProjectStatus } from './projectsApi.ts'

export type ProjectInput = { title: string; description: string; deadline: string | null; status: ProjectStatus }

export function ProjectFormDialog({ project, busy, error, onClose, onChange, onSave }: { project?: Project; busy: boolean; error: string; onClose: () => void; onChange: () => void; onSave: (input: ProjectInput) => void }) {
  const [title, setTitle] = useState(project?.title ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [deadline, setDeadline] = useState(project?.deadline ?? '')
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'draft')
  const [fieldError, setFieldError] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) { setFieldError('Введите название проекта.'); return }
    if (title.length > 200) { setFieldError('Название должно содержать не более 200 символов.'); return }
    if (description.length > 5000) { setFieldError('Описание должно содержать не более 5 000 символов.'); return }
    setFieldError('')
    onSave({ title: title.trim(), description, deadline: deadline || null, status })
  }
  const changed = () => { setFieldError(''); onChange() }
  return <Modal title={project ? 'Изменить проект' : 'Новый проект'} onClose={onClose}>
    <form className="task-dialog__form" onSubmit={submit}>
      <label>Название проекта<input autoFocus maxLength={200} required value={title} onChange={event => { setTitle(event.target.value); changed() }} disabled={busy} /></label>
      <label><span>Описание <span className="optional">необязательно</span></span><textarea rows={4} maxLength={5000} value={description} onChange={event => { setDescription(event.target.value); changed() }} disabled={busy} /></label>
      <label><span>Дедлайн <span className="optional">необязательно</span></span><input type="date" value={deadline} onChange={event => { setDeadline(event.target.value); changed() }} disabled={busy} /></label>
      {project && <label>Статус<select value={status} onChange={event => { setStatus(event.target.value as ProjectStatus); changed() }} disabled={busy}>{projectStatuses.map(item => <option key={item} value={item}>{statusLabels[item]}</option>)}</select></label>}
      {(fieldError || error) && <p className="field-error" role="alert">{fieldError || error}</p>}
      <div className="task-dialog__actions"><button className="dialog-button dialog-button--secondary" type="button" onClick={onClose} disabled={busy}>Отмена</button><button className="dialog-button dialog-button--primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button></div>
    </form>
  </Modal>
}

export function ProjectDeleteDialog({ project, busy, error, onClose, onConfirm }: { project: Project; busy: boolean; error: string; onClose: () => void; onConfirm: () => void }) {
  return <Modal title="Удалить проект?" onClose={onClose}><p className="task-dialog__copy">«{project.title}», все задачи проекта и публичная ссылка будут удалены без возможности восстановления.</p>{error && <p className="field-error" role="alert">{error}</p>}<div className="task-dialog__actions"><button className="dialog-button dialog-button--secondary" type="button" onClick={onClose} disabled={busy}>Отмена</button><button className="dialog-button dialog-button--danger" type="button" onClick={onConfirm} disabled={busy}>{busy ? 'Удаляем…' : 'Удалить'}</button></div></Modal>
}
