import { isPremiumUser } from '@/utils/premiumAccess'
import { useAccountAccess } from '@/features/billing/useAccountAccess'
import { useBillingStore } from '@/features/billing/store'
import { storedPaperPath } from '@/utils/academicRoutes'
import '@/styles/study-density.css'
import StudySidebar from '@/components/layout/StudySidebar'
import { SidebarActive, isStudyDestination } from '@/components/layout/studyNavigation'
import { useHasWritingReport, useIsWritingReviewShell } from '@/hooks/useWritingReviewShell'
import { useCopy } from '@/i18n/interface'
import '@/styles/catalog-glass-finish.css'
import { useAccountDataSync } from '@/hooks/useAccountDataSync'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import ClassAssignmentContext from '@/features/learningCenter/ClassAssignmentContext'

import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import BrandPageLoader from '@/components/common/BrandPageLoader'

import { AnimatedBackground } from '@/components/AnimatedBackground'
import Footer from '@/components/Footer'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import OwnerRoute from '@/components/auth/OwnerRoute'
import AccountUsageBoundary from '@/components/auth/AccountUsageBoundary'
import { isPublicAccountRoute, tourPaths } from '@/utils/accountAccess'
import { isRetiredPagePath } from '../shared/retiredPages.mjs'
import PremiumRoute from '@/components/auth/PremiumRoute'
import SATBrowserExitGuard from '@/components/sat/SATBrowserExitGuard'
import BillingBoundary from '@/features/billing/BillingBoundary'
import BillingNotice from '@/features/billing/BillingNotice'
import '@/styles/launch.css'
import ExperienceFeedback from '@/features/billing/ExperienceFeedback'
import NovaReleaseAnnouncement from '@/features/productRelease/NovaReleaseAnnouncement'
import DecemberPredictionInvitation from '@/features/sat/DecemberPredictionInvitation'
import CompanionPrompts from '@/features/companion/CompanionPrompts'
import { useTelegramApp } from '@/hooks/useTelegramApp'
import { ToastViewport } from '@/components/common/ToastViewport'
import { XpNotification } from '@/components/common/XpNotification'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import WordLookupLayer from '@/components/vocab/WordLookupLayer'
import { sendHeartbeat } from '@/lib/speakingApi'
import { startLearningHeartbeat } from '@/lib/learningHeartbeat'
import { recordXpActivity, type XpActivitySource } from '@/lib/xpApi'
import { useAiAssistantStore } from '@/store/aiAssistantStore'
import { useAuthStore, type AuthState } from '@/store/authStore'
import { useCelebrationStore } from '@/store/celebrationStore'
import { useRegisterModalStore } from '@/store/registerModalStore'
import { addTrackedMinutes, routeToActivityKey } from '@/utils/weeklyPlanner'
import { startSiteTimeTracking } from '@/utils/siteTime'
import { lazyWithRetry as lazy } from '@/utils/lazyWithRetry'
import { useProfileIdentitySync } from '@/hooks/useProfileIdentitySync'
import ReportIssueModal from '@/components/support/ReportIssueModal'
import '@/styles/responsive-workspace.css'

const AchievementCelebration = lazy(() => import('@/components/achievements/AchievementCelebration'))
const TalkOverlay = lazy(() => import('@/components/ai/TalkOverlay'))
const NovaStudyDock = lazy(() => import('@/components/ai/NovaStudyDock'))

