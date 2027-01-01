import { useCopy } from '@/i18n/interface'
/** Small action indicator; inherits existing button color and dimensions. */
export function InlineLoader({
  size = 16,
  className = '',
  decorative = false,
}: {
  size?: number
  className?: string
  decorative?: boolean
}) {
  const { c } = useCopy()
  return (
    <span
      className={`arctic-inline-loader ${className}`}
      style={{ width: size, height: size }}
      role={decorative ? undefined : 'status'}
      aria-label={decorative ? undefined : c('Loading')}
      aria-hidden={decorative || undefined}
    >
      <svg viewBox="0 0 24 24" width={size} height={size} focusable="false" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" opacity=".2" />
        <path
          d="M12 3a9 9 0 0 1 9 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}
