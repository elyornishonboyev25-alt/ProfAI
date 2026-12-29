import { useEffect, useState } from 'react'
import { ClockIcon } from '@heroicons/react/24/outline'
import { useCopy } from '@/i18n/interface'

function timestamp(seconds: number) {
  const value = Math.max(0, Math.ceil(seconds))
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`
}

/** Metadata probes never play audio or participate in the completion lifecycle. */
export default function ListeningAudioClock({ sources, currentIndex, duration, currentTime, active, review, finished, reviewRemaining }: {
  sources: string[]; currentIndex: number; duration: number; currentTime: number
  active: boolean; review: boolean; finished: boolean; reviewRemaining: number | null
}) {
  const { c } = useCopy()
  const [durations, setDurations] = useState<Record<string, number>>({})
  useEffect(() => {
    if (!active || sources.length < 2) return
    let disposed = false
    const probes = sources.filter(Boolean).map(source => {
      const probe = new Audio()
      probe.preload = 'metadata'
      probe.onloadedmetadata = () => {
        const seconds = probe.duration
        if (!disposed && Number.isFinite(seconds) && seconds > 0) {
          setDurations(values => values[source] === seconds ? values : { ...values, [source]: seconds })
        }
      }
      probe.src = source
      return probe
    })
    return () => {
      disposed = true
      probes.forEach(probe => { probe.onloadedmetadata = null; probe.removeAttribute('src'); probe.load() })
    }
  }, [sources, active])
  const trackDuration = Number.isFinite(duration) && duration > 0 ? duration : durations[sources[currentIndex]]
  const future = sources.slice(currentIndex + 1)
  const complete = future.every(source => durations[source] > 0)
  const remaining = trackDuration ? Math.max(0, trackDuration - currentTime) + (complete ? future.reduce((sum, source) => sum + durations[source], 0) : 0) : null
  return <div className="reading-reference-listening-clock" data-urgent={reviewRemaining !== null} aria-label={c('Listening audio')}>
    <ClockIcon aria-hidden="true" />
    <div>
      <span className="reading-reference-listening-time" role="timer" aria-live="off">{reviewRemaining !== null ? timestamp(reviewRemaining) : finished ? '00:00' : remaining === null ? '--:--' : timestamp(remaining)}</span>
      <small>{reviewRemaining !== null ? c('Check your answers') : !complete ? `${c('Part')} ${currentIndex + 1}` : c('Audio')}</small>
    </div>
    {!review && reviewRemaining === null && <span className="reading-reference-review-allowance">+ 02:00 <small>{c('Review')}</small></span>}
  </div>
}
