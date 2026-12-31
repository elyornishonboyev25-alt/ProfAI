import { useMemo, useRef } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { LibraryPagination, LIBRARY_PAGE_SIZE } from '@/components/learning/LibraryControls'
import CollectionHeader, { searchableWord } from '@/components/vocab/CollectionHeader'
import { articles } from '@/data/articles'
import { useBillingText } from '@/features/billing/copy'

export default function ArticlesVocabulary() {
  const t = useBillingText()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const setQuery = (q: string) => setParams(q ? { q } : {}, { replace: true })
  const tools = useRef<HTMLDivElement>(null)
  const catalog = useMemo(
    () =>
      articles.map((article) => ({
        article,
        text: [article.title, article.category, ...article.vocabulary.map(searchableWord)]
          .join(' ')
          .toLowerCase(),
      })),
    [],
  )
  const visible = catalog.filter((row) => row.text.includes(query.toLowerCase().trim()))
  const page = Math.max(
    1,
    Math.min(
      Math.ceil(visible.length / LIBRARY_PAGE_SIZE),
      Number.parseInt(params.get('page') ?? '', 10) || 1,
    ),
  )
  const hint = t('Search articles or vocabulary', 'Maqola yoki so‘z qidirish', 'Искать статьи или слова')
  return (
    <div className="mw-page iv-page workspace-page">
      <div className="iv iv-articles">
        <CollectionHeader article />
        <div ref={tools} className="iv-row iv-tools">
          <h2>
            {t('Article sets', 'Maqolalar', 'Статьи')} <span aria-live="polite">· {visible.length}</span>
          </h2>
          <label className="iv-find">
            <Search />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={hint}
              aria-label={hint}
            />
          </label>
        </div>
        {!visible.length && (
          <button className="mw-back" onClick={() => setQuery('')}>
            {t('No matches. Clear search', 'Topilmadi. Qidiruvni tozalash', 'Нет совпадений. Сбросить поиск')}
          </button>
        )}
        <div className="iv-articles-grid">
          {visible.slice((page - 1) * LIBRARY_PAGE_SIZE, page * LIBRARY_PAGE_SIZE).map(({ article }) => (
            <Link
              className="iv-article"
              key={article.id}
              state={{ articleList: params.toString() }}
              to={'/vocabulary/articles/' + article.slug}
            >
              <i aria-hidden="true" data-topic={article.category} />
              <small>{article.category}</small>
              <h3>{article.title}</h3>
              <div className="iv-row iv-foot">
                {article.vocabulary.length} {t('words', 'ta so‘z', 'сл.')}
                <span className="mw-primary">
                  {t('Study set', 'O‘rganish', 'Изучить')}
                  <ArrowRight />
                </span>
              </div>
            </Link>
          ))}
        </div>
        <LibraryPagination
          page={page}
          total={visible.length}
          onPage={(value) => {
            setParams({ ...(query && { q: query }), page: String(value) })
            tools.current?.scrollIntoView({ block: 'start' })
          }}
        />
      </div>
    </div>
  )
}
