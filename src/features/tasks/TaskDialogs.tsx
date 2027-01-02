import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CloseIcon } from '@solar-icons/react/linear/close'
import type { Task } from './tasksApi.ts'

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const openerRef = useRef<HTMLElement | null>(document.activeElement instanceof HTMLElement ? document.activeElement : null)
  useEffect(() => {
    const dialog = dialogRef.current
    const opener = openerRef.current
    dialog?.showModal()
    dialog?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')?.focus()
    return () => {
      if (dialog?.open) dialog.close()
      queueMicrotask(() => {
        if (!dialog?.isConnected) (opener?.isConnected ? opener : document.querySelector<HTMLElement>('.new-task'))?.focus()
      })
    }
  }, [])
  return <dialog ref={dialogRef} className="task-dialog" aria-label={title} onCancel={onClose} onKeyDown={event => {
    if (event.key !== 'Tab') return
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, input, textarea, select, [tabindex]'))
      .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0)
    const first = controls[0]
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first && last) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last && first) {
      event.preventDefault()
      first.focus()
    }
  }}>
    <div className="task-dialog__header"><h2>{title}</h2><button className="task-dialog__close" type="button" onClick={onClose} aria-label="Закрыть окно"><CloseIcon size={16} aria-hidden="true" /></button></div>
    {children}
  </dialog>
}

export function TaskFormDialog({ task, busy, saveError, onClose, onChange, onSave }: { task?: Task; busy: boolean; saveError: string; onClose: () => void; onChange: () => void; onSave: (title: string, description: string) => void }) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [error, setError] = useState('')
  const [errorField, setErrorField] = useState<'title' | 'description'>('title')
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!title.trim()) { setErrorField('title'); setError('Введите название задачи.'); return }
    if (Array.from(title.trim()).length > 200) { setErrorField('title'); setError('Название должно содержать не более 200 символов.'); return }
    if (Array.from(description).length > 5000) { setErrorField('description'); setError('Описание должно содержать не более 5 000 символов.'); return }
    setError('')
    onSave(title.trim(), description)
  }
  return <Modal title={task ? 'Изменить задачу' : 'Новая задача'} onClose={onClose}>
    <form className="task-dialog__form" onSubmit={submit}>
      <label>Название задачи<input autoFocus value={title} onChange={event => { setTitle(event.target.value); setError(''); onChange() }} aria-invalid={Boolean(error) && errorField === 'title'} aria-describedby={error && errorField === 'title' ? 'task-field-error' : undefined} disabled={busy} /></label>
      <label><span>Описание <span className="optional">необязательно</span></span><textarea rows={4} value={description} onChange={event => { setDescription(event.target.value); setError(''); onChange() }} aria-invalid={Boolean(error) && errorField === 'description'} aria-describedby={error && errorField === 'description' ? 'task-field-error' : undefined} disabled={busy} /></label>
      {error && <p id="task-field-error" className="field-error" role="alert">{error}</p>}
      {saveError && <p className="field-error" role="alert">{saveError}</p>}
      <div className="task-dialog__actions"><button className="dialog-button dialog-button--secondary" type="button" onClick={onClose} disabled={busy}>Отмена</button><button className="dialog-button dialog-button--primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button></div>
    </form>
  </Modal>
}

export function DeleteDialog({ task, busy, error, onClose, onConfirm }: { task: Task; busy: boolean; error: string; onClose: () => void; onConfirm: () => void }) {
  return <Modal title="Удалить задачу?" onClose={onClose}>
    <p className="task-dialog__copy">«{task.title}» будет удалена. Это действие можно отменить до подтверждения.</p>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="task-dialog__actions"><button className="dialog-button dialog-button--secondary" type="button" onClick={onClose} disabled={busy}>Отмена</button><button className="dialog-button dialog-button--danger" type="button" onClick={onConfirm} disabled={busy}>{busy ? 'Удаляем…' : 'Удалить'}</button></div>
  </Modal>
}
