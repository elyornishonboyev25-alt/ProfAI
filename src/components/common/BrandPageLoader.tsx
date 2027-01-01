import { useCopy } from '@/i18n/interface'

declare global {
  interface Window {
    loadingLayout?: (path: string, search: string) => string
  }
}

export default function BrandPageLoader({
  label = 'Preparing your workspace',
  compact = false,
  exam = false,
  detail,
  fullscreen = false,
}: {
  label?: string
  compact?: boolean
  exam?: boolean
  detail?: string
  fullscreen?: boolean
}) {
  const { c } = useCopy()
  const layout = exam
    ? 'exam'
    : detail
      ? 'list'
      : (window.loadingLayout?.(location.pathname, location.search) ?? 'cards')
  return (
    <div
      className={
        fullscreen
          ? 'brand-loading-screen'
          : `brand-page-loader${compact ? ' brand-page-loader--compact' : ''}`
      }
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="page-skeleton" data-layout={layout} aria-hidden="true">
        <i />
        <i />
        <i />
        <section>
          {Array.from({ length: 6 }, (_, index) => (
            <b key={index} />
          ))}
        </section>
      </div>
      <span className="brand-loading-status">
        {c(label)}
        {detail ? ` — ${c(detail)}` : ''}
      </span>
    </div>
  )
}
