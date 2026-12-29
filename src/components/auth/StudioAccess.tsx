import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import ProductObject from '@/components/brand/ProductObject'
import LanguageSelector from '@/components/layout/LanguageSelector'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/studio-access.css'

type Props = {
  children: ReactNode
  mode: 'login' | 'start' | 'bonus'
  onBack?: () => void
  step?: number
  total?: number
  steps?: string[]
}

export default function StudioAccess({
  children,
  mode,
  onBack,
  step,
  total,
  steps,
}: Props) {
  const t = useBillingText()
  const captions = {
    login: t('Welcome back.', 'Yana xush kelibsiz.', 'С возвращением.'),
    start: t('Your study plan.', 'Tayyorgarlik rejangiz.', 'Ваш учебный план.'),
    bonus: t('A welcome gift.', 'Siz uchun sovg‘a.', 'Приветственный подарок.'),
  }
  return (
    <div className={'studio-access launch-flow access-' + mode}>
      <header className="access-header">
        <Link to="/" aria-label="IvyGoo">
          <BrandLogo height={38} />
        </Link>
        <LanguageSelector />
      </header>
      <main className="access-layout">
        {steps ? (
          <aside
            className="access-rail"
            aria-label={t(
              'Your study plan',
              'Tayyorgarlik rejangiz',
              'Ваш учебный план',
            )}
          >
            <p className="access-rail-label">
              {t('YOUR NEXT CHAPTER', 'YANGI BOSQICH', 'ВАШ СЛЕДУЮЩИЙ ШАГ')}
            </p>
            <ol>
              {steps.map((label, index) => (
                <li
                  key={label}
                  aria-label={label}
                  className={
                    index + 1 === step
                      ? 'is-current'
                      : index + 1 < (step || 1)
                        ? 'is-complete'
                        : ''
                  }
                  aria-current={index + 1 === step ? 'step' : undefined}
                >
                  <span>{index + 1 < (step || 1) ? '✓' : index + 1}</span>
                  <strong>{label}</strong>
                </li>
              ))}
            </ol>
            <div className="access-rail-note">
              <ProductObject kind="vocabulary" />
              <p>
                {t(
                  'Your goals. Your pace. One clear plan.',
                  'Maqsadingiz. Sur’atingiz. Aniq rejangiz.',
                  'Ваша цель. Ваш темп. Понятный план.',
                )}
              </p>
            </div>
          </aside>
        ) : (
          <aside className="access-art" aria-hidden="true">
            <ProductObject kind={mode === 'bonus' ? 'target' : 'vocabulary'} />
            <div>
              <small>IELTS · Digital SAT</small>
              <em>{captions[mode]}</em>
            </div>
          </aside>
        )}
        <section className="access-panel">
          {onBack && step && total ? (
            <div className="access-steps">
              <button
                type="button"
                onClick={onBack}
                aria-label={t(
                  'Previous step',
                  'Oldingi qadam',
                  'Предыдущий шаг',
                )}
              >
                <ArrowLeft size={18} />
              </button>
              <progress
                aria-label={t(
                  'Setup progress',
                  'Reja tuzish bosqichi',
                  'Прогресс настройки',
                )}
                value={step}
                max={total}
              />
              <span>
                {step} / {total}
              </span>
            </div>
          ) : null}
          {children}
        </section>
      </main>
    </div>
  )
}
