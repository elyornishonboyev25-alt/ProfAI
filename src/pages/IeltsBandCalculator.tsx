import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BookOpen, Headphones, Mic, Minus, PenLine, Plus, Target } from 'lucide-react'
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
const skills = [
  { name: 'Listening', icon: Headphones },
  { name: 'Reading', icon: BookOpen },
  { name: 'Writing', icon: PenLine },
  { name: 'Speaking', icon: Mic },
]
export default function IeltsBandCalculator() {
  const { pathname } = useLocation()
  const kind = pathname.endsWith('listening-band')
    ? 'listening'
    : pathname.endsWith('reading-band')
      ? 'reading'
      : 'overall'
  const [scores, setScores] = useState([6, 6, 6, 6])
  const [raw, setRaw] = useState(23)
  const [readingMode, setReadingMode] = useState<'academic' | 'general'>('academic')
  const [rawSkill, setRawSkill] = useState<number | null>(null)
  const result =
    kind === 'overall'
      ? overallBand(scores)
      : estimatedBand(raw, kind === 'listening' ? 'listening' : readingMode)
  const title =
    kind === 'overall'
      ? 'IELTS Band Score Calculator'
      : kind === 'listening'
        ? 'IELTS Listening Score Calculator'
        : 'IELTS Reading Score Calculator'
  const change = (index: number, value: number) =>
    setScores((old) => old.map((score, i) => (i === index ? Math.max(0, Math.min(9, value)) : score)))
  return (
    <div className="launch-page">
      <LaunchHeader />
      <main className="launch-section launch-calculator">
        <div className="launch-crumb">
          <Link to="/">Home</Link> / Free tools / {title}
        </div>
        <h1>{title}</h1>
        <p>
          Calculate your band, understand your score and set your next target. Listening and Reading
          conversions are estimates and can vary by test version.
        </p>
        <div className="launch-calculator-grid">
          <div>
            {kind === 'overall' ? (
              skills.map(({ name, icon: Icon }, index) => (
                <section key={name} className="launch-calc-row">
                  <div>
                    <h3>
                      <Icon size={20} />
                      {name}
                    </h3>
                    {index < 2 && (
                      <button
                        className="launch-calc-link"
                        onClick={() => setRawSkill(rawSkill === index ? null : index)}
                      >
                        Use correct answers
                      </button>
                    )}
                  </div>
                  <div className="launch-calc-adjust">
                    <button
                      aria-label={`Decrease ${name}`}
                      disabled={scores[index] === 0}
                      onClick={() => change(index, scores[index] - 0.5)}
                    >
                      <Minus size={19} />
                    </button>
                    <strong>{scores[index].toFixed(1)}</strong>
                    <button
                      aria-label={`Increase ${name}`}
                      disabled={scores[index] === 9}
                      onClick={() => change(index, scores[index] + 0.5)}
                    >
                      <Plus size={19} />
                    </button>
                  </div>
                  {rawSkill === index && (
                    <div className="launch-raw-inline">
                      {index === 1 && (
                        <select
                          aria-label="Reading type"
                          value={readingMode}
                          onChange={(e) => setReadingMode(e.target.value as 'academic' | 'general')}
                        >
                          <option value="academic">Academic</option>
                          <option value="general">General Training</option>
                        </select>
                      )}
                      <label>
                        Correct answers{' '}
                        <input
                          type="number"
                          min="0"
                          max="40"
                          value={raw}
                          onChange={(e) => setRaw(Math.max(0, Math.min(40, Number(e.target.value))))}
                        />
                      </label>
                      <button
                        className="launch-primary"
                        onClick={() => {
                          change(index, estimatedBand(raw, index === 0 ? 'listening' : readingMode))
                          setRawSkill(null)
                        }}
                      >
                        Apply
                      </button>
                    </div>
                  )}
                </section>
              ))
            ) : (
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
            )}
          </div>
          <aside className="launch-calc-result">
            <Target size={30} />
            <span>{kind === 'overall' ? 'Your overall band' : 'Your estimated band'}</span>
            <strong>{result.toFixed(1)}</strong>
            <p>
              {kind === 'overall'
                ? 'The average of the four skills, rounded to the nearest half band.'
                : `${raw} correct answers out of 40.`}
            </p>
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
