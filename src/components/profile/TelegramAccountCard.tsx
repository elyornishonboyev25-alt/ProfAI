import { useEffect, useState } from 'react'
import { Check, Send } from 'lucide-react'
import { apiClient } from '@/lib/apiClient'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/launch.css'
type Status = {
  enabled: boolean
  linked: boolean
  botUsername: string
  link: { username: string | null } | null
}
export default function TelegramAccountCard() {
  const t = useBillingText(),
    [status, setStatus] = useState<Status | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  async function load() {
    try {
      setStatus(await apiClient.get<Status>('/telegram/status'))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load Telegram status.')
    }
  }
  useEffect(() => {
    void load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [])
  async function connect() {
    setBusy(true)
    try {
      const result = await apiClient.post<{ url: string }>('/telegram/link-code', {})
      window.location.assign(result.url)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not link Telegram.')
    } finally {
      setBusy(false)
    }
  }
  async function disconnect() {
    setBusy(true)
    try {
      await apiClient.delete('/telegram/link')
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not disconnect.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="launch-owner-feedback" id="telegram">
      <h2>
        <Send size={21} /> Telegram
      </h2>
      <p>
        {t(
          'Link your account to receive group lifetime access and study reminders.',
          'Guruh orqali umrbod Premium va o‘qish eslatmalari uchun akkauntingizni ulang.',
          'Привяжите аккаунт для группового Premium и напоминаний.'
        )}
      </p>
      {status && !status.enabled && !status.linked && <p role="status">{t("Telegram linking is currently unavailable.", "Hozir Telegramni ulash imkoni yo‘q.", "Подключение Telegram пока недоступно.")}</p>}
      {status?.linked ? (
        <div className="launch-device-note">
          <Check size={20} /> {t('Connected', 'Ulangan', 'Подключено')}{' '}
          {status.link?.username && `@${status.link.username}`}
          <button className="launch-secondary" disabled={busy} onClick={() => void disconnect()}>
            {t('Disconnect', 'Uzish', 'Отключить')}
          </button>
        </div>
      ) : (
        <div className="launch-device-note">
          <button
            className="launch-primary"
            disabled={busy || !status?.enabled}
            onClick={() => void connect()}
          >
            {t('Connect Telegram', 'Telegramni ulash', 'Подключить Telegram')}
          </button>
          <button className="launch-secondary" onClick={() => void load()}>
            {t('Refresh', 'Yangilash', 'Обновить')}
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
