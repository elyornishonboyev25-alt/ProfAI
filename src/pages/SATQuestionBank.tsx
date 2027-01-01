import { useCopy } from '@/i18n/interface'
import SATLibraryShell from '@/components/sat/SATLibraryShell'
import UiText from '@/components/common/UiText'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  Bookmark,
  Calculator,
  Check,
  Clock3,
  Grid2X2,
  History,
  Layers3,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { useFullscreen } from '@/hooks/useFullscreen'
import {
  allQuestions,
  bankSetReview,
  questionKey,
  readHistory,
  readAttemptedKeys,
  difficulty,
  loadBankSession,
  saveBankSession,
  type Result,
} from '@/features/sat/bankPractice'
import SATBankSelect from '@/components/sat/SATBankSelect'
import SATReview from '@/components/sat/SATReview'
import { bankDomain, bankSkill } from '@/features/sat/bankTopics'
import { getSATReviewTests, resolveSATTest } from '@/features/sat/catalog'
import { loadSATAttempt, loadSATAttemptHistory } from '@/features/sat/attemptStorage'
import { formatSATDuration } from '@/features/sat/resultAnalysis'
import { isSATAnswerCorrect } from '@/features/sat/practiceTest4'
import { useAuthStore } from '@/store/authStore'
import './SATQuestionBank.css'
import './bank-crystal.css'
import { useBillingText } from '@/features/billing/copy'

const outcome = (result: Result) => (result.correct ? 'correct' : result.answer === '' ? 'skipped' : 'incorrect')
const dateLabel = (at: string) =>
  new Date(at).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const sectionLabel = (section: string) => (section === 'math' ? 'Math' : 'Reading & Writing')
const tone = (percent: number) => (percent >= 80 ? 'is-strong' : percent >= 50 ? 'is-mid' : 'is-focus')

function mockResults(): Result[] {
  const definitions = getSATReviewTests()
  const tests = new Map(definitions.map((test) => [test.id, test]))
  // Include old per-test slots and answers in mocks that were saved on exit.
  const slots = definitions.flatMap((test) => {
    const attempt = loadSATAttempt(test.id)
    return attempt ? [attempt] : []
  })
  const attempts = new Map(
    [...loadSATAttemptHistory().map((entry) => entry.attempt), ...slots]
      .sort((left, right) => (left.submittedAt ?? left.updatedAt) - (right.submittedAt ?? right.updatedAt))
      .map((attempt) => [attempt.attemptId, attempt] as const),
  )
  return [...attempts.values()].flatMap((attempt) => {
    const paper = tests.get(attempt.testId)
    if (!paper) return []
    const test = resolveSATTest(paper, attempt)
    const timestamp = attempt.submittedAt ?? attempt.updatedAt
    if (!Number.isFinite(timestamp)) return []
    const at = new Date(timestamp).toISOString()
    return test.modules.flatMap((module) =>
      module.questions.flatMap((question) => {
        const answer = attempt.answers?.[question.id]?.trim() ?? ''
        if (attempt.status !== 'submitted' && !answer) return []
        return [
          {
            key: questionKey(question, test.id),
            section: question.section,
            domain: question.domain,
            skill: question.skill,
            correct: isSATAnswerCorrect(question, answer),
            answer,
            at,
          },
        ]
      }),
    )
  })
}

