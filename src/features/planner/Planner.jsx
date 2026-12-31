import React, { useState, useEffect, useRef } from 'react'
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CalendarCheck,
  CircleCheck,
  Check,
  Target,
  ClipboardCheck,
  Medal,
  Compass,
  Headphones,
  Mic,
  PenLine,
  Timer,
  BookA,
  Calculator,
  Sparkles,
  Mail,
  Clock3,
  LockKeyhole,
  RotateCcw,
  FileText,
  AudioLines,
  Podcast,
  MessageCircle,
  GraduationCap,
  Info,
  X,
  Crown,
  Settings2,
  TrendingUp,
} from 'lucide-react'
import { Emblem, Destination, Trail, Quiz } from './Journey'
import { example, skills, bands, tracks, dateAt, offset, pad, stages } from './plan'
import { schedule } from '../../../backend/src/utils/studySchedule'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import css from './planner.css?inline'
import authCss from '../../styles/gmail-access.css?inline'
import './font.css'
const pretty = (n) => n.toFixed(1)
const fmt = (
  n,
  opt = {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  },
) => dateAt(n).toLocaleDateString('en-GB', opt)
const minLabel = (n) => n + ' ' + 'min'
const duration = (n) => (n >= 60 ? Math.floor(n / 60) + ' h ' : '') + (n % 60 ? minLabel(n % 60) : '')
const sum = (ts) => ts.reduce((s, x) => s + x.m, 0)
const remaining = (g) => Math.max(...g.dates.map((n, i) => (g.exam === 2 || g.exam === i ? n : 0)))
const exams = (g) => (g.exam === 2 ? [0, 1] : [g.exam])
const label = (k) => (k ? 'SAT' : 'IELTS')
const score = (g, k) => (k ? g.score : pretty(g.band))
const goals = (g) =>
  exams(g)
    .map((k) => label(k) + ' ' + score(g, k))
    .join('  +  ')
