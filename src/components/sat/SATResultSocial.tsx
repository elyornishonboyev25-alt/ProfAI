import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useState } from 'react'
import {
  Clock3,
  Crown,
  Loader2,
  RotateCcw,
  Trophy,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatSATDuration } from '@/features/sat/resultAnalysis'
import {
  type SATStanding,
  type SATStandingRow,
} from '@/features/sat/resultInsights'

export type StandingState =
  { status: 'guest' | 'loading' | 'error' | 'unavailable' } | { status: 'ready'; data: SATStanding }

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'IG'
  )
}

export function SRAvatar({ name, url, size = 38 }: { name: string; url?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className="srx-avatar" style={{ width: size, height: size }} aria-hidden="true">
      {url && !failed ? (
        <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        initials(name)
      )}
    </span>
  )
}

function SignInPrompt({ text }: { text: string }) {
  return (
    <div className="sr-card srx-empty">
      <Users size={30} />
      <h3><UiText text={"Sign in to join in"} /></h3>
      <p>{text}</p>
      <Link className="sr-button sr-button-primary" to="/login">
        <UiText text={"Sign in"} />
      </Link>
    </div>
  )
}

function StandingRow({ row, sectioned }: { row: SATStandingRow; sectioned: boolean }) {
  return (
    <li className={`srx-rank-row ${row.isMe ? 'is-me' : ''} ${row.rank <= 3 ? `is-top is-top-${row.rank}` : ''}`}>
      <span className="srx-rank-number">
        {row.rank <= 3 ? <Crown size={14} aria-hidden="true" /> : null}
        {row.rank}
      </span>
      <span className="srx-rank-person">
        <SRAvatar name={row.name} url={row.avatarUrl} />
        <span>
          <strong>
            {row.name}
            {row.isMe && <em><UiText text={"You"} /></em>}
          </strong>
          <small>{row.nickname ? `@${row.nickname}` : row.country || <UiText text={"Ivygoo learner"} />}</small>
        </span>
      </span>
      {sectioned && (
        <>
          <span className="srx-rank-cell" data-label="R&W">
            {row.rw ?? '—'}
          </span>
          <span className="srx-rank-cell" data-label="Math">
            {row.math ?? '—'}
          </span>
        </>
      )}
      <span className="srx-rank-cell srx-rank-time" data-label="Time">
        <Clock3 size={12} aria-hidden="true" />
        {formatSATDuration(row.durationSec)}
      </span>
      <span className="srx-rank-total" data-label="Score">
        {row.maxScore === 9 ? row.total.toFixed(1) : row.total}
      </span>
    </li>
  )
}

export function SATLeaderboard({
  standing,
  onRetry,
  testTitle,
  sectioned,
  maximum,
}: {
  standing: StandingState
  onRetry: () => void
  testTitle: string
  sectioned: boolean
  maximum: number
}) {
  const { c: uiCopy } = useCopy()
  if (standing.status === 'guest')
    return <SignInPrompt text="See where your first attempt ranks among every Ivygoo learner who took this test." />
  if (standing.status === 'unavailable')
    return (
      <div className="sr-card srx-empty">
        <Trophy size={30} />
        <h3><UiText text={"Ranking opens with a full score"} /></h3>
        <p><UiText text={"Submit the complete test to compare your score with other learners."} /></p>
      </div>
    )
  if (standing.status === 'loading')
    return (
      <div className="sr-card srx-empty" role="status">
        <Loader2 size={28} className="srx-spin" />
        <p><UiText text={"Loading the leaderboard…"} /></p>
      </div>
    )
  if (standing.status === 'error')
    return (
      <div className="sr-card srx-empty" role="alert">
        <Trophy size={30} />
        <h3><UiText text={"The leaderboard did not load"} /></h3>
        <p><UiText text={"Check your connection, then try again."} /></p>
        <button type="button" className="sr-button" onClick={onRetry}>
          <RotateCcw size={14} />
          <UiText text={"Try again"} />
        </button>
      </div>
    )
  if (standing.status !== 'ready') return null
  const { data } = standing
  const meInTop = data.rows.some((row) => row.isMe)
  return (
    <>
      <div className="srx-standing-cards">
        <div className="sr-card">
          <Trophy size={20} />
          <span><UiText text={"Your rank"} /></span>
          <strong>{data.me ? `#${data.me.rank}` : '—'}</strong>
          <small>{data.me ? <UiText text={"of {{value1}} learners"} values={{ value1: String(data.participants) }} /> : <UiText text={"Your result is still syncing"} />}</small>
        </div>
        <div className="sr-card">
          <Users size={20} />
          <span><UiText text={"Learners"} /></span>
          <strong>{data.participants}</strong>
          <small><UiText text={"first attempts on this test"} /></small>
        </div>
        <div className="sr-card">
          <Crown size={20} />
          <span><UiText text={"Average score"} /></span>
          <strong>{data.average ?? '—'}</strong>
          <small><UiText text={"out of"} /> {maximum}</small>
        </div>
      </div>
      <section className="sr-card srx-rank-card">
        <div className="srx-rank-head" aria-hidden="true">
          <span>#</span>
          <span><UiText text={"Learner"} /></span>
          {sectioned && (
            <>
              <span><UiText text={"R&W"} /></span>
              <span><UiText text={"Math"} /></span>
            </>
          )}
          <span><UiText text={"Time"} /></span>
          <span><UiText text={"Score"} /></span>
        </div>
        {data.rows.length ? (
          <ol className={`srx-rank-list ${sectioned ? 'is-sectioned' : ''}`} aria-label={uiCopy("{{value1}} leaderboard", { value1: String(testTitle) })}>
            {data.rows.map((row) => (
              <StandingRow key={`${row.rank}-${row.name}`} row={row} sectioned={sectioned} />
            ))}
            {data.me && !meInTop && (
              <>
                <li className="srx-rank-gap" aria-hidden="true">
                  ···
                </li>
                <StandingRow row={data.me} sectioned={sectioned} />
              </>
            )}
          </ol>
        ) : (
          <div className="srx-empty">
            <Trophy size={28} />
            <h3><UiText text={"Be the first on the board"} /></h3>
            <p><UiText text={"Results appear here as learners finish this test."} /></p>
          </div>
        )}
      </section>
      <p className="sr-estimate-note">
        <UiText text={"Ranked by each learner’s first eligible completed attempt, like a real test day. Ties go to the faster finish. Learners who hide their ranking appear as “Private learner”."} />
      </p>
    </>
  )
}
