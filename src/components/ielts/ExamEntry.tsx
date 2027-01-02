import { ArrowLeft, Clock3, Settings2 } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'
import '@/styles/ielts-ready-overlay.css'

type Props = {
  skill: 'Reading' | 'Listening' | 'Speaking' | 'Writing'
  title: string
  minutes?: number
  busy?: boolean
  error?: string | null
  onExit: () => void
  onSelect: (mode: 'practice' | 'simulation') => void
}

export default function ExamEntry({ skill, title, minutes, busy, error, onExit, onSelect }: Props) {
  const t = useBillingText()
  const { c } = useCopy()
  const parts = skill === 'Reading' || skill === 'Listening'
  const practice = {
    Reading: c('Select specific parts to practice'),
    Listening: c('Select specific parts to practice'),
    Writing: c('Unlimited writing time'),
    Speaking: t(
      'Review vocabulary before speaking.',
      'Avval lug‘atni takrorlang.',
      'Повторите лексику перед разговором.',
    ),
  }
  const timing = minutes
    ? minutes + ' ' + t('minutes', 'daqiqa', 'мин')
    : skill === 'Listening'
      ? c('Audio followed by 2 minutes to check answers')
      : t(
          'All three parts with the examiner.',
          'Imtihon oluvchi bilan uchala qism.',
          'Все три части с экзаменатором.',
        )
  return (
    <div className="exam-entry ielts-start-screen">
      <header>
        <strong>IELTS · {c(skill)}</strong>
        <button type="button" onClick={onExit} disabled={busy}>
          <ArrowLeft size={16} />
          {t('Back to tests', 'Testlarga qaytish', 'К тестам')}
        </button>
      </header>
      <section>
        <h1>{title}</h1>
        <p>{t('Choose how to take this test.', 'Test rejimini tanlang.', 'Выберите режим теста.')}</p>
        <div className="exam-options">
          <article>
            <h2>
              <Settings2 />
              {c('Practice Mode')}
            </h2>
            <p>{practice[skill]}</p>
            <button type="button" disabled={busy} onClick={() => onSelect('practice')}>
              {parts ? c('Enter Practice Library') : c('Start Practice')}
            </button>
          </article>
          <article>
            <h2>
              <Clock3 />
              {c('Simulation Mode')}
            </h2>
            <p>{timing}</p>
            <button type="button" disabled={busy} onClick={() => {
              if (!document.fullscreenElement && document.fullscreenEnabled) {
                void document.documentElement.requestFullscreen?.().catch(() => undefined)
              }
              onSelect('simulation')
            }}>
              {parts ? c('Launch Final Simulation') : c('Start Simulation')}
            </button>
          </article>
        </div>
        {busy && <p role="status">{c('Preparing…')}</p>}
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  )
}
