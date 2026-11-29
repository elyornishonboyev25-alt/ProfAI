import { BrandLoader } from '@/components/brand/BrandLoader'
import { useCopy } from '@/i18n/interface'

export default function BrandPageLoader({
  label = 'Preparing your workspace',
  compact = false,
  detail,
  fullscreen = false,
}: {
  label?: string
  compact?: boolean
  detail?: string
  fullscreen?: boolean
}) {
  const { c } = useCopy()
  return (
    <div className={fullscreen ? 'brand-loading-screen' : `brand-page-loader${compact ? ' brand-page-loader--compact' : ''}`} role="status" aria-live="polite" aria-busy="true">
      <BrandLoader />
      <span className="brand-loading-status">{c(label)}{detail ? ` — ${c(detail)}` : ''}</span>
    </div>
  )
}
