import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Bookmark, ChevronDown, Search, Volume2 } from 'lucide-react'
import UiText from '@/components/common/UiText'
import { useCopy } from '@/i18n/interface'
import { vocabularyCollections, type VocabularyEntry } from '@/data/vocabularyCollections'
import type { IeltsVocabularySkill } from '@/data/ieltsFullTestVocabulary'
import { SaveWordButton, WordSaveProvider } from './SaveWordButton'
import { usePronunciation } from './activities'
import VocabularyExample from './VocabularyExample'
import { VocabularyLanguageToggle, VocabularyTranslation } from './VocabularyLanguage'
import { useMotionPreferences } from '@/hooks/useMotionPreferences'
import '@/styles/ielts-vocabulary.css'
import VocabularyTestReturn from './VocabularyTestReturn'
import { getIeltsVocabularyReturnTo, withVocabularyReturnTo } from '@/utils/ieltsTestVocabulary'
import { useBillingText } from '@/features/billing/copy'
import { getVocabularyTranslation } from '@/utils/vocabularyTranslation'
import '@/styles/my-vocabulary.css'
import '@/styles/ielts-words.css'

const skills = [
  { id: 'listening', label: 'Listening' },
  { id: 'reading', label: 'Reading' },
  { id: 'writing', label: 'Writing' },
  { id: 'speaking', label: 'Speaking' },
] as const

export function VocabularyPanel({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const { reducedMotion } = useMotionPreferences()
  const panelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (panelRef.current) panelRef.current.inert = !open
  }, [open])
  return (
    <div ref={panelRef} id={id} aria-hidden={!open} className="ielts-vocab-panel">
      {reducedMotion ? (
        open ? (
          children
        ) : null
      ) : (
        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              key="content"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          ) : null}
        </AnimatePresence>
      )}
    </div>
  )
}

export function IeltsVocabularyWord({
  entry,
  accent = 'red',
}: {
  entry: VocabularyEntry
  accent?: 'red' | 'blue'
}) {
  const { c: uiCopy } = useCopy()
  const { speak } = usePronunciation()
  const { reducedMotion } = useMotionPreferences()
  const [contextOpen, setContextOpen] = useState(false)
  const contextId = useId()
  return (
    <article
      data-accent={accent}
      className={`ielts-vocab-word flex min-w-0 flex-col gap-4 ${reducedMotion ? 'ielts-vocab-reduced-motion' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 pt-1">
          <h3 className="break-words text-base font-semibold leading-6 text-slate-900">{entry.term}</h3>
          <VocabularyTranslation
            entry={entry}
            className="mt-1 break-words text-xs font-medium leading-5 text-ivy-600"
          />
        </div>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => speak(entry.term)}
            aria-label={uiCopy('Pronounce {{value1}}', { value1: String(entry.term) })}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-ivy-50 hover:text-ivy-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ivy-400"
          >
            <Volume2 aria-hidden="true" className="h-4 w-4" />
          </button>
          <SaveWordButton entry={entry} iconOnly accent={accent} />
        </div>
      </div>
      <div className="space-y-3 break-words">
        <p className="text-sm leading-5 text-slate-700">{entry.definition}</p>
        {entry.synonym ? (
          <div className="ielts-vocab-synonym">
            <span className="ielts-vocab-label">
              <UiText text="Synonym" />
            </span>
            <p className="min-w-0 text-xs font-semibold leading-5 text-ivy-800">{entry.synonym}</p>
          </div>
        ) : null}
      </div>
      <VocabularyExample entry={entry} />
      {entry.sourceExcerpt ? (
        <div className="mt-auto border-t border-slate-100 pt-3 text-xs text-slate-500">
          <button
            type="button"
            aria-expanded={contextOpen}
            aria-controls={contextId}
            onClick={() => setContextOpen((previous) => !previous)}
            className="ielts-vocab-context flex w-full items-center justify-between gap-2 rounded-lg px-1 py-1 text-left font-semibold leading-5 text-ivy-600 transition hover:bg-ivy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ivy-400"
          >
            <UiText text={entry.sourceKind === 'topic' ? 'Topic connection' : 'Source context'} />
            <ChevronDown
              aria-hidden="true"
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-300 motion-reduce:transition-none ${contextOpen ? 'rotate-180' : ''}`}
            />
          </button>
          <VocabularyPanel id={contextId} open={contextOpen}>
            <div className="pt-3">
              <p className="break-words font-semibold text-slate-700">{entry.sourceTitle}</p>
              <p className="mt-1 whitespace-pre-line break-words leading-5">{entry.sourceExcerpt}</p>
            </div>
          </VocabularyPanel>
        </div>
      ) : null}
    </article>
  )
}

