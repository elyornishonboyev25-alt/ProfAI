import { useScoreMotion } from '@/hooks/useScoreMotion'
import { useAuthStore } from '@/store/authStore'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import '@/components/sat/calculator.css'
import '@/components/catalog/bands.css'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Minus, Plus } from 'lucide-react'
import { calculateBandScore } from '@/utils/ieltsUtils'
import '@/components/catalog/listening-band.css'
import '@/components/catalog/reading-band.css'

type Mode = 'listening' | 'academic' | 'general'
// Minimum correct answers for estimated bands 2.0 through 9.0, in half-band steps.
const thresholds: Record<Exclude<Mode, 'listening'>, number[]> = {
  academic: [0, 3, 5, 8, 10, 13, 15, 19, 23, 27, 30, 33, 35, 37, 39],
  general: [0, 6, 9, 12, 15, 19, 23, 27, 30, 32, 34, 36, 37, 39, 40],
}
export function estimatedBand(correct: number, mode: Mode): number {
  const bounded = Math.max(0, Math.min(40, Math.floor(correct)))
  if (mode === 'listening') return calculateBandScore(bounded)
  return thresholds[mode].reduce((band, minimum, index) => (bounded >= minimum ? 2 + index / 2 : band), 0)
}
export const overallBand = (scores: number[]) =>
  Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 2) / 2
