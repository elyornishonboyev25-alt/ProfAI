import { BookOpenText } from 'lucide-react'
import { CAMBRIDGE_BOOKS, CAMBRIDGE_FIRST_BOOK, CAMBRIDGE_LAST_BOOK } from '@/utils/cambridgeIelts'
import type { CompactIeltsTestRow } from './CompactIeltsCatalog'
import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import '@/styles/cambridge-catalog.css'

export default function CambridgeBookFilter({ rows, selectedBook, onSelect }: {
  rows: CompactIeltsTestRow[]
  selectedBook: number
  onSelect: (book: number) => void
}) {
  const { c: uiCopy } = useCopy()
  return <div className="tl-cambridge-books" role="group" aria-label={uiCopy('Cambridge books')}>
    <div className="tl-cambridge-heading">
      <span><BookOpenText size={20} aria-hidden="true" /> Cambridge IELTS {CAMBRIDGE_FIRST_BOOK}–{CAMBRIDGE_LAST_BOOK}</span>
      <button type="button" aria-pressed={selectedBook === 0} onClick={() => onSelect(0)}><UiText text="All books" /></button>
    </div>
    <div className="tl-cambridge-book-grid">
      {CAMBRIDGE_BOOKS.map(({ book, tests }) => {
        const ready = tests.filter(test => rows.some(row => row.available && row.cambridge?.book === book && row.cambridge.test === test.test))
        return <button key={book} type="button" className="tl-cambridge-book" aria-pressed={selectedBook === book}
          aria-label={`Cambridge IELTS ${book}: ${uiCopy('{{value1}} of 4 tests available', { value1: String(ready.length) })}`}
          onClick={() => onSelect(book)}>
          <strong>Cambridge {book}</strong>
          <span className="tl-cambridge-test-slots" aria-hidden="true">{tests.map(test =>
            <span key={test.test} className={ready.some(item => item.test === test.test) ? 'is-ready' : ''}>{test.test}</span>)}</span>
          <small>{ready.length}/4 <UiText text="Available" /></small>
        </button>
      })}
    </div>
  </div>
}
