import { InlineLoader } from '@/components/brand/BrandLoader'

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export default function LoadingSpinner({ size = 'md', className = '' }: LoadingSpinnerProps) {
  return <InlineLoader size={{ sm: 16, md: 32, lg: 48 }[size]} className={className} />
}