function Brand() {
  return (
    <span className="brand">
      <i />
      IvyGoo
    </span>
  )
}
function Dialog({ children, close, wide = false }) {
  const d = useRef(null)
  useEffect(() => {
    let el = d.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={d}
      onCancel={close}
      onClick={(e) => {
        if (e.target === d.current) close()
      }}
    >
      <div className="inner">
        <button className="square close" aria-label={'Close'} onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function Title({ a, b }) {
  return (
    <div className="heading">
      <h1 tabIndex="-1">{a}</h1>
      <p>{b}</p>
    </div>
  )
}
function Action({ children, onClick, disabled, icon: Icon = ArrowRight, id }) {
  return (
    <button id={id} className="action" disabled={disabled} onClick={onClick}>
      {children}
      {Icon && <Icon />}
    </button>
  )
}
function Choice({ icon: Icon, a, b, click, selected, art, check = false }) {
  return (
    <button
      type="button"
      className={'choice ' + (selected ? 'selected ' : '') + (check ? 'multiple' : '')}
      onClick={click}
      aria-pressed={!!selected}
    >
      {art ? (
        <Emblem id={art} />
      ) : Icon ? (
        <i className="tile">
          <Icon />
        </i>
      ) : null}
      <span className="copy">
        <strong>{a}</strong>
        {b && <small>{b}</small>}
      </span>
      <i className="mark">{selected && <Check size={15} strokeWidth={3.3} />}</i>
    </button>
  )
}
function Slider({ min, max, step, val, change, name }) {
  return (
    <div className="scale">
      <input
        aria-label={name}
        type="range"
        min={min}
        max={max}
        step={step}
        value={val}
        style={{
          '--pos': (100 * (val - min)) / (max - min) + '%',
        }}
        onChange={(e) => change(+e.target.value)}
      />
      <div className="row muted">
        <b>{min}</b>
        <b>{max}</b>
      </div>
    </div>
  )
}
function NumberSelect({ name, val, min, max, step, change }) {
  return (
    <label className="num">
      {name}
      <select value={val} onChange={(e) => change(+e.target.value)}>
        {Array.from(
          {
            length: 1 + (max - min) / step,
          },
          (_, i) => min + i * step,
        ).map((n) => (
          <option key={n} value={n}>
            {step === 0.5 ? pretty(n) : n}
          </option>
        ))}
      </select>
      <ChevronDown />
    </label>
  )
}
const strategy = [
  ['Match question types', 'Find key words', 'Check spelling'],
  ['Listen for main ideas', 'Group details', 'Retell a passage'],
  ['Find evidence', 'Check short answers', 'Review errors'],
  ['Identify distractors', 'Expand answers', 'Retest weak skills'],
  ['Secure easy marks', 'Build paragraph flow', 'Try timed sets'],
  ['Spot paraphrases', 'Manage pacing', 'Review hard items'],
  ['Map recurring errors', 'Drill weaker skills', 'Check consistency'],
  ['Verify evidence', 'Extend answers', 'Repeat timed mocks'],
  ['Study distractors', 'Refine arguments', 'Audit close calls'],
  ['Infer meaning', 'Polish phrasing', 'Review under pressure'],
  ['Audit guesses', 'Refine nuance', 'Simulate test day'],
]
function Goal({ g, set, k }) {
  const n = (g.band - 4) * 2,
    track = tracks[n],
    sat = !!k,
    parts = sat ? [g.math, g.score - g.math] : g.parts
  const [a, b] =
    g.score < 1100
      ? ['Core skills', 'Revisit algebra and essential grammar rules.']
      : g.score < 1400
        ? ['Module practice', 'Build pacing in both sections with timed modules.']
        : g.score < 1500
          ? ['Hard questions', 'Work on multi-step problems and textual evidence.']
          : ['Precision', 'Retry every missed question after adaptive mocks.']
  const combined = Math.round(parts.reduce((s, v) => s + v, 0) / 2) / 2
  const reset = () =>
    set(
      sat
        ? {
            math: Math.min(
              800,
              Math.ceil(g.score / 20) * 10 + Math.min(20, Math.floor((g.score - 400) / 20) * 10),
            ),
          }
        : {
            parts: bands[n],
          },
    )
  return (
    <>
      <Title
        a={sat ? 'Set your SAT target' : 'Set your IELTS target band'}
        b={'Choose your target, then fine-tune the suggested section scores.'}
      />
      <div className="scorebox">
        <div className="score">
          <strong>{score(g, k)}</strong>
          <div>
            <b>{sat ? a : track[0]}</b>
            <p>{sat ? b : track[1]}</p>
          </div>
        </div>
        <Slider
          min={sat ? 400 : 4}
          max={sat ? 1600 : 9}
          step={sat ? 10 : 0.5}
          val={sat ? g.score : g.band}
          name={label(k)}
          change={(v) =>
            set(
              sat
                ? {
                    score: v,
                    math: Math.min(
                      800,
                      Math.ceil(v / 20) * 10 + Math.min(20, Math.floor((v - 400) / 20) * 10),
                    ),
                  }
                : {
                    band: v,
                    parts: bands[(v - 4) * 2],
                  },
            )
          }
        />
      </div>
      <div className="pathway">
        {(sat
          ? g.score < 1100
            ? ['Core algebra', 'Grammar rules', 'Short drills']
            : g.score < 1400
              ? ['Timed modules', 'Find weak areas', 'Retest']
              : ['Hard questions', 'Adaptive mocks', 'Error review']
          : strategy[n]
        ).map((str, i) => (
          <span key={str}>
            <i>{i + 1}</i>
            {str}
          </span>
        ))}
      </div>
      <div className="row section">
        <b>{'Section targets'}</b>
        <button className="link" onClick={reset}>
          <RotateCcw />
          {'Reset'}
        </button>
      </div>
      <div className={'scores ' + (sat ? 'dual' : '')}>
        {parts.map((v, i) => (
          <NumberSelect
            key={i}
            name={skills[i + (sat ? 4 : 0)]}
            min={sat ? Math.max(200, g.score - 800) : 0}
            max={sat ? Math.min(800, g.score - 200) : 9}
            step={sat ? 10 : 0.5}
            val={v}
            change={(x) =>
              set(
                sat
                  ? {
                      math: i ? g.score - x : x,
                    }
                  : {
                      parts: parts.map((p, j) => (i === j ? x : p)),
                    },
              )
            }
          />
        ))}
      </div>
      <div className={'note ' + (!sat && combined < g.band ? 'warn' : '')}>
        <Info />
        {sat
          ? 'The two section scores add up to your target.'
          : 'Rounded overall band ' +
            pretty(combined) +
            (combined < g.band ? '. Increase the section scores to reach your goal.' : '')}
      </div>
    </>
  )
}
function Calendar({ val, change, k }) {
  const [month, M] = useState(val || 1),
    d = dateAt(month),
    start = offset(new Date(d.getFullYear(), d.getMonth(), 1, 12)),
    end = offset(new Date(d.getFullYear(), d.getMonth() + 1, 1, 12))
  const sel = (n) => {
    change(n)
    M(n)
  }
  return (
    <>
      <Title
        a={label(k) + ' test date'}
        b={
          'Haven’t booked yet? Pick a date to aim for. It’s a first step towards your goal, and you can change it later.'
        }
      />
      <div className="dates">
        {[30, 60, 90].map((n) => (
          <button key={n} aria-pressed={val === n} onClick={() => sel(n)}>
            {n + ' days from now'}
          </button>
        ))}
      </div>
      <div className="calendar">
        <div className="row">
          <button className="square" disabled={start <= 1} aria-label="−1" onClick={() => M(start - 1)}>
            <ChevronLeft />
          </button>
          <b className="month">
            {fmt(month, {
              month: 'long',
              year: 'numeric',
            })}
            <ChevronDown />
            <input
              aria-label={'Enter date'}
              type="date"
              min={iso(1)}
              value={val ? iso(val) : ''}
              onClick={(e) => {
                try {
                  e.target.showPicker()
                } catch {}
              }}
              onChange={(e) => {
                let n = offset(new Date(e.target.value + 'T12:00'))
                if (n >= 1) sel(n)
              }}
            />
          </b>
          <button className="square" aria-label="+1" onClick={() => M(end)}>
            <ChevronRight />
          </button>
        </div>
        <div className="days">
          {'Mo Tu We Th Fr Sa Su'.split(' ').map((v) => (
            <span key={v}>{v}</span>
          ))}
          {Array.from(
            {
              length: (dateAt(start).getDay() + 6) % 7,
            },
            (_, i) => (
              <i key={'b' + i} />
            ),
          )}
          {Array.from(
            {
              length: end - start,
            },
            (_, i) => (
              <button
                key={i}
                disabled={start + i <= 0}
                aria-label={fmt(start + i)}
                aria-pressed={val === start + i}
                onClick={() => sel(start + i)}
              >
                {i + 1}
              </button>
            ),
          )}
        </div>
      </div>
      <div className="note">
        <CalendarCheck />
        {val ? fmt(val) + '  ·  ' + val + ' days left' : 'Select an exact date on the calendar.'}
      </div>
    </>
  )
}
function iso(n) {
  let d = dateAt(n)
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}
function Loading({ next }) {
  const [v, V] = useState(0)
  useEffect(() => {
    const speed = window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 6 : 45
    const begin = Date.now(),
      id = setInterval(() => {
        let x = Math.min(100, Math.floor((Date.now() - begin) / speed))
        V(x)
        if (x === 100) {
          clearInterval(id)
          next()
        }
      }, 50)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="center">
      <div
        className="dial"
        role="progressbar"
        aria-label="Creating your study plan"
        aria-valuenow={v}
        style={{
          '--v': v + '%',
        }}
      >
        <b>{v}%</b>
      </div>
      <Title
        a={'Building your plan'}
        b={
          ['Comparing your goals', 'Matching practice tests', 'Scheduling daily practice'][
            Math.min(2, Math.floor(v / 34))
          ] + '…'
        }
      />
      <progress max="100" value={v} />
    </div>
  )
}
function Frame({ children, home = false }) {
  const [root, R] = useState(null)
  const container = useRef(null)
  useEffect(() => {
    const el = container.current
    R(
      el.shadowRoot ||
        el.attachShadow({
          mode: 'open',
        }),
    )
  }, [])
  return (
    <div ref={container} className={home ? 'home' : 'setup'}>
      {root &&
        createPortal(
          <>
            <style>{(home ? '' : authCss) + css}</style>
            {children}
          </>,
          root,
        )}
    </div>
  )
}
const iconMap = {
  listening: Headphones,
  reading: BookOpen,
  review: ClipboardCheck,
  article: FileText,
  focus: Target,
  shadow: AudioLines,
  dialog: MessageCircle,
  speaking: Mic,
  writing: PenLine,
  math: Calculator,
  sat: GraduationCap,
  pod: Podcast,
  vocab: BookA,
}
function Task({ task, done, click }) {
  const { k, title, desc, m } = task,
    Icon = iconMap[k] || Target
  return (
    <button className={'task ' + (done ? 'done' : '')} disabled={task.disabled} onClick={click}>
      <i className={'tile ' + k}>
        <Icon />
      </i>
      <div className="copy">
        <b>{title}</b>
        <small>{desc}</small>
      </div>
      {m > 0 && !['article', 'shadow', 'review'].includes(k) && task.minutes !== -1 && (
        <small className="time">{minLabel(m)}</small>
      )}
      {done ? <CircleCheck className="tick" /> : <ChevronRight />}
    </button>
  )
}
function Summary({ g, go }) {
  const ts = schedule(g, 0)
  return (
    <>
      <div className="success">
        <i className="art trophy" />
        <span className="eyebrow">
          <CircleCheck />
          Plan ready
        </span>
      </div>
      <Title
        a="Your study plan is ready!"
        b={'Your first day starts with ' + ts[0].title + '. Your next tasks adapt to your results.'}
      />
      <div className="summary">
        {exams(g)
          .sort((a, b) => g.dates[a] - g.dates[b])
          .map((k) => (
            <div className="row" key={k}>
              <div>
                <h3>
                  {label(k)} {score(g, k)}
                </h3>
                <small>
                  {k
                    ? 'Math ' + g.math + ' · R&W ' + (g.score - g.math)
                    : g.parts.map((v, i) => skills[i][0] + ' ' + pretty(v)).join('  ·  ')}
                </small>
              </div>
              <button className="link" onClick={() => go('dates', k)}>
                {fmt(g.dates[k])}
                <PenLine />
              </button>
            </div>
          ))}
        <div className="row">
          <b>
            <Clock3 />
            Day one
          </b>
          <b>About {duration(sum(ts))}</b>
        </div>
      </div>
      <div className="note">
        <LockKeyhole />
        Save your goals for free. Premium unlocks daily tasks and automatic progress tracking.
      </div>
    </>
  )
}
export function Journey({ initial, save, user, children, busy, error }) {
  const navigate = useNavigate()
  const [answers, Answer] = useState({})
  const [g, G] = useState({
      ...example,
      ...initial,
    }),
    [page, A] = useState(() => {
      try {
        return !user &&
          initial.dates?.every((d, i) => d || (initial.exam !== 2 && initial.exam !== i)) &&
          sessionStorage.getItem('ivygoo:email-code-challenge')
          ? 'account'
          : 'exam'
      } catch {
        return 'exam'
      }
    }),
    [k, K] = useState(initial.exam === 1 ? 1 : 0),
    [modal, M] = useState(null)
  const set = (patch) =>
    G((o) => ({
      ...o,
      ...patch,
    }))
  const close = () => M(null),
    ex = exams(g),
    both = g.exam === 2,
    seq = ['exam', 'history', 'goal', 'focus', 'dates', 'loading', 'ready', 'account'],
    index = seq.indexOf(page),
    idx = Math.min(5, index)
  const go = (p, k2 = ex[0]) => {
    close()
    A(p)
    K(k2)
  }
  const setKey = (key, v) =>
    set({
      [key]: g[key].map((x, i) => (i === k ? v : x)),
    })
  const next = () => {
    if (page === 'ready') {
      const plan = {
        ...g,
        dates: g.dates.map((n, i) => (ex.includes(i) ? iso(n) : null)),
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }
      save(plan)
      if (!user) go('account')
      return
    }
    if (both && idx >= 1 && idx <= 4 && !k) go(page, 1)
    else go(seq[index + 1])
  }
  const back = () => {
    if (both && idx >= 1 && idx <= 4 && k) go(page, 0)
    else if (page === 'ready') go('dates', ex.at(-1))
    else go(seq[index - 1] || 'exam', idx >= 2 && idx <= 5 ? ex.at(-1) : ex[0])
  }
  const prior = g.history[k],
    focus = g.focus[k],
    isSat = k === 1
  const options = isSat
    ? ['Math', 'Reading & Writing', 'Timing', 'Vocabulary']
    : ['Listening', 'Reading', 'Writing', 'Speaking', 'Timing', 'Vocabulary']
  const dis =
    (page === 'dates' && !g.dates[k]) ||
    (page === 'goal' && !k && Math.round(g.parts.reduce((s, v) => s + v, 0) / 2) / 2 < g.band)
  const titles = ['Start my plan', 'Continue', 'Continue', 'Continue', 'Build my plan', '', 'Save my plan']
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [page, k])
  return (
    <Frame>
      <div className="onboard">
        <header>
          <div className="bar">
            <button onClick={() => navigate(user ? '/dashboard' : '/')}>
              <Brand />
            </button>
            <div className="barlinks">
              <button className="signin" onClick={() => navigate(user ? '/dashboard' : '/login')}>
                {user ? 'Home' : 'Sign in'}
              </button>
            </div>
          </div>
        </header>
        <main className={'layout layout-' + page}>
          <Destination
            {...{
              g,
              k,
              page,
              answers,
            }}
            quiz={(q) =>
              M({
                quiz: q,
              })
            }
            ts={g.dates.every((n, i) => !ex.includes(i) || n) ? schedule(g, 0) : []}
          />
          <article key={page + k} className={'step ' + (page === 'exam' ? 'exam' : 'page-' + page)}>
            {index >= 0 && index < 5 && (
              <Trail
                {...{
                  idx,
                  go,
                  k,
                  both,
                  back,
                }}
              />
            )}
            {index >= 6 && (
              <div className="subnav">
                <button className="back" onClick={back}>
                  <ArrowLeft />
                  Back
                </button>
                {idx > 0 && idx <= 4 && (
                  <span>
                    {label(k)}
                    {both ? '  ·  ' + (k + 1) + ' of 2' : ''}
                  </span>
                )}
              </div>
            )}
            {page === 'exam' && (
              <>
                <Title
                  a={
                    <>
                      What are you
                      <br />
                      <em>preparing for?</em>
                    </>
                  }
                  b="Choose your exam. We’ll build your daily study plan."
                />
                <div className="options">
                  {[
                    ['IELTS', 'Listening, Reading, Writing and Speaking', 'book'],
                    ['Digital SAT', 'Math and Reading & Writing', 'cap'],
                    ['Both', 'IELTS and Digital SAT in one plan', 'both'],
                  ].map(([a, b, art], i) => (
                    <Choice
                      key={i}
                      a={a}
                      b={b}
                      art={art}
                      selected={g.exam === i}
                      click={() => {
                        set({
                          exam: i,
                        })
                        K(i === 1 ? 1 : 0)
                      }}
                    />
                  ))}
                </div>
              </>
            )}
            {page === 'history' && (
              <>
                <Title
                  a={'Have you taken ' + (k ? 'the SAT' : 'IELTS') + ' before?'}
                  b="We’ll use your starting point to choose your first practice tasks."
                />
                <div className="options">
                  {[
                    ['This is my first time', 'I’m getting to know the test format.', Compass],
                    ['I’ve taken a mock test', 'I have a practice score to work from.', ClipboardCheck],
                    ['I’ve taken the real exam', 'I want to improve my previous result.', Medal],
                  ].map(([a, b, icon], i) => (
                    <Choice
                      key={i}
                      {...{
                        a,
                        b,
                        icon,
                      }}
                      selected={prior === i}
                      click={() => setKey('history', i)}
                    />
                  ))}
                </div>
                {prior > 0 && (
                  <div className="previous">
                    <NumberSelect
                      name={prior === 1 ? 'Latest mock score' : 'Latest official score'}
                      min={k ? 400 : 0}
                      max={k ? 1600 : 9}
                      step={k ? 10 : 0.5}
                      val={g.previous[k]}
                      change={(x) => setKey('previous', x)}
                    />
                  </div>
                )}
              </>
            )}
            {page === 'goal' && (
              <Goal
                {...{
                  g,
                  set,
                  k,
                }}
              />
            )}
            {page === 'focus' && (
              <>
                <Title
                  a="What feels most challenging?"
                  b="Pick any that apply. You can also start with a balanced plan."
                />
                <div className="options grid">
                  {options.map((a, i) => (
                    <Choice
                      key={i}
                      check
                      a={a}
                      icon={
                        (isSat
                          ? [Calculator, BookOpen, Timer, BookA]
                          : [Headphones, BookOpen, PenLine, Mic, Timer, BookA])[i]
                      }
                      selected={focus.includes(i)}
                      click={() =>
                        setKey('focus', focus.includes(i) ? focus.filter((x) => x !== i) : [...focus, i])
                      }
                    />
                  ))}
                </div>
                <div className="note">
                  <Sparkles />
                  {focus.length
                    ? 'We’ll prioritise ' + focus.map((i) => options[i]).join(' and ') + '.'
                    : 'Your first results will guide the next assignments.'}
                </div>
              </>
            )}
            {page === 'dates' && <Calendar val={g.dates[k]} change={(x) => setKey('dates', x)} k={k} />}
            {page === 'loading' && <Loading next={() => go('ready')} />}
            {page === 'ready' && <Summary g={g} go={go} />}
            {index >= 0 && index <= 6 && page !== 'loading' && (
              <Action disabled={dis || busy} onClick={next}>
                {both && idx > 0 && idx < 5 && !k ? 'Continue to SAT' : busy ? 'Saving…' : titles[index]}
              </Action>
            )}
            {page === 'exam' && (
              <p className="hint">
                <Clock3 />
                Takes about 2 minutes
              </p>
            )}

            {error && (
              <p role="alert" className="warn">
                {error}
              </p>
            )}
            {page === 'account' && (
              <div className="auth">
                <span className="tile hero">
                  <Mail />
                </span>
                <Title
                  a="Save your study plan"
                  b={'Keep your ' + goals(g) + ' goals and schedule in your IvyGoo account.'}
                />
                <div className="challenge-heading" aria-live="polite">
                  <Title a="Check your inbox" b="Enter the six-digit code to save your study plan." />
                </div>
                {children}
              </div>
            )}
          </article>
        </main>
        {modal && (
          <Dialog close={close}>
            <Quiz
              q={modal.quiz}
              answer={answers[modal.quiz]}
              onAnswer={(i) =>
                Answer({
                  ...answers,
                  [modal.quiz]: i,
                })
              }
              close={close}
            />
          </Dialog>
        )}
      </div>
    </Frame>
  )
}
export function StudyHome({ data, day, D, retry }) {
  const navigate = useNavigate()
  const [view, V] = useState('All')
  const { g, paid, tasks: ts = [], wins, promote, serial } = data || {}
  const go = (p) => {
    if (p === 'edit')
      navigate('/welcome/setup', {
        state: {
          editing: true,
          goals: g,
        },
      })
    else navigate(p === 'price' ? '/premium' : '/welcome/free')
  }
  if (!g || !exams(g).some((k) => g.dates[k] > 0))
    return (
      <Frame home>
        <div className="homebase">
          <div>
            <h3>
              {!data ? 'Couldn’t load your plan' : g ? 'Ready for a new goal?' : 'Your personal study plan'}
            </h3>
            <p>{!data ? 'Check your connection and try again.' : 'Choose IELTS, Digital SAT or both.'}</p>
          </div>
          <Action onClick={() => (!data ? retry() : go('edit'))}>
            {!data ? 'Try again' : 'Build my plan'}
          </Action>
        </div>
      </Frame>
    )
  const keys = exams(g),
    max = remaining(g),
    week = Math.floor(day / 7) * 7
  const left = keys.filter((k) => g.dates[k] > day).sort((a, b) => g.dates[a] - g.dates[b]),
    nearest = ts.length && ['math', 'sat'].includes(ts[0].k) ? 1 : left[0]
  const count = ts.filter((a) => a.done).length,
    next = ts.find((a) => !a.done && !a.blocked)
  const tomorrow = paid && day + 1 < max ? schedule(g, day + 1, serial + day + 1)[0] : null
  const launch = (a) => {
    if (!day && !a.blocked && a.url)
      navigate(a.url, {
        state: {
          returnTo: '/dashboard',
        },
      })
  }
  const select = (n) => {
    D(n)
    V('All')
  }
  const change = (n) => {
    select(n)
    window.scrollTo(0, 0)
  }
  const all = ts
    .map((a) => ({
      ...a,
      disabled: day > 0 || a.blocked,
      desc:
        a.blocked && !day
          ? 'Submit the test to open your review.'
          : a.done && a.total
            ? a.correct + ' / ' + a.total + ' correct'
            : a.desc,
    }))
    .filter((a) => view === 'All' || a.done === (view === 'Done'))
  const upcoming = g.dates[nearest] - day
  return (
    <Frame home>
      <div className="workspace">
        <main className="dashboard">
          <div className="row boardnav">
            <button className="link" onClick={() => navigate('/podcast')}>
              <Podcast />
              Podcasts
            </button>
            <button className="link" onClick={() => go('edit')}>
              <Settings2 />
              Edit goals
            </button>
          </div>
          <div className={'artcover heroBoard destination' + nearest}>
            <div className="heroContent">
              <span className="caps">
                <i />
                {paid
                  ? day === 0
                    ? next
                      ? 'Up next'
                      : 'All done'
                    : 'Preview · ' + fmt(day)
                  : 'Premium study plan'}
              </span>
              <h1>{paid ? next?.title || 'Day complete!' : 'Your plan is saved'}</h1>
              <p>
                {paid
                  ? next?.desc || 'Your next practice day is ready.'
                  : 'Unlock your daily schedule and see how your results shape each new session.'}
              </p>
              {paid && day ? (
                <button className="startnext" onClick={() => change(0)}>
                  Back to today
                  <ArrowLeft />
                </button>
              ) : paid && next ? (
                <button className="startnext" onClick={() => launch(next)}>
                  Open activity
                  <ArrowRight />
                </button>
              ) : !paid ? (
                <div className="payrow">
                  <button className="startnext" onClick={() => go('price')}>
                    <LockKeyhole />
                    Explore Premium
                  </button>
                  <button className="freebtn" onClick={() => go('free')}>
                    Try a free test
                  </button>
                </div>
              ) : tomorrow ? (
                <button className="startnext" onClick={() => change(day + 1)}>
                  See next day
                  <ArrowRight />
                </button>
              ) : null}
            </div>
          </div>
          <div className={'dashgrid ' + (paid ? '' : 'basic')}>
            <section>
              <div className="row">
                <h2>My study plan</h2>
                <span className={'tag ' + (paid ? '' : 'gold')}>
                  <Crown />
                  Premium
                </span>
              </div>
              {!paid ? (
                <div className="locked">
                  <span className="tile hero">
                    <LockKeyhole />
                  </span>
                  <h3>Daily practice is locked</h3>
                  <p>Keep your goals for free. You can unlock your plan at any time.</p>
                </div>
              ) : (
                <>
                  <div className="row weekhead">
                    <button
                      className="square"
                      disabled={!week}
                      aria-label="Previous week"
                      onClick={() => select(week - 7)}
                    >
                      <ChevronLeft />
                    </button>
                    <div className="weekrange">
                      <b>
                        {fmt(week, {
                          day: 'numeric',
                          month: 'short',
                        })}{' '}
                        –{' '}
                        {fmt(Math.min(week + 6, max - 1), {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </b>
                      <button className="link" onClick={() => select(0)}>
                        Today
                      </button>
                    </div>
                    <button
                      className="square"
                      disabled={week + 7 >= max}
                      aria-label="Next week"
                      onClick={() => select(week + 7)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                  <div className="week">
                    {Array.from(
                      {
                        length: 7,
                      },
                      (_, i) => i + week,
                    ).map((v) => (
                      <button key={v} disabled={v >= max} aria-pressed={v === day} onClick={() => select(v)}>
                        {fmt(v, {
                          weekday: 'short',
                        })}
                        <b>{dateAt(v).getDate()}</b>
                      </button>
                    ))}
                  </div>
                  <div className="row daytitle">
                    <h3>
                      {day === 0
                        ? 'Today'
                        : fmt(day, {
                            month: 'short',
                            day: 'numeric',
                          })}{' '}
                      · {ts.length} tasks
                    </h3>
                    <small>
                      <Clock3 />
                      About {duration(sum(ts))}
                    </small>
                  </div>
                  <div className="mobileprogress">
                    <progress max={ts.length || 1} value={count} />
                    <small>
                      {count} of {ts.length} completed · Updates automatically
                    </small>
                  </div>
                  <div className="filterrow">
                    {['All', 'To do', 'Done'].map((v) => (
                      <button key={v} aria-pressed={view === v} onClick={() => V(v)}>
                        {v} <span>{v === 'All' ? ts.length : v === 'Done' ? count : ts.length - count}</span>
                      </button>
                    ))}
                  </div>
                  <div className="list">
                    {all.map((a, i) => (
                      <Task task={a} key={i} done={a.done} click={() => launch(a)} />
                    ))}
                    {!all.length && (
                      <p className="empty">
                        {view === 'Done'
                          ? 'Finished tasks will appear here.'
                          : 'You finished every activity for this day.'}
                      </p>
                    )}
                  </div>
                </>
              )}
            </section>
            <aside>
              {paid && (
                <div className="panel statpanel">
                  <div
                    className="ring"
                    style={{
                      '--pct': (100 * count) / Math.max(ts.length, 1) + '%',
                    }}
                  >
                    <b>
                      {count}/{ts.length}
                    </b>
                  </div>
                  <div>
                    <h3>Daily progress</h3>
                    <p>
                      {count
                        ? count + ' complete · ' + (ts.length - count) + ' to go'
                        : 'Start with one task today.'}
                    </p>
                  </div>
                </div>
              )}
              <div className="panel goals">
                <h3>
                  <Target />
                  My goals
                </h3>
                {keys.map((k) => (
                  <div className="goalrow" key={k}>
                    <div className="row">
                      <b>
                        {label(k)} {k ? g.score : g.band.toFixed(1)}
                      </b>
                      <small>
                        {g.dates[k] - day > 0
                          ? g.dates[k] - day + ' days left'
                          : g.dates[k] === day
                            ? 'Exam day'
                            : 'Past date'}
                      </small>
                    </div>
                    <p>
                      {fmt(g.dates[k], {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </p>
                  </div>
                ))}
              </div>
              {paid && (
                <div className="panel learn">
                  <h3>
                    <TrendingUp />
                    {label(nearest)} first
                  </h3>
                  <p>
                    {nearest === 0
                      ? upcoming <= 30
                        ? 'Full Reading and Listening every day in your final 30 days.'
                        : promote
                          ? 'Great work. Your next stage starts tomorrow.'
                          : stages[g.stage] +
                            (g.stage < 5 ? ' · ' + wins + ' of 3 qualifying days' : '') +
                            ' · Your next assignment adapts to your results.'
                      : 'Build accuracy with timed modules, then review your missed questions.'}
                  </p>
                </div>
              )}
              {paid && (
                <div className="panel tomorrow">
                  <h3>
                    <CalendarDays />
                    {day === 0 ? 'Tomorrow' : 'Next day'}
                  </h3>
                  {tomorrow ? (
                    <>
                      <p>{tomorrow.title}</p>
                      <button className="link" onClick={() => change(day + 1)}>
                        See {fmt(day + 1)}
                        <ArrowRight />
                      </button>
                    </>
                  ) : (
                    <p>Exam day · {fmt(day + 1)}</p>
                  )}
                </div>
              )}
            </aside>
          </div>
        </main>
      </div>
    </Frame>
  )
}
