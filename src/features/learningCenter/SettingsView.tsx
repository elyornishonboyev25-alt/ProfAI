import academy from '@/pages/hub/academy.webp'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { learningCenterApi } from './api'
import { CenterPageHeading, CenterPanel, inputClass, primaryButton, secondaryButton } from './components'
import ClassCoverEditor from './ClassCoverEditor'
import type { CenterWorkspace } from './types'

export default function SettingsView({
  workspace,
  onSaved,
}: {
  workspace: CenterWorkspace
  onSaved: () => void
}) {
  const { c: uiCopy } = useCopy()
  const text = useBillingText()
  const navigate = useNavigate()
  const [name, setName] = useState(workspace.name)
  const [city, setCity] = useState(workspace.city || '')
  const [coverUrl, setCoverUrl] = useState(workspace.coverUrl)
  const [coverPending, setCoverPending] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (busy || coverPending) return
    if (name.trim().length < 3) {
      setError('Enter a class name with at least 3 characters.')
      return
    }
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      await learningCenterApi.updateWorkspace(workspace.slug, {
        name: name.trim(),
        city: city.trim() || null,
        coverUrl,
      })
      setSaved(true)
      onSaved()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save settings.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await learningCenterApi.deleteWorkspace(workspace.slug)
      navigate('/learning-center', { replace: true })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not delete class.')
      setBusy(false)
    }
  }

  return (
    <div className="class-settings">
      <CenterPageHeading
        eyebrow="Owner controls"
        title={uiCopy('Class settings')}
        description={uiCopy('Update your class details and cover photo.')}
      />
      <CenterPanel className="max-w-3xl p-6">
        <form onSubmit={save} className="space-y-5">
          <label className="block">
            <span className="mb-2 block text-sm font-bold">
              <UiText text={'Class name'} />
            </span>
            <input
              required
              minLength={3}
              maxLength={120}
              className={inputClass}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-bold">
              <UiText text={'City'} />
            </span>
            <input
              maxLength={100}
              className={inputClass}
              value={city}
              onChange={(event) => setCity(event.target.value)}
            />
          </label>
          <div>
            <span className="mb-2 block text-sm font-bold">
              <UiText text={'Cover photo'} />
            </span>
            <ClassCoverEditor
              value={coverUrl}
              onChange={setCoverUrl}
              onPendingChange={setCoverPending}
              onError={setError}
            />
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {saved && (
            <p role="status" className="text-sm font-semibold text-emerald-700">
              <UiText text={'Settings saved.'} />
            </p>
          )}
          <button disabled={busy || coverPending} className={primaryButton}>
            {busy ? <UiText text={'Saving...'} /> : <UiText text={'Save changes'} />}
          </button>
        </form>
      </CenterPanel>
      <div className="class-settings-side">
        <CenterPanel className="class-preview">
          <span>{text('Class preview', 'Sinf ko‘rinishi', 'Предпросмотр класса')}</span>
          <img src={coverUrl || academy} alt="" className={coverUrl ? 'custom-cover' : ''} />
          <h2>{name.trim() || workspace.name}</h2>
          <p>{city}</p>
        </CenterPanel>
        <CenterPanel className="class-delete p-6">
          <h2 className="text-lg font-bold text-slate-950">
            <UiText text={'Delete class'} />
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            <UiText text={'This removes the class, its groups, assignments and member access permanently.'} />
          </p>
          {confirmDelete ? (
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy} onClick={() => void remove()} className={primaryButton}>
                <Trash2 className="h-4 w-4" />
                {busy ? <UiText text={'Deleting...'} /> : <UiText text={'Yes, delete class'} />}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
                className={secondaryButton}
              >
                <UiText text={'Cancel'} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className={`${secondaryButton} mt-5 text-red-700`}
            >
              <Trash2 className="h-4 w-4" /> <UiText text={'Delete class'} />
            </button>
          )}
        </CenterPanel>
      </div>
    </div>
  )
}