const skills = ['Listening', 'Reading', 'Writing', 'Speaking']
const example = [8, 7.5, 7, 7.5]
function OverallCalculator() {
  const motionRoot = useScoreMotion()
  const guest = useAuthStore((state) => !state.user)
  const [scores, setScores] = useState(example)
  const [raw, setRaw] = useState(23)
  const [mode, setMode] = useState<Mode>('listening')
  const total = overallBand(scores).toFixed(1)
  function change(index: number, value: number) {
    setScores((previous) => previous.map((score, i) => (i === index ? Math.max(0, Math.min(9, value)) : score)))
  }
  return (
    <div className="band-page">
      <div className="ivyCrystal calc-nav">
        <CrystalHeader library name={guest ? 'Guest' : undefined} />
      </div>
      <main ref={motionRoot} className="digital-calc bands">
        <Link to="/ielts" className="calc-back">
          <ArrowLeft />
          Back to IELTS Prep
        </Link>
        <header>
          <i className="calc-icon calc-device" />
          <div>
            <h1>IELTS Band Score Calculator</h1>
            <p>Enter your band scores.</p>
          </div>
        </header>
        <div className="calc-grid">
          <section className="calc-inputs">
            <h2>Section scores</h2>
            {skills.map((name, i) => (
              <div key={name} role="group" aria-label={name} className="band-row">
                <i className={'calc-icon ' + name} />
                <strong>{name}</strong>
                <button
                  aria-label={'Decrease ' + name}
                  disabled={scores[i] === 0}
                  onClick={() => change(i, scores[i] - 0.5)}
                >
                  <Minus />
                </button>
                <output aria-label={name + ' band'}>{scores[i].toFixed(1)}</output>
                <button
                  aria-label={'Increase ' + name}
                  disabled={scores[i] === 9}
                  onClick={() => change(i, scores[i] + 0.5)}
                >
                  <Plus />
                </button>
              </div>
            ))}
          </section>
          <section className="calc-total">
            <i className="calc-icon calc-cup" />
            <div aria-live="polite">
              <h2>Overall Band</h2>
              <strong>{total} / 9</strong>
            </div>
          </section>
          <section className="calc-breakdown">
            <h2>Score Breakdown</h2>
            <dl>
              {skills.map((name, i) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{scores[i].toFixed(1)}</dd>
                </div>
              ))}
              <div>
                <dt>Overall</dt>
                <dd>{total}</dd>
              </div>
            </dl>
            <button
              onClick={() => {
                setScores([0, 0, 0, 0])
                setRaw(0)
                setMode('listening')
              }}
            >
              <RotateCcw />
              Reset
            </button>
          </section>
        </div>
        <footer>Overall band is rounded to the nearest half band.</footer>
        <details>
          <summary>Use correct answers</summary>
          <div className="band-tools">
            <select aria-label="Score conversion" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
              <option value="listening">Listening</option>
              <option value="academic">Academic Reading</option>
              <option value="general">General Training Reading</option>
            </select>
            <label>
              Correct answers out of 40{' '}
              <input
                type="number"
                min="0"
                max="40"
                value={raw}
                onChange={(e) => setRaw(Math.min(40, Math.max(0, Math.floor(Number(e.target.value)))))}
              />
            </label>
            <span>Estimated band {estimatedBand(raw, mode).toFixed(1)}</span>
            <button onClick={() => change(mode === 'listening' ? 0 : 1, estimatedBand(raw, mode))}>Apply</button>
            <Link to="/tools/listening-band">Listening Calculator</Link>
            <Link to="/tools/reading-band">Reading Calculator</Link>
            <a href="https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail">
              Official IELTS scoring guide
            </a>
            <Link to="/register">Practice for your target score</Link>
          </div>
        </details>
      </main>
    </div>
  )
}
function makeGuide(mode: Mode) {
  return Array.from({ length: 41 }, (_, correct) => correct)
    .reduce<{ min: number; max: number; band: number }[]>((rows, correct) => {
      const band = estimatedBand(correct, mode)
      const last = rows[rows.length - 1]
      if (last?.band === band) last.max = correct
      else rows.push({ min: correct, max: correct, band })
      return rows
    }, [])
    .reverse()
}
const guides = {
  listening: makeGuide('listening'),
  academic: makeGuide('academic'),
  general: makeGuide('general'),
}
function SectionCalculator({ reading = false }: { reading?: boolean }) {
  const motionRoot = useScoreMotion()
  const [readingMode, setReadingMode] = useState<'academic' | 'general'>('academic')
  const mode = reading ? readingMode : 'listening'
  const guide = guides[mode]
  const skill = reading ? 'Reading' : 'Listening'
  const guest = useAuthStore((state) => !state.user)
  const [value, setValue] = useState('35')
  const correct = Number(value)
  const valid = /^\d{1,2}$/.test(value) && correct <= 40
  const score = valid ? estimatedBand(correct, mode) : null
  const index = guide.findIndex((row) => row.band === score)
  const start = Math.max(0, Math.min(index - 2, guide.length - 5))
  function step(delta: number) {
    setValue(String(Math.max(0, Math.min(40, (valid ? correct : 0) + delta))))
  }
  return (
    <div className="band-page">
      <div className="ivyCrystal calc-nav">
        <CrystalHeader library name={guest ? 'Guest' : undefined} />
      </div>
      <main ref={motionRoot} className={'digital-calc bands listening-band' + (reading ? ' reading-band' : '')}>
        <Link to="/ielts" className="calc-back">
          <ArrowLeft />
          Back to IELTS Prep
        </Link>
        <header>
          <i className="calc-icon calc-device" />
          <div>
            <h1>IELTS {skill} Score Calculator</h1>
            <p>Enter the number of correct answers.</p>
          </div>
        </header>
        <div className="calc-grid">
          <section className="calc-inputs">
            <h2>Correct answers</h2>
            {reading && (
              <div className="reading-switch" role="group" aria-label="Reading type">
                {(['academic', 'general'] as const).map((option) => (
                  <button key={option} aria-pressed={mode === option} onClick={() => setReadingMode(option)}>
                    {option === 'academic' ? 'Academic' : 'General Training'}
                  </button>
                ))}
              </div>
            )}
            <div className="listen-entry">
              <i className="calc-icon listen-phones" />
              <label htmlFor="listen-count">{skill}</label>
              <button
                aria-label="Decrease correct answers"
                disabled={!valid || correct === 0}
                onClick={() => step(-1)}
              >
                <Minus />
              </button>
              <input
                id="listen-count"
                aria-label="Correct answers out of 40"
                inputMode="numeric"
                autoComplete="off"
                aria-invalid={!valid && value !== ''}
                aria-describedby="listen-help"
                value={value}
                placeholder="—"
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setValue(e.target.value.trim())}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                    e.preventDefault()
                    step(e.key === 'ArrowUp' ? 1 : -1)
                  }
                }}
              />
              <strong>/ 40</strong>
              <button
                aria-label="Increase correct answers"
                disabled={valid && correct === 40}
                onClick={() => step(1)}
              >
                <Plus />
              </button>
            </div>
            <div id="listen-help" className="listen-bar">
              {!valid && value !== '' ? (
                <span role="alert">Enter a whole number from 0 to 40.</span>
              ) : (
                Array.from({ length: 40 }, (_, i) => (
                  <i key={i} className={valid && i < correct ? 'filled' : ''} />
                ))
              )}
            </div>
            <div className="listen-counts">
              <div>
                <i className="calc-icon listen-check" />
                <strong>{valid ? correct : '—'} Correct</strong>
              </div>
              <div>
                <i className="calc-icon listen-cross" />
                <strong>{valid ? 40 - correct : '—'} Incorrect</strong>
              </div>
            </div>
          </section>
          <section className="calc-total">
            <i className="calc-icon calc-cup" />
            <div aria-live="polite">
              <h2>Estimated Band</h2>
              <strong>{score?.toFixed(1) ?? '—'} / 9</strong>
            </div>
          </section>
          <section className="calc-breakdown">
            <h2>Band guide</h2>
            <dl>
              {guide.slice(start, start + 5).map((row) => (
                <div key={row.band} aria-current={row.band === score ? 'true' : undefined}>
                  <dt>{row.min === row.max ? row.min : row.min + '–' + row.max}</dt>
                  <dd>{row.band.toFixed(1)}</dd>
                </div>
              ))}
            </dl>
            <button onClick={() => setValue('')}>
              <RotateCcw />
              Reset
            </button>
          </section>
        </div>
        <footer>Band scores are estimates and may vary by test.</footer>
        <details>
          <summary>More IELTS tools</summary>
          <div className="band-tools">
            <Link to="/tools/ielts-band">Overall Band Calculator</Link>
            {reading ? (
              <Link to="/tools/listening-band">Listening Calculator</Link>
            ) : (
              <Link to="/tools/reading-band">Reading Calculator</Link>
            )}
            <a href="https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail">
              Official IELTS scoring guide
            </a>
            <Link to="/register">Practice for your target score</Link>
          </div>
        </details>
      </main>
    </div>
  )
}

export default function IeltsBandCalculator() {
  const { pathname } = useLocation()
  if (pathname.endsWith('listening-band')) return <SectionCalculator key="listening" />
  if (pathname.endsWith('reading-band')) return <SectionCalculator key="reading" reading />
  return <OverallCalculator />
}
