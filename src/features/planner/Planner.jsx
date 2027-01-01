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
  Flame,
  ChartNoAxesCombined,
  Plus,
  Play,
  CircleCheckBig,
} from 'lucide-react'
import { Emblem, Destination, Trail, Quiz } from './Journey'
import { example, skills, bands, tracks, dateAt, offset, pad, stages } from './plan'
import { schedule } from '../../../backend/src/utils/studySchedule'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import homeCss from './study-home.css?inline'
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
            <style>{home ? homeCss : authCss + css}</style>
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
        <Medal size={42} color="#956827" aria-hidden="true" />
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

function HomeHeader({ name, draft, streak }) {
  const navigate = useNavigate()
  return (
    <>
      <header>
        <div>
          <div className="date">
            {fmt(0, { weekday: 'long', day: 'numeric', month: 'long' })}
            {streak > 0 && (
              <span className="streak">
                <Flame />
                {streak} day streak
              </span>
            )}
          </div>
          <h1>
            Welcome back, <bdi>{name}</bdi>
          </h1>
        </div>
        <div className="actions">
          <button
            className="light"
            onClick={() => navigate('/dashboard?view=overview')}
            aria-label="Study overview"
            title="Study overview"
          >
            <ChartNoAxesCombined />
            <span>Overview</span>
          </button>
          <button
            className="dark"
            onClick={() => navigate('/practice')}
            aria-label="New practice"
            title="New practice"
          >
            <Plus />
            <span>New practice</span>
          </button>
        </div>
      </header>
      {draft && (
        <button className="draft" onClick={draft.resume}>
          <RotateCcw />
          Resume {draft.title}
          <ArrowRight />
        </button>
      )}
    </>
  )
}
function Shortcuts() {
  const navigate = useNavigate()
  return (
    <section className="box shortcuts">
      <h2>Quick practice</h2>
      <div>
        {[
          [BookOpen, 'IELTS', 'Practice a skill or take a mock', '/ielts/tests'],
          [GraduationCap, 'Digital SAT', 'Start a timed module or mock', '/sat/mocks'],
          [Podcast, 'Podcasts', 'Listen and take notes', '/podcast'],
          [FileText, 'Articles', 'Read and learn new words', '/articles'],
        ].map(([Icon, title, desc, path]) => (
          <button key={path} onClick={() => navigate(path)}>
            <Icon />
            <strong>{title}</strong>
            <small>{desc}</small>
            <ChevronRight />
          </button>
        ))}
      </div>
    </section>
  )
}

function DailySchedule({ day, max, select, tasks, loading, launch, next }) {
  const [filter, setFilter] = useState('All')
  const week = Math.floor(day / 7) * 7
  const count = tasks.filter((t) => t.done).length
  const visible = tasks.filter((t) => filter === 'All' || Boolean(t.done) === (filter === 'Done'))
  const stamp = (n) => fmt(n, { day: 'numeric', month: 'short' })
  const change = (n) => {
    setFilter('All')
    select(n)
  }
  return (
    <section className="box schedule">
      <div className="row">
        <h2>Study plan</h2>
        <div className="paging">
          {day > 0 && (
            <button className="text" onClick={() => change(0)}>
              Today
            </button>
          )}
          <button aria-label="Previous week" disabled={!week} onClick={() => change(week - 7)}>
            <ChevronLeft />
          </button>
          <strong>
            {stamp(week)} – {stamp(Math.min(week + 6, max - 1))}
          </strong>
          <button aria-label="Next week" disabled={week + 7 >= max} onClick={() => change(week + 7)}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="week">
        {Array.from({ length: 7 }, (_, i) => week + i).map((n) => (
          <button
            key={n}
            disabled={n >= max}
            aria-label={fmt(n)}
            aria-pressed={n === day}
            onClick={() => change(n)}
          >
            {fmt(n, { weekday: 'short' })}
            <b>{dateAt(n).getDate()}</b>
          </button>
        ))}
      </div>
      {loading ? (
        <div className="placeholder" role="status">
          Loading activities…
        </div>
      ) : (
        <>
          <div className="row control">
            <div className="filter" role="group" aria-label="Filter tasks">
              {['All', 'To do', 'Done'].map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f} <b>{f === 'All' ? tasks.length : f === 'Done' ? count : tasks.length - count}</b>
                </button>
              ))}
            </div>
            <small>
              <Clock3 />~{duration(sum(tasks))}
            </small>
          </div>
          <div className="mobile-meter">
            <progress value={count} max={tasks.length || 1} />
            {count}/{tasks.length} done
          </div>
          <div className="tasks">
            {visible.map((task) => {
              const Icon = iconMap[task.k] || Target
              const blocked = (task.blocked || !task.url) && !day
              const current = !day && task === next
              const detail = blocked
                ? 'Complete the test to unlock your review.'
                : task.done && task.total
                  ? task.correct + ' / ' + task.total + ' correct'
                  : task.desc
              return (
                <button
                  key={task.resource}
                  className={'lesson' + (current ? ' current' : '')}
                  disabled={day > 0 || blocked || !task.url}
                  onClick={() => launch(task)}
                >
                  <i className={task.k}>
                    <Icon />
                  </i>
                  <span className="copy">
                    <strong>{task.title}</strong>
                    <small>{detail}</small>
                  </span>
                  {task.m > 0 && !['article', 'shadow', 'review'].includes(task.k) && task.minutes !== -1 && (
                    <small className="time">{minLabel(task.m)}</small>
                  )}
                  {task.done ? (
                    <CircleCheckBig aria-label="Completed" className="done" />
                  ) : blocked ? (
                    <LockKeyhole aria-label="Locked" />
                  ) : current ? (
                    <span className="play">
                      <Play />
                    </span>
                  ) : (
                    !day && <ChevronRight />
                  )}
                </button>
              )
            })}
            {!visible.length && (
              <p className="blank">
                {filter === 'Done'
                  ? 'Your completed activities will appear here.'
                  : tasks.length
                    ? 'All activities complete.'
                    : 'No activities scheduled.'}
              </p>
            )}
          </div>
          <small className="auto">
            <CircleCheck />
            Progress updates automatically as you study.
          </small>
        </>
      )}
    </section>
  )
}