const Landing = lazy(() => import('@/pages/Landing'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const OwnerDashboard = lazy(() => import('@/pages/OwnerDashboard'))
const IeltsBandCalculator = lazy(() => import('@/pages/IeltsBandCalculator'))
const WelcomeBonus = lazy(() => import('@/pages/WelcomeBonus'))
const WelcomeFreeTest = lazy(() => import('@/pages/WelcomeFreeTest'))
const FreeToolsPage = lazy(() => import('@/pages/FreeToolsPage'))
const StartOnboarding = lazy(() => import('@/pages/StartOnboarding'))
const AboutIvyGoo = lazy(() => import('@/pages/AboutIvyGoo'))
const SAT = lazy(() => import('@/pages/SAT'))
const SATSection = lazy(() => import('@/pages/SATLibrary'))
const SATQuestionBankRun = lazy(() => import('@/pages/SATQuestionBankRun'))
const SATHardQuestions = lazy(() => import('@/pages/SATHardQuestions'))
const SATQuestionBank = lazy(() => import('@/pages/SATQuestionBank'))
const SATResultReview = lazy(() => import('@/pages/SATResultReview'))
const InProcessTests = lazy(() => import('@/pages/InProcessTests'))
const SATCalculator = lazy(() => import('@/pages/SATCalculator'))
const SATMockRun = lazy(() => import('@/pages/SATMockRun'))
const IELTS = lazy(() => import('@/pages/IELTS'))
const IELTSSection = lazy(() => import('@/pages/IELTSSection'))
const IELTSTestLibrary = lazy(() => import('@/pages/IELTSTestLibraryPremium'))
const Vocabulary = lazy(() => import('@/pages/Vocabulary'))
const VocabularyActivity = lazy(() => import('@/pages/VocabularyActivity'))
const ArticlesVocabulary = lazy(() => import('@/pages/ArticlesVocabulary'))
const MyWordsVocabulary = lazy(() => import('@/pages/MyWordsVocabulary'))
const SpeakerProfile = lazy(() => import('@/pages/SpeakerProfile'))
const PublicProfile = lazy(() => import('@/pages/PublicProfile'))
const Community = lazy(() => import('@/pages/Community'))
const MockIELTS = lazy(() => import('@/pages/MockIELTS'))
const MockIELTSRun = lazy(() => import('@/pages/MockIELTSRun'))
const MockSAT = lazy(() => import('@/pages/MockSAT'))
const IELTSCatalogAnalysis = lazy(() => import('@/pages/IELTSCatalogAnalysis'))
const TestInterface = lazy(() => import('@/pages/TestInterface'))
const Results = lazy(() => import('@/pages/Results'))
const ResultsReview = lazy(() => import('@/pages/ResultsReview'))
const SharedResult = lazy(() => import('@/pages/SharedResult'))
const Profile = lazy(() => import('@/pages/Profile'))
const AccountProfile = lazy(() => import('@/pages/AccountProfile'))
const Login = lazy(() => import('@/pages/Login'))
const Register = lazy(() => import('@/pages/Register'))
const Premium = lazy(() => import('@/pages/Premium'))
const Leaderboard = lazy(() => import('@/pages/Leaderboard'))
const IELTSWritingTest = lazy(() => import('@/pages/IELTSWritingTest'))
const IELTSSpeakingTest = lazy(() => import('@/pages/IELTSSpeakingTest'))
const TestRunner = lazy(() => import('@/pages/TestRunner'))
const Articles = lazy(() => import('@/pages/Articles'))
const ArticleReader = lazy(() => import('@/pages/ArticleReader'))
const SharedShadowing = lazy(() => import('@/pages/SharedShadowing'))
const ShadowingLab = lazy(() => import('@/pages/ShadowingLab'))
const Podcast = lazy(() => import('@/pages/Podcast'))
const Admission = lazy(() => import('@/pages/Admission'))
const StudyHub = lazy(() => import('@/pages/StudyHub'))
const AdmissionMatches = lazy(() => import('@/components/admission/UniversityMatcher'))
const AdmissionLessons = lazy(() => import('@/pages/AdmissionLessons'))
const AdmissionLesson = lazy(() => import('@/pages/AdmissionLesson'))
const AdmissionUniversities = lazy(() => import('@/pages/AdmissionUniversities'))
const AdmissionUniversity = lazy(() => import('@/pages/AdmissionUniversity'))
const AITutor = lazy(() => import('@/pages/AITutor'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const LearningCenterPortal = lazy(() => import('@/pages/LearningCenterPortal'))
const LearningCenterWorkspace = lazy(() => import('@/pages/LearningCenterWorkspace'))
const LearningCenterJoin = lazy(() => import('@/pages/LearningCenterJoin'))

function toDateISO(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function xpSourceForActivity(activityKey: ReturnType<typeof routeToActivityKey>): XpActivitySource | null {
  if (activityKey === 'vocabulary') return 'STUDY_VOCABULARY'
  if (activityKey === 'articles') return 'STUDY_ARTICLES'
  if (activityKey === 'podcast') return 'STUDY_PODCAST'
  if (activityKey === 'shadowing') return 'STUDY_SHADOWING'
  if (activityKey === 'admission') return 'STUDY_ADMISSION'
  return null
}

function RouteLoader() {
  const { c: uiCopy } = useCopy()
  return <BrandPageLoader compact label={uiCopy("Opening page")} />
}

function DeferredTalkOverlay() {
  const talkOpen = useAiAssistantStore((state) => state.talkOpen)
  const [hasLoaded, setHasLoaded] = useState(talkOpen)

  useEffect(() => {
    if (talkOpen) setHasLoaded(true)
  }, [talkOpen])

  if (!hasLoaded) return null

  return (
    <Suspense fallback={null}>
      <TalkOverlay />
    </Suspense>
  )
}

function DeferredRegisterModal() {
  const isOpen = useRegisterModalStore((state) => state.isOpen)
  const closeRegisterModal = useRegisterModalStore((state) => state.closeRegisterModal)
  const navigate = useNavigate()

  useEffect(() => {
    if (!isOpen) return
    closeRegisterModal()
    navigate('/register')
  }, [isOpen, closeRegisterModal, navigate])

  return null
}

function DeferredAchievementCelebration() {
  const current = useCelebrationStore((state) => state.current)

  if (!current) return null

  return (
    <Suspense fallback={null}>
      <AchievementCelebration />
    </Suspense>
  )
}

function AnimatedRoute({ children, dashboardEntrance = false }: { children: ReactNode; dashboardEntrance?: boolean }) {
  const location = useLocation()
  return (
    <div
      key={location.pathname}
      className={`arena-route h-full ${dashboardEntrance ? 'arena-route-dashboard' : ''}`}
    >
      {children}
    </div>
  )
}

function WorkspaceFrame({ isAiTutorMode, isVocabularyPracticeMode, children }: { isAiTutorMode: boolean; isVocabularyPracticeMode: boolean; children: ReactNode }) {
  return <div className="flex min-h-0 flex-1">
    <main className={`workspace-main min-w-0 w-full flex-1 overflow-x-clip ml-0 ${isAiTutorMode || isVocabularyPracticeMode ? 'flex min-h-0 flex-col' : ''}`}>
      {children}
    </main>
  </div>
}

function LegacySpeakingRedirect() {
  const { search } = useLocation()
  const legacy = new URLSearchParams(search).get('section')
  const mode = legacy === 'ai' || legacy === 'debate' || legacy === 'partner' || legacy === 'progress' ? legacy : 'people'
  return <Navigate to={mode === 'people' ? '/community' : `/community?mode=${mode}`} replace />
}

function App() {
  useCopy()
  const [reportOpen, setReportOpen] = useState(false)
  useEffect(() => {
    const openReport = () => setReportOpen(true)
    window.addEventListener('profai:report-issue', openReport)
    return () => window.removeEventListener('profai:report-issue', openReport)
  }, [])
  useProfileIdentitySync()
  const location = useLocation()
  const pathname = location.pathname
  const isWritingReview = useIsWritingReviewShell(pathname)
  const user = useAuthStore((state: AuthState) => state.user)
  const access = useAccountAccess()
  const paid = Boolean(user && access?.active && access.kind !== 'TRIAL')
  const accountData = useAccountDataSync(paid ? user?.id : undefined)
  useEffect(() => {
    if (!user?.id) return
    const refresh = () => { void useBillingStore.getState().refresh() }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [user?.id])
  const hydrated = useAuthStore((state: AuthState) => state.hydrated)
  const telegramBooting = useTelegramApp()
  const accessToken = useAuthStore((state: AuthState) => state.accessToken)
  const updateUserProgress = useAuthStore((state: AuthState) => state.updateUserProgress)
  const isExamModeActive = useAiAssistantStore((state) => state.isExamModeActive)

  const isGuestLanding = pathname === '/' && hydrated && !paid
  const isAuthPage = pathname === '/login' || pathname === '/register'
  const isLearningCenterMode = pathname === '/learning-center' || pathname.startsWith('/learning-center/')
  const isGuestDiagnostic = pathname === '/diagnostic'
  const isWelcome = pathname.startsWith('/welcome')
  const isGuestExperience = tourPaths.includes(pathname) || isGuestLanding || isGuestDiagnostic || ['/platform', '/about', '/privacy', '/terms'].includes(pathname) || pathname.startsWith('/tools/') || (!user && pathname === '/free-tools') || isWelcome
  const isVocabularyMode = pathname === '/vocabulary' || pathname.startsWith('/vocabulary/')
  const isLeaderboardMode = pathname === '/leaderboard'
  const isProfileStandalone = pathname === '/profile'
  const isStandaloneMode = pathname === '/account'
  const isIeltsMockMode = pathname === '/mock/ielts' || pathname.startsWith('/mock/ielts/')
  const isTrackMode =
    isStandaloneMode ||
    isVocabularyMode ||
    pathname === '/dashboard' ||
    pathname === '/practice' || pathname === '/explore' ||
    pathname === '/free-tools' ||
    (pathname === '/' && paid) ||
    pathname.startsWith('/mock') ||
    pathname === '/speaking-community' ||
    pathname.startsWith('/speaker/') ||
    pathname === '/community' ||
    pathname.startsWith('/u/') ||
    pathname.startsWith('/sat') ||
    pathname.startsWith('/ielts') ||
    pathname === '/shadowing-lab' ||
    pathname === '/podcast' ||
    (pathname === '/onboarding' || pathname === '/focus') ||
    pathname === '/diagnostic' ||
    pathname.startsWith('/articles') ||
    pathname.startsWith('/admission') ||
    pathname === '/ai-tutor' ||
    isLeaderboardMode
  const isSatTestRoute =
    (pathname === '/sat/hard-questions' && Boolean(new URLSearchParams(location.search).get('q'))) ||
    /^\/sat\/question-bank\/run\/[^/]+$/.test(pathname) ||
    /^\/mock\/sat(?:\/\d+)?$/.test(pathname) ||
    /^\/sat\/mock\/\d+\/run$/.test(pathname)
  const isCustomTestMode =
    /^\/tests\/[^/]+\/attempt$/.test(pathname) ||
    isSatTestRoute
  const isClassicTestMode = pathname.startsWith('/test/') || pathname.startsWith('/results/') || pathname.startsWith('/shared/')
  const isIeltsSkillTest = /^\/ielts\/(writing|speaking)\/test\//.test(pathname)
  const fullMockState = location.state as { mock?: { id?: string }; reviewPayload?: unknown } | null
  const isFullMockExam = /^\/mock\/ielts\/[^/]+$/.test(pathname) || (
    Boolean(fullMockState?.mock?.id || new URLSearchParams(location.search).get('mock')) && !fullMockState?.reviewPayload &&
    (/^\/test\/(listening|reading)\//.test(pathname) || /^\/ielts\/(writing|speaking)\/test\//.test(pathname))
  )
  const isTestMode = isCustomTestMode || isClassicTestMode || isIeltsSkillTest || isFullMockExam
  const isCommunityPeopleMode = pathname === '/community'
  const isLiveCommunityMode = pathname === '/community'

  const pathParts = pathname.split('/').filter(Boolean)
  const isSatLibrary = /^\/sat(?:\/(?:mocks|math|reading-writing|question-bank|hard-questions|in-process))?\/?$/.test(pathname)
  const isTestLibrary = /^\/ielts\/(?:tests|[^/]+\/tests)\/?$/.test(pathname)
  const preserveSelectionPage = pathname === '/podcast' || pathname === '/articles' || isSatLibrary || /^\/mock\/sat(?:\/\d+)?$/.test(pathname) || isTestLibrary
  const isFocusContentMode =
    isSatLibrary ||
    (pathname === '/onboarding' || pathname === '/focus') ||
    (pathname.startsWith('/ielts/') && !/^\/ielts\/(?:tests|(?:listening|reading|writing|speaking)\/tests)$/.test(pathname)) ||
    pathname.startsWith('/ielts/speaking/test/') ||
    pathname.startsWith('/ielts/writing/test/') ||
    (pathname.startsWith('/articles/') && pathParts.length > 1) ||
    (pathname.startsWith('/vocabulary/') && pathParts.length > 2) ||
    (pathname.startsWith('/admission/lessons/') && pathParts.length > 2) ||
    (pathname.startsWith('/admission/universities/') && pathParts.length > 2)

  const isPublicStandalone =
    isAuthPage ||
    isGuestExperience ||
    (isLearningCenterMode && !user) ||
    pathname === '/premium' ||
    pathname.startsWith('/shared/') ||
    pathname.startsWith('/speaker/')

  // The workspace shell is route-owned, not auth-owned. This keeps its geometry
  // stable if a request is refreshing the session or if a session expires while
  // the learner is already on a workspace page. Public and focused experiences
  // intentionally keep their standalone layouts.
  const isChallengeMap = /^\/sat\/hard-questions\/?$/.test(pathname) && !new URLSearchParams(location.search).get('q')
  const hasWritingReport = useHasWritingReport(pathname)
  const hasCrystalHeader = hasWritingReport || isLeaderboardMode || /^\/sat\/(in-process|calculator)\/?$/.test(pathname) || /^\/sat\/results\/[^/]+\/?$/.test(pathname) || /^\/results\/[^/]+\/?$/.test(pathname) || /^\/profile\/?$/.test(pathname) || isChallengeMap || (/^\/sat\/(mocks|question-bank)\/?$/.test(pathname) && !new URLSearchParams(location.search).get('review')) || isTestLibrary || /^\/dashboard\/?$/.test(pathname) || (pathname === '/' && paid)
  const sidebar = paid && !isExamModeActive && (hasWritingReport || (
    (!isTestMode || pathname.startsWith('/results/')) &&
    ((pathname === '/' && paid) || isStudyDestination(pathname))
  ))
  const practicePage = /^\/(practice|vocabulary|podcast|articles|shadowing-lab|ai-tutor|sat|ielts)(\/|$)/.test(pathname)
  const showStudyHeader =
    !isExamModeActive && !isTestMode && !isWelcome &&
    !hasCrystalHeader &&
    !isPublicStandalone &&
    (!isFocusContentMode || /^\/vocabulary\/my-words\/[^/]+\/?$/.test(pathname) || isSatLibrary || pathname.startsWith('/admission/universities/')) && !isIeltsMockMode
  const isAiTutorMode = pathname === '/ai-tutor'
  const isVocabularyPracticeMode = /^\/vocabulary\/(?:ielts\/[^/]+\/[^/]+\/[^/]+|sat\/[^/]+\/[^/]+|articles\/[^/]+|my-words\/[^/]+\/(?:flashcards|matching|quiz|typing))(?:\/(?:flashcards|matching|quiz|typing))?\/?$/.test(pathname)
  const showAmbientBackground = !hasCrystalHeader && !isTestMode && !isFocusContentMode && !isLiveCommunityMode && !isGuestDiagnostic

  useEffect(() => {
    if (!user?.id) return
    return startSiteTimeTracking(user.id)
  }, [user?.id])

  useEffect(() => {
    const activityKey = routeToActivityKey(pathname)
    if (!activityKey) return

    const intervalId = window.setInterval(() => {
      if (document.hidden) return
      addTrackedMinutes(user?.id, toDateISO(new Date()), activityKey, 1)
    }, 60000)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [pathname, user?.id])

  useEffect(() => {
    if (!user) return
    const source = xpSourceForActivity(routeToActivityKey(pathname))
    if (!source) return

    const intervalId = window.setInterval(() => {
      if (document.hidden) return
      const bucket = Math.floor(Date.now() / 300_000)
      void recordXpActivity({
        source,
        eventKey: `${pathname}:${bucket}`,
        durationSec: 300,
        metadata: { pathname, activeMinutes: 5 },
      }).then((reward) => {
        updateUserProgress({ xp: reward.totalXp, level: reward.level, currentStreak: reward.currentStreak })
      }).catch(() => {})
    }, 300_000)

    return () => window.clearInterval(intervalId)
  }, [pathname, updateUserProgress, user?.id])

  // Presence heartbeat — keeps "online now" / "last seen" accurate for the community.
  useEffect(() => {
    if (!user) return
    return startLearningHeartbeat(sendHeartbeat, reward => {
      if (useAuthStore.getState().user?.id !== user.id) return
      updateUserProgress({ xp: reward.totalXp, level: reward.level, currentStreak: reward.currentStreak })
    })
  }, [updateUserProgress, user?.id])

  // Persisted auth hydrates asynchronously. Rendering a route before that
  // completes briefly treats a signed-in learner as a guest, removes the
  // sidebar and expands the page to full width. Keep one neutral shell visible
  // until the session state is authoritative so that layout can never flash or
  // settle into the wrong mode.
  if (!hydrated || telegramBooting) {
    return (
      <div className="app-shell relative min-h-screen text-[#1E293B]">
        <AnimatedBackground />
        <div className="relative z-10 flex min-h-screen min-w-0 items-center justify-center">
          <BrandPageLoader fullscreen />
        </div>
      </div>
    )
  }

  // Resolve access before rendering navigation, loaders or private pages.
  if ((!user || !accessToken) && !isPublicAccountRoute(pathname)) {
    return <Navigate to="/login" replace state={{ from: { pathname, search: location.search, hash: location.hash } }} />
  }
  if (isAuthPage && user && accessToken) return <Navigate to={paid ? '/dashboard' : '/' + location.search + '#plans'} replace />
  if (!paid && !tourPaths.includes(pathname) && !['/platform','/', '/about', '/privacy', '/terms', '/login', '/register', '/premium'].includes(pathname)
    && !pathname.startsWith('/shared/') && !pathname.startsWith('/u/')) {
    return <Navigate to="/#plans" replace />
  }
  if (user && accessToken && (pathname === '/onboarding' || pathname === '/focus')) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <div data-warm-workspace={!isTestMode && !isExamModeActive ? "true" : undefined} data-material={isWritingReview || (!isTestMode && !isFocusContentMode && !isExamModeActive) ? 'silver-glass' : undefined} className={`app-shell ${isWritingReview ? 'app-shell-writing-review' : ''} relative min-h-screen text-[#1E293B] selection:bg-ivy-100 ${pathname === '/dashboard' || (pathname === '/' && paid) ? 'app-shell-dashboard' : ''} ${pathname === '/account' || isGuestLanding || tourPaths.includes(pathname) || pathname === '/about' ? 'app-shell-sticky-content' : ''} ${isAiTutorMode ? 'app-shell-ai-tutor' : ''} ${isCommunityPeopleMode ? 'app-shell-community-people' : ''}`}>
      {showAmbientBackground ? <AnimatedBackground /> : null}
      <ToastViewport />
      <XpNotification deferActivityRewards={isTestMode || isExamModeActive} />
      <BillingNotice />
      <ExperienceFeedback />
      <NovaReleaseAnnouncement enabled={accountData.ready && !!user && !isGuestExperience && pathname !== '/premium' && !isTestMode && !isExamModeActive && !isAuthPage && !isLearningCenterMode && pathname !== '/onboarding' && pathname !== '/focus' && !pathname.startsWith('/shared/')} />
      <DecemberPredictionInvitation enabled={accountData.ready && !!user && !isGuestExperience && pathname !== '/premium' && !isTestMode && !isExamModeActive && !isAuthPage && !isLearningCenterMode && pathname !== '/onboarding' && pathname !== '/focus' && !pathname.startsWith('/shared/')} />
      <CompanionPrompts enabled={!!user && !isGuestExperience && pathname !== '/premium' && !isAuthPage && !isTestMode && !isExamModeActive && !isLearningCenterMode && pathname !== '/onboarding' && pathname !== '/focus' && !pathname.startsWith('/shared/')} />
      <ClassAssignmentContext />
      <DeferredRegisterModal />
      <DeferredAchievementCelebration />
      {!isAuthPage && !isGuestExperience && !isLearningCenterMode ? <DeferredTalkOverlay /> : null}
      {!isTestMode ? (
        <>
          {!isExamModeActive && !isAuthPage && !isGuestExperience && !isLearningCenterMode && !hasCrystalHeader && pathname !== '/premium' ? <><Suspense fallback={null}><NovaStudyDock /></Suspense></> : null}
          {!isLearningCenterMode ? <WordLookupLayer /> : null}
        </>
      ) : null}

      <SidebarActive.Provider value={sidebar}>
      <div data-study-layout={sidebar || undefined} className={`relative z-10 flex min-h-screen flex-col ${isAiTutorMode || isVocabularyPracticeMode ? 'h-dvh overflow-hidden' : ''}`}>
        {sidebar && <StudySidebar />}
        {!sidebar && showStudyHeader && <div className="ivyCrystal study-top"><CrystalHeader exploring={!practicePage} library={practicePage} /></div>}
        <WorkspaceFrame isAiTutorMode={isAiTutorMode} isVocabularyPracticeMode={isVocabularyPracticeMode}>
            <div
              className={`flex flex-col ${isFullMockExam && !isWritingReview ? 'full-mock-exam-shell' : ''} ${isAiTutorMode || isVocabularyPracticeMode
                ? 'min-h-0 flex-1 overflow-hidden'
                : isTestMode
                  ? location.pathname.startsWith('/results/')
                    ? 'min-h-full min-h-screen overflow-y-auto'
                    : isFullMockExam ? 'min-h-full min-h-screen' : 'min-h-full min-h-[calc(100vh-80px)]'
                  : sidebar || showStudyHeader ? 'min-h-0' : 'min-h-full min-h-screen'
              }`}
            >
              {/* Catalog tabs and setup choices update the URL without remounting a healthy page. */}
              <ErrorBoundary key={`${user?.id ?? 'guest'}:${preserveSelectionPage ? pathname : location.key}`} resetKey={accountData.revision}>
                <Suspense fallback={<RouteLoader />}>
                    <BillingBoundary>{!accountData.ready ? <RouteLoader /> : <Routes location={{ ...location, pathname: storedPaperPath(location.pathname) }}>
                      <Route path="/" element={<AnimatedRoute dashboardEntrance={paid}>{paid ? <Dashboard /> : <Landing />}</AnimatedRoute>} />
                      <Route path="/diagnostic" element={<Navigate to="/register" replace />} />
                      <Route path="/practice" element={<AnimatedRoute><StudyHub /></AnimatedRoute>} />
                      <Route path="/explore" element={<AnimatedRoute><StudyHub explore /></AnimatedRoute>} />
                      <Route path="/dashboard" element={<AnimatedRoute dashboardEntrance><Dashboard /></AnimatedRoute>} />
                      <Route path="/journey-plan" element={<Navigate to="/dashboard?view=plan" replace />} />
                      <Route path="/owner" element={<ProtectedRoute><OwnerRoute><AnimatedRoute><OwnerDashboard /></AnimatedRoute></OwnerRoute></ProtectedRoute>} />
                      <Route path="/partner" element={<Navigate to="/premium" replace />} />
                      <Route path="/platform" element={<Navigate replace to="/features" />} />
                      {tourPaths.map(path => <Route key={path} path={path} element={<AnimatedRoute><Landing /></AnimatedRoute>} />)}
                      <Route path="/about" element={<AnimatedRoute><Landing /></AnimatedRoute>} />
                      <Route path="/free-tools" element={<AnimatedRoute><FreeToolsPage /></AnimatedRoute>} />
                      <Route path="/tools/ielts-band" element={<IeltsBandCalculator />} />
                      <Route path="/tools/listening-band" element={<IeltsBandCalculator />} />
                      <Route path="/tools/reading-band" element={<IeltsBandCalculator />} />
                      <Route path="/welcome" element={<WelcomeBonus />} />
                      <Route path="/welcome/free" element={<WelcomeFreeTest />} />
                      <Route path="/welcome/setup" element={<StartOnboarding />} />
                      <Route path="/privacy" element={<AnimatedRoute><AboutIvyGoo focus="privacy" /></AnimatedRoute>} />
                      <Route path="/terms" element={<AnimatedRoute><AboutIvyGoo focus="terms" /></AnimatedRoute>} />
                      <Route path="/partners" element={<Navigate to="/premium" replace />} />
                      <Route
                        path="/academic-skills"
                        element={<Navigate to="/ielts" replace />}
                      />
                      <Route
                        path="/tests/:id/attempt"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <TestRunner />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/leaderboard" element={<AnimatedRoute><Leaderboard /></AnimatedRoute>} />
                      <Route
                        path="/mock/ielts"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <MockIELTS />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/mock/ielts/:mockId"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <MockIELTSRun />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/mock/sat"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <MockSAT />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/mock/sat/:mockId"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <MockSAT />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route path="/sat" element={<AnimatedRoute><SAT /></AnimatedRoute>} />
                      <Route path="/sat/question-bank/run/:setId" element={<SATQuestionBankRun />} />
                      <Route path="/sat/hard-questions" element={<AnimatedRoute><SATHardQuestions /></AnimatedRoute>} />
                      <Route path="/sat/question-bank" element={<AnimatedRoute><SATQuestionBank /></AnimatedRoute>} />
                      <Route path="/sat/results/:attemptId" element={<AnimatedRoute><SATResultReview /></AnimatedRoute>} />
                      <Route path="/sat/in-process" element={<AnimatedRoute><InProcessTests /></AnimatedRoute>} />
                      <Route path="/ielts/in-process" element={<Navigate to="/ielts/tests#in-process" replace />} />
                      <Route
                        path="/sat/mock/:mockId/run"
                        element={
                          <PremiumRoute>
                            <SATBrowserExitGuard><SATMockRun /></SATBrowserExitGuard>
                          </PremiumRoute>
                        }
                      />
                      <Route path="/sat/:section" element={<AnimatedRoute><SATSection /></AnimatedRoute>} />
                      <Route path="/sat/calculator" element={<AnimatedRoute><SATCalculator /></AnimatedRoute>} />
                      <Route path="/ielts/analysis/:section/:testId" element={<IELTSCatalogAnalysis />} />
                      <Route path="/ielts" element={<AnimatedRoute><IELTS /></AnimatedRoute>} />
                      <Route path="/ielts/tests" element={<AnimatedRoute><IELTSTestLibrary /></AnimatedRoute>} />
                      <Route path="/ielts/writing/tests" element={<AnimatedRoute><IELTSTestLibrary /></AnimatedRoute>} />
                      <Route path="/ielts/speaking/tests" element={<AnimatedRoute><IELTSTestLibrary /></AnimatedRoute>} />
                      <Route path="/ielts/speaking/test/:id" element={<AnimatedRoute><IELTSSpeakingTest /></AnimatedRoute>} />
                      <Route path="/ielts/writing/test/:id" element={<AnimatedRoute><IELTSWritingTest /></AnimatedRoute>} />
                      <Route path="/ielts/:section/tests" element={<AnimatedRoute><IELTSTestLibrary /></AnimatedRoute>} />
                      <Route path="/ielts/:section" element={<AnimatedRoute><IELTSSection /></AnimatedRoute>} />
                      <Route
                        path="/vocabulary"
                        element={
                          <AnimatedRoute>
                            <Vocabulary />
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/:track"
                        element={
                          <AnimatedRoute>
                            <Vocabulary />
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/ielts/:bookId/:testId/:sectionId"
                        element={<AnimatedRoute><VocabularyActivity /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/ielts/:bookId/:testId/:sectionId/:activity"
                        element={<AnimatedRoute><VocabularyActivity /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/sat/:packId/:sectionId"
                        element={<AnimatedRoute><VocabularyActivity /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/sat/:packId/:sectionId/:activity"
                        element={<AnimatedRoute><VocabularyActivity /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/articles"
                        element={<AnimatedRoute><ArticlesVocabulary /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/articles/:articleSlug"
                        element={<AnimatedRoute><VocabularyActivity /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/articles/:articleSlug/:activity"
                        element={<AnimatedRoute><VocabularyActivity /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/my-words"
                        element={<AnimatedRoute><MyWordsVocabulary /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/my-words/:wordsContext"
                        element={<AnimatedRoute><MyWordsVocabulary /></AnimatedRoute>}
                      />
                      <Route
                        path="/vocabulary/my-words/:wordsContext/:activity"
                        element={<AnimatedRoute><VocabularyActivity /></AnimatedRoute>}
                      />
                      <Route
                        path="/speaking-community"
                        element={
                          <AnimatedRoute><LegacySpeakingRedirect /></AnimatedRoute>
                        }
                      />
                      <Route
                        path="/speaker/:id"
                        element={
                          <AnimatedRoute>
                            <SpeakerProfile />
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/community"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <Community />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/u/:nickname"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <PublicProfile />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/test/:type/:id"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <TestInterface />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/results/:testId"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <Results />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/results/:testId/review"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <ResultsReview />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/shared/shadowing/:shareId" element={<AnimatedRoute><SharedShadowing /></AnimatedRoute>} />
                      <Route path="/shared/results/:shareId" element={<AnimatedRoute><SharedResult /></AnimatedRoute>} />
                      <Route
                        path="/profile"
                        element={
                          <AnimatedRoute>
                            <Profile />
                          </AnimatedRoute>
                        }
                      />

                      <Route
                        path="/account"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <AccountProfile />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route
                        path="/articles"
                        element={
                          <AnimatedRoute>
                            <Articles />
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/articles/:slug"
                        element={
                          <AnimatedRoute>
                            <ArticleReader />
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/shadowing-lab"
                        element={
                          <AnimatedRoute>
                            <ShadowingLab />
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/podcast"
                        element={
                          <AnimatedRoute>
                            <Podcast />
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/admission"
                        element={
                          <AnimatedRoute>
                            <Admission />
                          </AnimatedRoute>
                        }
                      />
                      <Route path="/admission/lessons" element={<AnimatedRoute><AdmissionLessons /></AnimatedRoute>} />
                      <Route path="/admission/lessons/:slug" element={<AnimatedRoute><AdmissionLesson /></AnimatedRoute>} />
                      <Route path="/admission/matches" element={<AnimatedRoute><AdmissionMatches /></AnimatedRoute>} />
                      <Route path="/admission/universities" element={<AnimatedRoute><AdmissionUniversities /></AnimatedRoute>} />
                      <Route path="/admission/shortlist" element={<AnimatedRoute><AdmissionUniversities shortlistOnly /></AnimatedRoute>} />
                      <Route path="/admission/universities/:slug" element={<AnimatedRoute><AdmissionUniversity /></AnimatedRoute>} />
                      <Route
                        path="/ai-tutor"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <AITutor />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/premium" element={<AnimatedRoute><Premium /></AnimatedRoute>} />
                      <Route path="/login" element={<AnimatedRoute><Login /></AnimatedRoute>} />
                      <Route path="/register" element={<AnimatedRoute><Register /></AnimatedRoute>} />
                      <Route path="/learning-center" element={<AnimatedRoute><LearningCenterPortal /></AnimatedRoute>} />
                      <Route path="/learning-center/join/:code" element={<ProtectedRoute><AnimatedRoute><LearningCenterJoin /></AnimatedRoute></ProtectedRoute>} />
                      <Route path="/learning-center/:workspaceSlug/*" element={<ProtectedRoute><AnimatedRoute><LearningCenterWorkspace /></AnimatedRoute></ProtectedRoute>} />
                      <Route
                        path="/onboarding"
                        element={
                          <ProtectedRoute>
                            <AnimatedRoute>
                              <Navigate to="/dashboard" replace />
                            </AnimatedRoute>
                          </ProtectedRoute>
                        }
                      />
                      <Route path="/focus" element={<ProtectedRoute><AnimatedRoute><Navigate to="/dashboard" replace /></AnimatedRoute></ProtectedRoute>} />
                      <Route path="/study-profile" element={<ProtectedRoute><AnimatedRoute><Navigate to="/account" replace /></AnimatedRoute></ProtectedRoute>} />
                      <Route path="*" element={<AnimatedRoute><NotFound /></AnimatedRoute>} />
                    </Routes>}</BillingBoundary>
                </Suspense>
              </ErrorBoundary>

              {!isAuthPage && !isGuestExperience && !isLearningCenterMode && !isTestMode && !isVocabularyMode && !isTrackMode && !isProfileStandalone && !isAiTutorMode && pathname !== '/premium' && (
                <div className="mt-14">
                  <Footer />
                </div>
              )}
            </div>
        </WorkspaceFrame>
      </div>
      </SidebarActive.Provider>
      <ReportIssueModal open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  )
}

export default function VerifiedApp() {
  const { pathname } = useLocation()
  const user = useAuthStore(state => state.user)
  useEffect(() => {
    const page = pathname === '/dashboard' || (pathname === '/' && isPremiumUser(user)) ? Dashboard
      : /^\/ielts\/(?:tests|(?:listening|reading|writing|speaking)\/tests)$/.test(pathname) ? IELTSTestLibrary
      : pathname === '/ielts' ? IELTS
      : /^\/sat\/(?:mocks|math|reading-writing)$/.test(pathname) ? SATSection
      : pathname.startsWith('/ielts/writing/test/') ? IELTSWritingTest
      : pathname.startsWith('/ielts/speaking/test/') ? IELTSSpeakingTest
      : /^\/test\/(reading|listening)\//.test(pathname) ? TestInterface
      : pathname === '/login' ? Login : pathname === '/register' ? Register
      : pathname === '/' ? Landing : null
    if (page) void page.preload().catch(() => { /* Route rendering handles import failures. */ })
  }, [pathname, user])

  // Old bookmarks go straight to the single results workspace, including nested URLs.
  if (/^\/(?:analyze-mistakes|sat\/mistakes)(?:\/|$)/i.test(pathname)) return <Navigate to="/profile" replace />
  // Retired pages stay 404 even before sign-in or device-access verification.
  if (isRetiredPagePath(pathname)) return <div className="app-shell relative min-h-screen"><Suspense fallback={<RouteLoader />}><NotFound /></Suspense></div>
  // The Telegram wheel runs inside Telegram's Mini App frame, outside the account workspace.
  if (pathname === '/spin') return <Navigate to={user ? '/welcome' : '/register'} replace />
  return <AccountUsageBoundary><App /></AccountUsageBoundary>
}
