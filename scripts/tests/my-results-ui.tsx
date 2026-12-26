import assert from 'node:assert/strict'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import Profile from '@/pages/Profile'
import i18n from '@/i18n'
import { apiClient } from '@/lib/apiClient'
import { useAuthStore } from '@/store/authStore'
import type { AuthUser } from '@/types/platform'
import type { TestResult } from '@/types/ieltsTypes'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import { saveReadingAnalysisHistory } from '@/utils/readingAnalysisStorage'
import { saveWritingAnalysis } from '@/utils/writingAnalysisStorage'
import { getSATReviewTests, getSATSectionTest, isSATTestComplete } from '@/features/sat/catalog'
import { createSATAttempt } from '@/features/sat/practiceTest4'
import { saveSATAttempt } from '@/features/sat/attemptStorage'
import { getResultsHistory } from '@/utils/resultsHistory'
import { accountStorageFor } from '@/utils/accountStorage'
import { getFullMockCatalog, getFullMockAttempts, retakeFullMock, saveFullMockSectionResult } from '@/utils/ieltsMockCatalog'
import type { WritingEvaluation } from '@/services/geminiAI'

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location">{`${location.pathname}${location.search}`}|{(location.state as { result?: TestResult } | null)?.result?.date ?? ''}</output>
}