function Targets({ g, day, edit }) {
  const keys = exams(g).sort((a, b) => g.dates[a] - g.dates[b])
  return (
    <section className="box targets">
      <div className="row">
        <h3>
          <Target />
          Exam goals
        </h3>
        <button className="text" onClick={edit} aria-label="Edit goals">
          <Settings2 />
          Edit
        </button>
      </div>
      {keys.map((k) => {
        const left = g.dates[k] - day
        return (
          <div className="goal" key={k}>
            <div className="row">
              <strong>
                {label(k)} <b>{score(g, k)}</b>
              </strong>
              <span>
                {left > 0
                  ? left + (left === 1 ? ' day left' : ' days left')
                  : left === 0
                    ? 'Exam day'
                    : 'Past date'}
              </span>
            </div>
            <small>{fmt(g.dates[k])}</small>
            <div className="scores">
              {(k ? ['Math', 'R&W'] : ['L', 'R', 'W', 'S']).map((s, i) => (
                <span key={s}>
                  {s} <b>{k ? (i ? g.score - g.math : g.math) : pretty(g.parts[i])}</b>
                </span>
              ))}
            </div>
          </div>
        )
      })}
    </section>
  )
}
export function StudyHome({ data, day, D, retry, loading, ...profile }) {
  const navigate = useNavigate()
  const { g, paid, tasks = [], wins = 0, promote, serial = 0 } = data || {}
  const edit = () => navigate('/welcome/setup', { state: { editing: true, goals: g } })
  const launch = (task) => {
    if (!day && !loading && task?.url && !task.blocked)
      navigate(task.url, { state: { returnTo: '/dashboard?view=plan' } })
  }
  const max = g ? remaining(g) : 0
  const next = tasks.find((task) => !task.done && !task.blocked && task.url)
  const done = tasks.filter((task) => task.done).length
  const finished = tasks.length > 0 && done === tasks.length
  const percent = Math.round((100 * done) / Math.max(1, tasks.length))
  const nearest =
    g &&
    (['math', 'sat'].includes(tasks[0]?.k)
      ? 1
      : exams(g)
          .filter((k) => g.dates[k] > day)
          .sort((a, b) => g.dates[a] - g.dates[b])[0])
  const tomorrow = paid && !loading && day + 1 < max ? schedule(g, day + 1, serial + day + 1)[0] : null
  const jump = (n) => {
    D(n)
    window.scrollTo(0, 0)
  }
  const expired = max <= 0
  const locked = !expired && !paid
  const pending = loading && !g
  const failed = !loading && !data
  function heroDetails() {
    if (failed)
      return [
        'Study plan',
        'Your plan couldn’t load',
        'Check your connection and try again.',
        'Try again',
        retry,
      ]
    if (expired)
      return [
        'Personal study plan',
        g ? 'Set your next goal' : 'Plan your exam prep',
        'Choose IELTS, Digital SAT or both. Get a daily schedule that adjusts to your results.',
        'Build my plan',
        edit,
      ]
    if (locked)
      return [
        'Premium study plan',
        'Your plan is ready',
        'Unlock your daily tasks, personal review sessions and progress tracking.',
        'Explore Premium',
        () => navigate('/premium'),
      ]
    if (day)
      return [
        'Schedule preview',
        fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }),
        loading
          ? 'Loading your schedule…'
          : 'Practice opens on this date. Your results may change the tasks below.',
        'Back to today',
        () => jump(0),
      ]
    if (loading) return ['Study plan', 'Today’s practice', 'Loading your schedule…']
    if (next) return ['Up next', next.title, next.desc, 'Start activity', () => launch(next)]
    if (finished)
      return [
        'Day complete',
        'Great work, ' + profile.name + '!',
        'You finished all ' + done + ' activities for today.',
        tomorrow ? 'Preview tomorrow' : 'See overview',
        () => (tomorrow ? jump(1) : navigate('/dashboard?view=overview')),
      ]
    return [
      'Study plan',
      'No available tasks',
      'Refresh your schedule to check for updates.',
      'Refresh',
      retry,
    ]
  }
  const [eyebrow, title, detail, action, onAction] = heroDetails()
  return (
    <Frame home>
      <HomeHeader {...profile} />
      {pending ? (
        <div className="placeholder" role="status">
          Loading your study plan…
        </div>
      ) : (
        <>
          <section className="summit">
            <div>
              <span className="kicker">
                {locked ? <Crown /> : finished && !day ? <CircleCheck /> : <i />}
                {eyebrow}
              </span>
              <h2>{title}</h2>
              <p>{detail}</p>
              <div className="hero-actions">
                {action && (
                  <button className="dark" onClick={onAction}>
                    {locked && <LockKeyhole />}
                    {action}
                    <ArrowRight />
                  </button>
                )}
                {locked && (
                  <button className="text" onClick={() => navigate('/welcome/free')}>
                    Try a free test
                  </button>
                )}
              </div>
            </div>
          </section>
          {failed && day > 0 && (
            <button className="text" onClick={() => jump(0)}>
              Back to today
            </button>
          )}
          {expired ? (
            <Shortcuts />
          ) : (
            <div className="columns">
              {locked ? (
                <div className="free">
                  <section className="box lock">
                    <LockKeyhole />
                    <div>
                      <h3>
                        Daily schedule <span>Premium</span>
                      </h3>
                      <p>Your targets are saved. You can still practise individual skills below.</p>
                    </div>
                  </section>
                  <Shortcuts />
                </div>
              ) : (
                <DailySchedule
                  key={day}
                  day={day}
                  max={max}
                  tasks={tasks}
                  loading={loading}
                  select={D}
                  launch={launch}
                  next={next}
                />
              )}
              <aside>
                {paid && !loading && (
                  <section className="box progress">
                    {!day && (
                      <div className="meter" style={{ '--value': percent + '%' }}>
                        <strong>{percent}%</strong>
                      </div>
                    )}
                    <div>
                      <h3>{day ? 'Planned activities' : 'Daily progress'}</h3>
                      <p>
                        {day
                          ? tasks.length + ' tasks · ' + duration(sum(tasks))
                          : done + ' of ' + tasks.length + ' tasks complete'}
                      </p>
                      <button className="text" onClick={() => navigate('/dashboard?view=overview')}>
                        View insights <ArrowRight />
                      </button>
                    </div>
                  </section>
                )}
                <Targets g={g} day={day} edit={edit} />
                {paid && !loading && nearest != null && (
                  <section className="box focus">
                    <h3>
                      <Compass />
                      {label(nearest)} focus
                    </h3>
                    <p>
                      {nearest === 1
                        ? 'Work through timed modules, then revisit questions you missed.'
                        : g.dates[0] - day <= 30
                          ? 'Your final 30 days include full Reading and Listening tests every day.'
                          : promote && !day
                            ? 'You reached the next Reading stage. Start it tomorrow.'
                            : stages[g.stage] +
                              (g.stage < 5
                                ? ' · ' + (day && promote ? 0 : wins) + ' of 3 qualifying days.'
                                : '') +
                              ' Your next Reading task adapts to your results.'}
                    </p>
                  </section>
                )}
                {paid && !loading && (
                  <div className="box links">
                    <button onClick={() => navigate('/podcast')}>
                      <Podcast />
                      Podcast library
                      <ChevronRight />
                    </button>
                    {tomorrow ? (
                      <button onClick={() => jump(day + 1)}>
                        <CalendarDays />
                        <span>
                          {day ? 'Next day' : 'Tomorrow'}
                          <small>{tomorrow.title}</small>
                        </span>
                        <ChevronRight />
                      </button>
                    ) : (
                      <p>Exam day · {fmt(day + 1)}</p>
                    )}
                  </div>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </Frame>
  )
}
