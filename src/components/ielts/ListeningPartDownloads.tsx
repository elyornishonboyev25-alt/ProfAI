import { useEffect, useRef, useState } from 'react'
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import { useCopy } from '@/i18n/interface'
import type { Section } from '@/types/ieltsTypes'
import '@/styles/listening-part-downloads.css'

const ownerEmail = 'elyornishonboyev000@gmail.com'
const copy = {
  en: { title: 'Download audio', hint: 'Each part as a separate audio file', download: 'Download Part', busy: 'Preparing…', error: 'Audio could not be downloaded. Please try again.', done: 'Audio download started.' },
  uz: { title: 'Audioni yuklab olish', hint: 'Har bir part alohida audio fayl', download: 'Audioni yuklab olish: Part', busy: 'Tayyorlanmoqda…', error: 'Audioni yuklab bo‘lmadi. Qayta urinib ko‘ring.', done: 'Audio yuklab olish boshlandi.' },
  ru: { title: 'Скачать аудио', hint: 'Каждая часть отдельным аудиофайлом', download: 'Скачать часть', busy: 'Подготовка…', error: 'Не удалось скачать аудио. Попробуйте ещё раз.', done: 'Скачивание аудио началось.' },
}

/** Mounted only inside an active Listening practice, never setup, mocks or review. */
export default function ListeningPartDownloads({ testId, sections }: { testId: string; sections: Section[] }) {
  const user = useAuthStore(state => state.user)
  const token = useAuthStore(state => state.accessToken)
  const { language } = useCopy()
  const text = copy[language.startsWith('uz') ? 'uz' : language.startsWith('ru') ? 'ru' : 'en']
  const [busy, setBusy] = useState<string | null>(null)
  const [status, setStatus] = useState<'error' | 'done' | null>(null)
  const pending = useRef<AbortController | null>(null)
  const downloads = useRef(new Map<string, number>())
  const allowed = Boolean(token && user?.email.toLowerCase() === ownerEmail)

  useEffect(() => {
    setBusy(null)
    setStatus(null)
    const urls = downloads.current
    return () => {
      pending.current?.abort()
      pending.current = null
      for (const [url, timer] of urls) { window.clearTimeout(timer); URL.revokeObjectURL(url) }
      urls.clear()
    }
  }, [testId, user?.id, user?.email])

  if (!allowed) return null

  const download = async (section: Section, index: number) => {
    const account = useAuthStore.getState()
    if (pending.current || !account.accessToken || account.user?.email.toLowerCase() !== ownerEmail) return
    const controller = new AbortController()
    pending.current = controller
    setBusy(section.id)
    setStatus(null)
    try {
      const response = await apiClient.postStream('/listening-downloads', { mode: 'practice', testId, sectionId: section.id }, {
        signal: controller.signal, expectedUserId: account.user.id,
      })
      const mime = response.headers.get('content-type')?.split(';')[0]
      const extension = mime === 'audio/mpeg' ? 'mp3' : mime === 'audio/aac' ? 'aac' : mime === 'audio/mp4' ? 'm4a' : null
      if (!extension) throw new Error('Invalid audio response')
      const blob = await response.blob()
      const current = useAuthStore.getState()
      if (controller.signal.aborted || current.user?.id !== account.user.id || current.user?.email.toLowerCase() !== ownerEmail || !current.accessToken) return
      if (!blob.size) throw new Error('Empty audio response')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const part = sections[index].partLabel?.match(/\d+/)?.[0] ?? String(index + 1)
      link.download = `${testId}-part-${part}.${extension}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      const timer = window.setTimeout(() => { URL.revokeObjectURL(url); downloads.current.delete(url) }, 60000)
      downloads.current.set(url, timer)
      setStatus('done')
    } catch {
      if (!controller.signal.aborted) setStatus('error')
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(null) }
    }
  }

  return <div className="listening-part-downloads" aria-label={text.title}>
    <div className="listening-part-downloads__heading"><strong>{text.title}</strong><span>{text.hint}</span></div>
    <div className="listening-part-downloads__buttons">
      {sections.map((section, index) => {
        const part = section.partLabel?.match(/\d+/)?.[0] ?? String(index + 1)
        return <button key={section.id} type="button" disabled={busy !== null} aria-label={`${text.download} ${part}`} aria-busy={busy === section.id} onClick={() => void download(section, index)}>
          <ArrowDownTrayIcon aria-hidden="true" />
          <span>{busy === section.id ? text.busy : `Part ${part}`}</span>
        </button>
      })}
    </div>
    {status && <p className={`listening-part-downloads__status${status === 'error' ? ' is-error' : ''}`} role={status === 'error' ? 'alert' : 'status'}>{text[status]}</p>}
  </div>
}
