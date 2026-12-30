import { useDeferredValue, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ChevronDown, Search } from 'lucide-react'
import { articles, articleCategories, articleWordCount, type ArticleCategory } from '@/data/articles'
import { getArticleProgressMap } from '@/utils/articleProgressStore'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import { LibraryPagination, LIBRARY_PAGE_SIZE } from '@/components/learning/LibraryControls'
import './reading-library.css'

const featuredArticles = new Set(articles.slice(0, 4).map((article) => article.slug))
const featured: ArticleCategory[] = ['Mindset', 'Science', 'Society', 'Learning']
const more = articleCategories.filter(
  (category) => !featured.includes(category) && articles.some((a) => a.category === category),
)

export default function Articles() {
  const { c, language } = useCopy()
  const t = useBillingText()
  const [params, setParams] = useSearchParams()
  const active = articleCategories.find((category) => category === params.get('topic')) ?? 'All'
  const query = params.get('q') ?? ''
  const search = useDeferredValue(query.trim().toLowerCase())
  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const progress = useMemo(() => getArticleProgressMap(), [])
  const completed = articles.filter((a) => (progress[a.slug] ?? 0) >= 90).length
  const filtered = articles.filter(
    (a) =>
      (active === 'All' || a.category === active) &&
      (!search ||
        [a.title, a.teaser, a.category, c(a.category), ...a.tags].some((s) =>
          s.toLowerCase().includes(search),
        )),
  )
  const page = Math.max(
    1,
    Math.min(Math.ceil(filtered.length / LIBRARY_PAGE_SIZE), Math.floor(Number(params.get('page'))) || 1),
  )
  const selectedMore = active !== 'All' && more.includes(active)
  return (
    <div className="read-library">
      <section aria-labelledby="library-title">
        <header>
          <div>
            <Link to="/academic-skills">
              <ArrowLeft />
              {c('Back to Academic Skills')}
            </Link>
            <h1 id="library-title">{c('Reading Library')}</h1>
            <p>
              {t(
                `Explore ${articles.length} articles and build your vocabulary.`,
                `${articles.length} ta maqolani o‘qing va so‘z boyligingizni oshiring.`,
                `Читайте статьи (${articles.length}) и пополняйте словарный запас.`,
              )}
            </p>
          </div>
          <i aria-hidden="true" />
          <div
            className="read-ring"
            style={{
              background: `conic-gradient(#064aff ${(completed / articles.length) * 100}%,#cfd2d6 0)`,
            }}
          >
            <div>
              <strong>
                {completed} / {articles.length}
              </strong>
              {c('Completed')}
            </div>
          </div>
        </header>
        <div className="read-filters" role="group" aria-label={c('Reading tools')}>
          <label>
            <Search />
            <input
              type="search"
              aria-label={c('Search articles')}
              placeholder={c('Search articles')}
              value={query}
              onChange={(e) => update('q', e.target.value)}
            />
          </label>
          {['All', ...featured].map((topic) => (
            <button
              key={topic}
              aria-pressed={active === topic}
              onClick={() => update('topic', topic === 'All' ? '' : topic)}
            >
              {c(topic)}
            </button>
          ))}
          <label className="read-more" data-active={selectedMore}>
            <select
              aria-label={c('Topic')}
              value={selectedMore ? active : ''}
              onChange={(e) => update('topic', e.target.value)}
            >
              <option value="">{t('More', 'Boshqa', 'Ещё')}</option>
              {more.map((topic) => (
                <option key={topic} value={topic}>
                  {c(topic)}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
        </div>
        <div role="status" className={active === 'All' && !search ? 'sr-only' : 'read-status'}>
          {c('Articles found')}: {filtered.length}
        </div>
        {!filtered.length && (
          <div className="read-empty">
            <h2>{c('No matching articles')}</h2>
            <p>{c('Try another topic or clear your search.')}</p>
            <button onClick={() => setParams({}, { replace: true })}>{c('Show all articles')}</button>
          </div>
        )}
        <div className="read-grid">
          {filtered.slice((page - 1) * LIBRARY_PAGE_SIZE, page * LIBRARY_PAGE_SIZE).map((article) => {
            const percent = Math.max(0, Math.min(100, progress[article.slug] ?? 0))
            const read = percent >= 90
            return (
              <Link key={article.slug} to={'/articles/' + article.slug} title={article.teaser}>
                <i data-topic={article.category} aria-hidden="true" />
                <div>
                  <strong>
                    {c(article.category)} {read && <CheckCircle2 />}
                  </strong>
                  <h2>{article.title}</h2>
                  {!featuredArticles.has(article.slug) && (
                    <small>
                      {article.readMinutes} {c('min')} · {articleWordCount(article).toLocaleString(language)}{' '}
                      {c('words')}
                    </small>
                  )}
                  {percent > 0 && <progress value={percent} max={100} aria-label={c('Reading progress')} />}
                  <span>
                    {read ? c('Read again') : percent ? c('Continue') : t('Read article', 'O‘qish', 'Читать')}
                    <ArrowRight />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
        <LibraryPagination
          page={page}
          total={filtered.length}
          onPage={(value) => {
            update('page', String(value))
            document.querySelector('.read-filters')?.scrollIntoView({ block: 'start' })
          }}
        />
        <Link className="read-vocab" to="/vocabulary/articles">
          <BookOpen />
          {c('Articles Vocabulary')}
          <ArrowRight />
        </Link>
      </section>
    </div>
  )
}
