import UiText from '@/components/common/UiText'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, Search } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import './academic-skills.css'
import './vocabulary-arena.css'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { vocabularyCollections, type VocabularyTrack } from '@/data/vocabularyCollections'
import IeltsVocabularyStudio, {
  IeltsVocabularyWord,
  VocabularyPanel,
} from '@/components/vocab/IeltsVocabularyStudio'
import { WordSaveProvider } from '@/components/vocab/SaveWordButton'
import { VocabularyLanguageToggle } from '@/components/vocab/VocabularyLanguage'
import { useCopy } from '@/i18n/interface'
import { articles } from '@/data/articles'
import { countSavedWords, subscribeSavedWords } from '@/utils/myVocabularyStore'
import CollectionHeader, { searchableWord } from '@/components/vocab/CollectionHeader'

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
  const selectedSatSection = selectedSatPack?.sections.find(
    (section) => section.id === satParams.get('module'),
  )
  const satOriginPath =
    selectedSatPack && selectedSatSection
      ? `/vocabulary/sat/${selectedSatPack.id}/${selectedSatSection.id}`
      : ''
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
  const restore = useRef<string | null>(null)
  useEffect(() => {
    if (!selectedSatSection && restore.current) {
      document.getElementById(restore.current)?.scrollIntoView?.({ block: 'nearest' })
      restore.current = null
    }
  }, [selectedSatSection])
  const [openSatPackId, setOpenSatPackId] = useState<string | null>(vocabularyCollections.sat[0]?.id ?? null)
  const [satQuery, setSatQuery] = useState('')
  const satSearch = satQuery.trim().toLowerCase()
  const satIndex = useMemo(
    () =>
      routeTrack === 'SAT'
        ? vocabularyCollections.sat.map((pack) => ({
            pack,
            text: [
              pack.title.toLowerCase(),
              ...pack.sections.flatMap((section) => [
                section.title.toLowerCase(),
                ...section.entries.map(searchableWord),
              ]),
            ].join(' '),
          }))
        : [],
    [routeTrack],
  )
  const visibleSatPacks = satIndex.filter((row) => row.text.includes(satSearch))
  const wordCount = (n: number) => t(n + ' words', n + ' ta so‘z', n + ' сл.')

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
          (testSum, test) =>
            testSum + test.sections.reduce((sectionSum, section) => sectionSum + section.entries.length, 0),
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
      (sum, pack) =>
        sum + pack.sections.reduce((sectionSum, section) => sectionSum + section.entries.length, 0),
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
    const saved = (['sat', 'reading', 'listening', 'article', 'writing', 'speaking'] as const).reduce(
      (total, context) => total + countSavedWords(context),
      0,
    )
    const cards = [
      [
        '/vocabulary/ielts',
        c('IELTS Vocabulary'),
        t(
          'Practise words across all four skills.',
          'To‘rtta ko‘nikma bo‘yicha so‘zlarni mashq qiling.',
          'Учите слова по всем четырём навыкам.',
        ),
        ieltsStats.words,
      ],
      [
        '/vocabulary/sat',
        c('SAT Vocabulary'),
        t(
          'Master challenging words by module.',
          'Murakkab so‘zlarni modullar bo‘yicha o‘rganing.',
          'Изучайте сложные слова по модулям.',
        ),
        satStats.words,
      ],
      [
        '/vocabulary/articles',
        c('Articles Vocabulary'),
        t(
          'Learn key words from each article.',
          'Har bir maqoladagi asosiy so‘zlarni o‘rganing.',
          'Учите ключевые слова из статей.',
        ),
        articles.reduce((total, article) => total + article.vocabulary.length, 0),
      ],
      [
        '/vocabulary/my-words',
        c('My Words'),
        t('Review your saved words.', 'Saqlangan so‘zlarni takrorlang.', 'Повторяйте сохранённые слова.'),
        saved,
      ],
    ] as const
    return (
      <div className="skills-page">
        <section className="skills-shell vocabulary-arena" aria-labelledby="arena-title">
          <header>
            <button type="button" onClick={() => navigate('/academic-skills')}>
              <ArrowLeft aria-hidden="true" />
              {c('Back to Academic Skills')}
            </button>
            <h1 id="arena-title">{c('Vocabulary Arena')}</h1>
            <p>
              {t(
                'Build a stronger vocabulary. Choose a track to start.',
                'So‘z boyligingizni oshiring. Boshlash uchun yo‘nalishni tanlang.',
                'Расширяйте словарный запас. Выберите направление.',
              )}
            </p>
          </header>
          <div className="skills-cards">
            {cards.map(([path, title, description, count]) => (
              <Link key={path} to={path} title={title + ' · ' + count}>
                <i aria-hidden="true" />
                <div>
                  <h2>{title}</h2>
                  <p>{description}</p>
                  <span>
                    {path === '/vocabulary/my-words'
                      ? t('Review', 'Takrorlash', 'Повторить')
                      : t('Explore', 'Boshlash', 'Изучить')}
                    <ArrowRight aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    )
  }

  if (routeTrack === 'IELTS') return <IeltsVocabularyStudio />

  const pack = selectedSatPack
  const part = selectedSatSection
  return (
    <div className="mw-page iv-page workspace-page">
      <div className="iv iv-sat">
        <CollectionHeader fromSatArena={fromSatArena} selected={!!part} />
        {pack && part ? (
          <section className="iv-selection" ref={satSectionRef}>
            <div className="iv-row iv-tools">
              <button
                className="mw-back"
                onClick={() => {
                  restore.current = pack.id
                  setOpenSatPackId(pack.id)
                  setSatParams({}, { state: satNavigationState })
                }}
              >
                <ArrowLeft />
                <UiText text="Back to full tests" />
              </button>
              <h2>{pack.title}</h2>
              <VocabularyLanguageToggle accent="blue" />
            </div>
            <div className="iv-panel iv-active">
              <div className="iv-switch" role="group" aria-label={c('Vocabulary sections')}>
                {pack.sections.map((section) => (
                  <button
                    key={section.id}
                    aria-pressed={part.id === section.id}
                    onClick={() => selectSatModule(pack.id, section.id)}
                  >
                    {section.title}
                  </button>
                ))}
              </div>
              <div className="iv-row iv-topic">
                <div>
                  <h3>{part.title}</h3>
                  <p>{wordCount(part.entries.length)}</p>
                </div>
                <Link className="mw-primary" to={satOriginPath} state={satNavigationState}>
                  <UiText text="Practise this set" />
                  <ArrowRight />
                </Link>
              </div>
            </div>
            <WordSaveProvider
              value={{
                context: 'sat',
                origin: { label: pack.title + ' · ' + part.title, path: satOriginPath },
              }}
            >
              <div className="iv-words" key={part.id}>
                {part.entries.map((entry) => (
                  <IeltsVocabularyWord key={entry.id} entry={entry} accent="blue" />
                ))}
              </div>
            </WordSaveProvider>
          </section>
        ) : (
          <>
            <div className="iv-row iv-tools">
              <h2>
                SAT Full Mocks{' '}
                <span aria-live="polite">
                  · {visibleSatPacks.length} {t('sets', 'to‘plam', 'наб.')}
                </span>
              </h2>
              <label className="iv-find">
                <Search />
                <input
                  type="search"
                  placeholder={t(
                    'Search mocks or vocabulary',
                    'Test yoki so‘z qidirish',
                    'Найти тест или слово',
                  )}
                  aria-label={c('Search tests or vocabulary')}
                  value={satQuery}
                  onChange={(e) => {
                    setSatQuery(e.target.value)
                    setOpenSatPackId(null)
                  }}
                />
              </label>
            </div>
            {!visibleSatPacks.length && (
              <button className="mw-back" onClick={() => setSatQuery('')}>
                {t(
                  'No matches. Clear search',
                  'Topilmadi. Qidiruvni tozalash',
                  'Нет совпадений. Сбросить поиск',
                )}
              </button>
            )}
            {visibleSatPacks.map(({ pack }) => {
              const open = openSatPackId === pack.id
              const count = pack.sections.reduce((sum, s) => sum + s.entries.length, 0)
              return (
                <section id={pack.id} key={pack.id} className={'iv-panel' + (open ? ' iv-active' : '')}>
                  <button
                    className="iv-row iv-test"
                    aria-expanded={open}
                    aria-controls={pack.id + '-sections'}
                    onClick={() => toggleSatPack(pack.id)}
                  >
                    <b>{pack.title}</b>
                    <span>
                      {pack.sections.length} {t('modules', 'modul', 'модуля')} · {wordCount(count)}
                    </span>
                    <ChevronDown />
                  </button>
                  <VocabularyPanel open={open} id={pack.id + '-sections'}>
                    <div className="iv-parts">
                      {pack.sections.map((section, i) => {
                        const matches = satSearch
                          ? section.entries.filter((entry) => searchableWord(entry).includes(satSearch))
                          : []
                        const label = c('Start Module {{value1}}', { value1: String(i + 1) })
                        return (
                          <button
                            key={section.id}
                            className="iv-part"
                            aria-label={label}
                            onClick={() => selectSatModule(pack.id, section.id)}
                          >
                            <b>{section.title}</b>
                            <span>
                              {(matches.length ? matches : section.entries).slice(0, 3).map((entry) => (
                                <em key={entry.id} data-match={!!matches.length}>
                                  {entry.term}
                                </em>
                              ))}
                            </span>
                            <span className="iv-row iv-foot">
                              {wordCount(section.entries.length)}
                              <span className="mw-primary">
                                {label}
                                <ArrowRight />
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </VocabularyPanel>
                </section>
              )
            })}
          </>
        )}
      </div>
    </div>
  )
}
