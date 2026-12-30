import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, CalendarDays, Layers, Trash2 } from 'lucide-react'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import DraftActions from '@/components/tests/DraftActions'
import UiText from '@/components/common/UiText'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { useAuthStore } from '@/store/authStore'
import { discardInProcessAttempt, getInProcessAttempts, type InProcessAttempt } from '@/utils/inProcessAttempts'
import '@/components/sat/saved-tests.css'

const sections = [
  ['mocks', 'Full Mocks'],
  ['question-bank', 'Question Bank'],
  ['hard-questions', 'Hard Questions'],
  ['in-process', 'In Progress'],
] as const

export default function InProcessTests() {
  const t = useBillingText()
  const { language, c } = useCopy()
  const owner = useAuthStore((state) => state.user?.id ?? 'guest')
  const location = useLocation()
  useAccountDataRevision()
  const attempts = getInProcessAttempts('SAT', owner)
  const [pending, setPending] = useState<{ owner: string; attempt: InProcessAttempt } | null>(null)
  const count = attempts.length
  const date = new Intl.DateTimeFormat(language.startsWith('en') ? 'en-US' : language, {
    month: 'short',
    year: 'numeric',
    day: 'numeric',
  })
  return (
    <>
      <div className="ivyCrystal saved-nav">
        <CrystalHeader library />
      </div>
      <main className="sat-saved">
        <Link className="saved-back" to="/sat">
          <ArrowLeft />
          {t('Back to SAT Prep', 'SAT tayyorgarligiga qaytish', 'К подготовке SAT')}
        </Link>
        <header>
          <div className="saved-title">
            <h1>{t('SAT In Progress', 'Tugallanmagan SAT testlari', 'Незавершённые тесты SAT')}</h1>
            <span>
              <Layers />
              {t(
                count + ' saved ' + (count === 1 ? 'test' : 'tests'),
                count + ' ta saqlangan test',
                'Сохранено: ' + count,
              )}
            </span>
          </div>
          <p>
            {t(
              'Your saved tests, ready to continue.',
              'Saqlangan testlaringizni shu yerdan davom ettiring.',
              'Продолжите сохранённые тесты.',
            )}
          </p>
          <nav aria-label={c('SAT test sections')}>
            {sections.map(([slug, label]) => (
              <Link key={slug} to={'/sat/' + slug} aria-current={slug === 'in-process' ? 'page' : undefined}>
                <UiText text={label} />
              </Link>
            ))}
          </nav>
        </header>
        {attempts.map((attempt) => {
          const section = new URLSearchParams(attempt.search).get('section')
          const kind = attempt.bankId
            ? 'bank'
            : section === 'math'
              ? 'math'
              : section === 'reading-writing'
                ? 'reading'
                : 'full'
          const moduleName =
            kind === 'math'
              ? 'Math'
              : kind === 'reading'
                ? 'RW'
                : kind === 'bank'
                  ? c('Question Bank')
                  : t('Full Test', 'To‘liq test', 'Полный тест')
          const savedAt = attempt.savedAt ? new Date(attempt.savedAt) : null
          const answered = Math.min(attempt.total, attempt.answered)
          const testName = attempt.title.replace(
            /^Digital SAT Practice Test (\d+)/,
            (_, id: string) => 'SAT Full Mock ' + id.padStart(2, '0'),
          )
          const title = kind === 'reading' ? 'Reading & Writing' : kind === 'math' ? 'Math' : testName
          const context = section ? testName.replace(/ · (Reading & Writing|Math)$/, '') : ''
          return (
            <article key={owner + attempt.id} className={'saved-' + kind}>
              <div className="saved-info">
                <h2>
                  <UiText text={title} />
                </h2>
                <div>
                  {savedAt && Number.isFinite(+savedAt) && (
                    <time dateTime={savedAt.toISOString()}>
                      <CalendarDays />
                      {attempt.bankId
                        ? t('Created', 'Yaratilgan', 'Создан')
                        : t('Saved', 'Saqlangan', 'Сохранён')}{' '}
                      {date.format(savedAt)}
                    </time>
                  )}
                  <span>
                    {t('Module', 'Modul', 'Модуль')}: {moduleName}
                  </span>
                </div>
                <small>
                  {context && context + ' · '}
                  <UiText text={attempt.detail} />
                </small>
              </div>
              <div className="saved-progress">
                <strong>
                  {answered} / {attempt.total}
                </strong>{' '}
                {t('answered', 'javob berilgan', 'отвечено')}
                <progress value={answered} max={Math.max(1, attempt.total)} aria-label={testName} />
              </div>
              <div className="saved-actions">
                <Link
                  className="saved-continue"
                  aria-label={c('Continue') + ': ' + testName}
                  to={{ pathname: attempt.pathname, search: attempt.search }}
                  state={{
                    ...((attempt.state as object) ?? {}),
                    resumeIntent: true,
                    returnTo: location.pathname + location.search + location.hash,
                  }}
                >
                  <UiText text="Continue" />
                  <ArrowRight />
                </Link>
                <DraftActions attempt={attempt} restartOnly />
                <button
                  type="button"
                  title={t('Delete progress', 'Jarayonni o‘chirish', 'Удалить прогресс')}
                  aria-label={c('Delete unfinished test: {{value1}}', { value1: attempt.title })}
                  onClick={() => setPending({ owner, attempt })}
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          )
        })}
        {!count && (
          <section className="saved-empty">
            <h2>{t('No saved tests yet', 'Hozircha saqlangan testlar yo‘q', 'Нет сохранённых тестов')}</h2>
            <p>
              {t(
                'Start a test. Save & exit to continue it here later.',
                'Testni boshlang. Saqlash va chiqish orqali uni keyin shu yerdan davom ettiring.',
                'Начните тест и выберите «Сохранить и выйти», чтобы продолжить позже.',
              )}
            </p>
            <Link to="/sat/mocks" className="saved-continue">
              <UiText text="Full Mocks" />
              <ArrowRight />
            </Link>
          </section>
        )}
        <ConfirmDialog
          open={pending?.owner === owner}
          title={t('Delete saved progress?', 'Saqlangan jarayon o‘chirilsinmi?', 'Удалить сохранённый прогресс?')}
          description={
            (pending?.attempt.title ?? '') +
            '. ' +
            t(
              'This removes the answers and notes for this unfinished test. Completed results will stay in My Results.',
              'Ushbu tugallanmagan testning javoblari va qaydlari o‘chadi. Tugallangan natijalar My Results bo‘limida qoladi.',
              'Ответы и заметки незавершённого теста будут удалены. Завершённые результаты останутся в My Results.',
            )
          }
          confirmLabel={t('Delete progress', 'Jarayonni o‘chirish', 'Удалить прогресс')}
          cancelLabel={t('Keep test', 'Testni saqlash', 'Оставить тест')}
          destructive
          onClose={() => setPending(null)}
          onConfirm={async () => {
            if (!pending || pending.owner !== (useAuthStore.getState().user?.id ?? 'guest')) return
            await discardInProcessAttempt(pending.owner, pending.attempt)
            setPending(null)
          }}
        />
      </main>
    </>
  )
}
