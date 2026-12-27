import { useIsWritingReviewShell } from '@/hooks/useWritingReviewShell'
import { useCopy } from '@/i18n/interface'
import '@/styles/catalog-glass-finish.css'
import { useAccountDataSync } from '@/hooks/useAccountDataSync'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { Navigate, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import ClassAssignmentContext from '@/features/learningCenter/ClassAssignmentContext'

import MobileBottomNav from '@/components/layout/MobileBottomNav'
import LanguageSelector from '@/components/layout/LanguageSelector'
import BrandPageLoader from '@/components/common/BrandPageLoader'
import { Sidebar } from '@/components/layout/Sidebar'
import { AnimatedBackground } from '@/components/AnimatedBackground'
import Footer from '@/components/Footer'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import OwnerRoute from '@/components/auth/OwnerRoute'
import AccountUsageBoundary from '@/components/auth/AccountUsageBoundary'
import { isPublicAccountRoute } from '@/utils/accountAccess'
import { isRetiredPagePath } from '../shared/retiredPages.mjs'
import PremiumRoute from '@/components/auth/PremiumRoute'
import SATBrowserExitGuard from '@/components/sat/SATBrowserExitGuard'
import BillingBoundary from '@/features/billing/BillingBoundary'
import BillingNotice from '@/features/billing/BillingNotice'
import ExperienceFeedback from '@/features/billing/ExperienceFeedback'
import NovaReleaseAnnouncement from '@/features/productRelease/NovaReleaseAnnouncement'
import DecemberPredictionInvitation from '@/features/sat/DecemberPredictionInvitation'
import CompanionPrompts from '@/features/companion/CompanionPrompts'
import { useTelegramApp } from '@/hooks/useTelegramApp'
import PremiumOnly from '@/components/premium/PremiumOnly'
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
const StartOnboarding = lazy(() => import('@/pages/StartOnboarding'))
const AboutIvyGoo = lazy(() => import('@/pages/AboutIvyGoo'))
const AcademicSkills = lazy(() => import('@/pages/AcademicSkills'))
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
const WritingLab = lazy(() => import('@/pages/WritingLab'))
const SpeakingLab = lazy(() => import('@/pages/SpeakingLab'))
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

function WorkspaceFrame({ showSidebar, isAiTutorMode, isVocabularyPracticeMode, children }: { showSidebar: boolean; isAiTutorMode: boolean; isVocabularyPracticeMode: boolean; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('profai-sidebar-collapsed') === 'true' } catch { return false }
  })
  const toggleSidebar = () => setCollapsed((previous) => {
    const next = !previous
    try { localStorage.setItem('profai-sidebar-collapsed', String(next)) } catch { /* Optional preference. */ }
    return next
  })

  return <div className="flex min-h-0 flex-1">
    {showSidebar ? <Sidebar collapsed={collapsed} onToggle={toggleSidebar} /> : null}
    <main className={`workspace-main min-w-0 w-full flex-1 overflow-x-clip ${showSidebar ? (collapsed ? 'lg:ml-[6.25rem]' : 'lg:ml-[18.75rem]') : 'ml-0'} ${isAiTutorMode || isVocabularyPracticeMode ? 'flex min-h-0 flex-col' : ''}`}>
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
  const { c: uiCopy } = useCopy()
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
  const accountData = useAccountDataSync(user?.id)
  const hydrated = useAuthStore((state: AuthState) => state.hydrated)
  const telegramBooting = useTelegramApp()
  const accessToken = useAuthStore((state: AuthState) => state.accessToken)
  const updateUserProgress = useAuthStore((state: AuthState) => state.updateUserProgress)
  const isExamModeActive = useAiAssistantStore((state) => state.isExamModeActive)

  const isGuestLanding = pathname === '/' && hydrated && !user
  const isAuthPage = pathname === '/login' || pathname === '/register'
  const isLearningCenterMode = pathname === '/learning-center' || pathname.startsWith('/learning-center/')
  const isClassWorkspaceMode = /^\/learning-center\/(?!join(?:\/|$))[^/]+(?:\/|$)/.test(pathname)
  const isGuestDiagnostic = pathname === '/diagnostic'
  const isWelcome = pathname.startsWith('/welcome')
  const isGuestExperience = isGuestLanding || isGuestDiagnostic || ['/about', '/privacy', '/terms'].includes(pathname) || pathname.startsWith('/tools/') || isWelcome
  const isVocabularyMode = pathname === '/vocabulary' || pathname.startsWith('/vocabulary/')
  const isLeaderboardMode = pathname === '/leaderboard'
  const isProfileStandalone = pathname === '/profile'
  const isStandaloneMode = pathname === '/account'
  const isIeltsMockMode = pathname === '/mock/ielts' || pathname.startsWith('/mock/ielts/')
  const isTrackMode =
    isStandaloneMode ||
    isVocabularyMode ||
    pathname === '/dashboard' ||
    (pathname === '/' && Boolean(user)) ||
    pathname.startsWith('/mock') ||
    pathname === '/academic-skills' ||
    pathname === '/speaking-community' ||
    pathname.startsWith('/speaker/') ||
    pathname === '/community' ||
    pathname.startsWith('/u/') ||
    pathname.startsWith('/sat') ||
    pathname.startsWith('/ielts') ||
    pathname === '/writing-lab' ||
    pathname === '/speaking-lab' ||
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
  const preserveSelectionPage = isSatLibrary || /^\/mock\/sat(?:\/\d+)?$/.test(pathname) || /^\/ielts\/(?:tests|(?:listening|reading|writing|speaking)\/tests)$/.test(pathname)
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
  const showSidebar =
    !isPublicStandalone &&
    !isClassWorkspaceMode &&
    (isWritingReview || (!isTestMode && (!isFocusContentMode || isSatLibrary) && !isIeltsMockMode))
  const isAiTutorMode = pathname === '/ai-tutor'
  const isVocabularyPracticeMode = /^\/vocabulary\/my-words\/?$/.test(pathname) || /^\/vocabulary\/(?:ielts\/[^/]+\/[^/]+\/[^/]+|sat\/[^/]+\/[^/]+|articles\/[^/]+|my-words\/[^/]+\/(?:flashcards|matching|quiz|typing))(?:\/(?:flashcards|matching|quiz|typing))?\/?$/.test(pathname)
  const showMobileNav =
    !isPublicStandalone &&
    !isClassWorkspaceMode &&
    (isWritingReview || (!isTestMode && (!isFocusContentMode || isSatLibrary) && !isIeltsMockMode)) &&
    pathname !== '/onboarding' && pathname !== '/focus' &&
    !isLiveCommunityMode
  const showAmbientBackground = !isTestMode && !isFocusContentMode && !isLiveCommunityMode && !isGuestDiagnostic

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
  if (user && accessToken && isAuthPage) return <Navigate to="/dashboard" replace />
  if (user && accessToken && (pathname === '/onboarding' || pathname === '/focus')) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <div data-material={isWritingReview || (!isTestMode && !isFocusContentMode && !isExamModeActive) ? 'silver-glass' : undefined} className={`app-shell ${isWritingReview ? 'app-shell-writing-review' : ''} relative min-h-screen text-[#1E293B] selection:bg-ivy-100 ${pathname === '/dashboard' || (pathname === '/' && user) ? 'app-shell-dashboard' : ''} ${pathname === '/account' || isGuestLanding ? 'app-shell-sticky-content' : ''} ${isAiTutorMode ? 'app-shell-ai-tutor' : ''} ${isCommunityPeopleMode ? 'app-shell-community-people' : ''}`}>
      {showAmbientBackground ? <AnimatedBackground /> : null}
      <ToastViewport />
      <XpNotification deferActivityRewards={isTestMode || isExamModeActive} />
      <BillingNotice />
      <ExperienceFeedback />
      <NovaReleaseAnnouncement enabled={accountData.ready && !!user && !isGuestExperience && pathname !== '/premium' && !isTestMode && !isExamModeActive && !isAuthPage && !isLearningCenterMode && pathname !== '/onboarding' && pathname !== '/focus' && !pathname.startsWith('/shared/')} />
      <DecemberPredictionInvitation enabled={accountData.ready && !!user && !isGuestExperience && pathname !== '/premium' && !isTestMode && !isExamModeActive && !isAuthPage && !isLearningCenterMode && pathname !== '/onboarding' && pathname !== '/focus' && !pathname.startsWith('/shared/')} />
      <CompanionPrompts enabled={!!user && !isGuestExperience && pathname !== '/premium' && !isAuthPage && !isTestMode && !isExamModeActive && !isLearningCenterMode && pathname !== '/onboarding' && pathname !== '/focus' && !pathname.startsWith('/shared/')} />
      <ClassAssignmentContext />
      {isAuthPage && <div className="liquid-auth-language glass-control"><LanguageSelector /></div>}
      <DeferredRegisterModal />
      <DeferredAchievementCelebration />
      {!isAuthPage && !isGuestExperience && !isLearningCenterMode ? <DeferredTalkOverlay /> : null}
      {!isTestMode ? (
        <>
          {!isExamModeActive && !isAuthPage && !isGuestExperience && !isLearningCenterMode && pathname !== '/premium' ? <><Suspense fallback={null}><NovaStudyDock /></Suspense></> : null}
          {!isLearningCenterMode ? <WordLookupLayer /> : null}
        </>
      ) : null}

      <div className={`relative z-10 flex min-h-screen flex-col ${isAiTutorMode || isVocabularyPracticeMode ? 'h-dvh overflow-hidden' : ''}`}>
        <WorkspaceFrame showSidebar={showSidebar} isAiTutorMode={isAiTutorMode} isVocabularyPracticeMode={isVocabularyPracticeMode}>
            <div
              className={`flex flex-col ${isFullMockExam && !isWritingReview ? 'full-mock-exam-shell' : ''} ${isAiTutorMode || isVocabularyPracticeMode
                ? 'min-h-0 flex-1 overflow-hidden'
                : isTestMode
                  ? location.pathname.startsWith('/results/')
                    ? 'min-h-full min-h-screen overflow-y-auto'
                    : isFullMockExam ? 'min-h-full min-h-screen' : 'min-h-full min-h-[calc(100vh-80px)]'
                  : 'min-h-full min-h-screen'
              }`}
            >
              {/* Catalog tabs and setup choices update the URL without remounting a healthy page. */}
              <ErrorBoundary key={`${user?.id ?? 'guest'}:${preserveSelectionPage ? pathname : location.key}`} resetKey={accountData.revision}>
                <Suspense fallback={<RouteLoader />}>
                    <BillingBoundary>{!accountData.ready ? <RouteLoader /> : <Routes location={location}>
                      <Route path="/" element={<AnimatedRoute dashboardEntrance={Boolean(user)}>{user ? <Dashboard /> : <Landing />}</AnimatedRoute>} />
                      <Route path="/diagnostic" element={<Navigate to="/register" replace />} />
                      <Route path="/dashboard" element={<AnimatedRoute dashboardEntrance><Dashboard /></AnimatedRoute>} />
                      <Route path="/journey-plan" element={<Navigate to="/dashboard" replace />} />
                      <Route path="/owner" element={<ProtectedRoute><OwnerRoute><AnimatedRoute><OwnerDashboard /></AnimatedRoute></OwnerRoute></ProtectedRoute>} />
                      <Route path="/partner" element={<Navigate to="/premium" replace />} />
                      <Route path="/about" element={<AnimatedRoute><Landing /></AnimatedRoute>} />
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
                        element={<AnimatedRoute><AcademicSkills /></AnimatedRoute>}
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
                            <PremiumOnly
                              title={uiCopy("Vocabulary Arena is Premium")}
                              description={uiCopy("Grow your word power with the Articles and My-Words vocabulary tracks on Ivygoo Premium.")}
                              perks={['Articles & My-Words tracks', 'Spaced practice activities', 'AI vocabulary help']}
                            >
                              <Vocabulary />
                            </PremiumOnly>
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/:track"
                        element={
                          <AnimatedRoute>
                            <PremiumOnly
                              title={uiCopy("Vocabulary Arena is Premium")}
                              description={uiCopy("Grow your word power with the Articles and My-Words vocabulary tracks on Ivygoo Premium.")}
                              perks={['Articles & My-Words tracks', 'Spaced practice activities', 'AI vocabulary help']}
                            >
                              <Vocabulary />
                            </PremiumOnly>
                          </AnimatedRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/ielts/:bookId/:testId/:sectionId"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <VocabularyActivity />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/ielts/:bookId/:testId/:sectionId/:activity"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <VocabularyActivity />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/sat/:packId/:sectionId"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <VocabularyActivity />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/sat/:packId/:sectionId/:activity"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <VocabularyActivity />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/articles"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <ArticlesVocabulary />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/articles/:articleSlug"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <VocabularyActivity />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/articles/:articleSlug/:activity"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <VocabularyActivity />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/my-words"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <MyWordsVocabulary />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/my-words/:wordsContext"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <MyWordsVocabulary />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route
                        path="/vocabulary/my-words/:wordsContext/:activity"
                        element={
                          <PremiumRoute showGuestBanner>
                            <AnimatedRoute>
                              <VocabularyActivity />
                            </AnimatedRoute>
                          </PremiumRoute>
                        }
                      />
                      <Route path="/writing-lab" element={<AnimatedRoute><WritingLab /></AnimatedRoute>} />
                      <Route path="/speaking-lab" element={<AnimatedRoute><SpeakingLab /></AnimatedRoute>} />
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

              {!isAuthPage && !isGuestExperience && !isLearningCenterMode && !isTestMode && !isVocabularyMode && !isTrackMode && !isProfileStandalone && !isAiTutorMode && (
                <div className="mt-14">
                  <Footer />
                </div>
              )}
              {showMobileNav ? <div className="h-20 shrink-0 lg:hidden" aria-hidden /> : null}
            </div>
        </WorkspaceFrame>
      </div>
      {showMobileNav ? <MobileBottomNav /> : null}
      <ReportIssueModal open={reportOpen} onClose={() => setReportOpen(false)} />
    </div>
  )
}

export default function VerifiedApp() {
  const { pathname } = useLocation()
  const user = useAuthStore(state => state.user)
  useEffect(() => {
    const page = pathname === '/dashboard' || (pathname === '/' && user) ? Dashboard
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
