import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useActiveTest } from '@/hooks/useActiveTest'
import { useEffect, useMemo, useRef, useState } from 'react'
import PracticeProgressSummary from '@/components/sat/PracticeProgressSummary'
import PracticeQuestion from '@/components/sat/PracticeQuestion'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Flag,
  Search,
  X,
  Target,
  ChartNoAxesColumn,
  Square,
} from 'lucide-react'
import SATLibraryShell from '@/components/sat/SATLibraryShell'
import { useBillingText } from '@/features/billing/copy'
import './challenge-map.css'
import {
  HARD_QUESTIONS,
  PRACTICE_QUESTIONS,
  practiceLevel,
  hardProgressKey,
  loadHardProgress,
  type HardProgress,
  type PracticeLevel,
} from '@/features/sat/hardQuestions'
import { isSATAnswerCorrect, type SATSection } from '@/features/sat/practiceTest4'
import { accountStorageFor } from '@/utils/accountStorage'
import { useAuthStore } from '@/store/authStore'
import { useAiAssistantStore } from '@/store/aiAssistantStore'
import './SATHardQuestions.css'
import '@/components/sat/PracticeQuestion.css'
import './SATHardQuestionsSilver.css'

type Filter = 'all' | 'unanswered' | 'incorrect' | 'bookmarked' | 'flagged'
export default function SATHardQuestions() {
  const userId = useAuthStore((state) => state.user?.id) ?? 'guest'
  return <HardWorkspace key={userId} userId={userId} />
}
function HardWorkspace({ userId }: { userId: string }) {
  const { c: uiCopy } = useCopy()
  const [params, setParams] = useSearchParams()
  const t = useBillingText()
  const landing = !params.has('q') && !params.has('section') && !params.has('level')
  const section: SATSection = landing || params.get('section') === 'math' ? 'math' : 'reading-writing'
  const requestedLevel = landing ? 'all' : params.get('level')
  const level: PracticeLevel | 'all' =
    requestedLevel === 'easy' || requestedLevel === 'medium' || requestedLevel === 'all' ? requestedLevel : 'hard'
  const rows = useMemo(
    () =>
      level === 'hard'
        ? HARD_QUESTIONS[section]
        : PRACTICE_QUESTIONS[section].filter(
            (row) => level === 'all' || practiceLevel(row.question.difficulty) === level,
          ),
    [section, level],
  )
  const active = rows.find((row) => row.key === params.get('q'))
  useActiveTest(Boolean(active))
  const [progress, setProgress] = useState<HardProgress>(() => loadHardProgress(userId))
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [topic, setTopic] = useState('')
  const [error, setError] = useState('')
  const [jumpOpen, setJumpOpen] = useState(false)
  const [jumpNumber, setJumpNumber] = useState('')
  const jumpInput = useRef<HTMLInputElement>(null)
  const jumpTrigger = useRef<HTMLElement | null>(null)
  const subjectHeading = useRef<HTMLHeadingElement>(null)
  const math = section === 'math'
  const practicing = Boolean(active)
  useEffect(() => {
    if (!practicing) return
    const previous = useAiAssistantStore.getState().isExamModeActive
    const overflow = document.body.style.overflow
    useAiAssistantStore.getState().setExamModeActive(true)
    document.body.style.overflow = 'hidden'
    return () => {
      useAiAssistantStore.getState().setExamModeActive(previous)
      document.body.style.overflow = overflow
    }
  }, [practicing])
  const checkedCount = rows.filter((row) => progress[row.key]?.checked).length
  const correctCount = rows.filter(
    (row) => progress[row.key]?.checked && isSATAnswerCorrect(row.question, progress[row.key].answer),
  ).length
  const visible = rows.filter((row, position) => {
    const state = progress[row.key]
    return (
      (!topic || row.question.skill === topic) &&
      (!search.trim() ||
        `${row.question.domain} ${row.question.skill} ${position + 1}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())) &&
      (filter === 'all' ||
        (filter === 'unanswered' && !state?.checked) ||
        (filter === 'incorrect' && state?.checked && !isSATAnswerCorrect(row.question, state.answer)) ||
        (filter === 'bookmarked' && state?.bookmarked) ||
        (filter === 'flagged' && state?.flagged))
    )
  })
  const groups = useMemo(
    () =>
      [...new Set(visible.map((row) => row.question.skill))].map((skill) => ({
        skill,
        rows: visible.filter((row) => row.question.skill === skill),
      })),
    [visible],
  )
  useEffect(() => {
    if (!active) subjectHeading.current?.focus({ preventScroll: true })
  }, [active?.key, section, level])
  useEffect(() => {
    const jump = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        jumpTrigger.current = document.activeElement as HTMLElement
        setJumpOpen(true)
      }
      if (event.key === 'Escape') setJumpOpen(false)
    }
    window.addEventListener('keydown', jump)
    return () => window.removeEventListener('keydown', jump)
  }, [])
  useEffect(() => {
    if (!jumpOpen) return
    jumpInput.current?.focus()
    return () => jumpTrigger.current?.focus()
  }, [jumpOpen])
  // Write through a ref so a timer checkpoint and an answer in the same event
  // cannot overwrite each other, including during unmount and hard reload.
  const progressRef = useRef(progress)
  const update = (key: string, patch: Partial<HardProgress[string]>) => {
    const previous = progressRef.current
    const next = {
      ...previous,
      [key]: { ...(previous[key] ?? { answer: '', checked: false, bookmarked: false }), ...patch },
    }
    progressRef.current = next
    setProgress(next)
    try {
      accountStorageFor(userId).setItem(hardProgressKey, JSON.stringify(next))
      setError('')
    } catch {
      setError('Progress could not be saved. Keep this page open and free up browser storage before leaving.')
    }
  }
  const openQuestion = (key?: string) =>
    setParams({ section, ...(level !== 'hard' ? { level } : {}), ...(key ? { q: key } : {}) })
  const index = active ? rows.indexOf(active) : -1
  const sameSkill = active
    ? rows.filter((row) => row.key !== active.key && row.question.skill === active.question.skill)
    : []
  const similar = sameSkill.find((row) => !progress[row.key]?.checked) ?? sameSkill[0]

  const jumpDialog = (
    <>
      {' '}
      {jumpOpen && (
        <div className="flow-dialog-backdrop" onClick={() => setJumpOpen(false)}>
          <section
            className="flow-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="practice-jump-title"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return
              const focusable = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input'),
              )
              const first = focusable[0]
              const last = focusable[focusable.length - 1]
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last?.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first?.focus()
              }
            }}
          >
            <button
              className="flow-dialog-close"
              type="button"
              aria-label={uiCopy('Close question search')}
              onClick={() => setJumpOpen(false)}
            >
              <X size={17} />
            </button>
            <h2 id="practice-jump-title">
              <UiText text={'Jump to a question'} />
            </h2>
            <p>
              <UiText text={'Enter a number from 1 to'} /> {rows.length} <UiText text={'in this collection.'} />
            </p>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                const number = Number(jumpNumber)
                if (Number.isInteger(number) && number >= 1 && number <= rows.length) {
                  openQuestion(rows[number - 1].key)
                  setJumpOpen(false)
                  setJumpNumber('')
                }
              }}
            >
              <input
                ref={jumpInput}
                className="practice-jump-input"
                aria-label={uiCopy('Question number')}
                type="number"
                required
                min={1}
                max={rows.length}
                value={jumpNumber}
                onChange={(event) => setJumpNumber(event.target.value)}
              />
              <div className="flow-dialog-actions">
                <button type="submit" className="flow-button is-primary">
                  <UiText text={'Open question'} /> <ArrowRight size={16} />
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </>
  )
  if (active)
    return (
      <main className="workspace-page hard-page hard-page-active" aria-label="SAT Hard Questions practice">
        <div className="hard-shell">
          {error && (
            <p className="hard-error" role="alert">
              {error}
            </p>
          )}
          <section id="sat-test-panel" className="hard-workspace">
            <PracticeQuestion
              key={active.key}
              row={active}
              index={index}
              total={rows.length}
              state={progress[active.key]}
              onUpdate={(patch) => update(active.key, patch)}
              onBack={() => openQuestion()}
              onNext={index < rows.length - 1 ? () => openQuestion(rows[index + 1].key) : undefined}
              onSimilar={similar ? () => openQuestion(similar.key) : undefined}
            />
          </section>
        </div>
        {jumpDialog}
      </main>
    )
  const numberByKey = new Map(rows.map((row, i) => [row.key, i + 1]))
  const labels = {
    all: t('All questions', 'Barcha savollar', 'Все вопросы'),
    unanswered: t('Unanswered', 'Javobsiz', 'Без ответа'),
    incorrect: t('Incorrect', 'Noto‘g‘ri', 'Неверно'),
    bookmarked: t('Bookmarked', 'Saqlangan', 'В закладках'),
    flagged: t('Flagged', 'Belgilangan', 'Отмеченные'),
  }
  const reset = () => {
    setSearch('')
    setTopic('')
    setFilter('all')
  }
  return (
    <SATLibraryShell challenge query={search} setQuery={setSearch}>
      <div className="cm">
        {error && (
          <p className="hard-error" role="alert">
            {error}
          </p>
        )}

        <div className="cm-top">
          <div className="cm-subjects">
            {(['math', 'reading-writing'] as const).map((subject) => (
              <button
                key={subject}
                aria-pressed={section === subject}
                onClick={() => {
                  setParams({ section: subject, level })
                  reset()
                }}
              >
                <i />
                {uiCopy(subject === 'math' ? 'Math' : 'English')}
                {section === subject && <Check />}
              </button>
            ))}
          </div>
          <div className="cm-stats" aria-live="polite">
            <span>
              <CheckCircle2 />
              <b>{checkedCount}</b>
              {t('Completed', 'Bajarildi', 'Пройдено')}
            </span>
            <span>
              <Target />
              <b>{correctCount}</b>
              {t('Correct', 'To‘g‘ri', 'Верно')}
            </span>
            <span>
              <ChartNoAxesColumn />
              <b>{checkedCount ? Math.round((correctCount / checkedCount) * 100) + '%' : '—'}</b>
              {t('Accuracy', 'Aniqlik', 'Точность')}
            </span>
          </div>
        </div>
        <div className="cm-title">
          <h2 ref={subjectHeading} tabIndex={-1}>
            {uiCopy(math ? 'Math' : 'English')} <UiText text="challenge map" />
          </h2>
          <button
            className="il-primary"
            aria-keyshortcuts="Control+Shift+F"
            onClick={(event) => {
              jumpTrigger.current = event.currentTarget
              setJumpOpen(true)
            }}
          >
            <UiText text="Jump to question" />
            <ArrowRight />
          </button>
        </div>
        <div className="cm-tools">
          <div className="il-status" role="group" aria-label={uiCopy('Question difficulty')}>
            {(['all', 'easy', 'medium', 'hard'] as const).map((value) => (
              <button
                key={value}
                aria-pressed={level === value}
                onClick={() => {
                  setParams({ section, level: value })
                  reset()
                }}
              >
                {uiCopy({ all: 'All levels', easy: 'Easy', medium: 'Medium', hard: 'Hard' }[value])}
              </button>
            ))}
          </div>
          <select
            className="il-sort"
            aria-label={uiCopy('Filter by topic')}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
          >
            <option value="">
              <UiText text={'All topics'} />
            </option>
            {[...new Set(rows.map((row) => row.question.skill))].sort().map((skill) => (
              <option key={skill} value={skill}>
                <UiText text={skill} />
              </option>
            ))}
          </select>
        </div>
        <div className="il-status cm-filters" role="group" aria-label={uiCopy('Filter questions')}>
          {(Object.keys(labels) as Filter[]).map((value) => (
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {value === 'flagged' ? <Flag /> : value === 'bookmarked' ? <Bookmark /> : null}
              {labels[value]}
            </button>
          ))}
        </div>
        {groups.map((group, i) => (
          <div key={group.skill}>
            <section className="cm-topic">
              <header>
                <h3>
                  <UiText text={group.skill} />
                </h3>
                <small>{group.rows[0].question.domain}</small>
                <span>
                  <b>
                    {group.rows.filter((row) => progress[row.key]?.checked).length} / {group.rows.length}
                  </b>{' '}
                  {t('Completed', 'Bajarildi', 'Пройдено')}
                </span>
              </header>
              <div className="cm-grid">
                {group.rows.map((row) => {
                  const saved = progress[row.key]
                  const status = saved?.checked
                    ? isSATAnswerCorrect(row.question, saved.answer)
                      ? 'correct'
                      : 'incorrect'
                    : 'unanswered'
                  const number = numberByKey.get(row.key)!
                  return (
                    <button
                      key={row.key}
                      type="button"
                      className={`cm-tile is-${practiceLevel(row.question.difficulty)} ${status}`}
                      title={`${practiceLevel(row.question.difficulty)} - ${row.question.skill}`}
                      aria-label={uiCopy('Question {{value1}}, {{value2}}, {{value3}}, {{value4}}{{value5}}', {
                        value1: String(number),
                        value2: String(row.question.skill),
                        value3: String(practiceLevel(row.question.difficulty)),
                        value4: String(status),
                        value5:
                          (saved?.bookmarked ? ', ' + labels.bookmarked : '') +
                          (saved?.flagged ? ', ' + labels.flagged : ''),
                      })}
                      onClick={() => openQuestion(row.key)}
                    >
                      <span>{String(number).padStart(2, '0')}</span>
                      {saved?.flagged && <Flag className="cm-flag" size={11} />}
                      {saved?.bookmarked && (
                        <Bookmark className="cm-tile-bookmark" size={12} fill="currentColor" />
                      )}
                      {saved?.checked && (
                        <span className="cm-tile-status">
                          {status === 'correct' ? <Check size={12} /> : <X size={12} />}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>
            {i === Math.min(1, groups.length - 1) && (
              <div className="cm-key">
                <span>
                  <CheckCircle2 />
                  {uiCopy('Correct')}
                </span>
                <span>
                  <X />
                  {labels.incorrect}
                </span>
                <span>
                  <Square />
                  {labels.unanswered}
                </span>
                <span>
                  <Bookmark />
                  {labels.bookmarked}
                </span>
                <span>
                  <Flag />
                  {labels.flagged}
                </span>
              </div>
            )}
          </div>
        ))}
        {!groups.length && (
          <div className="hard-empty">
            <Search size={28} />
            <h3>
              <UiText text={'No matching questions'} />
            </h3>
            <p>
              <UiText text={'Try another topic or filter.'} />
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all')
                setSearch('')
                setTopic('')
              }}
            >
              <UiText text={'Show all questions'} />
            </button>
          </div>
        )}
        {checkedCount === rows.length && rows.length > 0 && (
          <div className="hard-complete">
            <CheckCircle2 size={24} />
            <div>
              <strong>
                <UiText text={'All'} /> {rows.length}{' '}
                {math ? <UiText text={'Math'} /> : <UiText text={'English'} />}{' '}
                <UiText text={'questions completed!'} />
              </strong>
              <p>
                <UiText text={'Review your mistakes or switch subjects to keep improving.'} />
              </p>
            </div>
          </div>
        )}

        <details>
          <summary>{uiCopy('Practice progress')}</summary>
          <PracticeProgressSummary rows={PRACTICE_QUESTIONS[section]} progress={progress} />
        </details>
      </div>
      {jumpDialog}
    </SATLibraryShell>
  )
}
