import UiText from '@/components/common/UiText'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, Search } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import './academic-skills.css'
import './vocabulary-arena.css'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { vocabularyCollections, type VocabularyTrack } from '@/data/vocabularyCollections'
import IeltsVocabularyStudio, { IeltsVocabularyWord, VocabularyPanel } from '@/components/vocab/IeltsVocabularyStudio'
import { WordSaveProvider } from '@/components/vocab/SaveWordButton'
import { VocabularyLanguageToggle } from '@/components/vocab/VocabularyLanguage'
import { useCopy } from '@/i18n/interface'
import { articles } from '@/data/articles'
import { countSavedWords, subscribeSavedWords } from '@/utils/myVocabularyStore'
import { useMotionPreferences } from '@/hooks/useMotionPreferences'
import { FreeToolBadge } from '@/components/tools/FreeToolsGrid'

function resolveTrack(trackParam?: string): VocabularyTrack | null {
  if (!trackParam) return null
  const normalized = trackParam.toLowerCase()
  if (normalized === 'ielts') return 'IELTS'
  if (normalized === 'sat') return 'SAT'
  return null
}

export default function Vocabulary() {
  const { c } = useCopy()
  const t = useBillingText()
  const navigate = useNavigate()
  const location = useLocation()
  const [satParams, setSatParams] = useSearchParams()
  const satSectionRef = useRef<HTMLElement>(null)
  const selectedSatPack = vocabularyCollections.sat.find((pack) => pack.id === satParams.get('mock'))
  const selectedSatSection = selectedSatPack?.sections.find((section) => section.id === satParams.get('module'))
  const satOriginPath = selectedSatPack && selectedSatSection ? `/vocabulary/sat/${selectedSatPack.id}/${selectedSatSection.id}` : ''
  const [, refreshSavedCount] = useState(0)
  useEffect(() => subscribeSavedWords(() => refreshSavedCount((n) => n + 1)), [])
  const { track: trackParam } = useParams<{ track?: string }>()
  const routeTrack = resolveTrack(trackParam)
  const fromSatArena = routeTrack === 'SAT' && (location.state as { from?: string } | null)?.from === '/sat'
  const satNavigationState = fromSatArena ? { from: '/sat' } : undefined
  const selectSatModule = (packId: string, sectionId: string) => {
    setSatParams({ mock: packId, module: sectionId }, { state: satNavigationState })
  }
  useEffect(() => {
    if (selectedSatSection) satSectionRef.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' })
  }, [selectedSatSection])
  const { reducedMotion } = useMotionPreferences()
  const [openSatPackId, setOpenSatPackId] = useState<string | null>(vocabularyCollections.sat[0]?.id ?? null)
  const [satQuery, setSatQuery] = useState('')
  const satSearch = satQuery.trim().toLowerCase()
  const visibleSatPacks = vocabularyCollections.sat.filter((pack) =>
    `${pack.title} ${pack.sections.map((section) => `${section.title} ${section.entries.map((entry) => entry.term).join(' ')}`).join(' ')}`.toLowerCase().includes(satSearch),
  )

  const ieltsStats = useMemo(() => {
    const books = vocabularyCollections.ielts.length
    const tests = vocabularyCollections.ielts.reduce((sum, book) => sum + book.tests.length, 0)
    const passages = vocabularyCollections.ielts.reduce(
      (sum, book) => sum + book.tests.reduce((testSum, test) => testSum + test.sections.length, 0),
      0,
    )
    const words = vocabularyCollections.ielts.reduce(
      (sum, book) =>
        sum +
        book.tests.reduce(
          (testSum, test) => testSum + test.sections.reduce((sectionSum, section) => sectionSum + section.entries.length, 0),
          0,
        ),
      0,
    )
    return { books, tests, passages, words }
  }, [])

  const satStats = useMemo(() => {
    const packs = vocabularyCollections.sat.length
    const sections = vocabularyCollections.sat.reduce((sum, pack) => sum + pack.sections.length, 0)
    const words = vocabularyCollections.sat.reduce(
      (sum, pack) => sum + pack.sections.reduce((sectionSum, section) => sectionSum + section.entries.length, 0),
      0,
    )
    return { packs, sections, words }
  }, [])

  const toggleSatPack = (packId: string) => {
    setOpenSatPackId((previous) => (previous === packId ? null : packId))
  }

  if (trackParam && !routeTrack) {
    return <Navigate to="/vocabulary" replace />
  }

  if (!routeTrack) {
    const saved = (['sat', 'reading', 'listening', 'article', 'writing', 'speaking'] as const)
      .reduce((total, context) => total + countSavedWords(context), 0)
    const cards = [
      ['/vocabulary/ielts', c('IELTS Vocabulary'), t('Practise words across all four skills.', 'To‘rtta ko‘nikma bo‘yicha so‘zlarni mashq qiling.', 'Учите слова по всем четырём навыкам.'), ieltsStats.words],
      ['/vocabulary/sat', c('SAT Vocabulary'), t('Master challenging words by module.', 'Murakkab so‘zlarni modullar bo‘yicha o‘rganing.', 'Изучайте сложные слова по модулям.'), satStats.words],
      ['/vocabulary/articles', c('Articles Vocabulary'), t('Learn key words from each article.', 'Har bir maqoladagi asosiy so‘zlarni o‘rganing.', 'Учите ключевые слова из статей.'), articles.reduce((total, article) => total + article.vocabulary.length, 0)],
      ['/vocabulary/my-words', c('My Words'), t('Review your saved words.', 'Saqlangan so‘zlarni takrorlang.', 'Повторяйте сохранённые слова.'), saved],
    ] as const
    return (
      <div className="skills-page">
        <section className="skills-shell vocabulary-arena" aria-labelledby="arena-title">
          <header>
            <button type="button" onClick={() => navigate('/academic-skills')}>
              <ArrowLeft aria-hidden="true" />{c('Back to Academic Skills')}
            </button>
            <h1 id="arena-title">{c('Vocabulary Arena')}</h1>
            <p>{t('Build a stronger vocabulary. Choose a track to start.', 'So‘z boyligingizni oshiring. Boshlash uchun yo‘nalishni tanlang.', 'Расширяйте словарный запас. Выберите направление.')}</p>
          </header>
          <div className="skills-cards">
            {cards.map(([path, title, description, count]) => (
              <Link key={path} to={path} title={title + ' · ' + count}>
                <i aria-hidden="true" />
                <div>
                  <h2>{title}</h2>
                  <p>{description}</p>
                  <span>{path === '/vocabulary/my-words' ? t('Review', 'Takrorlash', 'Повторить') : t('Explore', 'Boshlash', 'Изучить')}<ArrowRight aria-hidden="true" /></span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    )
  }

  if (routeTrack === 'IELTS') return <IeltsVocabularyStudio />

  return (
    <div className={`sat-vocab-studio workspace-page min-h-screen px-4 py-8 sm:px-6 lg:px-10 ${reducedMotion ? 'ielts-vocab-reduced-motion' : ''}`}>
      <div className="mx-auto max-w-[1440px] space-y-6">
        <header className="vocabulary-hero flex flex-wrap items-center justify-between gap-5 rounded-[2rem] border border-white/90 bg-white/80 p-6 shadow-[0_20px_60px_rgba(30,64,175,0.08)] backdrop-blur-xl sm:p-8">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => navigate(fromSatArena ? '/sat' : '/vocabulary')} className="premium-back-btn">
                <ArrowLeft className="h-4 w-4" />
                <UiText text={fromSatArena ? 'Back to SAT Arena' : 'Back to Vocabulary'} />
              </button>
              <VocabularyLanguageToggle accent="blue" />
            </div>
            <p className="mt-6 text-xs font-extrabold uppercase tracking-[0.22em] text-blue-600"><UiText text="SAT Vocabulary Track" /></p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl"><UiText text="SAT Vocabulary" /></h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
              <UiText text={"Choose a SAT Full Mock and study 20 challenging words from each English module."} />
            </p>
          </div>
          <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50/70 px-6 py-5">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-500"><UiText text="SAT Stats" /></p>
            <p className="mt-1 text-2xl font-black text-slate-950">{satStats.packs} <UiText text={"mocks /"} /> {satStats.sections} <UiText text="modules" /></p>
            <p className="mt-1 text-sm font-semibold text-slate-500">{satStats.words.toLocaleString()} <UiText text="terms" /></p>
          </div>
        </header>

        <section ref={satSectionRef} className="scroll-mt-6 rounded-[2rem] border border-white/90 bg-white/25 p-4 shadow-[0_20px_65px_rgba(30,64,175,0.06)] sm:p-6 lg:p-8">
          {selectedSatPack && selectedSatSection ? (
            <div key={selectedSatPack.id} className="ielts-vocab-enter">
              <button type="button" onClick={() => setSatParams({}, { state: satNavigationState })} className="inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-blue-600"><ArrowLeft className="h-4 w-4" /><UiText text="Back to full tests" /></button>
              <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
                <div><p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-500"><UiText text="SAT Vocabulary Track" /></p><h2 className="mt-2 text-2xl font-black text-slate-950 sm:text-3xl">{selectedSatPack.title}</h2></div>
                <span className="rounded-full border border-blue-100 bg-white/80 px-4 py-2 text-xs font-bold text-slate-600"><UiText text="Advanced & essential vocabulary" /></span>
              </div>
              <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label={c("Vocabulary sections")}>
                {selectedSatPack.sections.map((section) => <button key={section.id} type="button" aria-pressed={selectedSatSection.id === section.id} onClick={() => selectSatModule(selectedSatPack.id, section.id)} className={`sat-vocab-module rounded-full border px-6 py-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${selectedSatSection.id === section.id ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white/80 text-slate-600 hover:border-blue-200'}`}>{section.title}</button>)}
              </div>
              <div className="my-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-white bg-white/70 p-5 sm:flex-row">
                <div><h3 className="text-lg font-extrabold text-slate-900">{selectedSatSection.title}</h3><p className="mt-2 text-sm text-slate-500">{selectedSatSection.entries.length} <UiText text="terms" /></p></div>
                <Link to={satOriginPath} state={satNavigationState} className="sat-vocab-practise inline-flex shrink-0 items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition"><UiText text="Practise this set" /><ArrowRight className="h-4 w-4" /></Link>
              </div>
              <WordSaveProvider value={{ context: 'sat', origin: { label: `${selectedSatPack.title} · ${selectedSatSection.title}`, path: satOriginPath } }}>
                <div key={selectedSatSection.id} className="ielts-vocab-enter grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">{selectedSatSection.entries.map((entry) => <IeltsVocabularyWord key={entry.id} entry={entry} accent="blue" />)}</div>
              </WordSaveProvider>
            </div>
          ) : (
            <>
                <div className="mb-7 flex flex-wrap items-center justify-between gap-5">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-blue-500"><UiText text="SAT Vocabulary Track" /></p>
                    <h2 className="mt-2 text-2xl font-black text-slate-950 sm:text-3xl"><UiText text={"SAT Full Mocks"} /></h2>
                    <p className="mt-2 text-sm font-medium text-slate-500">{satStats.packs} <UiText text={"mocks ·"} /> {satStats.words.toLocaleString()} <UiText text="terms" /></p>
                  </div>
                  <label className="flex w-full items-center gap-3 rounded-full border border-white bg-white/95 px-5 py-4 text-slate-400 sm:w-80">
                    <Search className="h-5 w-5" />
                    <span className="sr-only"><UiText text="Search tests or vocabulary" /></span>
                    <input type="search" value={satQuery} onChange={(event) => setSatQuery(event.target.value)} placeholder={c('Search test, topic or word…')} className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400" />
                  </label>
                </div>
                <div className="ielts-vocab-enter space-y-3">
                  {visibleSatPacks.map((pack) => {

                    const isOpen = openSatPackId === pack.id
                    const count = pack.sections.reduce((sum, section) => sum + section.entries.length, 0)
                    return (
                      <div key={pack.id} className={`ielts-vocab-test ${isOpen ? 'is-open' : ''}`}>
                        <button type="button" aria-label={c("Open {{value1}}", { value1: String(pack.title) })} aria-expanded={isOpen} aria-controls={`${pack.id}-sections`} onClick={() => toggleSatPack(pack.id)} className="ielts-vocab-test-toggle flex w-full items-center justify-between gap-4 px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400">
                          <span className="min-w-0">
                            <span className="block text-base font-bold text-slate-900 sm:text-lg">{pack.title}</span>
                            <span className="mt-1 block text-xs font-medium text-slate-500">{count} <UiText text="words" /> · {pack.sections.length} <UiText text="modules" /></span>
                          </span>
                          <FreeToolBadge /><span className="ielts-vocab-chevron"><ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform duration-300 motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} /></span>
                        </button>
                        <VocabularyPanel id={`${pack.id}-sections`} open={isOpen}>
                          <div className="ielts-vocab-parts grid gap-2.5 p-3 sm:grid-cols-2">
                            {pack.sections.map((section, sectionIndex) => (
                              <button key={section.id} type="button" aria-label={c("Start Module {{value1}}", { value1: String(sectionIndex + 1) })} onClick={() => selectSatModule(pack.id, section.id)} className="ielts-vocab-part group flex min-w-0 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2">
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span className="ielts-vocab-part-label">{section.title}</span>
                                    <span className="text-[11px] font-medium text-slate-500">{section.entries.length} <UiText text="terms" /></span>
                                  </span>
                                </span>
                                <span className="ielts-vocab-part-arrow"><ArrowRight aria-hidden="true" className="h-4 w-4" /></span>
                              </button>
                            ))}
                          </div>
                        </VocabularyPanel>
                      </div>
                    )
                  })}
                </div>
                {visibleSatPacks.length === 0 ? <p role="status" className="py-12 text-center text-slate-500"><UiText text="No matching tests. Try another topic or word." /></p> : null}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
