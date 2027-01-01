import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Headphones,
  Mic,
  Newspaper,
  PenLine,
  Plus,
  Trash2,
  Volume2,
  Wand2,
  Search,
  Layers,
  Link2,
  Keyboard,
  CheckCircle2,
  X,
} from 'lucide-react'
import { getVocabularyTranslation } from '@/utils/vocabularyTranslation'
import { useAuthStore } from '@/store/authStore'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/my-vocabulary.css'
import { usePronunciation } from '@/components/vocab/activities'
import { VocabularyLanguageToggle, VocabularyTranslation } from '@/components/vocab/VocabularyLanguage'
import { explainWord } from '@/services/geminiAI'
import {
  addSavedWord,
  getAllSavedWords,
  getSavedWords,
  removeSavedWord,
  subscribeSavedWords,
  type VocabContext,
} from '@/utils/myVocabularyStore'

const CONTEXTS: Array<{
  key: VocabContext
  label: string
  desc: string
  siteLink: { to: string; label: string }
}> = [
  {
    key: 'sat',
    label: 'SAT',
    desc: 'Words saved from SAT Full Mock English modules.',
    siteLink: { to: '/vocabulary/sat', label: 'SAT Full Mock sets' },
  },
  {
    key: 'reading',
    label: 'Reading',
    desc: 'Words you met in reading passages.',
    siteLink: { to: '/vocabulary/ielts?skill=reading', label: 'IELTS reading sets' },
  },
  {
    key: 'listening',
    label: 'Listening',
    desc: 'Words you met while listening.',
    siteLink: { to: '/vocabulary/ielts?skill=listening', label: 'IELTS listening sets' },
  },
  {
    key: 'writing',
    label: 'Writing',
    desc: 'Vocabulary for Writing Task 1 and Task 2 topics.',
    siteLink: { to: '/vocabulary/ielts?skill=writing', label: 'IELTS writing sets' },
  },
  {
    key: 'speaking',
    label: 'Speaking',
    desc: 'Vocabulary for Speaking questions and cue cards.',
    siteLink: { to: '/vocabulary/ielts?skill=speaking', label: 'IELTS speaking sets' },
  },
  {
    key: 'article',
    label: 'Articles',
    desc: 'Words you met inside articles.',
    siteLink: { to: '/vocabulary/articles', label: 'Article sets' },
  },
]

type Filter = 'all' | 'ai' | 'manual' | 'studio'

function useWords(context?: VocabContext) {
  const [version, update] = useState(0)
  const owner = useAuthStore((state) => state.user?.id)
  useEffect(() => subscribeSavedWords(() => update((n) => n + 1)), [])
  return useMemo(() => (context ? getSavedWords(context) : getAllSavedWords()), [context, version, owner])
}

function WordIcon({ name }: { name: VocabContext | 'dictionary' }) {
  const icons: Partial<Record<typeof name, typeof BookOpen>> = { listening: Headphones, speaking: Mic, writing: PenLine, article: Newspaper }
  const Icon = icons[name] ?? BookOpen
  return <Icon aria-hidden="true" size={24} />
}

