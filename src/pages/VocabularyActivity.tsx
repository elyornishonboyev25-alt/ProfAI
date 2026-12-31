import { useStudyActivity,studyEvent } from '@/features/planner/activity'
import { useCopy } from '@/i18n/interface'
import '@/styles/my-vocabulary.css'
import '@/styles/ielts-words.css'
import '@/styles/word-games.css'
import UiText from '@/components/common/UiText'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, BookOpenCheck, Sparkles, X } from 'lucide-react'
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import VocabularyTestReturn from '@/components/vocab/VocabularyTestReturn'
import { getIeltsVocabularyReturnTo, withVocabularyReturnTo } from '@/utils/ieltsTestVocabulary'
import { vocabularyCollections, type VocabularyEntry } from '@/data/vocabularyCollections'
import { getArticleBySlug } from '@/data/articles'
import { getSavedWords, type VocabContext } from '@/utils/myVocabularyStore'
import {
  ActivityPicker,
  FlashcardsActivity,
  MatchingActivity,
  QuizActivity,
  TypingActivity,
  type ActivityMode,
} from '@/components/vocab/activities'
import { WordSaveProvider } from '@/components/vocab/SaveWordButton'
import VocabularyInlineLibrary from '@/components/vocab/VocabularyInlineLibrary'
import { VocabularyLanguageToggle } from '@/components/vocab/VocabularyLanguage'
import { useAuthStore } from '@/store/authStore'
import { recordXpActivity, type XpActivitySource } from '@/lib/xpApi'
import { READING_ROADMAP_FULL_TEST_DAYS } from '@/utils/ieltsTrackCatalog'

type Selection = {
  title: string
  subtitle: string
  entries: VocabularyEntry[]
  basePath: string
  trackPath: string
  skill?: VocabContext
  rewardKey: string
  masteryKey: string
  accent: 'blue'
}

const ACTIVITY_LABELS: Record<ActivityMode, string> = {
  flashcards: 'Flashcards', matching: 'Matching Game', quiz: 'Quiz', typing: 'Typing Drill',
}

function resolveActivity(activity?: string): ActivityMode | null {
  if (activity === 'flashcards' || activity === 'matching' || activity === 'quiz' || activity === 'typing') return activity
  return null
}

function contextLabel(context: VocabContext) {
  if (context === 'sat') return 'SAT'
  if (context === 'reading') return 'Reading'
  if (context === 'listening') return 'Listening'
  if (context === 'writing') return 'Writing'
  if (context === 'speaking') return 'Speaking'
  return 'Article'
}

