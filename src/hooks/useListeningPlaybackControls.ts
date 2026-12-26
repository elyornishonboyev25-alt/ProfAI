import { useEffect, useRef, useState, type RefObject } from 'react'

export const LISTENING_PLAYBACK_RATES = [.5, .75, 1, 1.25, 1.5, 1.75, 2]

export function useListeningPlaybackControls(audioRef: RefObject<HTMLAudioElement>, source: string | undefined, enabled: boolean, onSeek: (seconds: number) => void) {
  const [rate, setRate] = useState(1)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [loop, setLoop] = useState(false)
  const [a, setA] = useState<number | null>(null)
  const [b, setB] = useState<number | null>(null)
  const latest = useRef({ enabled, loop, a, b })
  latest.current = { enabled, loop, a, b }
  useEffect(() => { setLoop(false); setA(null); setB(null) }, [source])
  useEffect(() => {
    if (!enabled) { setLoop(false); setA(null); setB(null); setRate(1); setVolume(1); setMuted(false) }
  }, [enabled])
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.loop = false
    audio.playbackRate = enabled ? rate : 1
    audio.volume = enabled ? volume : 1
    audio.muted = enabled && muted
  }, [audioRef, source, enabled, rate, volume, muted])
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !enabled) return
    const syncRate = () => { if (LISTENING_PLAYBACK_RATES.includes(audio.playbackRate)) setRate(audio.playbackRate) }
    const syncVolume = () => { setVolume(audio.volume); setMuted(audio.muted) }
    audio.addEventListener('ratechange', syncRate)
    audio.addEventListener('volumechange', syncVolume)
    return () => { audio.removeEventListener('ratechange', syncRate); audio.removeEventListener('volumechange', syncVolume) }
  }, [audioRef, source, enabled])
  const seek = (seconds: number) => { if (latest.current.enabled) onSeek(seconds) }
  const markA = () => {
    const audio = audioRef.current
    if (!latest.current.enabled || !audio || !Number.isFinite(audio.duration) || audio.currentTime >= audio.duration - .1) return
    setA(audio.currentTime)
    if (b !== null && b <= audio.currentTime + .25) setB(null)
  }
  const markB = () => {
    const audio = audioRef.current
    if (!latest.current.enabled || !audio || a === null || audio.currentTime <= a + .25) return
    setB(audio.currentTime)
  }
  const restartLoop = () => {
    const state = latest.current, audio = audioRef.current
    if (!state.enabled || !state.loop || !audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return false
    onSeek(state.a ?? 0)
    void audio.play().catch(() => { /* The existing playback UI reports browser errors. */ })
    return true
  }
  const handleTimeUpdate = () => {
    const state = latest.current, audio = audioRef.current
    if (state.enabled && state.loop && state.a !== null && state.b !== null && audio && !audio.paused && audio.currentTime >= state.b - .02) {
      onSeek(state.a)
      return true
    }
    return false
  }
  return {
    enabled, rate, volume, muted, loop, a, b, seek, markA, markB, restartLoop, handleTimeUpdate,
    toggleLoop: () => { if (enabled) setLoop(value => !value) },
    clearLoop: () => { setLoop(false); setA(null); setB(null) },
    changeRate: (value: number) => { if (enabled && LISTENING_PLAYBACK_RATES.includes(value)) setRate(value) },
    changeVolume: (value: number) => { if (enabled && Number.isFinite(value)) { setVolume(Math.min(1, Math.max(0, value))); setMuted(false) } },
    toggleMute: () => { if (enabled) setMuted(value => !value) },
  }
}

export type ListeningPlaybackControls = ReturnType<typeof useListeningPlaybackControls>
