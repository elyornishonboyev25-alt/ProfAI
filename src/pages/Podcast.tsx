import prompts from '../../backend/src/data/conversationPrompts.json'
import { useStudyActivity,studyEvent } from '@/features/planner/activity'
import { createPortal } from 'react-dom'
import UiText from '@/components/common/UiText'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Atom,
  Bookmark,
  BookmarkPlus,
  BriefcaseBusiness,
  Captions,
  CaptionsOff,
  Check,
  ChevronRight,
  GraduationCap,
  Ear,
  Gauge,
  Headphones,
  Keyboard,
  Languages,
  ListMusic,
  Loader2,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  Search,
  Timer,
  Trash2,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import '@/styles/podcast-library.css'
import '@/styles/educational-library.css'
import { LibraryControls, LibraryPagination, LIBRARY_PAGE_SIZE } from '@/components/learning/LibraryControls'
import { PODCAST_CATALOG, filterMedia, matchesMediaDuration, type MediaDuration } from '@/data/educationalMedia'
import { useCopy } from '@/i18n/interface'
import { accountStorage } from '@/utils/accountStorage'
import { useBillingText } from '@/features/billing/copy'
import './podcast-home.css'
import VideoPlaybackError from '@/components/learning/VideoPlaybackError'
import { useMotionPreferences } from '@/hooks/useMotionPreferences'
import { loadYouTubeApi, type YTPlayer } from '@/lib/youtube'
import { PODCAST_EPISODES, getPodcastEpisode, type PodcastEpisode } from '@/data/podcasts'
import { getCommunityPodcast } from '@/services/podcasts'
import { apiClient } from '@/lib/apiClient'
import AccessGate from '@/features/billing/AccessGate'

/* ── Helpers ─────────────────────────────────────────────────────── */
function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const hh = Math.floor(total / 3600)
  const mm = Math.floor((total % 3600) / 60)
  const ss = total % 60
  if (hh > 0) return `${hh}:${mm.toString().padStart(2, '0')}:${ss.toString().padStart(2, '0')}`
  return `${mm}:${ss.toString().padStart(2, '0')}`
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

const PODCAST_METADATA = new Map(PODCAST_CATALOG.map(item => [item.youtubeId, item]))

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const
const SLEEP_OPTIONS = [5, 10, 15, 30, 45] as const
const CAPTION_SIZES = [
  { label: 'Small', value: -1 },
  { label: 'Normal', value: 0 },
  { label: 'Large', value: 2 },
  { label: 'XL', value: 3 },
] as const

type Prefs = {
  speed: number
  volume: number
  captionsOn: boolean
  captionSize: number
  theater: boolean
}

const PREFS_KEY = 'smarttest-podcast-prefs'

function loadPrefs(): Prefs {
  const fallback: Prefs = { speed: 1, volume: 100, captionsOn: true, captionSize: 0, theater: false }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return fallback
    return { ...fallback, ...(JSON.parse(raw) as Partial<Prefs>) }
  } catch {
    return fallback
  }
}

function savePrefs(prefs: Prefs) {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    /* storage may be unavailable */
  }
}

type Progress = { position: number; bookmarks: number[] }

function progressKey(id: string) {
  return `smarttest-podcast:${id}`
}

function loadProgress(id: string): Progress {
  const fallback: Progress = { position: 0, bookmarks: [] }
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(progressKey(id))
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<Progress>
    return {
      position: typeof parsed.position === 'number' ? parsed.position : 0,
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks.filter((n) => typeof n === 'number') : [],
    }
  } catch {
    return fallback
  }
}

type CefrLevel = 'A2' | 'B1' | 'B2' | 'C1'
type PodcastCategory = 'All' | 'Everyday English' | 'SAT foundations' | 'Science & ideas' | 'Academic English' | 'Communication' | 'Admissions'

const CATEGORIES: { label: PodcastCategory; icon: typeof Ear }[] = [
  { label: 'All', icon: ListMusic }, { label: 'Everyday English', icon: Ear },
  { label: 'SAT foundations', icon: Languages }, { label: 'Science & ideas', icon: Atom },
  { label: 'Academic English', icon: GraduationCap }, { label: 'Communication', icon: Headphones },
  { label: 'Admissions', icon: BriefcaseBusiness },
]
function episodeCefr(item: PodcastEpisode): CefrLevel { return item.cefr ?? 'B1' }
function episodeCategory(item: PodcastEpisode): PodcastCategory { return item.topic as PodcastCategory }

function episodeArtwork(item: PodcastEpisode) {
  return item.coverUrl || `https://i.ytimg.com/vi/${item.youtubeId}/maxresdefault.jpg`
}

function artworkFallbacks(item: PodcastEpisode) {
  return [
    `https://i.ytimg.com/vi/${item.youtubeId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${item.youtubeId}/hq720.jpg`,
    `https://i.ytimg.com/vi/${item.youtubeId}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${item.youtubeId}/hqdefault.jpg`,
    `https://img.youtube.com/vi/${item.youtubeId}/0.jpg`,
    new URL('/assets/podcast/episode-fallback.svg', window.location.origin).href,
  ]
}

function handleArtworkError(event: React.SyntheticEvent<HTMLImageElement>, item: PodcastEpisode) {
  const image = event.currentTarget

  if (image.dataset.artworkId !== item.youtubeId) {
    image.dataset.artworkId = item.youtubeId
    image.dataset.fallbackIndex = '0'
  }

  const currentSrc = image.currentSrc || image.src
  const candidates = artworkFallbacks(item)
  let index = Number(image.dataset.fallbackIndex || 0)

  while (index < candidates.length && candidates[index] === currentSrc) index += 1

  if (index >= candidates.length) {
    image.onerror = null
    image.style.visibility = 'hidden'
    return
  }

  image.dataset.fallbackIndex = String(index + 1)
  image.src = candidates[index]
}


const savedKey = 'profai-podcast-saved-v1'
function readSaved(): string[] {
  try {
    const ids = JSON.parse(accountStorage.getItem(savedKey) ?? '[]')
    return Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []
  } catch { return [] }
}

function shortTitle(item: PodcastEpisode) {
  return item.title.replace(/ Real Easy English$/, '')
}

function Cover({ item }: { item: PodcastEpisode }) {
  const art = ['school', 'job', 'meeting'][PODCAST_EPISODES.findIndex(ep => ep.id === item.id)]
  return <span className="pod-cover" aria-hidden="true">
    {art ? <i className={art} /> : <img loading="lazy" src={episodeArtwork(item)} onError={event => handleArtworkError(event,item)} alt="" />}
  </span>
}

const LISTEN_STEPS = [
  { icon: Ear, title: 'Listen once', detail: 'Play through and catch the gist — no captions yet.' },
  { icon: Captions, title: 'Turn on CC', detail: 'Replay with English captions and read along.' },
  { icon: Gauge, title: 'Slow it down', detail: 'Drop to 0.75× on fast or tricky sections.' },
  { icon: Repeat, title: 'Loop & repeat', detail: 'Set an A–B loop and replay until it’s clear.' },
]

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: 'Space / K', action: 'Play / Pause' },
  { keys: '← / →', action: 'Rewind / Forward 10s' },
  { keys: 'J / L', action: 'Rewind / Forward 10s' },
  { keys: '↑ / ↓', action: 'Volume up / down' },
  { keys: '0 – 9', action: 'Jump to 0% – 90%' },
  { keys: 'M', action: 'Mute / Unmute' },
  { keys: 'C', action: 'Captions on / off' },
  { keys: 'F', action: 'Fullscreen' },
  { keys: 'T', action: 'Theater mode' },
  { keys: 'A / B', action: 'Set loop start / end' },
  { keys: 'X', action: 'Clear loop' },
  { keys: 'N', action: 'Add bookmark' },
  { keys: '< / >', action: 'Speed down / up' },
  { keys: '?', action: 'Toggle this help' },
]

