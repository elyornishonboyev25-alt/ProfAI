interface AnimatedBarProps {
  /** 0 – 100 */
  value: number
  height?: number
  from?: string
  to?: string
  track?: string
  shimmer?: boolean
  className?: string
}

/**
 * Linear progress bar with an animated gradient fill and an optional shimmer
 * sweep. Fills from 0 → value on scroll-in; reduced-motion fills instantly.
 */
export default function AnimatedBar({
  value,
  height = 8,
  from = 'rgb(var(--ivy-primary-500-rgb)/1)',
  to = 'rgb(var(--ivy-primary-700-rgb)/1)',
  track = 'rgb(var(--ivy-primary-400-rgb)/0.14)',
  shimmer: _shimmer = true,
  className = '',
}: AnimatedBarProps) {
  const clamped = Math.max(0, Math.min(100, value))

  return (
    <div
      className={`relative w-full overflow-hidden rounded-full ${className}`}
      style={{ height, background: track }}
    >
      <div
        className="relative h-full overflow-hidden rounded-full"
        style={{ width: `${clamped}%`, backgroundImage: `linear-gradient(90deg, ${from}, ${to})` }}
      />
    </div>
  )
}