function Overview() {
  const t = useBillingText()
  const words = useWords()
  const { language } = useCopy()
  function unit(n: number) {
    const plural = new Intl.PluralRules(language).select(n)
    return t(
      n === 1 ? 'word' : 'words',
      'ta so‘z',
      plural === 'one' ? 'слово' : plural === 'few' ? 'слова' : 'слов',
    )
  }
  return (
    <div className="mw-page">
      <div className="mw-wrap">
        <Link className="mw-back" to="/vocabulary">
          <ArrowLeft />
          {t('Back to Vocabulary Arena', 'Vocabulary Arena’ga qaytish', 'К словарной арене')}
        </Link>
        <header className="mw-hero">
          <WordIcon name="dictionary" />
          <div>
            <h1>
              <UiText text="My Words" />
            </h1>
            <p>
              {t(
                'Choose a collection to practise.',
                'Mashq qilish uchun to‘plamni tanlang.',
                'Выберите коллекцию для тренировки.',
              )}
            </p>
          </div>
          <strong>
            <Bookmark fill="currentColor" />
            {words.length} {unit(words.length)} {t('saved', 'saqlangan', 'сохранено')}
          </strong>
        </header>
        <div className="mw-grid">
          {CONTEXTS.map((c) => {
            const count = words.filter((w) => w.context === c.key).length
            return (
              <Link key={c.key} data-context={c.key} to={'/vocabulary/my-words/' + c.key}>
                <WordIcon name={c.key} />
                <div>
                  <h2>
                    <UiText text={c.label} />
                  </h2>
                  <p>
                    {count} {unit(count)}
                  </p>
                  <span className="mw-primary">
                    <UiText text="Open" /> <ArrowRight />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
function AddWordForm({ context, onAdded }: { context: VocabContext; onAdded: () => void }) {
  const { c: uiCopy } = useCopy()
  const t = useBillingText()
  const [saved, setSaved] = useState('')
  const [term, setTerm] = useState('')
  const [definition, setDefinition] = useState('')
  const [example, setExample] = useState('')
  const [synonym, setSynonym] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const autofill = async () => {
    if (busy || !term.trim()) return
    setBusy(true)
    setErr(null)
    try {
      const res = await explainWord(term.trim(), '', 'en')
      setDefinition(res.definition)
      setExample(res.example)
      setSynonym(res.synonym)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'AI autofill failed.')
    } finally {
      setBusy(false)
    }
  }

  const save = () => {
    if (busy || !term.trim() || !definition.trim()) return
    setErr(null)
    const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ')
    const duplicate = getSavedWords(context).some(
      (w) => normalize(w.term) === normalize(term) && normalize(w.definition) === normalize(definition),
    )
    if (duplicate) {
      setErr(t('This meaning is already saved.', 'Bu ma’no avval saqlangan.', 'Это значение уже сохранено.'))
      return
    }
    addSavedWord({ preserveSense: true, term, definition, example, synonym, source: 'manual', context })
    setSaved(term.trim())
    setTerm('')
    setDefinition('')
    setExample('')
    setSynonym('')
    onAdded()
  }

  return (
    <form
      className="mw-panel mw-form"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <h2>
        <Plus />
        <UiText text="Add your own word" />
      </h2>
      <div>
        <input
          disabled={busy}
          required
          value={term}
          onChange={(e) => {
            setTerm(e.target.value)
            setSaved('')
            setErr(null)
          }}
          aria-label={uiCopy('Word or phrase')}
          placeholder={uiCopy('Word or phrase')}
        />
        <button type="button" onClick={autofill} disabled={!term.trim() || busy}>
          <Wand2 />
          {busy ? '…' : <UiText text="AI fill" />}
        </button>
      </div>
      {[
        { label: uiCopy('Definition'), value: definition, set: setDefinition },
        { label: uiCopy('Example (optional)'), value: example, set: setExample },
        { label: uiCopy('Synonym (optional)'), value: synonym, set: setSynonym },
      ].map((field, i) => (
        <input
          disabled={busy}
          key={field.label}
          required={i === 0}
          aria-label={field.label}
          placeholder={field.label}
          value={field.value}
          onChange={(e) => field.set(e.target.value)}
        />
      ))}
      {saved && <p role="status">{saved} · {t('Saved', 'Saqlandi', 'Сохранено')}</p>}
      {err && <p role="alert">{err}</p>}
      <button className="mw-primary" disabled={busy || !term.trim() || !definition.trim()}>
        <Plus />
        <UiText text="Add to set" />
      </button>
    </form>
  )
}
const modes = [
  { id: 'flashcards', icon: Layers, label: 'Flashcards' },
  { id: 'matching', icon: Link2, label: 'Matching Game' },
  { id: 'quiz', icon: CheckCircle2, label: 'Quiz' },
  { id: 'typing', icon: Keyboard, label: 'Typing Drill' },
]
function Collection({ context }: { context: VocabContext }) {
  const t = useBillingText()
  const meta = CONTEXTS.find((c) => c.key === context)!
  const { speak, stop, speakingText, isSupported } = usePronunciation()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const words = useWords(context)
  const search = query.toLowerCase().trim()
  const filtered = words.filter(
    (w) =>
      (filter === 'all' || w.source === filter) &&
      (!search ||
        [
          w.term,
          w.definition,
          w.example,
          w.synonym,
          getVocabularyTranslation(w, 'uz'),
          getVocabularyTranslation(w, 'ru'),
        ].some((v) => v?.toLowerCase().includes(search))),
  )
  const filters: Record<Filter, string> = {
    all: t('All', 'Hammasi', 'Все'),
    ai: 'AI',
    manual: t('You', 'Siz', 'Вы'),
    studio: 'Studio',
  }
  const clear = () => {
    setFilter('all')
    setQuery('')
    setRemoving(null)
  }
  return (
    <div className="mw-page">
      <div className="mw-detail">
        <div className="mw-controls">
          <Link className="mw-back" to="/vocabulary/my-words">
            <ArrowLeft />
            <UiText text="My Words" />
          </Link>
          <VocabularyLanguageToggle accent="blue" />
        </div>
        <header>
          <WordIcon name={context} />
          <div>
            <h1>
              <UiText text={meta.label} />
            </h1>
            <p>
              <UiText text={meta.desc} />
            </p>
          </div>
          <Link className="mw-primary" to={meta.siteLink.to}>
            <UiText text={meta.siteLink.label} />
            <ArrowRight />
          </Link>
        </header>
        {words.length > 0 && (
          <nav
            className="mw-modes"
            aria-label={t('Study these words', 'So‘zlarni mashq qilish', 'Тренировка слов')}
          >
            {modes.map(({ id, icon: Icon, label }) => (
              <Link key={id} data-activity={id} to={'/vocabulary/my-words/' + context + '/' + id}>
                <Icon />
                <UiText text={label} />
                <ArrowRight />
              </Link>
            ))}
          </nav>
        )}
        <div className="mw-columns">
          <AddWordForm context={context} onAdded={clear} />
          <section className="mw-panel mw-list">
            <div className="mw-tools">
              <h2>
                <Bookmark />
                <UiText text="Saved words" /> <span aria-live="polite">{filtered.length}</span>
              </h2>
              <label>
                <Search />
                <input
                  type="search"
                  aria-label={t('Search words', 'So‘z qidirish', 'Поиск слов')}
                  placeholder={t('Search words', 'So‘z qidirish', 'Поиск слов')}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </div>
            <div className="mw-filters">
              {(Object.keys(filters) as Filter[]).map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {filters[f]} {f === 'all' ? words.length : words.filter((w) => w.source === f).length}
                </button>
              ))}
            </div>
            {!words.length ? (
              <p>
                <UiText text="No words yet. Select a word while studying and tap “Ask AI”, or add one above." />
              </p>
            ) : !filtered.length ? (
              <button onClick={clear}>
                {t(
                  'No matches · Clear filters',
                  'Topilmadi · Filtrlarni tozalash',
                  'Ничего не найдено · Сбросить фильтры',
                )}
              </button>
            ) : null}
            {filtered.map((w) => (
              <article key={w.id} className="my-vocabulary-word">
                <div>
                  <h3>
                    {w.term} <small>{filters[w.source]}</small>
                  </h3>
                  <VocabularyTranslation entry={w} />
                  <p>{w.definition}</p>
                  {w.example && <em>“{w.example}”</em>}
                  {w.synonym && <p>≈ {w.synonym}</p>}
                  {w.origin && (
                    <p>
                      <UiText text="From:" /> {w.origin}
                    </p>
                  )}
                  {w.origins?.map((o) => (
                    <Link key={o.path + o.questionId} to={o.path}>
                      <UiText text="From:" /> <UiText text={o.label} />
                    </Link>
                  ))}
                </div>
                <aside>
                  {isSupported && (
                    <button
                      aria-label={t('Pronounce', 'Talaffuz', 'Произнести') + ' ' + w.term}
                      aria-pressed={speakingText === w.term}
                      onClick={() => (speakingText === w.term ? stop() : speak(w.term))}
                    >
                      <Volume2 />
                    </button>
                  )}
                  {removing === w.id ? (
                    <>
                      <button
                        className="mw-delete"
                        onClick={() => {
                          removeSavedWord(w.id)
                          setRemoving(null)
                        }}
                      >
                        <UiText text="Remove" />
                      </button>
                      <button
                        aria-label={t('Cancel', 'Bekor qilish', 'Отмена')}
                        onClick={() => setRemoving(null)}
                      >
                        <X />
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setRemoving(w.id)}
                      aria-label={t('Remove', 'O‘chirish', 'Удалить') + ' ' + w.term}
                    >
                      <Trash2 />
                    </button>
                  )}
                </aside>
              </article>
            ))}
          </section>
        </div>
      </div>
    </div>
  )
}
export default function MyWordsVocabulary() {
  const owner = useAuthStore((state) => state.user?.id ?? 'guest')
  const { wordsContext } = useParams()
  const meta = CONTEXTS.find((c) => c.key === wordsContext)
  if (!wordsContext) return <Overview />
  return meta ? (
    <Collection key={owner + meta.key} context={meta.key} />
  ) : (
    <Navigate to="/vocabulary/my-words" replace />
  )
}
