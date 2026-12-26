import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Headphones, LockKeyhole, Pause, Play, Repeat2, RotateCcw, RotateCw, Volume2, VolumeX, X, ChevronDown } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { loadListeningWaveform, listeningWaveformPath, type ListeningWaveform } from '@/utils/listeningWaveform'
import { LISTENING_PLAYBACK_RATES, type ListeningPlaybackControls } from '@/hooks/useListeningPlaybackControls'
import '@/styles/listening-waveform-player.css'

const copy = {
  en: { player: 'Listening audio player', controls: { practice: 'Practice audio controls', review: 'Review audio controls', exam: 'Exam audio controls' }, audio: 'Listening audio', original: 'Original recording', exam: 'Exam', practice: 'Practice', review: 'Analyze', locked: 'Playback controls are locked during the exam.', seek: 'Seek Listening audio', seekHint: 'Click or drag the waveform to seek', markHint: 'Mark A and B to repeat a passage', loop: 'Loop', markA: 'Set loop start A', markB: 'Set loop end B', clear: 'Clear loop selection', back: 'Back 5 seconds', forward: 'Forward 5 seconds', play: 'Play', pause: 'Pause', resume: 'Resume', replay: 'Replay', speed: 'Playback speed', volume: 'Volume', mute: 'Mute audio', unmute: 'Unmute audio', loading: 'Loading waveform…', unavailable: 'Waveform unavailable; the seek timeline still works.', playing: 'Playing', paused: 'Paused', ready: 'Ready', finished: 'Finished', error: 'Audio unavailable' },
  uz: { player: 'Listening audio pleyeri', controls: { practice: 'Mashq audio boshqaruvlari', review: 'Tahlil audio boshqaruvlari', exam: 'Imtihon audio boshqaruvlari' }, audio: 'Listening audiosi', original: 'Original audio', exam: 'Imtihon', practice: 'Mashq', review: 'Tahlil', locked: 'Imtihonda audio boshqaruvlari qulflangan.', seek: 'Listening audiosida joyni tanlash', seekHint: 'O‘tish uchun to‘lqin ustiga bosing yoki suring', markHint: 'Parchani takrorlash uchun A va B ni belgilang', loop: 'Takrorlash', markA: 'Takrorlash boshlanishi A', markB: 'Takrorlash oxiri B', clear: 'Takrorlash chegaralarini tozalash', back: '5 soniya orqaga', forward: '5 soniya oldinga', play: 'Ijro etish', pause: 'To‘xtatib turish', resume: 'Davom ettirish', replay: 'Qayta tinglash', speed: 'Ijro tezligi', volume: 'Ovoz balandligi', mute: 'Ovozni o‘chirish', unmute: 'Ovozni yoqish', loading: 'Audio to‘lqini yuklanmoqda…', unavailable: 'To‘lqin ko‘rinishi mavjud emas; vaqt chizig‘i ishlaydi.', playing: 'Ijro etilmoqda', paused: 'To‘xtatilgan', ready: 'Tayyor', finished: 'Tugadi', error: 'Audio mavjud emas' },
  ru: { player: 'Аудиоплеер Listening', controls: { practice: 'Управление аудио', review: 'Управление аудио', exam: 'Управление аудио' }, audio: 'Аудио Listening', original: 'Оригинальная запись', exam: 'Экзамен', practice: 'Практика', review: 'Разбор', locked: 'Во время экзамена управление аудио заблокировано.', seek: 'Перемотка аудио Listening', seekHint: 'Нажмите или перетащите волну для перемотки', markHint: 'Отметьте A и B для повторения фрагмента', loop: 'Повтор', markA: 'Начало повтора A', markB: 'Конец повтора B', clear: 'Сбросить границы повтора', back: 'Назад на 5 секунд', forward: 'Вперёд на 5 секунд', play: 'Слушать', pause: 'Пауза', resume: 'Продолжить', replay: 'Повторить', speed: 'Скорость воспроизведения', volume: 'Громкость', mute: 'Выключить звук', unmute: 'Включить звук', loading: 'Загрузка звуковой волны…', unavailable: 'Звуковая волна недоступна; перемотка работает.', playing: 'Воспроизводится', paused: 'На паузе', ready: 'Готово', finished: 'Завершено', error: 'Аудио недоступно' },
}

export function listeningClock(seconds: number): string {
  const value = Number.isFinite(seconds) ? Math.max(0, seconds) : 0
  const tenths = Math.floor(value * 10)
  return `${String(Math.floor(tenths / 600)).padStart(2, '0')}:${String(Math.floor(tenths / 10) % 60).padStart(2, '0')}.${tenths % 10}`
}

type Props = {
  audioRef: RefObject<HTMLAudioElement>; source?: string; title: string; part?: string
  mode: 'practice' | 'review' | 'exam'; currentTime: number; duration: number
  playing: boolean; started: boolean; finished: boolean; error: string | null
  controls: ListeningPlaybackControls; onToggle: () => void; children?: ReactNode
}

