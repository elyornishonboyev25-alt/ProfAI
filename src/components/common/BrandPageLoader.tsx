import { InlineLoader, PenguinMotion } from '@/components/brand/BrandLoader'
import { useCopy } from '@/i18n/interface'

export default function BrandPageLoader({
  label = 'Preparing your workspace',
  compact = false,
  detail,
}: {
  label?: string
  compact?: boolean
  detail?: string
}) {
  const { c } = useCopy()
  return (
    <div className={`relative flex w-full min-w-0 items-center justify-center px-5 ${compact ? 'min-h-[70vh]' : 'min-h-[56vh]'}`} role="status" aria-live="polite">
      <div className="flex max-w-sm flex-col items-center gap-3 text-center">
        <PenguinMotion />
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{c(label)}</p>
        {detail ? <p className="text-xs text-slate-500">{c(detail)}</p> : null}
        <InlineLoader decorative />
      </div>
    </div>
  )
}
