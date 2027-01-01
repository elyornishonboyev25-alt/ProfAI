import UiText from '@/components/common/UiText'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileSearch,
  Headphones,
  Lock,
  Mic,
  PenLine,
  PlayCircle,
  Search,
  Trophy,
} from 'lucide-react'
import { apiClient } from '@/lib/apiClient'
import { useAsyncData } from '@/hooks/useAsyncData'
import type { ProfileOverview } from '@/types/platform'
import { useAuthStore, type AuthState } from '@/store/authStore'
import { useSpeakingStore } from '@/store/speakingStore'
import { Reveal } from '@/components/fx'
import { useCopy } from '@/i18n/interface'
import WritingResultModal from '@/components/WritingResultModal'
import SpeakingResult from '@/components/speaking/SpeakingResult'
import FullMockResults from '@/components/ielts/FullMockResults'
import type { WritingAnalysisEntry } from '@/utils/writingAnalysisStorage'
import type { ExaminerTurn, SpeakingEvaluation } from '@/services/speakingAI'
import {
  getResultsHistory,
  type MockResultDetail,
  type MockSectionAnalyze,
  type ResultRecord,
  type ResultSkill,
} from '@/utils/resultsHistory'
import { getFullMockById, getFullMockResultGroups, type MockSectionKey } from '@/utils/ieltsMockCatalog'
import { ACCOUNT_DATA_EVENT } from '@/utils/accountStorage'
import { getSATReviewTests } from '@/features/sat/catalog'
import { loadSATAttempt } from '@/features/sat/attemptStorage'
import '@/styles/my-results.css'
import { RESULT_FILTERS, matchesResultFilter, type ResultFilterKey } from '@/components/results/ResultFilters'
import WritingResultRow from '@/components/results/WritingResultRow'

import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { useBillingText } from '@/features/billing/copy'
import { ArrowRight, ClipboardCheck, GraduationCap, CalendarDays } from 'lucide-react'
import '@/components/catalog/library.css'
import '@/components/results/history.css'
const art: Record<ResultSkill, number> = { reading: 6, listening: 5, writing: 8, speaking: 7, mock: 0, sat: 1 }
function ResultIcon({ index }: { index: number }) {
  const Icon = [Trophy, ClipboardCheck, BookOpen, GraduationCap, CalendarDays, Headphones, BookOpen, Mic, PenLine][index]
  return <Icon aria-hidden="true" className="result-icon" />
}
const MOCK_SECTION_ICONS: Record<MockSectionKey, typeof BookOpen> = {
  listening: Headphones,
  reading: BookOpen,
  writing: PenLine,
  speaking: Mic,
}

type SpeakingView = {
  testId?: string
  date?: string
  evaluation: SpeakingEvaluation
  transcript?: ExaminerTurn[]
  modeLabel: string
}

const UZ_MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
]

function formatDuration(seconds: number | null) {
  if (!seconds) return null
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours) return `${hours}h ${String(minutes).padStart(2, '0')}m`
  if (minutes) return `${minutes}m ${String(Math.round(seconds % 60)).padStart(2, '0')}s`
  return `${Math.round(seconds)}s`
}

function bestScore(records: ResultRecord[]) {
  return records.reduce<ResultRecord | null>(
    (best, record) =>
      record.score && (!best?.score || Number(record.score.value) > Number(best.score.value)) ? record : best,
    null,
  )
}