// A keyed workspace keeps practice and history isolated when the account changes.
export default function SATQuestionBank() {
  const userId = useAuthStore((state) => state.user?.id) ?? 'guest'
  return <QuestionBankWorkspace key={userId} userId={userId} />
}
function QuestionBankWorkspace({ userId }: { userId: string }) {
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [section, setSection] = useState(
    ['math', 'reading-writing'].includes(params.get('section') ?? '') ? params.get('section')! : 'math',
  )
  const [domain, setDomain] = useState('all')
  const [skill, setSkill] = useState(() => {
    const requested = params.get('skill')
    const question = allQuestions.find(
      (row) =>
        row.question.section === section &&
        (row.question.skill === requested || bankSkill(row.question) === requested),
    )?.question
    return question ? bankSkill(question) : 'all'
  })
  const [level, setLevel] = useState('all')
  const [status, setStatus] = useState(
    ['unanswered', 'incorrect', 'marked'].includes(params.get('status') ?? '') ? params.get('status')! : 'all',
  )
  const [count, setCount] = useState(
    [4, 6, 10, 15, 20, 30].includes(Number(params.get('count'))) ? Number(params.get('count')) : 10,
  )
  const [history, setHistory] = useState(() => readHistory(userId))
  const [activeSet, setActiveSet] = useState(() => loadBankSession(userId))
  const [attemptedKeys, setAttemptedKeys] = useState(() => readAttemptedKeys(userId))
  const accountRevision = useAccountDataRevision()
  const { enter } = useFullscreen()
  const [error, setError] = useState('')
  const reviewId = params.get('review')
  const historyView = params.get('view') === 'history' || Boolean(reviewId)
  const [mockHistory, setMockHistory] = useState(mockResults)
  useEffect(() => {
    const refresh = () => {
      setHistory(readHistory(userId))
      setMockHistory(mockResults())
      setActiveSet(loadBankSession(userId))
      setAttemptedKeys(readAttemptedKeys(userId))
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
    }
  }, [userId, accountRevision])
  const latest = useMemo(() => {
    const result = new Map<string, Result>()
    for (const row of [...mockHistory, ...history].sort((a, b) => a.at.localeCompare(b.at)))
      result.set(row.key, row)
    return result
  }, [history, mockHistory])
  const markedKeys = useMemo(() => {
    const marks = new Map<string, boolean>()
    for (const row of [...history].sort((a, b) => a.at.localeCompare(b.at))) {
      marks.set(row.key, row.flagged === true)
    }
    return new Set([...marks].filter(([, marked]) => marked).map(([key]) => key))
  }, [history])
  const sets = useMemo(() => {
    const grouped = new Map<string, Result[]>()
    history.forEach((row) => {
      const id = row.setId ?? row.at
      grouped.set(id, [...(grouped.get(id) ?? []), row])
    })
    return [...grouped]
      .map(([id, results]) => ({
        id,
        results,
        at: results[0].at,
        section: results[0].section,
        seconds: results[0].seconds,
        correct: results.filter((row) => row.correct).length,
        incorrect: results.filter((row) => outcome(row) === 'incorrect').length,
        skipped: results.filter((row) => outcome(row) === 'skipped').length,
        percent: Math.round((results.filter((row) => row.correct).length / results.length) * 100),
      }))
      .sort((a, b) => b.at.localeCompare(a.at))
  }, [history])
  const reviewSet = sets.find((set) => set.id === reviewId)
  const analysis = useMemo(() => (reviewSet ? bankSetReview(reviewSet.id, reviewSet.results) : null), [reviewSet])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [reviewId])
  const goTo = (view: 'practice' | 'history', id?: string) => {
    setParams((current) => {
      current.delete('review')
      current.delete('view')
      if (view === 'history') current.set('view', 'history')
      if (id) current.set('review', id)
      return current
    })
  }
  const domains = useMemo(
    () =>
      [
        ...new Set(
          allQuestions
            .filter((row) => row.question.section === section)
            .map((row) => bankDomain(row.question.domain)),
        ),
      ].sort(),
    [section],
  )
  const skills = useMemo(
    () =>
      [
        ...new Set(
          allQuestions
            .filter(
              (row) =>
                row.question.section === section &&
                (domain === 'all' || bankDomain(row.question.domain) === domain),
            )
            .map((row) => bankSkill(row.question)),
        ),
      ].sort(),
    [section, domain],
  )

  const t = useBillingText()
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()
  const filtered = useMemo(
    () =>
      allQuestions.filter((row) => {
        const question = row.question
        const prior = latest.get(row.key)
        return (
          question.section === section &&
          (!search ||
            [bankDomain(question.domain), bankSkill(question)].some((v) => v.toLowerCase().includes(search))) &&
          (domain === 'all' || bankDomain(question.domain) === domain) &&
          (skill === 'all' || bankSkill(question) === skill) &&
          (level === 'all' || difficulty(question.difficulty) === level) &&
          (status === 'all' ||
            (status === 'unanswered' && !prior && !attemptedKeys.has(row.key)) ||
            (status === 'incorrect' && prior?.correct === false && prior.answer !== '') ||
            (status === 'marked' && markedKeys.has(row.key)))
        )
      }),
    [search, section, domain, skill, level, status, latest, markedKeys, attemptedKeys],
  )
  const skillStats = useMemo(() => {
    const stats = new Map<string, { correct: number; total: number }>()
    for (const item of [...mockHistory, ...history]) {
      const key = `${item.section}:${bankSkill({ section: item.section as 'math' | 'reading-writing', domain: item.domain, skill: item.skill })}`
      const row = stats.get(key) ?? { correct: 0, total: 0 }
      row.total++
      if (item.correct) row.correct++
      stats.set(key, row)
    }
    return [...stats]
      .filter(([, value]) => value.total >= 4)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)
      .slice(0, 5)
  }, [history, mockHistory])
  const practised = history.length
  const accuracy = practised ? Math.round((history.filter((row) => row.correct).length / practised) * 100) : null
  const [replaceSetOpen, setReplaceSetOpen] = useState(false)
  const resume = () => {
    if (!activeSet) return
    void enter()
    navigate(`/sat/question-bank/run/${activeSet.id}`, {
      state: { resumeIntent: true, returnTo: '/sat/question-bank' },
    })
  }
  const start = (replacementConfirmed = false) => {
    if (!filtered.length) return
    if (activeSet && !replacementConfirmed) {
      setReplaceSetOpen(true)
      return
    }
    const priority = (row: (typeof allQuestions)[number]) =>
      latest.get(row.key)?.correct === false ? 0 : latest.has(row.key) ? 2 : 1
    const rows = [...filtered].sort((a, b) => priority(a) - priority(b)).slice(0, count)
    const session = {
      id: crypto.randomUUID(),
      keys: rows.map((row) => row.key),
      index: 0,
      answers: {},
      highlights: {},
      flagged: rows.filter((row) => markedKeys.has(row.key)).map((row) => row.key),
      createdAt: new Date().toISOString(),
    }
    try {
      saveBankSession(userId, session)
      void enter()
      navigate(`/sat/question-bank/run/${session.id}`, {
        state: { resumeIntent: true, returnTo: '/sat/question-bank' },
      })
    } catch {
      setError('Your practice could not be started. Free up browser storage and try again.')
    }
  }
  const reset = () => {
    setQuery('')
    setDomain('all')
    setSkill('all')
    setLevel('all')
    setStatus('all')
    setError('')
  }
  const setSize = Math.min(count, filtered.length)

  if (reviewSet && analysis) {
    return (
      <SATReview
        key={reviewSet.id}
        variant="question-bank"
        attempt={analysis.attempt}
        test={analysis.test}
        onBack={() => goTo('history')}
        backLabel="Question Bank history"
        onStartAgain={() => goTo('practice')}
      />
    )
  }

  return (
    <SATLibraryShell
      bank
      query={query}
      setQuery={(value) => {
        setQuery(value)
        if (historyView) goTo('practice')
      }}
    >
      <div className="sat-bank-page qb" id="sat-test-panel">
        <ConfirmDialog
          open={replaceSetOpen}
          title={uiCopy('Replace your unfinished practice set?')}
          description={uiCopy(
            'Starting a new set deletes the answers and notes from your unfinished set. Your completed practice results are kept.',
          )}
          confirmLabel={uiCopy('Replace & start again')}
          cancelLabel="Keep saved set"
          destructive
          onClose={() => setReplaceSetOpen(false)}
          onConfirm={() => {
            setReplaceSetOpen(false)
            start(true)
          }}
        />
        <nav className="il-controls">
          <div className="il-status">
            <button aria-pressed={!historyView} onClick={() => goTo('practice')}>
              {t('Build a set', 'To‘plam tuzish', 'Создать набор')}
            </button>
            <button aria-pressed={historyView} onClick={() => goTo('history')}>
              {t('Practice history', 'Mashqlar tarixi', 'История практики')}
            </button>
          </div>
        </nav>
        {historyView ? (
          <>
            {' '}
            <dl className="qb-stats" aria-label={uiCopy('Question Bank summary')}>
              <div>
                <dt>
                  <UiText text={'Questions'} />
                </dt>
                <dd>
                  <strong>{allQuestions.length}</strong>
                </dd>
              </div>
              <div>
                <dt>
                  <UiText text={'Saved sets'} />
                </dt>
                <dd>
                  <strong>{sets.length}</strong>
                </dd>
              </div>
              <div>
                <dt>
                  <UiText text={'Practised'} />
                </dt>
                <dd>
                  <strong>{practised}</strong>
                </dd>
              </div>
              <div>
                <dt>
                  <UiText text={'Accuracy'} />
                </dt>
                <dd>
                  <strong className={accuracy === null ? '' : tone(accuracy)}>
                    {accuracy === null ? '—' : `${accuracy}%`}
                  </strong>
                </dd>
              </div>
            </dl>
            <section className="sat-bank-panel">
              <div className="sat-bank-panel-title">
                <div>
                  <p className="sat-bank-kicker">
                    <UiText text={'Results'} />
                  </p>
                  <h2>
                    <UiText text={'Your practice history'} />
                  </h2>
                </div>
                <History size={22} />
              </div>
              <p className="sat-bank-muted">
                <UiText
                  text={
                    'Open any saved set for its full analysis: score, domains, skills and every question with its explanation.'
                  }
                />
              </p>
              {reviewId ? (
                <p role="status" className="sat-bank-alert">
                  <UiText text={'This saved set is unavailable. Choose a result below.'} />
                </p>
              ) : null}
              <div className="sat-bank-history">
                {sets.length ? (
                  sets.map((set) => (
                    <button
                      type="button"
                      key={set.id}
                      className="sat-bank-history-card"
                      onClick={() => goTo('history', set.id)}
                      aria-label={uiCopy('Review set saved {{value1}}', { value1: String(dateLabel(set.at)) })}
                    >
                      <span className={`sat-bank-history-score ${tone(set.percent)}`}>
                        <strong>{set.percent}%</strong>
                        <small>
                          {set.correct}/{set.results.length}
                        </small>
                      </span>
                      <span className="sat-bank-history-info">
                        <span className="sat-bank-history-chips">
                          <span className={`sat-bank-chip ${set.section === 'math' ? 'is-math' : ''}`}>
                            {sectionLabel(set.section)}
                          </span>
                          {set.seconds !== undefined ? (
                            <span className="sat-bank-chip is-quiet">
                              <Clock3 size={12} /> {formatSATDuration(set.seconds)}
                            </span>
                          ) : null}
                        </span>
                        <strong>
                          {set.results.length}
                          <UiText text={'-question practice set'} />
                        </strong>
                        <small>{dateLabel(set.at)}</small>
                        <span className="sat-bank-history-bar" aria-hidden="true">
                          <i
                            className="is-correct"
                            style={{ width: `${(set.correct / set.results.length) * 100}%` }}
                          />
                          <i
                            className="is-incorrect"
                            style={{ width: `${(set.incorrect / set.results.length) * 100}%` }}
                          />
                          <i
                            className="is-skipped"
                            style={{ width: `${(set.skipped / set.results.length) * 100}%` }}
                          />
                        </span>
                        <span className="sat-bank-history-counts">
                          {set.correct} <UiText text={'correct ·'} /> {set.incorrect}{' '}
                          <UiText text={'incorrect ·'} /> {set.skipped} <UiText text={'skipped'} />
                        </span>
                      </span>
                      <span className="sat-bank-history-action">
                        <UiText text={'View analysis'} /> <ArrowRight size={16} />
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="sat-bank-empty">
                    <History size={32} />
                    <h3>
                      <UiText text={'Your next result starts here'} />
                    </h3>
                    <p>
                      <UiText text={'Finish a practice set to unlock its full analysis and review it anytime.'} />
                    </p>
                    <button type="button" className="sat-bank-primary" onClick={() => goTo('practice')}>
                      <UiText text={'Build a question set'} /> <ArrowRight size={16} />
                    </button>
                  </div>
                )}
              </div>
              <button type="button" className="sat-bank-mock-link" onClick={() => navigate('/profile')}>
                <UiText text={'Looking for full mock or section results? Open My Results'} />{' '}
                <ArrowRight size={16} />
              </button>
            </section>
          </>
        ) : (
          <>
            {activeSet ? (
              <section className="sat-bank-panel sat-bank-resume" role="status">
                <span className="sat-bank-resume-icon">
                  <PlayCircle size={22} />
                </span>
                <div>
                  <p className="sat-bank-kicker">
                    <UiText text={'Saved set'} />
                  </p>
                  <h2>
                    <UiText text={'Pick up where you left off'} />
                  </h2>
                  <p>
                    <UiText text={'You have an unfinished'} /> {activeSet.keys.length}
                    <UiText text={'-question set. Your answers are saved.'} />
                  </p>
                  <span className="sat-bank-resume-meter" aria-hidden="true">
                    <i
                      style={{
                        width: `${(activeSet.keys.filter((key) => activeSet.answers[key]?.trim()).length / activeSet.keys.length) * 100}%`,
                      }}
                    />
                  </span>
                  <small>
                    {activeSet.keys.filter((key) => activeSet.answers[key]?.trim()).length} <UiText text={'of'} />{' '}
                    {activeSet.keys.length} <UiText text={'answered'} />
                  </small>
                </div>
                <button type="button" className="sat-bank-primary" onClick={resume}>
                  <UiText text={'Resume practice'} /> <ArrowRight size={17} />
                </button>
              </section>
            ) : null}
            <div className="qb-grid">
              <section className="qb-box qb-builder">
                <h2>
                  <UiText text="Build a question set" />
                </h2>
                {error ? (
                  <p role="alert" className="sat-bank-alert">
                    {error}
                  </p>
                ) : null}
                <fieldset className="qb-subject" aria-label={uiCopy('Section')}>
                  <div>
                    {[
                      { value: 'math', label: 'Math' },
                      { value: 'reading-writing', label: 'Reading & Writing' },
                    ].map(({ value, label }) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="bank-section"
                          value={value}
                          checked={section === value}
                          aria-label={label}
                          onChange={() => {
                            setSection(value)
                            setDomain('all')
                            setSkill('all')
                            setError('')
                          }}
                        />
                        <Layers3 aria-hidden="true" />
                        <strong>
                          <UiText text={label} />
                        </strong>
                        <Check aria-hidden="true" />
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="qb-selects">
                  {' '}
                  <SATBankSelect
                    label={t('Domains', 'Mavzular', 'Темы')}
                    value={domain}
                    options={[
                      { value: 'all', label: 'All domains' },
                      ...domains.map((value) => ({ value, label: value })),
                    ]}
                    onChange={(value) => {
                      setDomain(value)
                      setSkill('all')
                    }}
                  />
                  <SATBankSelect
                    label={t('Skills', 'Ko‘nikmalar', 'Навыки')}
                    value={skill}
                    options={[
                      { value: 'all', label: 'All skills' },
                      ...skills.map((value) => ({ value, label: value })),
                    ]}
                    onChange={setSkill}
                  />
                </div>{' '}
                <fieldset className="qb-choice-field qb-difficulty-field" aria-label={uiCopy('Difficulty')}>
                  <legend>
                    <b>2</b> <UiText text={'Difficulty'} />
                  </legend>
                  <div className="qb-difficulty-options">
                    {['all', 'Easy', 'Medium', 'Hard'].map((value) => (
                      <label key={value} className={`is-${value.toLowerCase()}`}>
                        <input
                          type="radio"
                          name="bank-difficulty"
                          value={value}
                          checked={level === value}
                          aria-label={value === 'all' ? uiCopy('All levels') : value}
                          onChange={() => setLevel(value)}
                        />
                        <span>{value === 'all' ? <UiText text={'All levels'} /> : value}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="qb-choice-field qb-progress-field" aria-label={uiCopy('Progress')}>
                  <legend>
                    <b>3</b> <UiText text={'Progress'} />
                  </legend>
                  <div className="qb-progress-options">
                    {[
                      { value: 'all', label: 'All questions', Icon: Grid2X2 },
                      { value: 'unanswered', label: 'Not attempted', Icon: BookOpenCheck },
                      { value: 'incorrect', label: 'Previously incorrect', Icon: RotateCcw },
                      { value: 'marked', label: 'Marked for Review', Icon: Bookmark },
                    ].map(({ value, label, Icon }) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="bank-progress"
                          value={value}
                          checked={status === value}
                          aria-label={label}
                          onChange={() => setStatus(value)}
                        />
                        <Icon size={16} aria-hidden="true" />
                        <span>
                          <UiText text={label} />
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="qb-choice-field qb-count-field" aria-label={uiCopy('Questions in set')}>
                  <legend>
                    <b>4</b> <UiText text={'Questions in set'} />
                  </legend>
                  <div className="qb-count-options">
                    {[4, 6, 10, 15, 20, 30].map((value) => (
                      <label key={value}>
                        <input
                          type="radio"
                          name="bank-count"
                          value={value}
                          checked={count === value}
                          aria-label={String(value)}
                          onChange={() => setCount(value)}
                        />
                        <span>{value}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>{' '}
                {filtered.length > 0 && filtered.length < count ? (
                  <p className="sat-bank-count-note" role="status">
                    <UiText text={'Only'} /> {filtered.length}{' '}
                    {filtered.length === 1 ? (
                      <UiText text={'question matches'} />
                    ) : (
                      <UiText text={'questions match'} />
                    )}{' '}
                    <UiText text={'your filters. Your set will include'} />{' '}
                    {filtered.length === 1 ? <UiText text={'it'} /> : <UiText text={'all of them'} />}.
                  </p>
                ) : null}
                {!filtered.length ? (
                  <p role="status" className="sat-bank-alert">
                    <UiText text={'No questions match these filters.'} />{' '}
                    <button type="button" onClick={reset}>
                      <UiText text={'Reset filters'} />
                    </button>
                  </p>
                ) : null}
              </section>
              <aside className="qb-box qb-summary">
                <Layers3 aria-hidden="true" />
                <h2>{t('Your practice set', 'Mashq to‘plamingiz', 'Ваш набор заданий')}</h2>
                <div aria-live="polite">
                  <p>
                    <Layers3 />
                    {setSize} <UiText text={setSize === 1 ? 'question' : 'questions'} />
                  </p>
                  <p>
                    {section === 'math' ? <Calculator /> : <BookOpenCheck />}
                    {sectionLabel(section)}
                  </p>
                  <p>
                    <BarChart3 />
                    {level === 'all' ? <UiText text="Mixed difficulty" /> : level}
                  </p>
                </div>
                <button type="button" className="il-primary" onClick={() => start()} disabled={!filtered.length}>
                  <UiText text={'Start'} /> {setSize}{' '}
                  {setSize === 1 ? <UiText text={'question'} /> : <UiText text={'questions'} />}{' '}
                  <ArrowRight size={17} />
                </button>
              </aside>
            </div>
            <div className="qb-info">
              <span role="status">
                {filtered.length} <UiText text="matching" />
              </span>
              <button type="button" className="sat-bank-reset" onClick={reset}>
                <RotateCcw size={14} aria-hidden="true" /> <UiText text={'Reset filters'} />
              </button>
            </div>
            <div className="qb-insights">
              {' '}
              {sets[0] ? (
                <section className="sat-bank-panel sat-bank-last">
                  <div className="sat-bank-panel-title">
                    <div>
                      <p className="sat-bank-kicker">
                        <UiText text={'Latest result'} />
                      </p>
                      <h2>
                        {sets[0].results.length}
                        <UiText text={'-question set'} />
                      </h2>
                    </div>
                    <span className={`sat-bank-last-score ${tone(sets[0].percent)}`}>{sets[0].percent}%</span>
                  </div>
                  <p className="sat-bank-muted">
                    {sectionLabel(sets[0].section)} · {dateLabel(sets[0].at)}
                  </p>
                  <button type="button" className="sat-bank-secondary" onClick={() => goTo('history', sets[0].id)}>
                    <BarChart3 size={16} /> <UiText text={'View full analysis'} /> <ArrowRight size={15} />
                  </button>
                </section>
              ) : null}
              {skillStats.length > 0 && (
                <section className="sat-bank-panel">
                  <div className="sat-bank-panel-title">
                    <div>
                      <p className="sat-bank-kicker">
                        <UiText text={'Personal insight'} />
                      </p>
                      <h2>
                        <UiText text={'Skills to strengthen'} />
                      </h2>
                    </div>
                    <Target size={20} />
                  </div>
                  {skillStats.length ? (
                    <div className="sat-bank-skills">
                      {skillStats.map(([key, stat]) => {
                        const percent = Math.round((stat.correct / stat.total) * 100)
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              const [area, ...rest] = key.split(':')
                              setSection(area)
                              setDomain('all')
                              setSkill(rest.join(':'))
                              setLevel('all')
                              setStatus('all')
                            }}
                          >
                            <span className="sat-bank-skill-top">
                              <span>{key.split(':').slice(1).join(':')}</span>
                              <strong className={tone(percent)}>{percent}%</strong>
                            </span>
                            <span className="sat-bank-skill-meter">
                              <i className={tone(percent)} style={{ width: `${percent}%` }} />
                            </span>
                            <small>
                              {stat.correct}/{stat.total} <UiText text={'correct · Practise this skill'} />{' '}
                              <ArrowRight size={12} />
                            </small>
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="sat-bank-skills-empty">
                      <Sparkles size={20} />
                      <p>
                        <UiText
                          text={'Complete at least four questions in a skill to see reliable recommendations.'}
                        />
                      </p>
                    </div>
                  )}
                  <p className="sat-bank-muted">
                    <UiText text={'Completed mocks and question sets contribute to this view.'} />
                  </p>
                  <button type="button" className="sat-bank-mock-link" onClick={() => goTo('history')}>
                    <Layers3 size={16} /> <UiText text={'Review past question sets'} /> <ArrowRight size={16} />
                  </button>
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </SATLibraryShell>
  )
}
