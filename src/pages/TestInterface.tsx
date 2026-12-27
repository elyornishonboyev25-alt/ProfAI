import { useCopy } from '@/i18n/interface'
import { hasIncompleteListeningRecording } from '@/data/listeningContentIntegrity'
import { findCambridgeIeltsSource } from '@/data/cambridgeIeltsTests'
import { presentCambridgeListeningTest } from '@/data/cambridgeListeningPresentation'
import { isRetiredCambridge1ReadingTest } from '@/data/cambridge1ReadingTests'
import AttemptEntryBoundary from '@/components/tests/AttemptEntryBoundary'
import { testReturnPath } from '@/utils/testNavigation'
import { accountStorageFor } from '@/utils/accountStorage'
import { resolveFullMockRouteState } from '@/utils/fullMockRouteState'
import { saveIeltsObjectiveAttempt } from '@/utils/saveIeltsObjectiveAttempt'
import { reportCompletedExam } from '@/features/billing/ExperienceFeedback'
import FullMockSectionGate from '@/components/ielts/FullMockSectionGate'
import { readActiveTestPaper } from '@/utils/activeTestPaper'
import UiText from '@/components/common/UiText'
import BrandPageLoader from '@/components/common/BrandPageLoader'
import { useAuthStore } from '@/store/authStore'
import { useToastStore } from '@/store/toastStore'
import { useListeningStartAccess } from '@/features/billing/useListeningStartAccess'
import { syncIeltsClassResult } from '@/features/learningCenter/ieltsResultSync'
import { Navigate, useParams, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect, useMemo } from 'react'
import { ArrowLeft, Clock3 } from 'lucide-react'
import { generateRandomReadingTest, mockReadingTests } from '../data/ieltsReadingPassages'
import { mockListeningTests } from '../data/listeningPassages'
import { fullReadingTest } from '../data/fullReadingTest'
import { fullReadingTest2 } from '../data/fullReadingTest2'
import { fullReadingTest3 } from '../data/fullReadingTest3'
import { fullReadingTest4 } from '../data/fullReadingTest4'
import { fullReadingTest5 } from '../data/fullReadingTest5'
import { fullReadingTest6 } from '../data/fullReadingTest6'
import { fullReadingTest7 } from '../data/fullReadingTest7'
import { fullReadingTest8 } from '../data/fullReadingTest8'
import { fullReadingTest9 } from '../data/fullReadingTest9'
import { fullReadingTest10 } from '../data/fullReadingTest10'
import { readingFullTests23to30 } from '../data/readingFullTests23to30'
import IELTSReadingInterface from '../components/IELTSReadingInterface'
import { IELTSTest, TestResult } from '../types/ieltsTypes'
import {
  isAvailableIeltsTrackTest,
  isIeltsTrackCatalogTest,
  withReadingCatalogTitle,
} from '@/utils/ieltsTrackCatalog'
import { resolveGeneratedTrackTest } from '@/utils/generatedIeltsTests'
import { resolveIeltsTestById } from '@/utils/ieltsTestCatalog'
import { saveReviewState } from '@/utils/resultsReviewState'
import { fullMockAfterSection, fullMockLaunchState, getFullMockPendingSection, getFullMockSectionRedirect, saveFullMockSectionResult, type MockSectionKey } from '@/utils/ieltsMockCatalog'