export async function run() {
  await i18n.changeLanguage('en')
  localStorage.clear()
  const container = document.getElementById('root')!
  const root = createRoot(container)
  const user: AuthUser = { id: 'results-owner', email: 'results-owner@example.test', fullName: 'Results Owner', role: 'USER', premium: false, xp: 0, level: 1, currentStreak: 0, onboardingCompleted: true }
  const originalGet = apiClient.get
  apiClient.get = (async () => { throw new Error('offline') }) as typeof apiClient.get
  useAuthStore.setState({ user })

  try {
    const reading = resolveIeltsTestById('ielts-listening-3')!
    const answers = Object.fromEntries(reading.sections.flatMap((section) => section.questions.map((question) => [question.id, question.correctAnswer])))
    const result: TestResult = {
      testId: reading.id, date: '2026-09-02T09:00:00.000Z', score: 8.5, correctAnswers: 36, totalQuestions: 40, timeSpent: 1850, answers,
    }
    saveReadingAnalysisHistory({
      userId: user.id, attemptKey: `${reading.id}-${result.date}`, savedAt: result.date, testId: reading.id, testTitle: reading.title,
      score: 8.5, bandScore: 8.5, isPartial: false, accuracy: 90, correctAnswers: 36, totalQuestions: 40, incorrectAnswers: 3,
      skippedAnswers: 1, timeSpent: 1850, sectionSummaries: [], focusAreas: [], incorrectQuestions: [], questionResults: [], resultPayload: result,
    })

    const evaluation = {
      overallBand: 6.5, taskAchievement: 6, coherenceCohesion: 7, lexicalResource: 6.5, grammaticalRange: 6.5,
      summary: 'Clear position.', strengths: [], improvements: [], errors: [], correctedVersion: '',
    } as unknown as WritingEvaluation
    saveWritingAnalysis(user.id, 'writing-test-1', 'Test 1', 'task2', 268, 2400, true, 'Essay', evaluation)

    const sat = getSATReviewTests().find((test) => isSATTestComplete(test) && test.modules.length === 4)!
    const startedAt = new Date('2026-08-15T08:00:00.000Z').getTime()
    // Older installations retained submitted results only in the active slot.
    accountStorageFor(user.id).setItem(`profai:sat:${sat.id}:attempt:v1`, JSON.stringify({
      version: 1, attemptId: `${sat.id}-${startedAt}`, testId: sat.id, mode: 'exam' as never, status: 'submitted',
      currentModuleIndex: 3, currentQuestionIndex: 0, answers: {}, flagged: [], notes: {}, highlights: {},
      startedAt, updatedAt: startedAt + 7_000_000, submittedAt: startedAt + 7_000_000, moduleStartedAt: {}, moduleDeadlines: {},
    }))

    await act(async () => root.render(
      <MemoryRouter initialEntries={['/profile']}>
        <Routes>
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    ))

    const text = () => container.textContent ?? ''
    assert.ok(text().includes('Every result.'), 'My Results hero renders')
    assert.ok(!container.querySelector('.recharts-wrapper'), 'Charts are no longer rendered')
    const rows = () => [...container.querySelectorAll('.mr-row')]
    assert.equal(rows().length, 3, 'Reading, Writing and SAT results are listed')
    assert.deepEqual(rows().map((row) => row.querySelector('.mr-seq')?.textContent), ['#3', '#2', '#1'], 'Newest first with chronological numbering')
    assert.ok(rows()[1].textContent?.includes('8.5') && rows()[1].textContent?.includes('36/40'), 'Listening band and correct answers are shown')
    assert.ok(rows()[2].textContent?.includes('SAT score'), 'Full SAT shows its 1600-scale score')
    console.log('PASS: chronological IELTS + SAT record without charts')

    const sortButton = container.querySelector<HTMLButtonElement>('.mr-sort')!
    await act(async () => sortButton.click())
    assert.deepEqual(rows().map((row) => row.querySelector('.mr-seq')?.textContent), ['#1', '#2', '#3'], 'Oldest-first ordering')

    assert.equal(container.querySelectorAll('.mr-filters > .mr-filter').length, 9, 'All nine result categories are visible immediately')
    for (const [key, label] of [['sat-math', 'SAT Math'], ['sat-reading-writing', 'SAT English'], ['sat-mock', 'SAT Full mocks']]) {
      assert.equal(container.querySelector(`[data-result-filter="${key}"] .mr-filter-copy strong`)?.textContent, label)
    }
    assert.equal(container.querySelector('[data-exam-filter="sat"]'), null, 'The combined Digital SAT card is replaced by its three categories')
    assert.equal(container.querySelectorAll('.mr-filters > .mr-filter.mr-glass').length, 9, 'Every category keeps the original silver glass card design')
    assert.equal(container.querySelector('.mr-result-filters, .mr-exam-switch, .mr-skill-choices'), null, 'The grouped results redesign is removed')
    const listeningFilter = container.querySelector<HTMLButtonElement>('[data-result-filter="listening"]')!
    await act(async () => listeningFilter.click())
    assert.equal(rows().length, 1, 'The restored Listening card isolates its results')
    assert.equal(container.querySelector('[data-result-filter="sat-reading-writing"] .mr-filter-meta > b')?.textContent, '0', 'An empty SAT subject remains available')
    await act(async () => container.querySelector<HTMLButtonElement>('[data-result-filter="sat-reading-writing"]')!.click())
    assert.equal(rows().length, 0, 'An empty SAT English filter does not show unrelated results')
    assert.equal(container.querySelectorAll('.mr-filter').length, 9, 'An empty category keeps all filters available')
    const satFilter = container.querySelector<HTMLButtonElement>('[data-result-filter="sat-mock"]')!
    await act(async () => satFilter.click())
    assert.equal(rows().length, 1, 'SAT filter isolates SAT results')
    assert.ok(container.querySelector('#mr-list-title')?.textContent?.startsWith('SAT'))
    await act(async () => rows()[0].querySelector<HTMLButtonElement>('.mr-analyze')!.click())
    assert.ok(container.querySelector('[data-testid="location"]')?.textContent?.startsWith(`/sat/results/${encodeURIComponent(`${sat.id}-${startedAt}`)}`), 'SAT Analyze opens the exact attempt review without the retired lab')
    console.log('PASS: sorting, filtering and SAT analyze link')

    await act(async () => root.render(
      <MemoryRouter key="listening" initialEntries={['/profile']}>
        <Routes>
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    ))
    const listeningRow = rows().find((row) => row.textContent?.includes('Listening'))!
    await act(async () => listeningRow.querySelector<HTMLButtonElement>('.mr-analyze')!.click())
    assert.equal(container.querySelector('[data-testid="location"]')?.textContent, `/results/${reading.id}|${result.date}`, 'IELTS Analyze opens that attempt result')

    await act(async () => root.render(
      <MemoryRouter key="writing" initialEntries={['/profile']}>
        <Routes><Route path="/profile" element={<Profile />} /></Routes>
      </MemoryRouter>,
    ))
    const writingRow = rows().find((row) => row.textContent?.includes('Writing'))!
    assert.ok(writingRow.textContent?.includes('6.5'), 'Writing band is shown in the result list')
    assert.equal(writingRow.querySelector('.mr-stats')?.textContent, '', 'Detailed Writing metrics stay in Analyze')
    await act(async () => writingRow.querySelector<HTMLButtonElement>('.mr-analyze')!.click())
    const writingReview = container.querySelector('.writing-review-page')!
    assert.ok(writingReview, 'Writing Analyze opens the saved review page')
    assert.equal(writingReview.querySelector('.wr-annotated')?.textContent, 'Essay', 'The saved original response is preserved')
    assert.equal(writingReview.querySelector('.writing-review-heading strong')?.textContent, '6.5', 'The saved band is preserved')
    assert.equal(writingReview.querySelector('.wr-word-count strong')?.textContent, '268', 'Analyze shows the original word count')
    assert.equal(writingReview.querySelector('[role="dialog"]'), null, 'Writing review uses the workspace without a modal')
    await act(async () => writingReview.querySelector<HTMLButtonElement>('.wr-breadcrumbs button')!.click())
    assert.ok(container.querySelector('.my-results'), 'Back returns to the result list')
    console.log('PASS: IELTS Listening and Writing analyze actions')

    for (const section of ['math', 'reading-writing'] as const) {
      const paper = getSATSectionTest(3, section)
      const attempt = createSATAttempt(paper.id, paper.modules, 'practice')
      attempt.status = 'submitted'
      attempt.submittedAt = Date.now()
      saveSATAttempt(attempt)
    }
    await act(async () => root.render(
      <MemoryRouter key="subject-filters" initialEntries={['/profile']}>
        <Routes><Route path="/profile" element={<Profile />} /></Routes>
      </MemoryRouter>,
    ))
    assert.equal(container.querySelectorAll('.mr-filters > .mr-filter').length, 9, 'All categories remain directly available after saving SAT subjects')
    assert.equal(container.querySelector('[data-result-filter="sat-mock"] .mr-filter-meta > b')?.textContent, '1', 'SAT Full mocks excludes the two standalone subjects from its count')
    for (const [key, label, scale] of [['sat-math', 'Math', 'Math'], ['sat-reading-writing', 'Reading & Writing', 'R&W'], ['sat-mock', 'Full test', 'SAT score']]) {
      const button = container.querySelector<HTMLButtonElement>(`[data-result-filter="${key}"]`)!
      await act(async () => button.click())
      assert.equal(button.getAttribute('aria-pressed'), 'true')
      assert.equal(container.querySelectorAll('.mr-filter[aria-pressed="true"]').length, 1, 'Only the chosen result category is active')
      assert.equal(container.querySelectorAll('.mr-filter').length, 9, 'Switching categories keeps every subject visible')
      assert.equal(rows().length, 1, `${label} filter excludes other SAT and IELTS results`)
      assert.ok(rows()[0].textContent?.includes(label) && rows()[0].textContent?.includes(scale))
    }
    const allButton = container.querySelector<HTMLButtonElement>('.mr-all-results')!
    await act(async () => allButton.click())
    assert.equal(rows().length, 5, 'All results restores both exams and all SAT subjects')
    const remote = getResultsHistory(user.id, [], [
      ['math', 'SAT_MATH', 800], ['rw', 'SAT_READING_WRITING', 800], ['mock', 'SAT_OVERALL', 1600],
    ].map(([id, skill, maxScore]) => ({ id: String(id), test: { category: 'SAT', title: `Remote ${id}` }, completedAt: '2026-11-01', percentage: 60, assessment: { sourceKey: `remote-${id}`, skill: String(skill), score: 600, maxScore: Number(maxScore) } })) as never).filter(record => record.id.startsWith('server-'))
    assert.deepEqual(remote.map(record => record.satSection), ['math', 'reading-writing', 'full'], 'Synced results use their assessment subject, even without a subject in the title')
    console.log('PASS: nine visible result categories, separate SAT Math, English and Full mocks, and synced subject metadata')

    const mock = getFullMockCatalog().find(mock => mock.fullyReady)!
    await act(async () => {
      for (const section of mock.sections) saveFullMockSectionResult(mock.id, section.key, { band: 7, testId: section.key, completedAt: '2026-10-24T10:00:00Z' })
      assert.equal(retakeFullMock(mock.id), true)
    })
    await act(async () => root.render(
      <MemoryRouter key="full-mock" initialEntries={['/profile']}>
        <Routes><Route path="/profile" element={<Profile />} /></Routes>
      </MemoryRouter>,
    ))
    const fullMockHistory = container.querySelector('.mr-mock-row')!
    assert.ok(fullMockHistory, 'Archived full mocks remain accessible in My Results')
    await act(async () => fullMockHistory.querySelector<HTMLButtonElement>('.mr-mock-toggle')!.click())
    const fullReport = [...fullMockHistory.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.includes('Full report'))!
    await act(async () => fullReport.click())
    assert.ok(document.querySelector('[aria-label="Saved full mock result"]')?.textContent?.includes('Your overall result.'))
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Saved full mock result"] nav button')!.click())
    assert.equal(document.querySelector('[aria-label="Saved full mock result"]'), null)
    assert.equal(getFullMockAttempts('different-account').length, 0, 'Full mock results stay account scoped')
    console.log('PASS: archived full mock review is accessible from My Results and stays account scoped')
  } finally {
    await act(async () => root.unmount())
    apiClient.get = originalGet
    localStorage.clear()
    useAuthStore.setState({ user: null })
  }
}
