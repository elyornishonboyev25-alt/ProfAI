import React, { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Check,
  BookOpen,
  Calculator,
  Target,
  Sparkles,
  CalendarDays,
  GraduationCap,
  ShieldCheck,
  PenLine,
  Play,
  NotebookPen,
  ChartNoAxesColumn,
  ListChecks,
  Lightbulb,
} from 'lucide-react'
import { dateAt, skills } from './plan'
const label = (k) => (k === 2 ? 'IELTS + SAT' : k ? 'Digital SAT' : 'IELTS')
const dateText = (n) =>
  dateAt(n).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
const nameOf = (g) =>
  g.exam === 2
    ? 'Band ' + g.band.toFixed(1) + ' + SAT ' + g.score
    : g.exam
      ? 'SAT ' + g.score
      : 'Band ' + g.band.toFixed(1)
export function Emblem({ id }) {
  return (
    <i className={'emblem ' + id} aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none">
        {id === 'book' ? (
          <>
            <path d="M5 12Q15 8 24 15Q33 8 43 12V38Q32 35 24 41Q14 35 5 38Z" fill="#2960ef" />
            <path
              d="M8 9Q16 7 24 13Q33 7 40 9V34Q32 33 24 38Q17 33 8 34Z"
              fill="white"
              stroke="#2960ef"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path d="M24 13Q33 7 40 9V34Q32 33 24 38Z" fill="#b6d8ff" />
            <path
              d="M24 13V38M12 16l8 2M12 21l8 2M12 26l6 1.5M28 18l8-2M28 23l8-2M28 28l6-1.5"
              stroke="#2960ef"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </>
        ) : id === 'cap' ? (
          <>
            <path d="M11 19v14q13 11 26 0V19" fill="#087b72" />
            <path d="M12 25v6q12 7 24 0v-6" fill="#6bd8be" />
            <path
              d="M3 18 24 8l21 10-21 11Z"
              fill="#0ca291"
              stroke="#087b72"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path d="M24 18l16 6v10" stroke="#ffad24" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="24" cy="18" r="2.6" fill="#ffdc83" />
            <path d="M37 37l2-6h2l2 6Z" fill="#ffa500" />
          </>
        ) : (
          <>
            <rect
              x="6"
              y="13"
              width="27"
              height="28"
              rx="5"
              transform="rotate(-12 6 13)"
              fill="#f19a32"
              stroke="#c66720"
              strokeWidth="1.6"
            />
            <rect
              x="17"
              y="6"
              width="26"
              height="32"
              rx="5"
              transform="rotate(9 17 6)"
              fill="#fff8ec"
              stroke="#cf701f"
              strokeWidth="2"
            />
            <path
              d="M22 15l14 2M21 21l11 1.8M20 27l8 1.2"
              stroke="#d47525"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <circle cx="36" cy="33" r="8.5" fill="#fcaa30" />
            <path
              d="m32 33 3 3 5-6"
              stroke="white"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.1"
            />
          </>
        )}
      </svg>
    </i>
  )
}
const samples = [
  {
    topic: 'IELTS Reading',
    skill: 'Paraphrases',
    Icon: BookOpen,
    prompt: '“The new library is open daily except Sundays.”',
    ask: 'The library opens seven days a week.',
    options: ['True', 'False', 'Not given'],
    key: 1,
    solution: '“Except Sundays” rules out a seven-day week. Look for the exception before you choose.',
  },
  {
    topic: 'SAT Math',
    skill: 'Percentages',
    Icon: Calculator,
    prompt: 'A $60 jacket is discounted by 25%.',
    ask: 'What is its new price?',
    options: ['$15', '$35', '$45'],
    key: 2,
    solution: 'One quarter of $60 is $15. Subtract the discount from the original price to get $45.',
  },
  {
    topic: 'Words in context',
    skill: 'Vocabulary',
    Icon: NotebookPen,
    prompt: '“The committee postponed the vote until June.”',
    ask: 'Which word can replace “postponed”?',
    options: ['Delayed', 'Cancelled', 'Held'],
    key: 0,
    solution: 'A postponed vote has been moved to a later date. It will still take place.',
  },
  {
    topic: 'SAT Reading & Writing',
    skill: 'Transitions',
    Icon: PenLine,
    prompt: '“The trail is steep. ___, it offers a beautiful view.”',
    ask: 'Which transition best conveys a contrast?',
    options: ['For instance', 'However', 'Therefore'],
    key: 1,
    solution: '“However” contrasts the difficulty of the climb with the reward at the top.',
  },
  {
    topic: 'IELTS Writing',
    skill: 'Trends',
    Icon: ChartNoAxesColumn,
    prompt: '“Sales rose from 20 to 40 units.”',
    ask: 'Which description is most precise?',
    options: ['Sales tripled', 'Sales doubled', 'Sales fell'],
    key: 1,
    solution: 'Forty is exactly twice twenty. “Doubled” describes the change precisely.',
  },
]
export function Quiz({ q, answer, onAnswer, close }) {
  const { topic, skill, Icon, prompt, ask, options, key, solution } = samples[q],
    done = answer !== undefined
  return (
    <div className="quiz">
      <span className="quizlabel">
        <Icon />
        {topic} · Warm-up
      </span>
      <h2>{skill}</h2>
      <p className="prompt">{prompt}</p>
      <b>{ask}</b>
      <div className="answers">
        {options.map((v, i) => (
          <button
            key={v}
            className={done ? (i === key ? 'right' : i === answer ? 'wrong' : '') : ''}
            disabled={done}
            onClick={() => onAnswer(i)}
          >
            <i>{String.fromCharCode(i + 65)}</i>
            {v}
            {done && i === key && <Check />}
          </button>
        ))}
      </div>
      {done && (
        <div className="response" role="status">
          <b>{answer === key ? 'You got it!' : 'Here’s how to solve it'}</b>
          <p>{solution}</p>
        </div>
      )}
      <button className={done ? 'action' : 'link foot'} onClick={close}>
        {done ? 'Continue' : 'Back to my plan'}
        <ArrowRight />
      </button>
    </div>
  )
}
export function Trail({ idx, go, k, both, back }) {
  return (
    <div className="trail">
      {idx > 0 && (
        <button className="back" onClick={back} aria-label="Back">
          <ArrowLeft />
        </button>
      )}
      <span>
        {idx > 0 && idx < 5 ? label(k) + '  ·  ' : ''}Step {idx + 1} of 6
        {both && idx > 0 && idx < 5 ? '  (' + (k + 1) + '/2)' : ''}
      </span>
      <div>
        {['Exam', 'Experience', 'Target', 'Focus areas', 'Test date', 'Plan'].map((v, i) => (
          <button
            key={v}
            title={v}
            aria-label={v}
            aria-current={idx === i ? 'step' : undefined}
            disabled={i >= idx}
            onClick={() => go(['exam', 'history', 'goal', 'focus', 'dates', 'ready'][i])}
          >
            <i className={i <= idx ? 'lit' : ''} />
          </button>
        ))}
      </div>
    </div>
  )
}
const skillList = [
  ['Listening', 'Reading', 'Writing', 'Speaking', 'Timing', 'Vocabulary'],
  ['Math', 'Reading & Writing', 'Timing', 'Vocabulary'],
]
const focusAdvice = [
  [
    'Listen for changes of mind, then replay the sentence that gave the answer.',
    'Underline the line that proves each answer before you move on.',
    'Write one paragraph with a clear claim and a supporting example.',
    'Record a short answer and listen for pauses before trying again.',
    'Check your pace at the end of each passage.',
    'Collect useful phrases from today’s article and use them in a new sentence.',
  ],
  [
    'Find the unknown and translate the question into an equation.',
    'Identify the evidence before you look at the answer choices.',
    'Use a timed module and flag questions you want to revisit.',
    'Test each word in the full sentence before you choose.',
  ],
]
function Story({ page, g, k, answers, quiz, ts, slide, change }) {
  const first = g.exam === 2 && g.dates[1] < g.dates[0] ? 1 : g.exam === 1 ? 1 : 0
  const selected = g.focus[k],
    n = g.dates[k],
    score = k ? g.score : g.band.toFixed(1)
  if (page === 'exam') {
    const messages = [
      [
        ['Listen to a full test.', 'Read at your pace.'],
        ['Plan your essay.', 'Build your argument.'],
        ['Read an article.', 'Learn its key words.'],
      ],
      [
        ['Try a full mock.', 'Find your baseline.'],
        ['Check the evidence.', 'Review each miss.'],
        ['Study new words.', 'Use them in context.'],
      ],
      [
        ['Two exams.', 'One daily plan.'],
        ['Read at your pace.', 'Build accuracy.'],
        ['Work through a module.', 'Review each miss.'],
      ],
    ]
    const indices = [
        [0, 4, 2],
        [1, 3, 2],
        [2, 0, 1],
      ][g.exam],
      q = indices[slide],
      item = samples[q],
      done = answers[q] !== undefined
    return (
      <>
        <div className="sample" aria-live="polite">
          <div className="dayline">
            <span>
              <i />
              SAMPLE DAY &nbsp; / &nbsp; {label(g.exam).toUpperCase()}
            </span>
            <div>
              {indices.map((id, i) => (
                <button
                  key={id}
                  aria-label={samples[id].topic + ' sample'}
                  aria-pressed={slide === i}
                  onClick={() => change(i)}
                >
                  <i />
                </button>
              ))}
            </div>
          </div>
          <h2 key={item.topic}>
            {messages[g.exam][slide][0]}
            <br />
            {messages[g.exam][slide][1]}
          </h2>
          <div className="playcard" key={q}>
            <button onClick={() => quiz(q)}>
              <span className="playdot">{done ? <Check /> : <Play fill="currentColor" />}</span>
              <span className="playtext">
                <b>{done ? 'Review your answer' : 'Try a quick warm-up'}</b>
                <span className="mobiletopic">{item.topic}</span>
                <small>{item.topic} · 1 question</small>
              </span>
            </button>
            <div className="cardnav">
              <button aria-label="Previous warm-up" onClick={() => change((slide + 2) % 3)}>
                <ChevronLeft />
              </button>
              <button aria-label="Next warm-up" onClick={() => change((slide + 1) % 3)}>
                <ChevronRight />
              </button>
            </div>
          </div>
        </div>
      </>
    )
  }
  let tag = label(k),
    heading = '',
    copy = '',
    Icon = Target,
    extra
  switch (page) {
    case 'history':
      Icon = GraduationCap
      tag = 'Starting point'
      heading = g.history[k]
        ? 'Start from ' + (k ? g.previous[k] : g.previous[k].toFixed(1)) + '.'
        : 'Start with the basics.'
      copy = g.history[k]
        ? 'Your last score gives us a baseline. Your practice results will shape what comes next.'
        : k
          ? 'Try a practice test to see where you stand in Math and Reading & Writing.'
          : 'Take your first reading passage without a timer. Focus on finding the evidence.'
      break
    case 'goal':
      tag = 'Your target'
      heading = (k ? 'SAT ' : 'Band ') + score
      copy =
        g.history[k] && Number(score) > g.previous[k]
          ? 'From ' +
            g.previous[k] +
            ' to ' +
            score +
            ' · ' +
            (k ? 'Build confidence in both sections.' : 'Make every section count.')
          : 'Your recommended score breakdown'
      extra = (
        <div className="targetbars">
          {(k ? [g.math, g.score - g.math] : g.parts).map((v, i) => (
            <div key={i}>
              <span>{skills[i + (k ? 4 : 0)]}</span>
              <div>
                <i
                  style={{
                    width: (100 * v) / (k ? 800 : 9) + '%',
                  }}
                />
              </div>
              <b>{k ? v : v.toFixed(1)}</b>
            </div>
          ))}
        </div>
      )
      break
    case 'focus':
      Icon = Lightbulb
      tag = 'Practice tip'
      heading = selected.length ? skillList[k][selected.at(-1)] : 'Discover your strengths.'
      copy = selected.length
        ? focusAdvice[k][selected.at(-1)]
        : 'Start with balanced practice. Your results will show where an extra session will help most.'
      break
    case 'dates':
      Icon = CalendarDays
      tag = label(k) + ' · ' + score
      heading = n ? n + ' ' + (n === 1 ? 'day' : 'days') + ' to go.' : 'Set your date.'
      copy = n
        ? dateText(n) +
          ' · ' +
          (k
            ? n <= 30
              ? 'Timed modules and adaptive mocks.'
              : 'Build accuracy before adding timed practice.'
            : n <= 30
              ? 'Full Listening and Reading from day one.'
              : 'Daily Listening and adaptive Reading.')
        : 'Choose a date and see how your first week changes.'
      break
    case 'loading':
      Icon = Sparkles
      tag = nameOf(g)
      heading = 'Your goals, day by day.'
      copy = 'We’re matching your targets to practice sessions.'
      break
    case 'account':
    case 'signin':
    case 'otp':
      Icon = ShieldCheck
      tag = 'Your account'
      heading = 'Pick up where you left off.'
      copy = 'Keep your scores, notes and study plan together.'
      break
    case 'wheel':
    case 'won':
    case 'price':
    case 'checkout':
    case 'free':
    case 'ready':
      Icon = ListChecks
      tag = nameOf(g)
      heading = 'Day one, planned.'
      copy = label(first) + ' first · ' + ts.length + ' activities'
      extra = (
        <div className="activitysample">
          {ts.slice(0, 3).map((a, i) => (
            <span key={i}>
              <b>{'0' + (i + 1)}</b>
              {a.title}
            </span>
          ))}
        </div>
      )
      break
  }
  return (
    <div className="story" key={page + k}>
      <div className="dayline">
        <span>
          <Icon />
          {tag}
        </span>
      </div>
      <h2>{heading}</h2>
      <p>{copy}</p>
      {extra}
    </div>
  )
}
export function Destination(props) {
  const { page, g, k } = props
  const city = g.exam === 2 && ['history', 'dates', 'focus', 'goal'].includes(page) ? k : g.exam
  const [slide, setSlide] = useState(0)
  useEffect(() => setSlide(0), [g.exam])
  return (
    <aside className={'vista city' + city + ' ' + (page === 'exam' ? 'front' : '')}>
      <div className="scene" />
      {city === 2 && <div className="scene east" />}
      <div className="shade" />
      <Story {...props} slide={slide} change={setSlide} />
    </aside>
  )
}