type TestLaunchPreset = {
  setupOnly?: boolean
  mode: 'practice' | 'simulation' | 'full-test'
  partIndex?: number
  durationMinutes?: number
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export default function TestInterface() {
  const { type, id } = useParams()
  const state = useLocation().state as { reviewPayload?: { result?: TestResult } } | null
  if (type === 'reading' && isRetiredCambridge1ReadingTest(id) && !state?.reviewPayload?.result) {
    return <Navigate replace to="/ielts/reading/tests" />
  }
  return <AttemptEntryBoundary exam="IELTS"><FullMockSectionGate><TestInterfaceContent /></FullMockSectionGate></AttemptEntryBoundary>
}

function TestInterfaceContent() {
  const { c: uiCopy } = useCopy()
  const { type, id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const owner = useAuthStore(state => state.user?.id ?? 'guest')
  const routeState = (resolveFullMockRouteState(location) as {
    reviewPayload?: {
      result: TestResult
      showCorrectAnswers?: boolean
      initialQuestionId?: string
    }
    sourceTest?: IELTSTest
    fromResults?: boolean
    returnTo?: string
    resultBackTo?: string
    fullMockReview?: { mockId: string; completedAt: string }
    entry?: string
    from?: string
    catalogFilter?: string
    catalogSkill?: string
    launchPreset?: TestLaunchPreset
    mock?: { id: string; section: MockSectionKey }
  } | null) ?? null
  const reviewPayload = routeState?.reviewPayload
  const sourceTest = routeState?.sourceTest
  const mockContext = routeState?.mock
  const reviewFromResults = Boolean(routeState?.fromResults && reviewPayload?.result)
  const isReviewLaunch = Boolean(reviewPayload?.result)
  const fromMockFlow = routeState?.entry === 'mock-ielts'
  const listeningAccess = useListeningStartAccess(
    (type === 'reading' || type === 'listening') && id && !isReviewLaunch
      ? mockContext?.id ? `mock:ielts:${mockContext.id}` : `test:${type}:${id}`
      : null,
    mockContext?.id ? 'mock' : 'test',
  )
  const mockFrom = routeState?.from ?? 'tests'
  const [testData, setTestData] = useState<IELTSTest | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadedRoute, setLoadedRoute] = useState('')
  const trackType = type === 'reading' || type === 'listening' ? type : null
  const launchPreset = useMemo(() => {
    const statePreset = routeState?.launchPreset
    const params = new URLSearchParams(location.search)
    const modeCandidate = params.get('mode')
    const partCandidate = params.get('part')
    const minutesCandidate = params.get('minutes')

    const mode =
      modeCandidate === 'practice' || modeCandidate === 'simulation' || modeCandidate === 'full-test'
        ? modeCandidate
        : statePreset?.mode
    const partIndex =
      partCandidate && Number.isFinite(Number(partCandidate))
        ? clamp(Math.round(Number(partCandidate)), 1, 4)
        : statePreset?.partIndex
    const durationMinutes =
      minutesCandidate && Number.isFinite(Number(minutesCandidate))
        ? clamp(Math.round(Number(minutesCandidate)), 5, 180)
        : statePreset?.durationMinutes

    if (!mode && !partIndex && !durationMinutes) return null
    return {
      mode: mode ?? (trackType === 'listening' ? 'full-test' : 'simulation'),
      partIndex,
      durationMinutes,
      setupOnly: statePreset?.setupOnly === true,
    } as TestLaunchPreset
  }, [location.search, routeState?.launchPreset, trackType])

  const catalogTrackTest = useMemo(() => {
    if (!trackType || !id) return false
    return isIeltsTrackCatalogTest(trackType, id)
  }, [id, trackType])

  const trackTestComingSoon = useMemo(() => {
    if (isReviewLaunch) return false
    if (!trackType || !id || !catalogTrackTest) return false
    return !isAvailableIeltsTrackTest(trackType, id)
  }, [catalogTrackTest, id, isReviewLaunch, trackType])

  useEffect(() => {
    setLoading(true)
    setLoadedRoute(`${type}:${id}`)
    let foundTest: IELTSTest | undefined | null

    if (!id) {
      setLoading(false)
      setTestData(null)
      return
    }
    if (trackTestComingSoon) {
      setTestData(null)
      setLoading(false)
      return
    }

    if (!isReviewLaunch) {
      const key = `ielts_test_session_${id}${mockContext?.id ? `:mock:${mockContext.id}` : ''}`
      const randomSession = id === 'random' ? accountStorageFor(owner).getItem('ielts_test_route_reading_random') : null
      const saved = readActiveTestPaper<IELTSTest>(randomSession ?? key, owner)
      if (saved && (saved.id === id || id === 'random')) {
        setTestData(withReadingCatalogTitle(presentCambridgeListeningTest(saved)))
        setLoading(false)
        return
      }
    }

    // Full Mock review can arrive without a sourceTest snapshot. Resolve the
    // saved paper before loading a replacement that reuses the public slot.
    if (type === 'listening' && reviewPayload?.result) {
      const savedPaper = resolveIeltsTestById(id, reviewPayload.result)
      if (savedPaper) {
        setTestData(savedPaper)
        setLoading(false)
        return
      }
    }

    if (sourceTest?.id === id) {
      setTestData(withReadingCatalogTitle(type === 'listening' || (type === 'reading' && isReviewLaunch) ? resolveIeltsTestById(id, reviewPayload?.result) ?? sourceTest : sourceTest))
      setLoading(false)
      return
    }


    if (type === 'reading') {
      if (id === 'ielts-reading-full-vol1') {
        foundTest = fullReadingTest
      } else if (id === 'ielts-reading-full-vol2') {
        foundTest = fullReadingTest2
      } else if (id === 'ielts-reading-full-vol3' || id === 'ielts-reading-money-transfers') {
        foundTest = fullReadingTest3
      } else if (id === 'ielts-reading-full-vol4') {
        foundTest = fullReadingTest4
      } else if (id === 'ielts-reading-full-vol5') {
        foundTest = fullReadingTest5
      } else if (id === 'ielts-reading-full-vol6') {
        foundTest = fullReadingTest6
      } else if (id === 'ielts-reading-full-vol7') {
        foundTest = fullReadingTest7
      } else if (id === 'ielts-reading-full-vol8') {
        foundTest = fullReadingTest8
      } else if (id === 'ielts-reading-full-vol9') {
        foundTest = fullReadingTest9
      } else if (id === 'ielts-reading-full-vol10') {
        foundTest = fullReadingTest10
      } else if (readingFullTests23to30.some((test) => test.id === id)) {
        foundTest = readingFullTests23to30.find((test) => test.id === id)
      } else if (id === 'random') {
        foundTest = generateRandomReadingTest()
      } else {
        foundTest = resolveIeltsTestById(id, isReviewLaunch ? reviewPayload?.result : undefined)
          ?? mockReadingTests.find((test) => test.id === id)
      }
    } else if (type === 'listening') {
      foundTest = resolveIeltsTestById(id) ?? mockListeningTests.find((test) => test.id === id) ?? resolveGeneratedTrackTest('listening', id)
    }

    if (id === 'random' && foundTest) {
      try { accountStorageFor().setItem('ielts_test_route_reading_random', `ielts_test_session_${foundTest.id}`) } catch { /* Keep the current paper usable. */ }
    }
    setTestData(foundTest ? withReadingCatalogTitle(foundTest) : null)
    setLoading(false)
  }, [id, sourceTest, reviewPayload, trackTestComingSoon, type, isReviewLaunch, mockContext?.id, owner])

  const handleComplete = (results: unknown) => {
    // Inside a Full Mock, a section counts as done only when its test is actually
    // submitted — which is exactly here, in the completion handler.
    const result = results as TestResult
    // Retain the submitted answers before navigation unmounts the test and its
    // draft is cleared, even if rendering Results subsequently fails.
    if (testData && !isReviewLaunch) {
      saveReviewState(result.testId, { result, test: testData })
      saveIeltsObjectiveAttempt(testData, result, owner === 'guest' ? undefined : owner)
      if (!mockContext?.id && !result.isPartial && (type==='reading'||type==='listening')) reportCompletedExam(`test:${type}:${result.testId}`,testData.title)
    }
    if (!isReviewLaunch && useAuthStore.getState().user && testData && (type === 'reading' || type === 'listening')) {
      const assignmentId = new URLSearchParams(location.search).get('assignmentId') ?? undefined
      void syncIeltsClassResult(type, testData, result, assignmentId).catch((failure) => {
        if (assignmentId) useToastStore.getState().pushToast({ type: 'error', title: 'Class progress could not be saved', message: failure instanceof Error ? failure.message : 'Your result is available locally. Please try again when you are connected.' })
      })
    }
    if (mockContext?.id && trackType && !isReviewLaunch && !result.isPartial) {
      if (result.testId !== id || getFullMockSectionRedirect(mockContext.id, trackType, location.pathname)) return
      saveFullMockSectionResult(mockContext.id, trackType, {
        band: result.score, completedAt: result.date, testId: result.testId, result,
      })
      const after = fullMockAfterSection(mockContext.id, trackType, mockFrom)
      navigate(after.path, { replace: true, state: after.state })
      return
    }
    navigate(`/results/${(results as { testId?: string })?.testId || 'unknown'}`, {
      state: {
        result: results,
        test: testData,
        mock: mockContext,
        from: mockFrom,
        returnTo: routeState?.returnTo,
      },
    })
  }

  const handleExit = () => {
    if (reviewFromResults && reviewPayload?.result?.testId) {
      navigate(`/results/${reviewPayload.result.testId}`, {
        state: {
          result: reviewPayload.result,
          test: testData ?? sourceTest ?? undefined,
          mock: mockContext,
          from: mockFrom,
          returnTo: routeState?.resultBackTo,
        },
      })
      return
    }

    if (routeState?.returnTo) { navigate(testReturnPath(routeState, '/ielts'), { state: { fullMockReview: routeState.fullMockReview } }); return }

    if (mockContext?.id) {
      navigate(`/mock/ielts/${mockContext.id}`, { state: { from: mockFrom } })
      return
    }

    if (type === 'reading' || type === 'listening') {
      navigate(`/ielts/${type}/tests`, {
        state: fromMockFlow
          ? { entry: 'mock-ielts', from: mockFrom, catalogFilter: routeState?.catalogFilter, catalogSkill: routeState?.catalogSkill }
          : { entry: 'ielts-catalog', catalogFilter: routeState?.catalogFilter, catalogSkill: routeState?.catalogSkill },
      })
      return
    }
    navigate('/ielts')
  }

  const mockRedirect = mockContext?.id && trackType && !isReviewLaunch
    ? getFullMockSectionRedirect(mockContext.id, trackType, location.pathname) : null
  if (mockRedirect && mockContext) {
    const pending = getFullMockPendingSection(mockContext.id)
    return <Navigate to={mockRedirect} replace state={pending ? fullMockLaunchState(mockContext.id, pending.key, mockFrom) : { from: mockFrom }} />
  }

  if (loading || loadedRoute !== `${type}:${id}`) {
    return <BrandPageLoader compact label={uiCopy("Opening page")} />
  }

  if (trackTestComingSoon && !testData) {
    const label = trackType === 'reading' ? 'Reading' : 'Listening'
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(155deg,#fff_0%,#fff5f5_55%,#fffaf8_100%)] px-4">
        <div className="w-full max-w-2xl rounded-3xl border border-ivy-200 bg-white p-8 text-center shadow-[0_20px_46px_rgb(var(--ivy-primary-600-rgb)/0.16)]">
          <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <Clock3 className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-3xl font-black text-slate-900">{label} <UiText text={findCambridgeIeltsSource(id ?? '')?.status === 'needs-audio' ? 'Audio pending' : type === 'listening' && hasIncompleteListeningRecording(id ?? '') ? 'Test temporarily unavailable' : 'Test Coming Soon'} /></h1>
          <p className="mt-2 text-sm text-slate-600">
            {findCambridgeIeltsSource(id ?? '')?.status === 'needs-audio'
              ? <UiText text="The matching recording is not available yet. Choose another test." />
              : type === 'listening' && hasIncompleteListeningRecording(id ?? '')
              ? <UiText text="This recording is incomplete. The test will reopen after the full audio is restored." />
              : <UiText text="This test is currently in preview mode. Choose an available test from the catalog." />}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              onClick={handleExit}
              className="route-back-button"
            >
              <ArrowLeft className="h-4 w-4" />
              <UiText text={"Back to Catalog"} />
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!testData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(155deg,#fff_0%,#fff5f5_55%,#fffaf8_100%)] px-4">
        <div className="w-full max-w-xl rounded-3xl border border-ivy-200 bg-white p-8 text-center shadow-[0_20px_46px_rgb(var(--ivy-primary-600-rgb)/0.16)]">
          <h1 className="text-2xl font-black text-slate-900"><UiText text={"Test Not Found"} /></h1>
          <p className="mt-2 text-sm text-slate-600"><UiText text={"Requested test payload is not available right now."} /></p>
          <button
            onClick={handleExit}
            className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <UiText text={"Go Back"} />
          </button>
        </div>
      </div>
    )
  }

  if (type === 'reading') {
    return (
      <IELTSReadingInterface
        key={`${type}:${id}:${mockContext?.id ?? 'standalone'}:${isReviewLaunch ? 'review' : 'attempt'}`}
        test={testData}
        fullMockId={mockContext?.id}
        startAccess={isReviewLaunch ? undefined : listeningAccess}
        onComplete={handleComplete}
        onExit={handleExit}
        reviewPayload={reviewPayload}
        launchPreset={
          launchPreset
            ? {
                mode: launchPreset.mode === 'full-test' ? 'simulation' : launchPreset.mode,
                partIndex: launchPreset.partIndex,
                durationMinutes: launchPreset.durationMinutes,
                setupOnly: launchPreset.setupOnly,
              }
            : undefined
        }
      />
    )
  }
  if (type === 'listening') {
    // Listening now shares the polished Reading interface (same question rendering,
    // header, navigation) with an added non-controllable audio playlist.
    return (
      <IELTSReadingInterface
        key={`${type}:${id}:${mockContext?.id ?? 'standalone'}:${isReviewLaunch ? 'review' : 'attempt'}`}
        test={testData}
        fullMockId={mockContext?.id}
        startAccess={isReviewLaunch ? undefined : listeningAccess}
        onComplete={handleComplete}
        onExit={handleExit}
        reviewPayload={reviewPayload}
        launchPreset={
          launchPreset
            ? {
                mode: launchPreset.mode === 'full-test' ? 'simulation' : launchPreset.mode,
                partIndex: launchPreset.partIndex,
                durationMinutes: launchPreset.durationMinutes,
                setupOnly: launchPreset.setupOnly,
              }
            : undefined
        }
      />
    )
  }

  return <div><UiText text={"Unsupported Test Type"} /></div>
}