/* ── Component ───────────────────────────────────────────────────── */
export default function Podcast() {
  const [studySearchParams, setStudySearchParams] = useSearchParams()
  const plannedPodcast = studySearchParams.get('video')
  const track = studySearchParams.get('track') || 'all'
  function setTrack(value: string) {
    const params = new URLSearchParams(studySearchParams)
    params.set('track', value)
    setStudySearchParams(params, { replace: true })
  }
  const navigate = useNavigate()
  const { minimalMotion } = useMotionPreferences()
  const { c } = useCopy()
  const [initialPrefs] = useState(loadPrefs)
  const prefs0 = useRef<Prefs>(initialPrefs)

  const [selectedEpisode, setSelectedEpisode] = useState<PodcastEpisode | null>(null)
  const [pendingEpisode, setPendingEpisode] = useState<PodcastEpisode | null>(null)
  const [activeLevel, setActiveLevel] = useState<string>('All')
  const [libraryQuery, setLibraryQuery] = useState('')
  const [activeDuration, setActiveDuration] = useState<MediaDuration>('All')
  const [libraryPage, setLibraryPage] = useState(1)
  const [activeCategory, setActiveCategory] = useState<PodcastCategory>('All')

  const t = useBillingText()
  const [saved, setSaved] = useState(readSaved)
  const [tab, setTab] = useState('All')
  const [expanded, setExpanded] = useState(false)
  const autoplayId = useRef<string | null>(null)
  const tabs = {
    All: t('All','Hammasi','Все'),
    Beginner: t('Beginner','Boshlang‘ich','Начальный'),
    Intermediate: t('Intermediate','O‘rta','Средний'),
    Advanced: t('Advanced','Yuqori','Продвинутый'),
    Saved: t('Saved','Saqlangan','Сохранённые'),
  }
  useEffect(() => setLibraryPage(1), [libraryQuery, activeLevel, activeCategory, activeDuration, tab])
  const [showSources, setShowSources] = useState(false)
  const [showDetails, setShowDetails] = useState(false)

  const episodes = PODCAST_EPISODES
  const episode = selectedEpisode ?? getPodcastEpisode()
  const [initialProgress] = useState(() => loadProgress(episode.id))
  const artworkUrl = episodeArtwork(episode)
  const captionsAvailable = episode.captionKind !== 'unavailable'

  const playerRef = useRef<YTPlayer | null>(null)
  const shellRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const trackRef = useRef<HTMLDivElement | null>(null)
  const pollRef = useRef<number | null>(null)
  const hideTimerRef = useRef<number | null>(null)
  const sleepTimerRef = useRef<number | null>(null)
  const saveTickRef = useRef(0)

  /* playback */
  const [ready, setReady] = useState(false)
  const [playbackError, setPlaybackError] = useState(false)
  const [started, setStarted] = useState(false)
  const [ended, setEnded] = useState(false)
  const [playing, setPlaying] = useState(false)
  useStudyActivity('pod:'+episode.youtubeId,playing,()=>playerRef.current?.getCurrentTime())
  const exercise=(prompts as Record<string,string[]>)[episode.youtubeId]
  const noteKey='ivygoo:episode-notes:'+episode.youtubeId
  const [note,setNote]=useState('')
  useEffect(()=>{setNote(accountStorage.getItem(noteKey)||'')},[noteKey])
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(episode.startSeconds)
  const [buffered, setBuffered] = useState(0)

  /* controls */
  const [speed, setSpeed] = useState<number>(prefs0.current.speed)
  const [volume, setVolume] = useState<number>(prefs0.current.volume)
  const [muted, setMuted] = useState(false)
  const [captionsOn, setCaptionsOn] = useState(prefs0.current.captionsOn)
  const [captionSize, setCaptionSize] = useState<number>(prefs0.current.captionSize)
  const [loopA, setLoopA] = useState<number | null>(null)
  const [loopB, setLoopB] = useState<number | null>(null)
  const [loopVideo, setLoopVideo] = useState(false)
  const [bookmarks, setBookmarks] = useState<number[]>(initialProgress.bookmarks)
  const [sleepUntil, setSleepUntil] = useState<number | null>(null)

  /* layout / chrome */
  const [isFs, setIsFs] = useState(false)
  const [theater, setTheater] = useState(prefs0.current.theater)
  const [mini, setMini] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [openMenu, setOpenMenu] = useState<null | 'settings' | 'speed' | 'bookmarks' | 'sleep'>(null)
  const [showHelp, setShowHelp] = useState(false)
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null)
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null)

  /* refs mirroring state for stable callbacks / intervals */
  const loopRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null })
  const loopVideoRef = useRef(false)
  const playingRef = useRef(false)
  const startedRef = useRef(false)
  const progressOwnerRef = useRef(episode.id)
  const progressRef = useRef<Progress>(initialProgress)

  useEffect(() => {
    loopRef.current = { a: loopA, b: loopB }
  }, [loopA, loopB])
  useEffect(() => {
    loopVideoRef.current = loopVideo
  }, [loopVideo])
  useEffect(() => {
    playingRef.current = playing
  }, [playing])
  useEffect(() => () => {
    window.dispatchEvent(new CustomEvent('profai:podcast-playback', { detail: { playing: false, id: episode.id, title: episode.title } }))
  }, [episode.id, episode.title])
  useEffect(() => {
    startedRef.current = started
  }, [started])

  const flash = useCallback((msg: string) => {
    setToast({ id: Date.now(), msg })
  }, [])

  const captionRequest = useRef(0)
  const openEpisode = useCallback(async (item: PodcastEpisode, unlocked = false, autoplay = false) => {
    const request = ++captionRequest.current
    if (!unlocked && !PODCAST_EPISODES.slice(0, 3).some(free => free.youtubeId === item.youtubeId)) {
      try {
        const access = await apiClient.get<{ unlocked: boolean }>(`/billing/access?${new URLSearchParams({ feature: 'podcast', resource: `podcast:${item.youtubeId}` })}`)
        if (request !== captionRequest.current) return
        if (!access.unlocked) { playerRef.current?.pauseVideo(); setPendingEpisode(item); return }
      } catch { playerRef.current?.pauseVideo(); setPendingEpisode(item); return }
    }
    if (autoplay) {
      autoplayId.current = item.id
      setExpanded(true)
      requestAnimationFrame(() => document.getElementById('podcast-player')?.scrollIntoView?.({ block: 'center' }))
    }
    setSelectedEpisode(item)
    try {
      const video = await getCommunityPodcast(item.youtubeId)
      if (request === captionRequest.current && video.segments.length) {
        setSelectedEpisode({ ...item, captionKind: video.captionKind as PodcastEpisode['captionKind'], transcript: video.segments.map(segment => ({ start: segment.startSec, end: segment.endSec, text: segment.text })) })
      }
    } catch { /* The embedded educational episode remains playable. */ }
  }, [])
  useEffect(() => {
    const item = plannedPodcast ? PODCAST_EPISODES.find(item => item.youtubeId === plannedPodcast) : PODCAST_EPISODES[0]
    if (item) {if(plannedPodcast)setExpanded(true);void openEpisode(item)}
  }, [plannedPodcast, openEpisode])

  useEffect(() => {
    if (!toast) return
    const handle = window.setTimeout(() => setToast(null), 1500)
    return () => window.clearTimeout(handle)
  }, [toast])

  /* persist progress (position + bookmarks) */
  const persistProgress = useCallback(() => {
    try {
      window.localStorage.setItem(progressKey(progressOwnerRef.current), JSON.stringify(progressRef.current))
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    progressRef.current.bookmarks = bookmarks
    persistProgress()
  }, [bookmarks, persistProgress])

  /* persist prefs whenever a sticky pref changes */
  useEffect(() => {
    prefs0.current = { speed, volume, captionsOn, captionSize, theater }
    savePrefs(prefs0.current)
  }, [speed, volume, captionsOn, captionSize, theater])

  /* Build the player once the API + container are ready. */
  useEffect(() => {
    let cancelled = false
    const loadingTimeout = window.setTimeout(() => { if (!cancelled) setPlaybackError(true) }, 15000)
    const saved = loadProgress(episode.id)
    progressOwnerRef.current = episode.id
    progressRef.current = saved
    setOpenMenu(null)
    setReady(false)
    setPlaybackError(false)
    setStarted(false)
    setEnded(false)
    setPlaying(false)
    setDuration(0)
    setBuffered(0)
    setCurrentTime(episode.startSeconds)
    setBookmarks(saved.bookmarks)
    setLoopA(null)
    setLoopB(null)

    void loadYouTubeApi().then(() => {
      if (cancelled || !containerRef.current || !window.YT) return
      playerRef.current = new window.YT.Player(containerRef.current.appendChild(document.createElement('div')), {
        videoId: episode.youtubeId,
        playerVars: {
          start: episode.startSeconds,
          autoplay: 0,
          controls: 0,
          rel: 0,
          fs: 0,
          disablekb: 1,
          modestbranding: 1,
          cc_load_policy: prefs0.current.captionsOn ? 1 : 0,
          cc_lang_pref: 'en',
          iv_load_policy: 3,
          playsinline: 1,
          color: 'white',
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            if (cancelled) return
            window.clearTimeout(loadingTimeout)
            setPlaybackError(false)
            const player = event.target
            setReady(true)
            // Rename the injected iframe so the original YouTube video/channel
            // title never leaks via the DOM or screen readers.
            const iframe = stageRef.current?.querySelector('iframe')
            if (iframe) {
              iframe.setAttribute('title', episode.title)
              iframe.setAttribute('aria-label', episode.title)
            }
            const total = player.getDuration()
            setDuration(total)
            player.setPlaybackRate(prefs0.current.speed)
            try { player.setOption('captions', 'fontSize', prefs0.current.captionSize) } catch { /* captions may load later */ }
            player.setVolume(prefs0.current.volume)
            setMuted(prefs0.current.volume === 0)
            if (prefs0.current.volume === 0) player.mute()
            // Resume where the listener left off, if it's a meaningful spot.
            const resumeAt = saved.position
            if (resumeAt > episode.startSeconds + 5 && (!total || resumeAt < total - 5)) {
              player.seekTo(resumeAt, true)
              setCurrentTime(resumeAt)
              flash(`Resumed from ${formatTime(resumeAt)}`)
            }
            if (autoplayId.current === episode.id) {
              autoplayId.current = null
              player.playVideo()
            }
          },
          onError: () => { if (!cancelled) {
            window.clearTimeout(loadingTimeout); setPlaybackError(true)
            window.dispatchEvent(new CustomEvent('profai:podcast-playback', { detail: { playing: false, id: episode.id, title: episode.title } }))
          } },
          onStateChange: (event) => {
            if (cancelled) return
            const YTState = window.YT?.PlayerState
            if (!YTState) return
            const state = event.data
            window.dispatchEvent(new CustomEvent('profai:podcast-playback', { detail: { playing: state === YTState.PLAYING, id: episode.id, title: episode.title } }))
            if (state === YTState.PLAYING) {
              setPlaying(true)
              setStarted(true)
              setEnded(false)
              if (!duration) setDuration(event.target.getDuration())
            } else if (state === YTState.PAUSED) {
              setPlaying(false)
              progressRef.current.position = event.target.getCurrentTime()
              setCurrentTime(progressRef.current.position)
              persistProgress()
            } else if (state === YTState.ENDED) {
              void studyEvent('pod:'+episode.youtubeId,'ended',{position:event.target.getCurrentTime()})
              setPlaying(false)
              progressRef.current.position = event.target.getCurrentTime()
              setCurrentTime(progressRef.current.position)
              persistProgress()
              if (loopVideoRef.current) {
                event.target.seekTo(episode.startSeconds, true)
                progressRef.current.position = episode.startSeconds
                setCurrentTime(episode.startSeconds)
                event.target.playVideo()
              } else {
                setEnded(true)
              }
            }
          },
        },
      })
    }).catch(() => { if (!cancelled) setPlaybackError(true) })

    return () => {
      cancelled = true
      window.clearTimeout(loadingTimeout)
      if (pollRef.current) window.clearInterval(pollRef.current)
      persistProgress()
      try {
        playerRef.current?.destroy()
      } catch {
        /* player already gone */
      }
      playerRef.current = null
      containerRef.current?.replaceChildren()
    }
    // Rebuild when the listener changes episode; the player API has no safe
    // way to swap the caption transcript and source as one atomic update.
  }, [episode.youtubeId, episode.startSeconds])

  /* Poll time, buffered, A–B loop + throttled position save. */
  useEffect(() => {
    if (!ready || !playing) return
    if (pollRef.current) window.clearInterval(pollRef.current)
    pollRef.current = window.setInterval(() => {
      const player = playerRef.current
      if (!player) return
      const time = player.getCurrentTime()
      setCurrentTime(time)
      progressRef.current.position = time
      try {
        setBuffered(player.getVideoLoadedFraction())
      } catch {
        /* ignore */
      }
      if (!duration) {
        const total = player.getDuration()
        if (total) setDuration(total)
      }
      const { a, b } = loopRef.current
      if (a !== null && b !== null && b > a && time >= b) {
        player.seekTo(a, true)
      }
      saveTickRef.current += 1
      if (saveTickRef.current % 10 === 0) persistProgress() // ~every 5s
    }, 500)

    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current)
    }
  }, [ready, playing, duration, persistProgress])

  /* Fullscreen tracking */
  useEffect(() => {
    const onChange = () => setIsFs(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  /* Sleep timer */
  useEffect(() => {
    if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current)
    if (sleepUntil === null) return
    const ms = Math.max(0, sleepUntil - Date.now())
    sleepTimerRef.current = window.setTimeout(() => {
      playerRef.current?.pauseVideo()
      setSleepUntil(null)
      flash('Sleep timer — paused')
    }, ms)
    return () => {
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current)
    }
  }, [sleepUntil, flash])

  /* ── Actions ───────────────────────────────────────────────────── */
  const togglePlay = useCallback(() => {
    const player = playerRef.current
    if (!player) return
    if (playingRef.current) player.pauseVideo()
    else player.playVideo()
  }, [])

  const seekTo = useCallback((seconds: number) => {
    const player = playerRef.current
    if (!player) return
    const total = player.getDuration()
    const clamped = clamp(seconds, 0, total || Math.max(0, seconds))
    player.seekTo(clamped, true)
    setCurrentTime(clamped)
    progressRef.current.position = clamped
    setEnded(false)
  }, [])

  const skip = useCallback(
    (delta: number) => {
      const player = playerRef.current
      if (!player) return
      seekTo(player.getCurrentTime() + delta)
      flash(delta > 0 ? `+${delta}s` : `${delta}s`)
    },
    [seekTo, flash],
  )

  const changeSpeed = useCallback(
    (rate: number) => {
      playerRef.current?.setPlaybackRate(rate)
      setSpeed(rate)
      flash(`Speed ${rate}×`)
    },
    [flash],
  )

  const stepSpeed = useCallback(
    (dir: 1 | -1) => {
      const idx = SPEEDS.indexOf(speed as (typeof SPEEDS)[number])
      const next = SPEEDS[clamp((idx < 0 ? 2 : idx) + dir, 0, SPEEDS.length - 1)]
      changeSpeed(next)
    },
    [speed, changeSpeed],
  )

  const applyVolume = useCallback((value: number) => {
    const player = playerRef.current
    const next = clamp(Math.round(value), 0, 100)
    setVolume(next)
    if (player) {
      player.setVolume(next)
      if (next === 0) {
        player.mute()
        setMuted(true)
      } else {
        player.unMute()
        setMuted(false)
      }
    }
  }, [])

  const nudgeVolume = useCallback(
    (delta: number) => {
      applyVolume(volume + delta)
      flash(`Volume ${clamp(Math.round(volume + delta), 0, 100)}%`)
    },
    [applyVolume, volume, flash],
  )

  const toggleMute = useCallback(() => {
    const player = playerRef.current
    if (!player) return
    if (muted || volume === 0) {
      player.unMute()
      const restore = volume === 0 ? 60 : volume
      player.setVolume(restore)
      setVolume(restore)
      setMuted(false)
    } else {
      player.mute()
      setMuted(true)
    }
  }, [muted, volume])

  const applyCaptionSize = useCallback((size: number) => {
    setCaptionSize(size)
    try {
      playerRef.current?.setOption('captions', 'fontSize', size)
    } catch {
      /* module may not be ready */
    }
  }, [])

  const toggleCaptions = useCallback(() => {
    const player = playerRef.current
    if (!player) return
    try {
      if (captionsOn) {
        player.unloadModule('captions')
        player.unloadModule('cc')
      } else {
        player.loadModule('captions')
        player.setOption('captions', 'track', { languageCode: 'en' })
        player.setOption('captions', 'fontSize', captionSize)
      }
    } catch {
      /* caption module may be unavailable; state still flips */
    }
    setCaptionsOn((value) => !value)
  }, [captionsOn, captionSize])

  const setLoopPoint = useCallback(
    (point: 'a' | 'b') => {
      const time = Math.floor(currentTime)
      if (point === 'a') {
        setLoopA(time)
        if (loopB !== null && loopB <= time) setLoopB(null)
        flash(`Loop A · ${formatTime(time)}`)
      } else {
        if (loopA !== null && time <= loopA) { flash('Loop end must follow loop start'); return }
        setLoopB(time)
        flash(`Loop B · ${formatTime(time)}`)
      }
    },
    [currentTime, loopA, loopB, flash],
  )

  const clearLoop = useCallback(() => {
    setLoopA(null)
    setLoopB(null)
    flash('Loop cleared')
  }, [flash])

  const addBookmark = useCallback(() => {
    const time = Math.floor(currentTime)
    setBookmarks((list) => {
      if (list.some((t) => Math.abs(t - time) < 1)) return list
      return [...list, time].sort((a, b) => a - b)
    })
    flash(`Bookmark · ${formatTime(time)}`)
  }, [currentTime, flash])

  const removeBookmark = useCallback((time: number) => {
    setBookmarks((list) => list.filter((t) => t !== time))
  }, [])

  const toggleFullscreen = useCallback(() => {
    const el = shellRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null
    if (!el) return
    const doc = document as Document & { webkitExitFullscreen?: () => void }
    if (document.fullscreenElement) {
      void Promise.resolve((doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc)).catch(() => flash('Fullscreen unavailable'))
    } else {
      setMini(false)
      const request = el.requestFullscreen || el.webkitRequestFullscreen
      if (request) void Promise.resolve(request.call(el)).catch(() => flash('Fullscreen unavailable'))
      else flash('Fullscreen unavailable')
    }
  }, [flash])

  const toggleTheater = useCallback(() => setTheater((value) => !value), [])
  const toggleMini = useCallback(() => {
    if (document.fullscreenElement) return
    setMini((value) => !value)
  }, [])

  const setSleep = useCallback(
    (minutes: number | null) => {
      setSleepUntil(minutes === null ? null : Date.now() + minutes * 60_000)
      flash(minutes === null ? 'Sleep timer off' : `Sleep in ${minutes} min`)
      setOpenMenu(null)
    },
    [flash],
  )

  /* ── Controls auto-hide ────────────────────────────────────────── */
  const revealControls = useCallback(() => {
    setControlsVisible(true)
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    if (playingRef.current && startedRef.current && !openMenu && !showHelp) {
      hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 2600)
    }
  }, [openMenu, showHelp])

  useEffect(() => {
    if (!playing || !started || openMenu || showHelp || ended) {
      setControlsVisible(true)
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current)
    } else {
      revealControls()
    }
  }, [playing, started, openMenu, showHelp, ended, revealControls])

  /* ── Keyboard shortcuts ────────────────────────────────────────── */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpenMenu(null); setShowHelp(false); return }
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.tagName === 'BUTTON' || target.tagName === 'A' || target.isContentEditable)) {
        return
      }
      const k = event.key
      let handled = true
      switch (k) {
        case ' ':
        case 'k':
        case 'K':
          togglePlay()
          break
        case 'ArrowLeft':
        case 'j':
        case 'J':
          skip(-10)
          break
        case 'ArrowRight':
        case 'l':
        case 'L':
          skip(10)
          break
        case 'ArrowUp':
          nudgeVolume(10)
          break
        case 'ArrowDown':
          nudgeVolume(-10)
          break
        case 'm':
        case 'M':
          toggleMute()
          break
        case 'c':
        case 'C':
          toggleCaptions()
          break
        case 'f':
        case 'F':
          toggleFullscreen()
          break
        case 't':
        case 'T':
          toggleTheater()
          break
        case 'a':
        case 'A':
          setLoopPoint('a')
          break
        case 'b':
        case 'B':
          setLoopPoint('b')
          break
        case 'x':
        case 'X':
          clearLoop()
          break
        case 'n':
        case 'N':
          addBookmark()
          break
        case '<':
          stepSpeed(-1)
          break
        case '>':
          stepSpeed(1)
          break
        case '?':
          setShowHelp((value) => !value)
          break
        default:
          if (/^[0-9]$/.test(k) && duration > 0) {
            seekTo((Number(k) / 10) * duration)
          } else {
            handled = false
          }
      }
      if (handled) event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    togglePlay,
    skip,
    nudgeVolume,
    toggleMute,
    toggleCaptions,
    toggleFullscreen,
    toggleTheater,
    setLoopPoint,
    clearLoop,
    addBookmark,
    stepSpeed,
    seekTo,
    duration,
  ])

  /* ── Derived ──────────────────────────────────────────────────── */
  const progress = duration > 0 ? clamp((currentTime / duration) * 100, 0, 100) : 0
  const bufferedPct = clamp(buffered * 100, 0, 100)
  const loopActive = loopA !== null && loopB !== null && loopB > loopA
  const sleepRemaining = sleepUntil ? Math.max(0, Math.ceil((sleepUntil - Date.now()) / 60_000)) : 0

  const transcriptCues = episode.transcript ?? []
  const activeCueIndex = useMemo(() => {
    if (transcriptCues.length === 0) return -1
    return transcriptCues.findIndex((cue) => currentTime >= cue.start && currentTime < cue.end)
  }, [transcriptCues, currentTime])


  const visibleEpisodes = useMemo(() => {
    const pool=episodes.filter(item=>track==='long'?item.durationSec>=900&&item.durationSec<=2400:track==='speaking'?Object.prototype.hasOwnProperty.call(prompts,item.youtubeId):track==='listening'?!Object.prototype.hasOwnProperty.call(prompts,item.youtubeId):true)
    const matches = filterMedia(pool, item => PODCAST_METADATA.get(item.youtubeId)!, libraryQuery, activeLevel, activeCategory)
      .filter(item => matchesMediaDuration(item.durationSec, activeDuration) &&
        (tab === 'Saved' ? saved.includes(item.id) : tab === 'All' || item.level === tab))
    if (track!=='all'||tab !== 'All' || libraryQuery || activeCategory !== 'All' || activeDuration !== 'All' || activeLevel !== 'All') return matches
    return matches.filter(item => item.id !== episode.id)
  }, [episodes, track, libraryQuery, activeLevel, activeCategory, activeDuration, saved, tab, episode.id])
  const pageEpisodes = useMemo(() => visibleEpisodes.slice((libraryPage - 1) * LIBRARY_PAGE_SIZE, libraryPage * LIBRARY_PAGE_SIZE), [visibleEpisodes, libraryPage])
  const savedPositions = useMemo(() => new Map(pageEpisodes.map(item => [item.id, loadProgress(item.id).position])), [pageEpisodes, episode.id])

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2

  const onTrackHover = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const el = trackRef.current
      if (!el || !duration) return
      const rect = el.getBoundingClientRect()
      const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
      setHover({ x: ratio * rect.width, t: ratio * duration })
    },
    [duration],
  )

  const immersive = playing && started && !controlsVisible && !openMenu

  /* ── Render: control bar (shared by all modes) ─────────────────── */
  const controlButton =
    'inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition hover:bg-white/15 hover:text-white active:scale-95'

  const renderControlBar = (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-2.5 pt-10 transition-opacity duration-300 sm:px-4 ${
        controlsVisible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Seek track */}
      <div
        ref={trackRef}
        className="group/track pointer-events-auto relative mb-2 flex h-4 cursor-pointer items-center"
        onMouseMove={onTrackHover}
        onMouseLeave={() => setHover(null)}
      >
        <div className="relative h-1.5 w-full overflow-visible rounded-full bg-white/25">
          {/* buffered */}
          <div className="absolute inset-y-0 left-0 rounded-full bg-white/30" style={{ width: `${bufferedPct}%` }} />
          {/* loop region */}
          {loopActive && duration > 0 ? (
            <div
              className="absolute inset-y-0 rounded-full bg-emerald-400/40"
              style={{ left: `${(loopA! / duration) * 100}%`, width: `${((loopB! - loopA!) / duration) * 100}%` }}
            />
          ) : null}
          {/* played */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-ivy-600 via-ivy-500 to-ivy-300 shadow-[0_0_12px_rgb(var(--ivy-primary-500-rgb)/0.85)]"
            style={{ width: `${progress}%` }}
          />
          {/* bookmark pips */}
          {duration > 0 &&
            bookmarks.map((time) => (
              <span
                key={time}
                className="absolute top-1/2 h-2.5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow"
                style={{ left: `${(time / duration) * 100}%` }}
                title={formatTime(time)}
              />
            ))}
          {/* thumb */}
          <div
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 scale-0 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.5)] transition-transform group-hover/track:scale-100"
            style={{ left: `${progress}%` }}
          />
        </div>
        {/* hover tooltip */}
        {hover ? (
          <div
            className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded-md bg-black/85 px-1.5 py-0.5 font-mono text-[11px] text-white"
            style={{ left: `${hover.x}px` }}
          >
            {formatTime(hover.t)}
          </div>
        ) : null}
        {/* native range — handles drag + a11y, sits transparent on top */}
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          onChange={(event) => seekTo(Number(event.target.value))}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label={c("Seek")}
        />
      </div>

      {/* Buttons */}
      <div className="podcast-player-buttons pointer-events-auto flex flex-wrap items-center justify-between gap-1 sm:gap-2">
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button type="button" onClick={togglePlay} className={controlButton} aria-label={playing ? c("Pause") : c("Play")}>
            {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 translate-x-0.5" />}
          </button>
          <button type="button" onClick={() => skip(-10)} className={controlButton} aria-label={c("Back 10 seconds")} title={c("Back 10s (J)")}>
            <RotateCcw className="h-[18px] w-[18px]" />
          </button>
          <button type="button" onClick={() => skip(10)} className={controlButton} aria-label={c("Forward 10 seconds")} title={c("Forward 10s (L)")}>
            <RotateCw className="h-[18px] w-[18px]" />
          </button>

          {/* Volume cluster */}
          <div className="group/vol flex items-center">
            <button type="button" onClick={toggleMute} className={controlButton} aria-label={muted ? 'Unmute' : 'Mute'}>
              <VolumeIcon className="h-[18px] w-[18px]" />
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={muted ? 0 : volume}
              onChange={(event) => applyVolume(Number(event.target.value))}
              className="podcast-volume hidden h-1 w-16 cursor-pointer sm:block"
              aria-label={c("Volume")}
            />
          </div>

          <span className="ml-1 select-none font-mono text-[11px] text-slate-200 sm:text-xs">
            {formatTime(currentTime)}
            <span className="hidden text-slate-400 sm:inline"> / {formatTime(duration)}</span>
          </span>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1">
          {sleepUntil ? (
            <span className="hidden items-center gap-1 rounded-lg bg-ivy-500/25 px-2 py-1 text-[11px] font-bold text-ivy-100 sm:inline-flex">
              <Moon className="h-3 w-3" />
              {sleepRemaining}m
            </span>
          ) : null}

          {/* Speed */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'speed' ? null : 'speed'))}
              className="inline-flex h-9 items-center gap-0.5 rounded-xl px-1.5 text-xs font-bold text-slate-200 transition hover:bg-white/15 hover:text-white sm:gap-1 sm:px-2"
              aria-label={c("Playback speed")}
              title={c("Speed")}
            >
              <Gauge className="h-4 w-4" />
              {speed}×
            </button>
            {createPortal(<AnimatePresence>
              {openMenu === 'speed' ? (<div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={() => setOpenMenu(null)}>

                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: minimalMotion ? 0 : 0.16 }}
                  role="dialog" aria-modal="true" aria-label={c("Playback speed options")} onClick={event => event.stopPropagation()} className="w-40 max-h-[80dvh] overflow-y-auto rounded-xl border border-white/10 bg-slate-900 p-2 shadow-2xl"
                >
                  {SPEEDS.map((rate) => (
                    <button
                      key={rate}
                      autoFocus={rate === speed}
                      type="button"
                      onClick={() => {
                        changeSpeed(rate)
                        setOpenMenu(null)
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        speed === rate ? 'bg-ivy-500/30 text-white' : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {rate}×{speed === rate ? <Check className="h-3.5 w-3.5" /> : null}
                    </button>
                  ))}
                </motion.div>
                </div>
              ) : null}
            </AnimatePresence>, document.fullscreenElement || document.body)}
          </div>

          <button
            type="button"
            onClick={toggleCaptions}
            className={`${controlButton} ${captionsOn ? 'bg-white/15 text-white' : ''}`}
            aria-pressed={captionsOn}
            aria-label={c("Captions")}
            title={c("Captions (C)")}
          >
            {captionsOn ? <Captions className="h-[18px] w-[18px]" /> : <CaptionsOff className="h-[18px] w-[18px]" />}
          </button>

          <button type="button" onClick={addBookmark} className={`${controlButton} hidden sm:inline-flex`} aria-label={c("Add bookmark")} title={c("Bookmark (N)")}>
            <BookmarkPlus className="h-[18px] w-[18px]" />
          </button>

          {/* Settings */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'settings' ? null : 'settings'))}
              className={`${controlButton} ${openMenu === 'settings' ? 'bg-white/15 text-white' : ''}`}
              aria-label={c("Settings")}
              title={c("Settings")}
            >
              <Settings className="h-[18px] w-[18px]" />
            </button>
            {createPortal(<AnimatePresence>
              {openMenu === 'settings' ? (<div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4" onClick={() => setOpenMenu(null)}>

                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: minimalMotion ? 0 : 0.16 }}
                  role="dialog" aria-modal="true" aria-label={c("Player settings")} onClick={event => event.stopPropagation()} className="w-80 max-w-full max-h-[80dvh] space-y-3 overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-4 shadow-2xl"
                >
                  {/* A–B loop */}
                  <div>
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      <Repeat className="h-3.5 w-3.5" />  <UiText text={"A–B repeat"} /> </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        autoFocus
                        onClick={() => setLoopPoint('a')}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          loopA !== null ? 'bg-ivy-500/30 text-ivy-100' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        A {loopA !== null ? formatTime(loopA) : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => setLoopPoint('b')}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          loopB !== null ? 'bg-ivy-500/30 text-ivy-100' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        B {loopB !== null ? formatTime(loopB) : ''}
                      </button>
                      {loopA !== null || loopB !== null ? (
                        <button
                          type="button"
                          onClick={clearLoop}
                          className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold text-slate-300 transition hover:bg-white/20"
                        >
                           <UiText text={"Clear"} /> </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Loop video */}
                  <button
                    type="button"
                    aria-label={c("Loop whole video")}
                    aria-pressed={loopVideo}
                    onClick={() => setLoopVideo((v) => !v)}
                    className="flex w-full items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-1.5">
                      <Repeat1 className="h-4 w-4" />  <UiText text={"Loop whole video"} /> </span>
                    <span className={`h-4 w-7 rounded-full p-0.5 transition ${loopVideo ? 'bg-ivy-500' : 'bg-slate-600'}`}>
                      <span className={`block h-3 w-3 rounded-full bg-white transition ${loopVideo ? 'translate-x-3' : ''}`} />
                    </span>
                  </button>

                  {/* Caption size */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400"> <UiText text={"Caption size"} /> </p>
                    <div className="flex gap-1">
                      {CAPTION_SIZES.map((size) => (
                        <button
                          key={size.value}
                          type="button"
                          onClick={() => applyCaptionSize(size.value)}
                          className={`flex-1 rounded-lg px-1.5 py-1 text-[11px] font-bold transition ${
                            captionSize === size.value ? 'bg-ivy-500/30 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          <UiText text={size.label} />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Sleep timer */}
                  <div>
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      <Timer className="h-3.5 w-3.5" />  <UiText text={"Sleep timer"} /> </p>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setSleep(null)}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          sleepUntil === null ? 'bg-ivy-500/30 text-white' : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                         <UiText text={"Off"} /> </button>
                      {SLEEP_OPTIONS.map((min) => (
                        <button
                          key={min}
                          type="button"
                          onClick={() => setSleep(min)}
                          className="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-bold text-slate-300 transition hover:bg-white/20"
                        >
                          {min}m
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null)
                      setShowHelp(true)
                    }}
                    className="flex w-full items-center justify-between rounded-lg bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                  >
                    <span className="flex items-center gap-1.5">
                      <Keyboard className="h-4 w-4" />  <UiText text={"Keyboard shortcuts"} /> </span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </motion.div>
                </div>
              ) : null}
            </AnimatePresence>, document.fullscreenElement || document.body)}
          </div>

          {!isFs ? (
            <button
              type="button"
              onClick={toggleMini}
              className={`${controlButton} hidden sm:inline-flex ${mini ? 'bg-white/15 text-white' : ''}`}
              aria-label={c("Mini player")}
              title={c("Mini player")}
            >
              <PictureInPicture2 className="h-[18px] w-[18px]" />
            </button>
          ) : null}

          {!isFs && !mini ? (
            <button
              type="button"
              onClick={toggleTheater}
              className={`${controlButton} hidden sm:inline-flex ${theater ? 'bg-white/15 text-white' : ''}`}
              aria-label={c("Theater mode")}
              title={c("Theater (T)")}
            >
              <Monitor className="h-[18px] w-[18px]" />
            </button>
          ) : null}

          <button type="button" onClick={toggleFullscreen} className={controlButton} aria-label={c("Fullscreen")} title={c("Fullscreen (F)")}>
            {isFs ? <Minimize className="h-[18px] w-[18px]" /> : <Maximize className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
    </div>
  )

  /* ── Player shell (stage + overlays + controls) ────────────────── */
  const playerShell = (
    <div
      ref={shellRef}
      className={`podcast-shell overflow-hidden bg-black ${
        mini
          ? 'is-mini fixed bottom-4 right-4 z-[70] w-[22rem] max-w-[90vw] rounded-2xl border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.6)]'
          : 'podcast-featured-shell relative rounded-[2rem] border border-white/30 shadow-[0_30px_80px_rgba(15,23,42,0.38),0_12px_38px_rgb(var(--ivy-primary-600-rgb)/0.16)]'
      }`}
    >
      <div
        ref={stageRef}
        className={`podcast-stage relative w-full bg-black ${mini ? 'aspect-video' : 'podcast-featured-stage'} ${immersive ? 'cursor-none' : 'cursor-default'}`}
        onMouseMove={revealControls}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('button, input, a')) return
          if (openMenu) {
            setOpenMenu(null)
            return
          }
          if (event.target === event.currentTarget || (event.target as HTMLElement).dataset.hit === 'stage') {
            togglePlay()
          }
        }}
        onDoubleClick={event => { if (!(event.target as HTMLElement).closest('button, input, a')) toggleFullscreen() }}
        onWheel={(event) => {
          event.preventDefault()
          nudgeVolume(event.deltaY < 0 ? 5 : -5)
        }}
      >
        {/* The iframe lives here; pointer-events disabled so YouTube chrome never reacts. */}
        <div className="pointer-events-none absolute inset-0">
          <div ref={containerRef} className="h-full w-full" />
        </div>

        {/* Interaction layer — catches play/pause clicks, hides YouTube hover UI. */}
        <div data-hit="stage" className="absolute inset-0 z-10" />

        {/* Top scrim masks any residual title bar. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-16 bg-gradient-to-b from-black/45 to-transparent" />
        {/* Permanent thin bottom scrim — masks YouTube's modest-branding watermark even when controls hide. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-10 bg-gradient-to-t from-black/55 to-transparent" />

        {/* Mini badge / restore */}
        {mini ? (
          <div className="absolute left-2 top-2 z-40 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ivy-400" />  <UiText text={"Mini"} /> </span>
            <button
              type="button"
              onClick={() => setMini(false)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur transition hover:bg-black/80"
              aria-label={c("Close mini player")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {playbackError && <VideoPlaybackError youtubeId={episode.youtubeId} />}
        {/* Loading */}
        {!ready && !playbackError ? (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950">
            <div className="flex flex-col items-center gap-3 text-slate-300">
              <Loader2 className="h-9 w-9 animate-spin text-ivy-400" />
              <p className="text-sm font-semibold"> <UiText text={"Loading player…"} /> </p>
            </div>
          </div>
        ) : null}

        {/* Poster (before first play) — hides YouTube's own title/thumbnail */}
        <AnimatePresence>
          {ready && !started ? (
            <motion.button
              type="button"
              onClick={togglePlay}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: minimalMotion ? 0 : 0.25 }}
              className="podcast-cover group absolute inset-0 z-40 flex items-end justify-start overflow-hidden text-left"
            >
              <img
                src={artworkUrl}
                onError={(event) => handleArtworkError(event, episode)}
                alt=""
                className="podcast-player-artwork pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#06121d]/95 via-[#091725]/55 to-[rgb(var(--ivy-primary-950-rgb)/1)]/25" />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/10" />
              <div className="podcast-featured-copy relative z-10 flex w-full flex-col items-start gap-3 p-5 pb-16 sm:p-8 sm:pb-20">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-white backdrop-blur-xl">
                  <Headphones className="h-3.5 w-3.5 text-ivy-300" /> {episodeCefr(episode)} · {episodeCategory(episode)}
                </span>
                <h3 className="max-w-[62%] text-2xl font-black leading-tight tracking-[-0.04em] text-white sm:text-4xl">{episode.title}</h3>
                <span className="flex items-center gap-4">
                  <span className="podcast-play-orb flex h-16 w-16 items-center justify-center rounded-full text-white transition duration-300 group-hover:scale-110">
                    <Play className="h-7 w-7 translate-x-0.5 fill-current" />
                  </span>
                  <span className="text-base font-semibold text-white/70">{episode.durationLabel}</span>
                </span>
              </div>
              <span className="podcast-featured-level absolute bottom-16 right-5 z-10 rounded-xl border border-ivy-300/50 bg-ivy-600/80 px-3 py-2 text-sm font-black text-white shadow-[0_0_25px_rgb(var(--ivy-primary-500-rgb)/0.55)] backdrop-blur-xl sm:bottom-20 sm:right-8">
                {episodeCefr(episode)}
              </span>
            </motion.button>
          ) : null}
        </AnimatePresence>

        {/* Replay (ended) */}
        <AnimatePresence>
          {ended ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-slate-950/85 backdrop-blur-sm"
            >
              <button
                type="button"
                onClick={() => {
                  seekTo(episode.startSeconds)
                  playerRef.current?.playVideo()
                }}
                className="podcast-play-orb flex h-16 w-16 items-center justify-center rounded-full text-white transition hover:scale-105"
                aria-label={c("Replay")}
              >
                <RotateCcw className="h-7 w-7" />
              </button>
              <p className="text-sm font-bold text-white"> <UiText text={"Watch again"} /> </p>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Paused cover — opaque so YouTube's pause chrome (title, channel,
            logo, "More videos") never shows while paused. */}
        <AnimatePresence>
          {started && !playing && !ended ? (
            <motion.button
              type="button"
              onClick={togglePlay}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: minimalMotion ? 0 : 0.2 }}
              className="podcast-cover group absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950 px-6 text-center"
              aria-label={c("Play")}
            >
              <img
                src={artworkUrl}
                onError={(event) => handleArtworkError(event, episode)}
                alt=""
                className="podcast-player-artwork pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
              />
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/90 via-slate-950/75 to-ivy-950/60 backdrop-blur-[2px]" />
              <span className="relative z-10 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-ivy-100 backdrop-blur-xl">
                <Pause className="h-3 w-3" />  <UiText text={"Paused"} /> </span>
              <p className="relative z-10 max-w-xl text-base font-semibold leading-7 text-white sm:text-lg">{episode.title}</p>
              <span className="podcast-play-orb relative z-10 flex h-16 w-16 items-center justify-center rounded-full text-white transition group-hover:scale-105">
                <Play className="h-7 w-7 translate-x-0.5" />
              </span>
            </motion.button>
          ) : null}
        </AnimatePresence>

        {/* Toast */}
        <AnimatePresence>
          {toast ? (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="absolute left-1/2 top-4 z-40 -translate-x-1/2 rounded-full bg-black/75 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur"
            >
              {toast.msg}
            </motion.div>
          ) : null}
        </AnimatePresence>

        {renderControlBar}
      </div>
    </div>
  )


  const length = duration || episode.durationSec
  const isSaved = saved.includes(episode.id)
  function toggleSaved() {
    const next = isSaved ? saved.filter(id => id !== episode.id) : [...saved, episode.id]
    accountStorage.setItem(savedKey, JSON.stringify(next))
    setSaved(next)
    if (tab === 'Saved') setLibraryPage(1)
  }
  function startCurrent() {
    setExpanded(true)
    if (ready) togglePlay()
    else autoplayId.current = episode.id
  }
  const searchLabel = t('Search episodes', 'Epizod qidirish', 'Поиск выпусков')
  return (
    <div className="bg-white min-h-screen">
      {pendingEpisode && <div className="billing-lesson-dialog" role="dialog" aria-modal="true" aria-label={c("Podcast access")}><AccessGate key={pendingEpisode.youtubeId} feature="podcast" resource={`podcast:${pendingEpisode.youtubeId}`} onCancel={() => setPendingEpisode(null)} onUnlocked={() => { const item = pendingEpisode; setPendingEpisode(null); void openEpisode(item, true, true) }} /></div>}

      <div className="pod-home">
        <header>
          <button onClick={() => navigate('/academic-skills')}><ArrowLeft />{t('Back to Academic Skills','Academic Skills’ga qaytish','Назад к Academic Skills')}</button>
          <h1>{c('English Podcasts')}</h1>
          <p>{episodes.length} {t('episodes to build your listening skills.', 'epizod bilan tinglab tushunishni rivojlantiring.', 'выпусков для развития восприятия речи на слух.')}</p>
          <i className="pod-headset" />
        </header>
        <div className="study-track" role="group" aria-label="Podcast practice">
          {['all','listening','speaking','long'].map((v,i)=><button key={v} aria-pressed={track===v} onClick={()=>{setTrack(v);setLibraryPage(1);setTab('All');setLibraryQuery('');setActiveLevel('All');setActiveCategory('All');setActiveDuration('All')}}>{['All episodes','Listening','Speaking · Conversations','15–40 min'][i]}</button>)}
        </div>
        <div className="pod-tabs">
          <label><Search/><input type="search" aria-label={searchLabel} placeholder={searchLabel} value={libraryQuery} onChange={e => setLibraryQuery(e.target.value)} /></label>
          {Object.entries(tabs).map(([key,label]) => <button key={key} aria-pressed={tab === key} onClick={() => { setTab(key); setActiveLevel('All') }}>
            {key === 'Saved' && <Bookmark/>}{label}
          </button>)}
        </div>
        <section className="pod-feature">
          <Cover item={episode}/>
          <div>
            <strong>{c('Featured episode')}</strong>
            <h2>{shortTitle(episode)}</h2>
            <p>{episode.source} · {tabs[episode.level]}</p>
            <div className="pod-track">
              <button className="pod-blue" aria-label={playing ? c('Pause') : c('Play')} onClick={startCurrent}>{playing ? <Pause/> : <Play/>}</button>
              <label>
                <span aria-hidden="true">{Array.from({length: 62}, (_,i) => <i key={i} style={{height: (25 + Math.abs(Math.sin(i * 1.73) * Math.cos(i * .31)) * 75) + '%', background: i/62 < currentTime/length ? '#034aff' : undefined}}/>)}</span>
                <input type="range" min={0} max={length} value={currentTime} disabled={!ready} aria-label={t('Seek','Vaqtni tanlash','Перемотка')} onChange={e => seekTo(+e.target.value)}/>
              </label>
              <small>{formatTime(currentTime)} / {formatTime(length)}</small>
            </div>
            <div className="pod-buttons">
              <select aria-label={t('Playback speed','Tinglash tezligi','Скорость')} value={speed} onChange={e => changeSpeed(+e.target.value)}>{SPEEDS.map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select>
              <button disabled={!ready} aria-label={t('Captions','Subtitrlar','Субтитры')} aria-pressed={captionsOn} onClick={toggleCaptions}><Captions/></button>
              <button disabled={!ready} aria-pressed={loopA !== null} title={t('Set loop start / end', 'Takrorlash oralig‘i', 'Интервал повтора')} onClick={() => loopB !== null ? clearLoop() : setLoopPoint(loopA === null ? 'a' : 'b')}>{loopA !== null && loopB === null ? 'A–…' : 'A–B'}</button>
              <button aria-label={tabs.Saved} aria-pressed={isSaved} onClick={toggleSaved}><Bookmark fill={isSaved ? 'currentColor' : 'none'}/></button>
            </div>
          </div>
        </section>
      </div>
      <div hidden={!expanded && !started && !playing && !mini && !isFs} className="podcast-library educational-podcast">
        <div className={theater ? 'mx-auto max-w-screen-2xl' : 'mx-auto max-w-4xl'}>
          <main className="podcast-main min-w-0" id="podcast-player">
            <motion.div initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: minimalMotion ? 0 : 0.2, duration: 0.5 }}>
              <div className="relative">
                {mini ? <div className="aspect-video w-full rounded-[2rem] border border-dashed border-slate-300 bg-white/30" /> : null}
                {mini ? <button type="button" onClick={() => setMini(false)} className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm font-bold text-slate-500"><PictureInPicture2 className="h-7 w-7" /> <UiText text={"Return player here"} /> </button> : null}
                {playerShell}
              </div>
            </motion.div>
            <button type="button" onClick={() => setShowDetails((value) => !value)} className="podcast-details-toggle mt-6 w-full">
              <span className="flex items-center gap-2"><Captions className="h-4 w-4 text-ivy-500" /> <UiText text={"Transcript, bookmarks & practice tools"} /> </span><ChevronRight className={`h-4 w-4 transition ${showDetails ? 'rotate-90' : ''}`} />
            </button>
            <AnimatePresence>
              {showDetails ? (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="mt-4 grid gap-4 lg:grid-cols-[1.25fr_.8fr_.8fr]">
                    <article className="podcast-detail-card podcast-transcript-card">
                      <div className="flex items-center justify-between gap-3">
                        <h3><Captions className="h-4 w-4 text-ivy-500" /> <UiText text={"Transcript"} /> </h3>
                        {transcriptCues.length > 0 && <span className="podcast-live-pill"><span /> <UiText text={"Synced"} /> </span>}
                      </div>
                      {transcriptCues.length ? (
                        <div className="pod-scroll mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
                          {transcriptCues.map((cue, index) => {
                            const active = index === activeCueIndex
                            return (
                              <motion.button
                                layout
                                key={`${cue.start}-${index}`}
                                type="button"
                                onClick={() => seekTo(cue.start)}
                                className={`podcast-transcript-row ${active ? 'is-active' : ''}`}
                              >
                                <span className="podcast-transcript-time">{active ? <Play className="h-3 w-3 fill-current" /> : formatTime(cue.start)}</span>
                                <span>{cue.text}</span>
                              </motion.button>
                            )
                          })}
                        </div>
                      ) : (
                        <div className="podcast-transcript-empty mt-3">
                          <span className="podcast-transcript-orb"><Captions className="h-5 w-5" /></span>
                          <div>
                            <p className="text-sm font-black text-slate-800">{captionsAvailable ? <UiText text={"Captions live on the player"} /> : <UiText text={"Podcast ready without a transcript"} />}</p>
                            <p className="mt-1 text-xs leading-5 text-slate-500">
                              {captionsAvailable
                                ? <> <UiText text={"Press"} /> <b className="text-ivy-600">C</b>  <UiText text={"or use the CC control to show English subtitles."} /> </>
                                : <UiText text={"Playback, speed, loops and bookmarks still work normally. YouTube CC will appear if the creator enables it."} />}
                            </p>
                          </div>
                        </div>
                      )}
                    </article>
                    <article className="podcast-detail-card"><div className="flex items-center justify-between"><h3><Bookmark className="h-4 w-4 text-amber-500" /> <UiText text={"Bookmarks"} /> </h3><button type="button" onClick={addBookmark} className="podcast-mini-action"><Plus className="h-3 w-3" /> <UiText text={"Add"} /> </button></div>{bookmarks.length ? <div className="mt-3 space-y-2">{bookmarks.map((time) => <div key={time} className="flex items-center gap-2 rounded-xl bg-white/55 p-2"><button type="button" onClick={() => { seekTo(time); playerRef.current?.playVideo() }} className="flex-1 text-left font-mono text-xs font-bold">{formatTime(time)}</button><button type="button" onClick={() => removeBookmark(time)} aria-label={c("Remove bookmark")}><Trash2 className="h-3.5 w-3.5 text-slate-400" /></button></div>)}</div> : <p className="mt-3 text-xs leading-5 text-slate-500"> <UiText text={"Press"} /> <b>N</b>  <UiText text={"to save the current moment on this device."} /> </p>}</article>
                    <article className="podcast-detail-card"><h3><Sparkles className="h-4 w-4 text-ivy-500" /> <UiText text={"Practice flow"} /> </h3><div className="mt-3 space-y-2">{LISTEN_STEPS.map((step, index) => { const Icon = step.icon; return <div key={step.title} className="flex items-center gap-2 rounded-xl bg-white/50 p-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-ivy-500 text-white"><Icon className="h-3.5 w-3.5" /></span><p className="text-xs font-bold"><span className="text-ivy-500">{index + 1}.</span> <UiText text={step.title} /></p></div> })}</div></article>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </main>

        </div>
      </div>
      <div className="pod-home">
            <label className="episode-notes">My notes · {exercise?.[0]||shortTitle(episode)}
            {exercise&&<span>{exercise[1]} Try using “{exercise[2]}” in your own answer.</span>}
            <textarea value={note} rows={3} maxLength={12000} onChange={e=>{setNote(e.target.value);accountStorage.setItem(noteKey,e.target.value)}} placeholder="Write down a phrase, then use it in your own answer."/>
            </label>
        <h2 id="podcast-library">{t('More episodes','Boshqa epizodlar','Другие выпуски')}</h2>
        <div className="pod-rows">
          {pageEpisodes.map(item => (
            <button className="pod-episode-row" key={item.id} aria-pressed={episode.id === item.id}
              onClick={() => item.id === episode.id ? startCurrent() : void openEpisode(item, false, true)}>
              <Cover item={item}/>
              <span><b className="podcast-episode-title">{(prompts as Record<string,string[]>)[item.youtubeId]?.[0]||shortTitle(item)}</b><small>{formatTime(item.durationSec)}{savedPositions.get(item.id) ? ' · ' + formatTime(savedPositions.get(item.id)!) : ''}</small></span>
              <span className="pod-blue">{episode.id === item.id && playing ? <Pause/> : <Play/>}</span>
            </button>
          ))}
        </div>
        {!visibleEpisodes.length && <p role="status">{c('No matching episodes')}</p>}
      </div>
      <div className="educational-podcast mx-auto max-w-7xl px-4 pb-10">
            <LibraryPagination page={libraryPage} total={visibleEpisodes.length} onPage={setLibraryPage} />
            <div id="podcast-library" className="podcast-library-heading mt-7 flex items-center justify-between gap-3 px-1">
              <div><p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400"> <UiText text={"Podcast library"} /> </p><h2 className="text-xl font-black text-slate-950"> <UiText text={"Curated podcast library"} /> </h2></div>
              <span className="rounded-full bg-white/50 px-3 py-1 text-xs font-bold text-slate-500 backdrop-blur">{visibleEpisodes.length} {c('episodes')}</span>
            </div>
            <LibraryControls query={libraryQuery} onQuery={setLibraryQuery} level={activeLevel} onLevel={value => { setTab('All'); setActiveLevel(value) }} category={activeCategory} onCategory={value => setActiveCategory(value as PodcastCategory)} duration={activeDuration} onDuration={setActiveDuration} categories={CATEGORIES.filter(item => item.label !== 'All').map(item => item.label)} />
            <div className="podcast-filter-actions">
              <button type="button" onClick={() => { setTrack('all'); setTab('All'); setLibraryQuery(''); setActiveLevel('All'); setActiveCategory('All'); setActiveDuration('All'); setLibraryPage(1) }}>{c('Reset filters')}</button>
              <button type="button" aria-expanded={showSources} onClick={() => setShowSources(value => !value)}>{c('Podcast sources')}</button>
            </div>
            {showSources && <div className="podcast-sources">{Array.from(new Map(PODCAST_CATALOG.map(item => [item.source, item.channelUrl])).entries()).map(([source, url]) => <a key={source} href={url} target="_blank" rel="noopener noreferrer">{source} ↗</a>)}</div>}

      </div>
      {/* Keyboard shortcuts modal */}
      <AnimatePresence>
        {showHelp ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => setShowHelp(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: minimalMotion ? 0 : 0.2 }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="inline-flex items-center gap-2 text-lg font-black text-white">
                  <Keyboard className="h-5 w-5 text-ivy-300" />  <UiText text={"Keyboard shortcuts"} /> </h3>
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
                  aria-label={c("Close")}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                {SHORTCUTS.map((row) => (
                  <div key={row.keys + row.action} className="flex items-center justify-between gap-3 py-1">
                    <span className="text-sm text-slate-300"><UiText text={row.action} /></span>
                    <kbd className="shrink-0 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}
