import type { ComponentType } from 'react'
type StickerTone = 'amber' | 'red' | 'rose' | 'emerald' | 'blue'

const tones: Record<StickerTone, string> = {
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-ivy-50 text-ivy-700',
  rose: 'bg-ivy-50 text-ivy-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  blue: 'bg-blue-50 text-blue-700',
}

export default function FeatureSticker({
  icon: Icon,
  tone = 'red',
  size = 'md',
  className = '',
}: {
  icon: ComponentType<{ className?: string }>
  tone?: StickerTone
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const dimensions = size === 'lg' ? 'h-12 w-12 rounded-2xl' : size === 'sm' ? 'h-8 w-8 rounded-[.7rem]' : 'h-10 w-10 rounded-xl'
  const iconSize = size === 'lg' ? 'h-5 w-5' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${dimensions} ${tones[tone]} ${className}`}
    >
      <Icon className={`relative ${iconSize}`} />
    </span>
  )
}