export default function ListeningWaveformPlayer(props: Props) {
  const { language } = useCopy()
  const text = copy[language.startsWith('uz') ? 'uz' : language.startsWith('ru') ? 'ru' : 'en']
  const { controls, mode } = props
  const locked = mode === 'exam'
  const waitingForStart = mode !== 'review' && !props.started && !props.finished
  const disabled = locked || waitingForStart || !controls.enabled || !props.source
  const [wave, setWave] = useState<{ source: string; data: ListeningWaveform | null } | null>(null)
  const [clock, setClock] = useState(props.currentTime)
  const [hover, setHover] = useState<number | null>(null)
  const drag = useRef(false)
  const waveRef = useRef<HTMLDivElement>(null)
  const [bars, setBars] = useState(280)
  const clip = `listening-wave-${useId().replace(/:/g, '')}`
  useEffect(() => {
    const element = waveRef.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const resize = () => setBars(Math.max(48, Math.min(360, Math.floor(element.clientWidth / 4))))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    let active = true
    if (props.source) void loadListeningWaveform(props.source).then(data => { if (active) setWave({ source: props.source!, data }) })
    return () => { active = false }
  }, [props.source])
  useEffect(() => { setClock(props.currentTime) }, [props.currentTime, props.source])
  useEffect(() => {
    if (!props.playing) return
    const timer = window.setInterval(() => {
      const audio = props.audioRef.current
      if (audio && Number.isFinite(audio.currentTime)) setClock(audio.currentTime)
    }, 100)
    return () => window.clearInterval(timer)
  }, [props.audioRef, props.playing, props.source])
  const currentWave = wave?.source === props.source ? wave : null
  const path = useMemo(() => currentWave?.data ? listeningWaveformPath(currentWave.data.peaks, bars) : '', [currentWave?.data, bars])
  const duration = props.duration > 0 ? props.duration : currentWave?.data?.duration ?? 0
  const current = duration > 0 ? Math.min(clock, duration) : 0
  const progress = duration > 0 ? current / duration * 100 : 0
  const canSeek = !disabled && props.duration > 0
  const status = props.error || !props.source ? text.error : props.playing ? text.playing : props.finished ? text.finished : props.started ? text.paused : text.ready
  const playLabel = locked ? text.locked : waitingForStart ? text.ready : props.playing ? text.pause : props.finished ? text.replay : props.started ? text.resume : text.play
  const seekTo = (seconds: number) => {
    if (!canSeek) return
    const next = Math.max(0, Math.min(duration, seconds))
    setClock(next)
    controls.seek(next)
  }
  const pointAt = (clientX: number, element: HTMLInputElement) => {
    const bounds = element.getBoundingClientRect()
    return bounds.width ? Math.min(1, Math.max(0, (clientX - bounds.left) / bounds.width)) : 0
  }

  return <section className="listening-studio" data-listening-mode={mode} aria-label={text.player}>
    <header className="listening-studio__header">
      <div className="listening-studio__icon"><Headphones size={25} aria-hidden="true" /></div>
      <div className="listening-studio__identity"><h3 title={props.title}>{props.title}</h3><p>{props.part && <span>{props.part}<span aria-hidden="true"> · </span></span>}{text.original}</p></div>
      <div className="listening-studio__badges"><span>{locked && <LockKeyhole size={13} aria-hidden="true" />}{text[mode]}</span><span className={props.playing ? 'is-playing' : ''} role="status">{status}</span></div>
    </header>

    <div ref={waveRef} className={`listening-studio__wave${!currentWave ? ' is-loading' : ''}${canSeek ? ' is-interactive' : ''}`}>
      <svg viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true">
        <defs><clipPath id={clip}><rect x="0" y="0" width={progress * 10} height="80" /></clipPath></defs>
        <path d="M0 40H1000" className="listening-studio__baseline" />
        {controls.a !== null && controls.b !== null && duration > 0 && <rect x={controls.a / duration * 1000} y="0" width={(controls.b - controls.a) / duration * 1000} height="80" className="listening-studio__selection" />}
        {path && <><path d={path} className="listening-studio__peaks" /><path d={path} clipPath={`url(#${clip})`} className="listening-studio__peaks is-played" /></>}
      </svg>
      <span className="listening-studio__playhead" style={{ left: `${progress}%` }} aria-hidden="true" />
      {duration > 0 && ([['A', controls.a], ['B', controls.b]] as const).map(([name, time]) => time !== null && <span key={name} className="listening-studio__marker" style={{ left: `${time / duration * 100}%` }} aria-hidden="true"><b>{name}</b></span>)}
      {hover !== null && canSeek && <span className="listening-studio__hover" style={{ left: `clamp(32px, ${hover * 100}%, calc(100% - 32px))` }}>{listeningClock(hover * duration)}</span>}
      {locked ? <div className="listening-studio__exam-progress" role="progressbar" aria-label={text.audio} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-valuetext={`${listeningClock(current)} / ${listeningClock(duration)}`} />
        : <input type="range" className="listening-studio__seek" min={0} max={duration || 1} step={.01} value={current} disabled={!canSeek} aria-label={text.seek} aria-valuetext={`${listeningClock(current)} / ${listeningClock(duration)}`}
          onChange={event => seekTo(event.currentTarget.valueAsNumber)}
          onKeyDown={event => {
            if (!canSeek) return
            const position = props.audioRef.current?.currentTime ?? current
            const next = event.key === 'ArrowLeft' ? position - 5 : event.key === 'ArrowRight' ? position + 5 : event.key === 'PageDown' ? position - 15 : event.key === 'PageUp' ? position + 15 : event.key === 'Home' ? 0 : event.key === 'End' ? duration : null
            if (next !== null) { event.preventDefault(); seekTo(next) }
          }}
          onPointerDown={event => {
            if (!canSeek || event.button !== 0) return
            event.preventDefault(); drag.current = true
            event.currentTarget.focus({ preventScroll: true }); event.currentTarget.setPointerCapture?.(event.pointerId)
            seekTo(pointAt(event.clientX, event.currentTarget) * duration)
          }}
          onPointerMove={event => { if (!canSeek) return; const fraction = pointAt(event.clientX, event.currentTarget); setHover(fraction); if (drag.current) seekTo(fraction * duration) }}
          onPointerUp={event => { drag.current = false; if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
          onPointerCancel={() => { drag.current = false }} onLostPointerCapture={() => { drag.current = false }} onPointerLeave={() => setHover(null)} />}
    </div>
    <div className="listening-studio__time"><strong>{listeningClock(current)}</strong><span>{locked ? <><LockKeyhole size={12} aria-hidden="true" />{text.locked}</> : !currentWave ? text.loading : currentWave.data ? text.seekHint : text.unavailable}</span><span>{duration > 0 ? listeningClock(duration) : '--:--.-'}</span></div>

    <div className="listening-studio__controls" role="group" aria-label={text.controls[mode]}>
      <div className="listening-studio__loop-controls">
        <button type="button" className="listening-studio__loop" disabled={disabled} aria-pressed={controls.loop} onClick={controls.toggleLoop}><Repeat2 size={17} aria-hidden="true" />{text.loop}</button>
        <button type="button" disabled={!canSeek || current >= duration - .1} aria-label={text.markA} aria-pressed={controls.a !== null} onClick={controls.markA}>A</button>
        <button type="button" disabled={!canSeek || controls.a === null || current <= controls.a + .25} aria-label={text.markB} aria-pressed={controls.b !== null} onClick={controls.markB}>B</button>
        <span className="listening-studio__loop-range" title={text.markHint}>{controls.a === null ? 'A – B' : `${listeningClock(controls.a)} – ${controls.b === null ? 'B' : listeningClock(controls.b)}`}</span>
        {controls.a !== null && <button type="button" className="listening-studio__clear" aria-label={text.clear} disabled={disabled} onClick={controls.clearLoop}><X size={14} aria-hidden="true" /></button>}
      </div>
      <div className="listening-studio__transport">
        <button type="button" className="listening-studio__skip" disabled={!canSeek || current <= 0} aria-label={text.back} onClick={() => seekTo((props.audioRef.current?.currentTime ?? current) - 5)}><RotateCcw size={29} aria-hidden="true" /><span aria-hidden="true">5</span></button>
        <button type="button" className="listening-studio__main" disabled={disabled} aria-label={playLabel} onClick={props.onToggle}>{props.playing ? <Pause size={25} fill="currentColor" aria-hidden="true" /> : <Play size={25} fill="currentColor" aria-hidden="true" />}<span className="sr-only">{playLabel}</span></button>
        <button type="button" className="listening-studio__skip" disabled={!canSeek || current >= duration} aria-label={text.forward} onClick={() => seekTo((props.audioRef.current?.currentTime ?? current) + 5)}><RotateCw size={29} aria-hidden="true" /><span aria-hidden="true">5</span></button>
      </div>
      <div className="listening-studio__settings">
        <label className="listening-studio__speed"><span className="sr-only">{text.speed}</span><select aria-label={text.speed} value={controls.rate} disabled={disabled} onChange={event => controls.changeRate(Number(event.target.value))}>{LISTENING_PLAYBACK_RATES.map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label>
        <button type="button" aria-label={controls.muted ? text.unmute : text.mute} disabled={disabled} onClick={controls.toggleMute}>{controls.muted || controls.volume === 0 ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}</button>
        <input type="range" className="listening-studio__volume" aria-label={text.volume} aria-valuetext={`${Math.round((controls.muted ? 0 : controls.volume) * 100)}%`} min={0} max={1} step={.01} value={controls.muted ? 0 : controls.volume} disabled={disabled} onChange={event => controls.changeVolume(event.target.valueAsNumber)} />
      </div>
    </div>
    {props.error && <p role="alert" className="listening-studio__error">{props.error}</p>}
    {props.children}
  </section>
}
