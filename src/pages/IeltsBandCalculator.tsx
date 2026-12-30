import { useAuthStore } from '@/store/authStore'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import '@/components/sat/calculator.css'
import '@/components/catalog/bands.css'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Minus, Plus, Target } from 'lucide-react'
import { LaunchHeader, LaunchFooter } from '@/components/landing/LaunchNavigation'
import '@/styles/launch.css'
import { calculateBandScore } from '@/utils/ieltsUtils'
import '@/components/catalog/listening-band.css'

type Mode = 'listening' | 'academic' | 'general'
const thresholds: Record<Exclude<Mode, 'listening'>, number[]> = {
  academic: [0, 1, 2, 3, 4, 5, 6, 8, 10, 13, 15, 19, 23, 27, 30, 33, 35, 37, 39],
  general: [0, 1, 2, 3, 4, 5, 6, 9, 12, 15, 19, 23, 27, 30, 34, 36, 37, 39, 40],
}
export function estimatedBand(correct: number, mode: Mode): number {
  const bounded = Math.max(0, Math.min(40, Math.floor(correct)))
  if (mode === 'listening') return calculateBandScore(bounded)
  return thresholds[mode].reduce((band, minimum, index) => (bounded >= minimum ? index / 2 : band), 0)
}
export const overallBand = (scores: number[]) =>
  Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 2) / 2
const skills = ['Listening', 'Reading', 'Writing', 'Speaking']
const example = [8, 7.5, 7, 7.5]
function OverallCalculator() {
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
      <main className="digital-calc bands">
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
const listeningGuide = Array.from({ length: 41 }, (_, correct) => correct)
  .reduce<{ min: number; max: number; band: number }[]>((rows, correct) => {
    const band = estimatedBand(correct, 'listening')
    const last = rows[rows.length - 1]
    if (last?.band === band) last.max = correct
    else rows.push({ min: correct, max: correct, band })
    return rows
  }, [])
  .reverse()

function ListeningCalculator() {
  const guest = useAuthStore((state) => !state.user)
  const [value, setValue] = useState('35')
  const correct = Number(value)
  const valid = /^\d{1,2}$/.test(value) && correct <= 40
  const score = valid ? estimatedBand(correct, 'listening') : null
  const index = listeningGuide.findIndex((row) => row.band === score)
  const start = Math.max(0, Math.min(index - 2, listeningGuide.length - 5))
  function step(delta: number) {
    setValue(String(Math.max(0, Math.min(40, (valid ? correct : 0) + delta))))
  }
  return (
    <div className="band-page">
      <div className="ivyCrystal calc-nav">
        <CrystalHeader library name={guest ? 'Guest' : undefined} />
      </div>
      <main className="digital-calc bands listening-band">
        <Link to="/ielts" className="calc-back">
          <ArrowLeft />
          Back to IELTS Prep
        </Link>
        <header>
          <i className="calc-icon calc-device" />
          <div>
            <h1>IELTS Listening Score Calculator</h1>
            <p>Enter the number of correct answers.</p>
          </div>
        </header>
        <div className="calc-grid">
          <section className="calc-inputs">
            <h2>Correct answers</h2>
            <div className="listen-entry">
              <i className="calc-icon listen-phones" />
              <label htmlFor="listen-count">Listening</label>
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
              {listeningGuide.slice(start, start + 5).map((row) => (
                <div key={row.band} aria-current={row.band === score ? 'true' : undefined}>
                  <dt>
                    {row.min}–{row.max}
                  </dt>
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

export default function IeltsBandCalculator() {
  const { pathname } = useLocation()
  if (pathname.endsWith('listening-band')) return <ListeningCalculator />
  if (pathname.endsWith('reading-band')) return <RawCalculator kind="reading" />
  return <OverallCalculator />
}
function RawCalculator({ kind }: { kind: 'listening' | 'reading' }) {
  const [raw, setRaw] = useState(23)
  const [readingMode, setReadingMode] = useState<'academic' | 'general'>('academic')
  const result = estimatedBand(raw, kind === 'listening' ? 'listening' : readingMode)
  const title = kind === 'listening' ? 'IELTS Listening Score Calculator' : 'IELTS Reading Score Calculator'
  return (
    <div className="launch-page">
      <LaunchHeader />
      <main className="launch-section launch-calculator">
        <div className="launch-crumb">
          <Link to="/">Home</Link> / Free tools / {title}
        </div>
        <h1>{title}</h1>
        <p>
          Calculate your band, understand your score and set your next target. Listening and Reading conversions
          are estimates and can vary by test version.
        </p>
        <div className="launch-calculator-grid">
          <div>
            <section className="launch-calc-row launch-calc-raw">
              <h3>{kind === 'reading' ? 'Reading type' : 'Correct answers'}</h3>
              {kind === 'reading' && (
                <select
                  value={readingMode}
                  onChange={(e) => setReadingMode(e.target.value as 'academic' | 'general')}
                  aria-label="Reading type"
                >
                  <option value="academic">Academic</option>
                  <option value="general">General Training</option>
                </select>
              )}
              <label htmlFor="raw-score">Correct answers out of 40</label>
              <div className="launch-calc-adjust">
                <button
                  aria-label="Decrease correct answers"
                  onClick={() => setRaw((v) => Math.max(0, v - 1))}
                  disabled={raw === 0}
                >
                  <Minus />
                </button>
                <input
                  id="raw-score"
                  type="number"
                  value={raw}
                  min="0"
                  max="40"
                  onChange={(e) => setRaw(Math.max(0, Math.min(40, Number(e.target.value))))}
                />
                <button
                  aria-label="Increase correct answers"
                  onClick={() => setRaw((v) => Math.min(40, v + 1))}
                  disabled={raw === 40}
                >
                  <Plus />
                </button>
              </div>
              <input
                type="range"
                min="0"
                max="40"
                value={raw}
                onChange={(e) => setRaw(Number(e.target.value))}
                aria-label="Correct answers"
              />
            </section>
          </div>
          <aside className="launch-calc-result">
            <Target size={30} />
            <span>Your estimated band</span>
            <strong>{result.toFixed(1)}</strong>
            <p>{`${raw} correct answers out of 40.`}</p>
            <Link to="/register" className="launch-secondary">
              Practice for your target score
            </Link>
          </aside>
        </div>
        <div className="launch-calc-related">
          <Link to="/tools/ielts-band">Overall Band Calculator</Link>
          <Link to="/tools/listening-band">Listening Calculator</Link>
          <Link to="/tools/reading-band">Reading Calculator</Link>
          <a
            href="https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail"
            target="_blank"
            rel="noreferrer"
          >
            Official IELTS scoring guide
          </a>
        </div>
      </main>
      <LaunchFooter />
    </div>
  )
}
