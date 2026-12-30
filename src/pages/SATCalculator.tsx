import { useScoreMotion } from '@/hooks/useScoreMotion'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, RotateCcw } from 'lucide-react'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { useBillingText } from '@/features/billing/copy'
import { estimateSectionScore } from '@/features/sat/scoreRanges'
import '@/components/sat/calculator.css'

export default function SATCalculator() {
  const motionRoot = useScoreMotion()
  const t = useBillingText()
  const first = useRef<HTMLInputElement>(null)
  const [answers, setAnswers] = useState({ rw: '45', math: '38' })
  const read = (section: 'rw' | 'math') =>
    /^\d{1,2}$/.test(answers[section]) ? estimateSectionScore(section, Number(answers[section])) : null
  const scores = { rw: read('rw'), math: read('math') }
  const total = scores.rw !== null && scores.math !== null ? scores.rw + scores.math : null
  const sections = [
    { key: 'rw', name: t('Reading & Writing', 'O‘qish va yozish', 'Чтение и письмо'), max: 54 },
    { key: 'math', name: t('Math', 'Matematika', 'Математика'), max: 44 },
  ] as const
  return (
    <>
      <div className="ivyCrystal calc-nav">
        <CrystalHeader library />
      </div>
      <main ref={motionRoot} className="digital-calc">
        <Link to="/sat" className="calc-back">
          <ArrowLeft />
          {t('Back to SAT Prep', 'SAT tayyorgarligiga qaytish', 'К подготовке SAT')}
        </Link>
        <header>
          <i className="calc-icon calc-device" />
          <div>
            <h1>{t('SAT Score Calculator', 'SAT ball kalkulyatori', 'Калькулятор баллов SAT')}</h1>
            <p>
              {t(
                'Enter the number of correct answers.',
                'To‘g‘ri javoblar sonini kiriting.',
                'Введите количество правильных ответов.',
              )}
            </p>
          </div>
        </header>
        <div className="calc-grid">
          <section className="calc-inputs">
            <h2>{t('Correct answers', 'To‘g‘ri javoblar', 'Правильные ответы')}</h2>
            {sections.map(({ key, name, max }) => {
              const invalid = answers[key] !== '' && scores[key] === null
              return (
                <div key={key} className="calc-row">
                  <i className={'calc-icon calc-' + key} />
                  <div>
                    <label htmlFor={key}>{name}</label>
                    <div className="calc-entry">
                      <input
                        id={key}
                        ref={key === 'rw' ? first : undefined}
                        inputMode="numeric"
                        autoComplete="off"
                        value={answers[key]}
                        placeholder="—"
                        aria-invalid={invalid}
                        aria-describedby={key + '-limit'}
                        onKeyDown={(event) => {
                          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
                          event.preventDefault()
                          const value = Number(answers[key])
                          if (!Number.isInteger(value)) return
                          const next = Math.max(0, Math.min(max, value + (event.key === 'ArrowUp' ? 1 : -1)))
                          setAnswers({ ...answers, [key]: String(next) })
                        }}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(event) => setAnswers({ ...answers, [key]: event.target.value.trim() })}
                      />
                      <span id={key + '-limit'}>/ {max}</span>
                    </div>
                    {invalid && (
                      <small role="alert">
                        {t('Enter a whole number', 'Butun son kiriting', 'Введите целое число')} (0–{max})
                      </small>
                    )}
                  </div>
                </div>
              )
            })}
          </section>
          <section className="calc-total" aria-live="polite" aria-atomic="true">
            <i className="calc-icon calc-cup" />
            <div>
              <h2>{t('Estimated Total', 'Taxminiy jami ball', 'Примерный балл')}</h2>
              <strong>{total ?? '—'} / 1600</strong>
            </div>
          </section>
          <section className="calc-breakdown">
            <h2>{t('Score Breakdown', 'Ballar taqsimoti', 'Баллы по разделам')}</h2>
            <dl>
              {sections.map(({ key, name }) => (
                <div key={key}>
                  <dt>{name}</dt>
                  <dd>{scores[key] ?? '—'}</dd>
                </div>
              ))}
              <div>
                <dt>{t('Total', 'Jami', 'Итого')}</dt>
                <dd>{total ?? '—'}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => {
                setAnswers({ rw: '', math: '' })
                first.current?.focus()
              }}
            >
              <RotateCcw />
              {t('Reset', 'Tozalash', 'Сбросить')}
            </button>
          </section>
        </div>
        <footer>
          {t(
            'Practice estimate only. Adaptive scoring may vary.',
            'Bu taxminiy natija. Adaptiv testda ball farq qilishi mumkin.',
            'Это примерный результат. Балл адаптивного теста может отличаться.',
          )}
        </footer>
      </main>
    </>
  )
}
