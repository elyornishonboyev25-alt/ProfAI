import type { CSSProperties } from 'react'

export type ProductObjectKind =
  | 'target'
  | 'listening'
  | 'writing'
  | 'speaking'
  | 'vocabulary'
  | 'sat'
const positions: Record<ProductObjectKind, string> = {
  target: '0% 0%',
  listening: '50% 0%',
  writing: '100% 0%',
  speaking: '0% 100%',
  vocabulary: '50% 100%',
  sat: '100% 100%',
}

export default function ProductObject({
  kind,
  className = '',
}: {
  kind: ProductObjectKind
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`product-object ${className}`}
      style={{ backgroundPosition: positions[kind] } as CSSProperties}
    />
  )
}