function findSelection(params: Record<string, string | undefined>): Selection | null {
  const { bookId, testId, sectionId, packId, articleSlug, wordsContext } = params

  // ---- Article vocabulary (the PDF's hard words) ----
  if (articleSlug) {
    const article = getArticleBySlug(articleSlug)
    if (!article) return null
    return {
      title: article.title,
      subtitle: `Key vocabulary · ${article.vocabulary.length} terms`,
      entries: article.vocabulary,
      basePath: `/vocabulary/articles/${article.slug}`,
      trackPath: '/vocabulary/articles',
      rewardKey: `article:${article.slug}`,
      masteryKey: `article:${article.slug}`,
      accent: 'blue',
    }
  }

  // ---- My Words (AI-asked + manually added) per context ----
  if (wordsContext === 'reading' || wordsContext === 'listening' || wordsContext === 'writing' || wordsContext === 'speaking' || wordsContext === 'article' || wordsContext === 'sat') {
    const entries = getSavedWords(wordsContext)
    return {
      title: `My ${contextLabel(wordsContext)} Words`,
      subtitle: `${entries.length} saved terms`,
      entries,
      basePath: `/vocabulary/my-words/${wordsContext}`,
      trackPath: `/vocabulary/my-words/${wordsContext}`,
      rewardKey: `mywords:${wordsContext}`,
      masteryKey: `mywords:${wordsContext}`,
      accent: 'blue',
    }
  }

  // ---- IELTS Full Test sets for all four skills ----
  if (bookId && testId && sectionId) {
    let resolvedBook = bookId
    let resolvedTest = testId
    let resolvedSection = sectionId
    // Keep saved-word origin links working after removing the old Day catalog
    // and replacing library numbering with the site's visible Full Test order.
    const legacyLibrary = sectionId.match(/^reading_full_test_(\d+)_passage_(\d+)$/)
    const legacyDay = sectionId.match(/^reading_day_(\d+)_passage_(\d+)$/)
    if (bookId === 'reading_full_track' && legacyLibrary && testId === `reading_full_test_${legacyLibrary[1]}` && Number(legacyLibrary[1]) <= 10) {
      const number = Number(legacyLibrary[1]) + 12
      resolvedTest = `reading_full_test_${number}`
      resolvedSection = `${resolvedTest}_part_${legacyLibrary[2]}`
    } else if (bookId === 'reading_days_track' && legacyDay && testId === `reading_day_${legacyDay[1]}`) {
      const day = Number(legacyDay[1])
      const index = READING_ROADMAP_FULL_TEST_DAYS.findIndex((days) => days.includes(day))
      if (index >= 0) {
        const days = READING_ROADMAP_FULL_TEST_DAYS[index]
        const part = days.length === 1 ? Number(legacyDay[2]) : days.indexOf(day) + 1
        resolvedBook = 'reading_full_track'
        resolvedTest = `reading_full_test_${index + 1}`
        resolvedSection = `${resolvedTest}_part_${part}`
      }
    }
    const book = vocabularyCollections.ielts.find((b) => b.id === resolvedBook)
    const test = book?.tests.find((t) => t.id === resolvedTest)
    if (!book || !test || test.available === false) return null
    const section = test.sections.find((s) => s.id === resolvedSection)
    if (!section) return null
    return {
      title: `${test.title} · ${section.title}`,
      subtitle: `${book.title} · ${section.entries.length} terms`,
      entries: section.entries,
      basePath: `/vocabulary/ielts/${book.id}/${test.id}/${section.id}`,
      trackPath: `/vocabulary/ielts?skill=${book.skill}&test=${test.id.split('_').pop()}&part=${test.sections.indexOf(section) + 1}`,
      skill: book.skill,
      rewardKey: `ielts:${book.id}:${test.id}:${section.id}`,
      masteryKey: `ielts:${book.id}:${test.id}:${section.id}`,
      accent: 'blue',
    }
  }

  // ---- SAT packs ----
  if (packId && sectionId) {
    const pack = vocabularyCollections.sat.find((p) => p.id === packId)
    const section = pack?.sections.find((s) => s.id === sectionId)
    if (!pack || !section) return null
    return {
      title: `${pack.title} · ${section.title}`,
      subtitle: `${section.entries.length} terms`,
      entries: section.entries,
      basePath: `/vocabulary/sat/${pack.id}/${section.id}`,
      trackPath: `/vocabulary/sat?mock=${pack.id}&module=${section.id}`,
      rewardKey: `sat:${pack.id}:${section.id}`,
      masteryKey: `sat:${pack.id}:${section.id}`,
      accent: 'blue',
    }
  }

  return null
}