function sectionText(topic?: string) {
  return topic?.replace(/^Passage \d+:\s*/i, '')
}

export default function IeltsVocabularyStudio() {
  const { c } = useCopy()
  const t = useBillingText()
  const [params, setParams] = useSearchParams()
  const returnTo = getIeltsVocabularyReturnTo(params.get('returnTo'))
  const active = skills.find((s) => s.id === params.get('skill')) ?? skills[1]
  const skill = active.id
  const book = vocabularyCollections.ielts.find((b) => b.skill === skill)!
  const selected = book.tests.find((test) => test.id === `${skill}_full_test_${params.get('test')}`)
  const part = selected?.sections[Number(params.get('part')) - 1] ?? selected?.sections[0]
  const path = selected && part ? `/vocabulary/ielts/${book.id}/${selected.id}/${part.id}` : ''
  const [expanded, setExpanded] = useState<Partial<Record<IeltsVocabularySkill, string | null>>>({})
  const [query, setQuery] = useState('')
  const restore = useRef<string | null>(null)
  const search = query.trim().toLowerCase()
  const index = useMemo(
    () =>
      book.tests.map((test) => ({
        test,
        text: [
          test.title,
          ...test.sections.flatMap((s) => [
            s.title,
            s.topic,
            ...s.entries.flatMap((w) => [
              w.term,
              getVocabularyTranslation(w, 'uz'),
              getVocabularyTranslation(w, 'ru'),
            ]),
          ]),
        ]
          .join(' ')
          .toLowerCase(),
        count: test.sections.reduce((sum, s) => sum + s.entries.length, 0),
      })),
    [book],
  )
  const visible = search ? index.filter((row) => row.text.includes(search)) : index
  const opened = expanded[skill] === undefined ? visible[0]?.test.id : expanded[skill]
  function change(next: Record<string, string>) {
    setParams(returnTo ? { ...next, returnTo } : next)
  }
  const wordCount = (count: number) => t(count + ' words', count + ' ta so‘z', 'Слов · ' + count)
  const selectedRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected) selectedRef.current?.scrollIntoView?.({ block: 'start' })
    else if (restore.current) {
      document
        .getElementById(restore.current + '-sections')
        ?.parentElement?.scrollIntoView?.({ block: 'nearest' })
      restore.current = null
    }
  }, [selected])
  const placeholder = c('Search tests or vocabulary')
  return (
    <div className="mw-page iv-page workspace-page">
      <div className="iv">
        <div className="iv-row iv-top">
          <Link className="mw-back" to="/vocabulary">
            <ArrowLeft />
            {t('Back to Vocabulary Arena', 'Vocabulary Arena’ga qaytish', 'К словарной арене')}
          </Link>
          {!selected && <VocabularyTestReturn returnTo={returnTo} />}
          {!selected && <VocabularyLanguageToggle accent="blue" />}
        </div>
        <header className="iv-row iv-hero">
          <i className="iv-cover" aria-hidden="true" />
          <div>
            <h1>IELTS Vocabulary</h1>
            <p>
              {t('Choose a skill and a full test.', 'Ko‘nikma va testni tanlang.', 'Выберите навык и тест.')}
            </p>
          </div>
          <Link className="iv-row iv-my" to="/vocabulary/my-words">
            <Bookmark fill="currentColor" />
            <UiText text="My Words" />
            <ArrowRight />
          </Link>
        </header>
        <nav className="iv-row iv-tabs" aria-label={c('IELTS vocabulary skills')}>
          {skills.map((s) => (
            <button
              key={s.id}
              aria-label={s.label}
              aria-current={skill === s.id ? 'page' : undefined}
              onClick={() => {
                setQuery('')
                change({ skill: s.id })
              }}
            >
              <i className="mw-art" data-art={s.id} aria-hidden="true" />
              {s.label}
            </button>
          ))}
        </nav>
        {selected && part ? (
          <div ref={selectedRef} className="iv-selection">
            <VocabularyTestReturn returnTo={returnTo} />
            <div className="iv-row iv-tools">
              <button
                className="mw-back"
                onClick={() => {
                  restore.current = selected.id
                  setExpanded({ ...expanded, [skill]: selected.id })
                  change({ skill })
                }}
              >
                <ArrowLeft />
                <UiText text="Back to full tests" />
              </button>
              <h2>{selected.title}</h2>
              <VocabularyLanguageToggle accent="blue" />
            </div>
            <div className="iv-panel iv-active">
              {selected.sections.length > 1 && (
                <div role="group" className="iv-switch" aria-label={c('Vocabulary sections')}>
                  {selected.sections.map((s, i) => (
                    <button
                      key={s.id}
                      aria-pressed={part.id === s.id}
                      onClick={() => change({ skill, test: params.get('test')!, part: String(i + 1) })}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              )}
              <div className="iv-row iv-topic">
                <div>
                  <h3>{part.topic || part.title}</h3>
                  <p>{wordCount(part.entries.length)}</p>
                  {part.prompt && (
                    <details>
                      <summary>
                        <UiText text="Test prompt" />
                      </summary>
                      {part.prompt}
                    </details>
                  )}
                </div>
                <Link className="mw-primary" to={withVocabularyReturnTo(path, returnTo)}>
                  <UiText text="Practise this set" />
                  <ArrowRight />
                </Link>
              </div>
            </div>
            <WordSaveProvider
              value={{ context: skill, origin: { label: selected.title + ' · ' + part.title, path } }}
            >
              <div key={part.id} className="iv-words">
                {part.entries.map((entry) => (
                  <IeltsVocabularyWord key={entry.id} entry={entry} accent="blue" />
                ))}
              </div>
            </WordSaveProvider>
          </div>
        ) : (
          <>
            <div className="iv-row iv-tools">
              <h2>
                {active.label}{' '}
                <span aria-live="polite">
                  ·{' '}
                  {t(
                    visible.length + (visible.length === 1 ? ' test' : ' tests'),
                    visible.length + ' ta test',
                    'Тестов ' + visible.length,
                  )}
                </span>
              </h2>
              <label className="iv-find">
                <Search />
                <input
                  type="search"
                  aria-label={placeholder}
                  placeholder={placeholder}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setExpanded({ ...expanded, [skill]: undefined })
                  }}
                />
              </label>
            </div>
            {visible.map(({ test, count }) => {
              const open = opened === test.id
              return (
                <section key={test.id} className={'iv-panel' + (open ? ' iv-active' : '')}>
                  <button
                    className="iv-row iv-test"
                    aria-label={c('Open {{value1}}', { value1: test.title })}
                    aria-expanded={open}
                    aria-controls={test.id + '-sections'}
                    onClick={() => setExpanded({ ...expanded, [skill]: open ? null : test.id })}
                  >
                    <b>{test.title}</b>
                    <span>{wordCount(count)}</span>
                    <ChevronDown />
                  </button>
                  <VocabularyPanel open={open} id={test.id + '-sections'}>
                    <div className="iv-parts">
                      {test.sections.map((section, i) => (
                        <button
                          className="iv-part"
                          key={section.id}
                          aria-label={c('View {{value1}} {{value2}}', {
                            value1: test.title,
                            value2: section.title,
                          })}
                          onClick={() =>
                            change({ skill, test: test.id.split('_').pop()!, part: String(i + 1) })
                          }
                        >
                          <b>{section.title}</b>
                          <span>{sectionText(section.topic)}</span>
                          <span className="iv-row iv-foot">
                            {wordCount(section.entries.length)}
                            <span className="mw-primary">
                              <UiText text="Open" />
                              <ArrowRight />
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </VocabularyPanel>
                </section>
              )
            })}
            {!visible.length && (
              <p role="status">
                <UiText text="No matching tests. Try another topic or word." />
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
