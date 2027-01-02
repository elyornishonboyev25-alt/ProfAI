import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'

export default function LibraryPages<T>({ items, children, size = 6 }: { size?: number; items: T[]; children: (shown: T[]) => ReactNode }) {
  const [selected, setSelected] = useState(1)
  const t = useBillingText()
  const count = Math.ceil(items.length / size)
  const page = Math.min(selected, count)
  if (!count) return null
  const numbers = Array.from({ length: count }, (_, i) => i + 1).filter(
    (n) =>
      n === 1 ||
      n === count ||
      Math.abs(n - page) <= 1 ||
      (page <= 2 && n <= 3) ||
      (page >= count - 1 && n >= count - 2),
  )
  const change = (n: number) => {
    setSelected(n)
    const panel = document.querySelector('.il-body .il-controls')
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' })
  }
  return (
    <>
      {children(items.slice((page - 1) * size, page * size))}
      {count > 1 && (
        <nav className="il-pages" aria-label={t('Test pages', 'Test sahifalari', 'Страницы тестов')}>
          <button
            disabled={page === 1}
            onClick={() => change(page - 1)}
            aria-label={t('Previous', 'Oldingi', 'Назад')}
          >
            <ChevronLeft />
          </button>
          {numbers.map((n, i) => (
            <span key={n}>
              {n - numbers[i - 1] > 1 && <span>…</span>}
              <button aria-current={n === page ? 'page' : undefined} onClick={() => change(n)}>
                {n}
              </button>
            </span>
          ))}
          <button
            disabled={page === count}
            onClick={() => change(page + 1)}
            aria-label={t('Next', 'Keyingi', 'Далее')}
          >
            <ChevronRight />
          </button>
        </nav>
      )}
    </>
  )
}
