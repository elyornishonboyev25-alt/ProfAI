import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowLeft, CalendarDays, ClipboardCheck, Mic, Play, RotateCcw, Square, Volume2 } from 'lucide-react'
import CrystalHeader from '@/components/dashboard/crystal/CrystalHeader'
import { useWritingReviewShell } from '@/hooks/useWritingReviewShell'
import { useCopy } from '@/i18n/interface'
import { useAuthStore } from '@/store/authStore'
import { readTestAudio } from '@/utils/testAudioStorage'
import { findIeltsSpeakingDay } from '@/utils/ieltsSpeakingCatalog'
import { speak } from '@/lib/speech'
import { acquireNovaAudio, ownNovaMedia } from '@/lib/novaAudioOwnership'
import type { ExaminerTurn, SpeakingEvaluation } from '@/services/speakingAI'
import './speaking-report.css'

function Listen({ clip, text, label }: { clip?: string; text?: string; label: string }) {
  const owner = useAuthStore((s) => s.user?.id ?? 'guest')
  const [url, setUrl] = useState('')
  const [playing, setPlaying] = useState(false)
  const [duration, setDuration] = useState(0)
  const [failed, setFailed] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const stop = useRef(() => {})
  useEffect(() => {
    let disposed = false,
      src = ''
    setUrl('')
    setDuration(0)
    setFailed(false)
    if (clip)
      void readTestAudio(owner, clip)
        .then((blob) => {
          if (blob && !disposed) {
            src = URL.createObjectURL(blob)
            setUrl(src)
          }
        })
        .catch(() => setFailed(true))
    return () => {
      disposed = true
      stop.current()
      if (src) URL.revokeObjectURL(src)
    }
  }, [clip, owner, text])
  if (!url && !text) return null
  function toggle() {
    if (playing) {
      stop.current()
      return
    }
    setPlaying(true)
    if (text) {
      const release = acquireNovaAudio('coach', () => stop.current())
      const done = () => {
        release()
        setPlaying(false)
      }
      const cancel = speak(text, {
        lang: 'en',
        onEnd: done,
        onError: () => {
          done()
          setFailed(true)
        },
      })
      stop.current = () => {
        cancel()
        done()
      }
    } else if (audio.current) {
      const player = audio.current
      ownNovaMedia(player)
      stop.current = () => player.pause()
      void player.play().catch(() => {
        setFailed(true)
        setPlaying(false)
      })
    }
  }
  return (
    <button
      className="voice-play"
      title={label}
      aria-label={label}
      aria-pressed={playing}
      disabled={failed}
      onClick={toggle}
    >
      {url && (
        <audio
          ref={audio}
          src={url}
          preload="metadata"
          onError={() => setFailed(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => setDuration(Math.round(e.currentTarget.duration))}
        />
      )}
      {playing ? <Square size={14} /> : text ? <Volume2 size={17} /> : <Play size={14} fill="currentColor" />}
      {failed
        ? '—'
        : text
          ? 'TTS'
          : Number.isFinite(duration) && duration > 0
            ? Math.floor(duration / 60) + ':' + String(duration % 60).padStart(2, '0')
            : null}
    </button>
  )
}

export default function SpeakingReport({
  evaluation: e,
  transcript,
  testId,
  date,
  modeLabel,
  reviewMode,
  onRetry,
  onExit,
  notes,
  analysis,
  leaderboard,
}: {
  evaluation: SpeakingEvaluation
  transcript: ExaminerTurn[]
  testId?: string
  date?: string
  modeLabel: string
  reviewMode: boolean
  onRetry: () => void
  onExit: () => void
  notes: ReactNode
  analysis: ReactNode
  leaderboard: ReactNode
}) {
  useWritingReviewShell(true, true)
  const profile = useLocation().pathname === '/profile'
  const { language } = useCopy()
  const t = (en: string, uz: string, ru: string) =>
    language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  useEffect(() => { window.scrollTo(0, 0) }, [])
  const audio = e.assessmentMode === 'audio'
  const offline = e.source === 'offline' || e.assessmentMode === 'offline'
  const stamp = new Date(date || e.assessment?.assessedAt || '')
  const band = (n: number) => (!offline && Number.isFinite(n) && n >= 0 && n <= 9 ? n : null)
  const total = band(e.overallBand)
  const criteria: [string, number | null][] = [
    [t('Fluency and coherence', 'Ravonlik va izchillik', 'Беглость и связность'), band(e.fluencyBand)],
    [t('Lexical resource', 'Lug‘at boyligi', 'Лексический запас'), band(e.lexicalBand)],
    [t('Grammatical range and accuracy', 'Grammatika va aniqlik', 'Грамматика и точность'), band(e.grammarBand)],
    [t('Pronunciation', 'Talaffuz', 'Произношение'), audio ? band(e.pronunciationBand) : null],
  ]
  let part = (testId && findIeltsSpeakingDay(testId)?.part) || Number(modeLabel.match(/part\s*([123])/i)?.[1]) || 0
  let question = ''
  const answers: { part: number; question: string; text: string }[] = []
  for (const turn of transcript) {
    if (turn.role === 'examiner') {
      const marker = turn.text.match(/\bpart\s*([123])\b/i)
      if (marker) part = Number(marker[1])
      else if (/in this first part/i.test(turn.text)) part = 1
      else if (/discuss some more general questions/i.test(turn.text)) part = 3
      if (!/please begin speaking now/i.test(turn.text)) question = turn.text
    } else answers.push({ part, question, text: turn.text })
  }
  const parts = [...new Set(answers.map((a) => a.part))]
  const [selection, select] = useState<number>()
  const active = selection !== undefined && parts.includes(selection) ? selection : parts[0]
  return (
    <>
      <div className="ivyCrystal voice-nav">
        <CrystalHeader results />
      </div>
      <main className="voice-report">
        <button className="voice-back" onClick={onExit}>
          <ArrowLeft size={19} />
          {profile
            ? t('Back to My Results', 'Natijalarimga qaytish', 'К моим результатам')
            : t('Back', 'Orqaga', 'Назад')}
        </button>
        <div className="voice-grid">
          <header className="voice-title">
            <div>
              <h1>{t('IELTS Speaking Results', 'IELTS Speaking natijalari', 'Результаты IELTS Speaking')}</h1>
              <div className="voice-tags">
                <span title={modeLabel}>
                  <Mic size={17} />
                  {offline
                    ? modeLabel
                    : audio
                      ? t('Audio Assessment', 'Audio baholash', 'Оценка аудио')
                      : t('Text assessment', 'Matn bahosi', 'Оценка текста')}
                </span>
                {Number.isFinite(+stamp) && (
                  <span>
                    <CalendarDays size={17} />
                    {stamp.toLocaleDateString(language.startsWith('en') ? 'en-US' : language, {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </span>
                )}
              </div>
            </div>
          </header>
          <section className="voice-card voice-answers">
            <header>
              <div>
                <h2>{t('Speaking review', 'Javoblar tahlili', 'Разбор ответов')}</h2>
                <p>
                  {t(
                    'Review your answers and compare them with improved examples.',
                    'Javoblaringizni yaxshilangan namunalar bilan solishtiring.',
                    'Сравните свои ответы с улучшенными примерами.',
                  )}
                </p>
              </div>
            </header>
            <div className="voice-tabs">
              {parts.map((p) => (
                <button key={p} aria-pressed={active === p} onClick={() => select(p)}>
                  {p ? 'Part ' + p : t('Answers', 'Javoblar', 'Ответы')}
                </button>
              ))}
            </div>
            {!answers.length && (
              <p>
                {t(
                  'No transcribed answers were saved.',
                  'Javoblar matni saqlanmagan.',
                  'Текст ответов не сохранён.',
                )}
              </p>
            )}
            {answers.map(({ part, question, text }, i) => {
              if (part !== active) return null
              const improved = e.improvedAnswers?.find((a) => a.answerIndex === i && a.original === text)?.improved
              const rec = e.recording
              return (
                <article key={i}>
                  <h3>
                    <span>{i + 1}</span>
                    {question || modeLabel}
                  </h3>
                  <div>
                    <b>{t('Your answer', 'Javobingiz', 'Ваш ответ')}</b>
                    <p>{text || '—'}</p>
                    {rec && (
                      <Listen
                        clip={rec.audioKey + (rec.layout === 'day' ? ':' : ':answer:') + i}
                        label={t('Play recording', 'Yozuvni tinglash', 'Прослушать запись')}
                      />
                    )}
                  </div>
                  {improved && (
                    <div>
                      <b>{t('Improved answer', 'Yaxshilangan javob', 'Улучшенный ответ')}</b>
                      <p>{improved}</p>
                      <Listen
                        text={improved}
                        label={t(
                          'Read aloud with synthetic voice',
                          'Sun’iy ovozda tinglash',
                          'Озвучить синтезатором речи',
                        )}
                      />
                    </div>
                  )}
                </article>
              )
            })}
          </section>
          <aside>
            <section className="voice-card voice-score">
              <div style={{ background: 'conic-gradient(#073aff ' + ((total ?? 0) / 9) * 100 + '%,#e3e9f7 0)' }}>
                <strong>
                  {total?.toFixed(1) ?? '—'}
                  <small>/ 9</small>
                </strong>
              </div>
              <h2>
                {offline
                  ? t('Assessment unavailable', 'Baho mavjud emas', 'Оценка недоступна')
                  : audio
                    ? t('Estimated Speaking Band', 'Taxminiy Speaking bali', 'Оценка Speaking')
                    : t('Text Practice Estimate', 'Matn bo‘yicha baho', 'Оценка по тексту')}
                <strong>{total?.toFixed(1) ?? '—'}</strong>
              </h2>
            </section>
            <section className="voice-card voice-bars">
              <h2>{t('Assessment breakdown', 'Baholash mezonlari', 'Критерии оценки')}</h2>
              {criteria.map(([label, n]) => (
                <div key={label}>
                  {label}
                  <span>
                    <i style={{ width: ((n ?? 0) / 9) * 100 + '%' }} />
                  </span>
                  <strong>{n?.toFixed(1) ?? '—'}</strong>
                </div>
              ))}
            </section>
            <section className="voice-card voice-verdict">
              <h2>{t('Examiner’s Verdict', 'Baholovchi xulosasi', 'Заключение экзаменатора')}</h2>
              <div>
                <ClipboardCheck />
                <p>{e.summary || '—'}</p>
              </div>
            </section>
            {testId && leaderboard}
            {(!reviewMode || profile) && (
              <button className="voice-again" onClick={onRetry}>
                <RotateCcw size={20} />
                {t('Practice again', 'Yana mashq qilish', 'Повторить')}
              </button>
            )}
            {notes}
          </aside>
        </div>
        <details className="voice-analysis voice-card">
          <summary>
            {t(
              'Answer analysis, pronunciation, replay and practice plan',
              'Javoblar tahlili, talaffuz, audio va mashq rejasi',
              'Анализ ответов, произношение, запись и план занятий',
            )}
          </summary>
          <div className="speaking-review-studio">{analysis}</div>
        </details>
      </main>
    </>
  )
}