export default function VocabularyActivity() {
  const { c: uiCopy } = useCopy()
  const params = useParams()
  useStudyActivity(params.articleSlug?'article:'+params.articleSlug:'')
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const returnTo = params.bookId ? getIeltsVocabularyReturnTo(searchParams.get('returnTo')) : null
  const articleList = params.articleSlug && typeof location.state?.articleList === 'string' ? location.state.articleList : ''
  const navigationState = articleList ? { articleList } : params.packId && (location.state as { from?: string } | null)?.from === '/sat'
    ? { from: '/sat' }
    : undefined
  const user = useAuthStore((state) => state.user)
  const updateUserProgress = useAuthStore((state) => state.updateUserProgress)
  const activity = resolveActivity(params.activity)
  const [xpStatus, setXpStatus] = useState<{ key: string; message: string; earned?: number; retry?: () => void } | null>(null)
  const [expandedLibrary, setExpandedLibrary] = useState<string | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const pendingXp = useRef(new Set<string>())
  const selection = useMemo(() => findSelection(params), [params])
  const libraryOpen = !activity && expandedLibrary === selection?.basePath

  useLayoutEffect(() => {
    const page = pageRef.current
    const shell = page?.querySelector<HTMLElement>('.vocab-practice-shell')
    if (!page || !shell || activity) return
    // Keep the activity cards at their fitted viewport height when words unfold.
    const measure = () => {
      const pageStyle = getComputedStyle(page)
      const gap = parseFloat(getComputedStyle(shell).rowGap) || 0
      const children = ([...shell.children] as HTMLElement[]).filter((child) =>
        !['absolute', 'fixed'].includes(getComputedStyle(child).position),
      )
      const reserved = children.reduce((height, child) => {
        if (child.matches('.vocab-activity-picker')) return height
        const row = child.querySelector<HTMLElement>('.vocab-word-list') ?? child
        return height + row.getBoundingClientRect().height
      }, 0)
      const height = page.clientHeight - parseFloat(pageStyle.paddingTop) - parseFloat(pageStyle.paddingBottom)
        - reserved - gap * (children.length - 1)
      shell.style.setProperty('--vocab-picker-height', `${Math.max(0, height)}px`)
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(page)
    for (const child of shell.children) {
      if (!child.matches('.vocab-activity-picker, .vocab-inline-library')) observer?.observe(child)
    }
    window.addEventListener('resize', measure)
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure) }
  }, [activity, selection?.basePath, xpStatus])

  if (!selection) return <Navigate to="/vocabulary" replace />
  if (params.activity && !activity) return <Navigate to={selection.basePath} state={navigationState} replace />

  const { title, entries, basePath, rewardKey, masteryKey, accent } = selection
  const trackPath = articleList ? selection.trackPath + "?" + new URLSearchParams(articleList) : selection.trackPath
  const awardVocabulary = (mode: ActivityMode, accuracy: number) => {
    if (useAuthStore.getState().user?.id !== user?.id) return
    if (params.articleSlug) void studyEvent('article:' + params.articleSlug, 'words')
    if (params.packId && mode === 'quiz') void studyEvent('sat-words:' + params.sectionId, 'words')
    if (accuracy < 80) {
      setXpStatus({ key: rewardKey, message: 'Reach at least 80% to earn XP. Try again!' })
      return
    }
    if (!user) {
      setXpStatus({ key: rewardKey, message: 'Sign in to earn XP for completed activities.' })
      return
    }
    const sources: Record<ActivityMode, XpActivitySource> = {
      flashcards: 'VOCAB_FLASHCARDS',
      matching: 'VOCAB_MATCHING',
      quiz: 'VOCAB_QUIZ',
      typing: 'VOCAB_TYPING',
    }
    const eventKey = `${rewardKey}:${mode}`
    if (pendingXp.current.has(eventKey)) return
    pendingXp.current.add(eventKey)
    setXpStatus({ key: rewardKey, message: 'Saving XP…' })
    void recordXpActivity({
      source: sources[mode],
      eventKey,
      accuracy,
      metadata: { rewardKey, mode, terms: entries.length },
    }).then((reward) => {
      if (useAuthStore.getState().user?.id !== user.id) return
      updateUserProgress({ xp: reward.totalXp, level: reward.level, currentStreak: reward.currentStreak })
      setXpStatus({ key: rewardKey, earned: reward.duplicate ? 0 : reward.xpEarned, message: reward.duplicate
        ? 'XP for this activity has already been collected.'
        : reward.xpEarned > 0 ? `+${reward.xpEarned} XP earned!` : 'Daily vocabulary XP limit reached (120 XP).' })
    }).catch(() => {
      setXpStatus({ key: rewardKey, message: 'XP could not be saved. Retry to collect your reward.', retry: () => awardVocabulary(mode, accuracy) })
    }).finally(() => pendingXp.current.delete(eventKey))
  }

  // My Words sets can be empty — guide the learner instead of showing a broken activity.
  if (entries.length === 0) {
    return (
      <div className="workspace-page relative min-h-screen overflow-hidden px-4 py-10 sm:px-6 lg:px-10">
        <div className="relative mx-auto w-full max-w-2xl rounded-[1.8rem] border border-blue-100 bg-white p-8 text-center shadow-[0_24px_54px_rgba(15,23,42,0.1)]">
          <BookOpenCheck className="mx-auto h-10 w-10 text-blue-500" />
          <h3 className="mt-3 text-2xl font-black text-slate-900">{title}</h3>
          <p className="mt-2 text-sm text-slate-600"><UiText text={"No words here yet. Select a word while studying and tap “Ask AI”, or add one manually."} /></p>
          <Link to={trackPath} state={navigationState} className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-ivy-600 px-4 py-2 text-sm font-semibold text-white">
            <ArrowLeft className="h-4 w-4" />  <UiText text={"Back"} /> </Link>
        </div>
      </div>
    )
  }

  const saveContext = params.wordsContext ? null : {
    context: (params.packId ? 'sat' : params.articleSlug ? 'article' : vocabularyCollections.ielts.find((book) => book.id === params.bookId)?.skill ?? 'reading') as VocabContext,
    origin: { label: params.bookId ? `${selection.subtitle.split(' · ')[0]} · ${title}` : title, path: basePath },
  }

  return (
    <WordSaveProvider value={saveContext}>
      <div ref={pageRef} data-collection={params.wordsContext ?? (params.bookId ? 'ielts' : params.packId ? 'sat' : 'article')} className="workspace-page vocab-practice" data-mode={activity ?? 'picker'} data-accent={accent} data-library-open={libraryOpen}>

        <div className="vocab-practice-shell">
          {/* hero */}
          {params.wordsContext && activity ? <header className="mw-game">
            <Link to={basePath}><ArrowLeft size={19}/><i aria-hidden="true" className="mw-art" data-art={params.wordsContext}/><UiText text={contextLabel(params.wordsContext as VocabContext)}/></Link>
            <h1><UiText text={ACTIVITY_LABELS[activity]}/></h1>
            <VocabularyLanguageToggle accent="blue"/>
          </header> : (
            <header className="iv-practice-head">
              <div className="iv-practice-links">
                <Link state={navigationState} to={withVocabularyReturnTo(activity ? basePath : trackPath, returnTo)}>
                  <ArrowLeft size={19}/><UiText text={activity ? 'Activities' : 'Back'}/>
                </Link>
                {activity && <Link state={navigationState} to={withVocabularyReturnTo(trackPath, returnTo)}><UiText text="Track"/></Link>}
                <VocabularyTestReturn returnTo={returnTo}/>
                <VocabularyLanguageToggle accent="blue"/>
              </div>
              <div className="vocab-practice-heading">
                <i aria-hidden="true" className="mw-art" data-art={selection.skill ?? params.wordsContext ?? (params.packId ? 'sat' : 'article')}/>
                <h1>{title}</h1>
                <strong>{entries.length} <UiText text="terms"/></strong>
              </div>
            </header>
          )}

          {xpStatus?.key === rewardKey ? (
            <div role="status" className="vocab-xp-status flex flex-wrap items-center gap-3 rounded-xl border border-blue-100 bg-blue-50 p-2 text-xs font-semibold text-blue-800">
              {xpStatus.earned && xpStatus.earned > 0 ? (
                <span className="vocab-earned" role="img" aria-label={`+${xpStatus.earned} XP earned`}>
                  <Sparkles size={22} aria-hidden="true" /> {xpStatus.message}
                </span>
              ) : xpStatus.message}
              {xpStatus.retry ? <button onClick={xpStatus.retry} className="rounded-lg bg-blue-600 px-3 py-1.5 text-white"><UiText text={"Retry XP"} /></button> : null}
              <button type="button" onClick={() => setXpStatus(null)} aria-label={uiCopy("Close XP notification")} className="ml-auto rounded-lg p-1.5"><X className="h-4 w-4" /></button>
            </div>
          ) : null}
          {!activity ? (
            <>
              <section className="vocab-practice-intro">
                <div>
                  <h2><UiText text={"Choose how to study"} /></h2>
                  <p><UiText text={"Flip, match, quiz, and type — build confidence one word at a time."} /></p>
                </div>
                <p className="vocab-reward-note"><UiText text={"80% to earn XP · Once per activity · 120 XP daily limit"} /></p>
              </section>
              <ActivityPicker basePath={basePath} entriesCount={entries.length} navigationState={navigationState} previewEntry={entries[0]} returnTo={returnTo} />
              <VocabularyInlineLibrary key={basePath} entries={entries} accent={accent} open={libraryOpen} onToggle={() => setExpandedLibrary(libraryOpen ? null : basePath)} />
            </>
          ) : (
            <section className={`vocab-game-stage vocab-game-stage-${activity}`} aria-label={ACTIVITY_LABELS[activity]}>
              {activity === 'flashcards' ? <FlashcardsActivity key={basePath} entries={entries} masteryKey={masteryKey} onComplete={(accuracy) => awardVocabulary('flashcards', accuracy)} /> : null}
              {activity === 'matching' ? <MatchingActivity key={basePath} entries={entries} rewardKey={rewardKey} onComplete={(accuracy) => awardVocabulary('matching', accuracy)} /> : null}
              {activity === 'quiz' ? <QuizActivity key={basePath} entries={entries} onComplete={(accuracy) => awardVocabulary('quiz', accuracy)} /> : null}
              {activity === 'typing' ? <TypingActivity key={basePath} entries={entries} onComplete={(accuracy) => awardVocabulary('typing', accuracy)} /> : null}
            </section>
          )}
        </div>
      </div>
    </WordSaveProvider>
  )
}
