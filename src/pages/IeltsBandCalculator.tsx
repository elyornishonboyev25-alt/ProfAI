import { useAuthStore } from '@/store/authStore'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import '@/components/sat/calculator.css'
import '@/components/catalog/bands.css'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Minus, Plus, Target } from 'lucide-react'
import { LaunchHeader, LaunchFooter } from '@/components/landing/LaunchNavigation'
import '@/styles/launch.css'

type Mode = 'listening' | 'academic' | 'general'
const thresholds: Record<Mode, number[]> = {
  listening: [0, 1, 2, 3, 4, 5, 6, 8, 10, 13, 16, 18, 23, 26, 30, 32, 35, 37, 39],
  academic: [0, 1, 2, 3, 4, 5, 6, 8, 10, 13, 15, 19, 23, 27, 30, 33, 35, 37, 39],
  general: [0, 1, 2, 3, 4, 5, 6, 9, 12, 15, 19, 23, 27, 30, 34, 36, 37, 39, 40],
}
export function estimatedBand(correct: number, mode: Mode): number {
  const bounded = Math.max(0, Math.min(40, Math.floor(correct)))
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
export default function IeltsBandCalculator() {
  const { pathname } = useLocation()
  if (pathname.endsWith('listening-band')) return <RawCalculator kind="listening" />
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