export default function Profile() {
  const t = useBillingText()
  const navigate = useNavigate()
  const location = useLocation()
  const { c, language } = useCopy()
  const user = useAuthStore((state: AuthState) => state.user)
  const userId = user?.id
  const speakingSessions = useSpeakingStore((state) => state.sessions)
  const { data: overview, refetch } = useAsyncData<ProfileOverview | null>(
    () => (userId ? apiClient.get('/profile/overview') : Promise.resolve(null)),
    [userId],
  )
  const requestedExam = new URLSearchParams(location.search).get('exam')
  const initialFilter = requestedExam === 'sat' || requestedExam === 'ielts' ? requestedExam : 'all'
  const [filter, setFilter] = useState<ResultFilterKey>(initialFilter)
  useEffect(() => setFilter(initialFilter), [initialFilter])
  const [query, setQuery] = useState('')
  const [newestFirst, setNewestFirst] = useState(true)
  const [writingEntry, setWritingEntry] = useState<WritingAnalysisEntry | null>(null)
  const [speakingView, setSpeakingView] = useState<SpeakingView | null>(null)
  const returnedMock = (location.state as { fullMockReview?: { mockId: string; completedAt: string } } | null)
    ?.fullMockReview
  const [openMock, setOpenMock] = useState<string | null>(null)
  const [openWriting, setOpenWriting] = useState<string | null>(null)
  const [archivedReport, setArchivedReport] = useState<MockResultDetail | null>(null)
  const [historyVersion, setHistoryVersion] = useState(0)

  // Results saved in another tab or synced in the background appear without a reload.
  useEffect(() => {
    const refresh = () => {
      setHistoryVersion((version) => version + 1)
      void refetch()
    }
    window.addEventListener('storage', refresh)
    window.addEventListener(ACCOUNT_DATA_EVENT, refresh)
    window.addEventListener('smarttest:attempt-submitted', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener(ACCOUNT_DATA_EVENT, refresh)
      window.removeEventListener('smarttest:attempt-submitted', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [refetch])

  // Keep older submitted SAT slots visible now that results no longer pass through the lab.
  useEffect(() => {
    if (!userId) return
    getSATReviewTests().forEach((test) => loadSATAttempt(test.id))
    setHistoryVersion((version) => version + 1)
  }, [userId])

  const records = useMemo(
    () => getResultsHistory(userId, speakingSessions, overview?.recentAttempts ?? []),
    // historyVersion re-reads browser storage after external writes.
    [userId, speakingSessions, overview?.recentAttempts, historyVersion],
  )

  // Chrome ships without Uzbek month names (it prints "2026 M09 27"), so Uzbek
  // dates are composed from UZ_MONTHS and the 24-hour en-GB clock.
  const dateLocale = language === 'ru' ? 'ru-RU' : 'en-GB'
  const isUzbek = language === 'uz'
  const ieltsRecords = records.filter((record) => record.exam === 'IELTS')
  const satRecords = records.filter((record) => record.exam === 'SAT')
  const bestIelts = bestScore(ieltsRecords)
  const bestSat = bestScore(satRecords.filter((record) => record.score?.label === 'SAT score'))
  const exam = RESULT_FILTERS.find((item) => item.key === filter)?.exam ?? 'all'
  const summaryRecords = exam === 'IELTS' ? ieltsRecords : exam === 'SAT' ? satRecords : records
  const latest = summaryRecords[summaryRecords.length - 1] ?? null

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const filtered = records.filter(
      (record) =>
        matchesResultFilter(record, filter) &&
        (!needle || `${record.title} ${record.skillLabel} ${record.exam}`.toLowerCase().includes(needle)),
    )
    return newestFirst ? filtered.reverse() : filtered
  }, [filter, newestFirst, query, records])

  const openAnalysis = (record: ResultRecord) => {
    const target = record.analyze
    if (!target) return
    if (target.type === 'writing') setWritingEntry(target.entry)
    else if (target.type === 'speaking') {
      if (target.entry.evaluation)
        setSpeakingView({
          evaluation: target.entry.evaluation,
          testId: target.entry.testId,
          date: target.entry.date,
          transcript: target.entry.transcript,
          modeLabel: target.entry.modeLabel,
        })
    } else if (target.type === 'sat') navigate(`/sat/results/${encodeURIComponent(target.attemptId)}`)
    else navigate(`/results/${target.testId}`, { state: { result: target.result, returnTo: '/profile' } })
  }

  // Coming back from a section review re-opens that mock's sections.
  useEffect(() => {
    if (!returnedMock) return
    const match = records.find(
      (record) =>
        record.mock?.mockId === returnedMock.mockId && record.mock.completedAt === returnedMock.completedAt,
    )
    if (match) setOpenMock(match.id)
  }, [records, returnedMock?.mockId, returnedMock?.completedAt])

  const openMockSection = (detail: MockResultDetail, target: MockSectionAnalyze, entry?: WritingAnalysisEntry) => {
    if (target.type === 'writing') setWritingEntry(entry ?? target.entries[0])
    else if (target.type === 'speaking')
      setSpeakingView({
        date: detail.completedAt,
        evaluation: target.evaluation,
        transcript: target.transcript,
        modeLabel: target.label,
      })
    else
      navigate(target.path, {
        state: {
          reviewPayload: { result: target.result, showCorrectAnswers: true },
          fromResults: false,
          returnTo: '/profile',
          fullMockReview: { mockId: detail.mockId, completedAt: detail.completedAt },
        },
      })
  }

  const openMockReport = (detail: MockResultDetail) => {
    if (detail.archived) setArchivedReport(detail)
    else navigate(`/mock/ielts/${detail.mockId}`, { state: { from: 'profile' } })
  }

  const formatDate = (time: number) => {
    const date = new Date(time)
    return isUzbek
      ? `${date.getDate()}-${UZ_MONTHS[date.getMonth()]}, ${date.getFullYear()}`
      : date.toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const formatTime = (time: number) =>
    new Date(time).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })

  if (speakingView)
    return (
      <SpeakingResult
        {...speakingView}
        reviewMode
        onRetry={() => navigate('/ielts/speaking/tests')}
        onExit={() => setSpeakingView(null)}
      />
    )
  if (writingEntry) return <WritingResultModal entry={writingEntry} onClose={() => setWritingEntry(null)} />

  const practicePath = exam === 'SAT' ? '/sat/mocks' : exam === 'IELTS' ? '/ielts/tests' : '/practice'
  const tabs = RESULT_FILTERS.slice(0, 3)
  const skills = RESULT_FILTERS.slice(3).filter((item) => exam === 'all' || item.exam === exam)
  const lastDate = latest ? new Date(latest.completedAt) : null
  const stats = [
    [
      summaryRecords.filter((row) => !row.partial && (!row.mock || row.mock.complete)).length,
      t('Tests completed', 'Tugallangan testlar', 'Тесты пройдены'),
    ],
    ...(exam === 'SAT' ? [] : [[bestIelts?.score?.value ?? '—', c('Best IELTS band')]]),
    ...(exam === 'IELTS' ? [] : [[bestSat?.score?.value ?? '—', c('Best SAT score')]]),
    [
      lastDate
        ? lastDate.toDateString() === new Date().toDateString()
          ? t('Today', 'Bugun', 'Сегодня')
          : isUzbek
            ? lastDate.getDate() + '-' + UZ_MONTHS[lastDate.getMonth()].slice(0, 3)
            : lastDate.toLocaleDateString(dateLocale, { day: 'numeric', month: 'short' })
        : '—',
      c('Last test'),
    ],
  ]
  return (
    <div className="il-shell rs">
      <div className="ivyCrystal">
        <CrystalHeader results />
      </div>
      <div className="il-body">
        <div className="il-title">
          <h1>
            {c('My Results')}
            <ResultIcon index={0} />
          </h1>
          <label>
            <Search />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={c('Search tests')}
              aria-label={c('Search tests')}
            />
          </label>
          <button className="rs-practice" onClick={() => navigate(practicePath)}>
            {c('Practice')}
            <ArrowUpRight size={18} />
          </button>
        </div>
        <div className="rs-stats">
          {stats.map(([value, label], i) => (
            <div key={label} title={label === c('Last test') && latest ? formatDate(latest.completedAt) : undefined}>
              <ResultIcon index={i === stats.length - 1 ? 4 : exam === 'SAT' && i === 1 ? 3 : i + 1} />
              <span>
                <b>{value}</b>
                {label}
              </span>
            </div>
          ))}
        </div>
        <div className="my-results rs-history">
          {!user ? (
            <Reveal className="mt-5">
              <button type="button" className="mr-glass mr-guest" onClick={() => navigate('/register')}>
                <span>
                  <strong>
                    <UiText text="Preview mode" />
                  </strong>
                  <small>
                    <UiText text="Create an account to save every result and analyze it later." />
                  </small>
                </span>
                <ArrowUpRight aria-hidden="true" />
              </button>
            </Reveal>
          ) : null}

          <h2>{c('Results history')}</h2>
          <div className="il-controls">
            <div className="il-status">
              {tabs.map((item) => (
                <button key={item.key} aria-pressed={exam === item.exam} onClick={() => setFilter(item.key)}>
                  {c(item.label)}
                </button>
              ))}
            </div>
            <select
              className="il-sort"
              aria-label={t('Skill', 'Ko‘nikma', 'Навык')}
              value={tabs.some((item) => item.key === filter) ? '' : filter}
              onChange={(e) => setFilter((e.target.value || exam.toLowerCase()) as ResultFilterKey)}
            >
              <option value="">{t('All skills', 'Barcha ko‘nikmalar', 'Все навыки')}</option>
              {skills.map((item) => (
                <option key={item.key} value={item.key}>
                  {exam === 'all' ? item.exam + ' · ' : ''}
                  {c(item.label)}
                </option>
              ))}
            </select>
            <select
              className="il-sort"
              aria-label={t('Sort by date', 'Sana bo‘yicha', 'По дате')}
              value={newestFirst ? 'new' : 'old'}
              onChange={(e) => setNewestFirst(e.target.value === 'new')}
            >
              <option value="new">{c('Newest first')}</option>
              <option value="old">{c('Oldest first')}</option>
            </select>
          </div>
          {visible.length ? (
            <>
              <div className="rs-line rs-head">
                <span>{t('Test', 'Test', 'Тест')}</span>
                <span>{t('Date', 'Sana', 'Дата')}</span>
                <span>{t('Score', 'Ball', 'Балл')}</span>
                <span>{t('Action', 'Amal', 'Действие')}</span>
              </div>
              <ol>
                {visible.map((record) => {
                  const mock = record.mock
                  const writing = record.writing
                  const open = mock ? openMock === record.id : openWriting === record.id
                  const panelId = 'details-' + record.id
                  const duration = formatDuration(record.durationSec)
                  const unavailable = !mock && !writing && !record.analyze
                  const action = () => {
                    if (mock) setOpenMock(open ? null : record.id)
                    else if (writing) setOpenWriting(open ? null : record.id)
                    else openAnalysis(record)
                  }
                  return (
                    <li className="rs-item" key={record.id}>
                      <div className="rs-line">
                        <div className="rs-test">
                          <ResultIcon index={art[record.skill]} />
                          <div>
                            <details>
                              <summary>
                                {record.title}
                                {record.partial && <small> · {c('Partial')}</small>}
                              </summary>
                              <div className="rs-meta">
                                #{record.sequence} {record.id.startsWith('server-') && c('Synced')} · {record.exam}{' '}
                                · {c(record.skillLabel)} · {formatTime(record.completedAt)}{' '}
                                {duration && ' · ' + duration}
                                {record.stats.map((stat) => (
                                  <span key={stat.label}>
                                    {c(stat.label)} {stat.value}
                                  </span>
                                ))}
                              </div>
                            </details>
                            {unavailable && (
                              <small>
                                {c('Detailed answers are saved on the device where this test was taken.')}
                              </small>
                            )}
                          </div>
                        </div>
                        <time dateTime={new Date(record.completedAt).toISOString()}>
                          {formatDate(record.completedAt)}
                        </time>
                        <strong>
                          {record.score
                            ? record.score.value +
                              ' / ' +
                              (record.exam === 'IELTS' ? 9 : record.score.label === 'SAT score' ? 1600 : 800)
                            : c(
                                mock
                                  ? mock.complete
                                    ? 'Assessment pending'
                                    : 'In progress'
                                  : record.partial
                                    ? 'Not scored'
                                    : 'Practice',
                              )}
                        </strong>
                        <button
                          className="il-primary"
                          disabled={unavailable}
                          onClick={action}
                          aria-expanded={mock || writing ? open : undefined}
                          aria-controls={mock || writing ? panelId : undefined}
                        >
                          {writing ? t('Tasks', 'Topshiriqlar', 'Задания') : c(mock ? 'Sections' : 'Analyze')}
                          {mock || writing ? <ChevronDown /> : <ArrowRight />}
                        </button>
                      </div>
                      {writing && open && (
                        <div id={panelId}>
                          <WritingResultRow record={record} onAnalyze={setWritingEntry} />
                        </div>
                      )}
                      {mock && open && (
                        <div className="mr-mock-panel" id={panelId}>
                          <ol className="mr-mock-sections">
                            {mock.sections.map((section) => {
                              const SectionIcon = MOCK_SECTION_ICONS[section.key]
                              const analyze = section.analyze
                              return (
                                <li key={section.key} className={`mr-mock-section is-${section.state}`}>
                                  <span className="mr-mock-section-icon">
                                    <SectionIcon aria-hidden="true" />
                                  </span>
                                  <div className="mr-mock-section-copy">
                                    <strong>{section.title}</strong>
                                    <small>
                                      {section.state === 'scored'
                                        ? section.detail?.includes('/')
                                          ? `${section.detail} ${c('correct')}`
                                          : section.detail
                                        : section.state === 'pending'
                                          ? c('Assessment pending')
                                          : section.state === 'hidden'
                                            ? c('Completed · score after Speaking')
                                            : section.state === 'active'
                                              ? c('In progress')
                                              : c('Not taken yet')}
                                    </small>
                                  </div>
                                  <span className="mr-mock-section-band">
                                    {section.band ? (
                                      <>
                                        <b>{section.band}</b>
                                        <small>{c('Band')}</small>
                                      </>
                                    ) : section.state === 'hidden' ? (
                                      <Lock aria-label={c('Locked')} />
                                    ) : section.state === 'pending' ? (
                                      <CheckCircle2 aria-hidden="true" />
                                    ) : (
                                      <b className="is-empty">—</b>
                                    )}
                                  </span>
                                  <div className="mr-mock-section-actions">
                                    {analyze?.type === 'writing' && analyze.entries.length > 1 ? (
                                      analyze.entries.map((entry) => (
                                        <button
                                          key={entry.attemptKey}
                                          type="button"
                                          className="mr-mock-analyze"
                                          onClick={() => openMockSection(mock, analyze, entry)}
                                        >
                                          {entry.taskType === 'task1' ? 'Task 1' : 'Task 2'}
                                          <ChevronRight aria-hidden="true" />
                                        </button>
                                      ))
                                    ) : analyze ? (
                                      <button
                                        type="button"
                                        className="mr-mock-analyze"
                                        onClick={() => openMockSection(mock, analyze)}
                                      >
                                        <UiText text="Analyze" />
                                        <ChevronRight aria-hidden="true" />
                                      </button>
                                    ) : null}
                                  </div>
                                </li>
                              )
                            })}
                          </ol>
                          <div className="mr-mock-footer">
                            <small>
                              {c(
                                mock.complete
                                  ? 'Overall band = the average of the four section bands, rounded to the nearest half band.'
                                  : mock.mode === 'exam'
                                    ? 'Exam mode: section scores are revealed after Speaking.'
                                    : 'Practice mode: each section shows its band as soon as you finish it.',
                              )}
                            </small>
                            <button type="button" className="mr-button" onClick={() => openMockReport(mock)}>
                              {mock.complete ? (
                                <>
                                  <Trophy aria-hidden="true" /> <UiText text="Full report" />
                                </>
                              ) : (
                                <>
                                  <PlayCircle aria-hidden="true" /> <UiText text="Continue mock" />
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ol>
            </>
          ) : (
            <div className="mr-empty">
              <span>
                <FileSearch aria-hidden="true" />
              </span>
              <p>{c(records.length ? 'No results match this view' : 'No results yet')}</p>
              <small>
                {c(
                  records.length
                    ? 'Try another skill or clear the search.'
                    : 'Finish an IELTS or SAT test and its result will appear here, ready to analyze.',
                )}
              </small>
              {records.length ? (
                <button
                  type="button"
                  className="mr-button"
                  onClick={() => {
                    setFilter('all')
                    setQuery('')
                  }}
                >
                  <UiText text="Show all results" />
                </button>
              ) : (
                <button type="button" className="mr-button primary" onClick={() => navigate(practicePath)}>
                  <UiText text="Browse tests" /> <ArrowUpRight aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {archivedReport
        ? (() => {
            const mock = getFullMockById(archivedReport.mockId)
            const saved = getFullMockResultGroups(userId).find(
              (group) =>
                group.archived &&
                group.mockId === archivedReport.mockId &&
                group.completedAt === archivedReport.completedAt,
            )
            if (!mock || !saved) return null
            return createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label={c('Saved full mock result')}
                className="fixed inset-0 z-[270] overflow-y-auto bg-white"
              >
                <FullMockResults
                  mock={mock}
                  results={saved.sections}
                  overall={saved.overallBand}
                  readOnly
                  onBack={() => setArchivedReport(null)}
                  onReview={(section) => {
                    const result = saved.sections[section.key]?.result
                    if (!section.launchPath || !result) return
                    setArchivedReport(null)
                    openMockSection(archivedReport, {
                      type: 'review',
                      path: section.launchPath,
                      result,
                      mockId: mock.id,
                      section: section.key,
                    })
                  }}
                />
              </div>,
              document.body,
            )
          })()
        : null}
    </div>
  )
}
