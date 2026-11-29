import { ReactNode } from 'react'
import { InlineLoader } from '@/components/brand/BrandLoader'

interface ButtonProps {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'glass'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  loading?: boolean
  className?: string
  onClick?: () => void
  type?: 'button' | 'submit' | 'reset'
}

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className = '',
  onClick,
  type = 'button'
}: ButtonProps) {
  const baseClasses = `ivygoo-button ivygoo-button-${variant} ` + 'inline-flex items-center justify-center rounded-xl font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 active:scale-[0.98] motion-reduce:transform-none'

  const variantClasses = {
    primary: 'bg-gradient-to-r from-[#DC2626] via-[#EF4444] to-[#B91C1C] text-white shadow-[0_10px_26px_rgba(239,68,68,0.38)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(239,68,68,0.48)] focus:ring-red-400',
    secondary: 'border border-red-200 bg-red-50 text-red-700 shadow-sm hover:bg-red-100 focus:ring-red-300',
    outline: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 focus:ring-red-300',
    ghost: 'text-slate-600 hover:bg-red-50 hover:text-red-700 focus:ring-red-300',
    glass: 'border border-red-100 bg-white/90 text-slate-700 shadow-[0_8px_20px_rgba(15,23,42,0.08)] backdrop-blur hover:bg-white'
  }

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-6 py-3 text-base'
  }

  const disabledClasses = disabled || loading ? 'opacity-50 cursor-not-allowed' : ''

  return (
    <button
      type={type}
      className={`${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${disabledClasses} ${className}`}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading && (
        <InlineLoader decorative className="-ml-1 mr-2" />
      )}
      {children}
    </button>
  )
}
