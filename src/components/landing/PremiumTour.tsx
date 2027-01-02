import { useState, useEffect } from 'react'
import {
  ArrowRight,
  BookOpen,
  Headphones,
  Mic,
  PenLine,
  Clock,
  Calculator,
  Layers,
  AudioLines,
  CalendarDays,
  GraduationCap,
  ChartNoAxesCombined,
  Brain,
  BookMarked,
  Play,
  Check,
  MapPin,
  Podcast,
  FileText,
  School,
  Trophy,
} from 'lucide-react'
import ProductObject from '@/components/brand/ProductObject'
import { useBillingText } from '@/features/billing/copy'
import { BILLING_PRODUCTS, membershipPrice } from '@/features/billing/catalog'
import { money, GROUP_BOT_URL } from '@/features/billing/LaunchPlans'
import plane from '@/features/billing/plane.webp'
import rocket from '@/features/billing/rocket.webp'
import cup from '@/features/billing/cup.webp'
import { useAuthStore } from '@/store/authStore'
import { Link } from 'react-router-dom'

const tools = [
  ['Reading', BookOpen],
  ['Listening', Headphones],
  ['IELTS Mock', GraduationCap],
  ['SAT Mock', Calculator],
  ['AI Writing', PenLine],
  ['AI Speaking', Mic],
  ['Vocabulary', Layers],
  ['Shadowing', AudioLines],
  ['Podcasts', Podcast],
] as const
function Speech({ text }: { text: string }) {
  const [playing, set] = useState(false)
  useEffect(() => () => window.speechSynthesis?.cancel(), [])
  if (!window.speechSynthesis) return null
  return (
    <button
      onClick={() => {
        if (playing) {
          speechSynthesis.cancel()
          set(false)
          return
        }
        const line = new SpeechSynthesisUtterance(text)
        line.lang = 'en-GB'
        line.rate = 0.9
        line.onend = line.onerror = () => set(false)
        set(true)
        speechSynthesis.speak(line)
      }}
    >
      <Play size={15} />
      {playing ? 'Stop' : 'Listen'}
    </button>
  )
}
function Example({ index: i }: { index: number }) {
  const [choice, choose] = useState('')
  const [show, flip] = useState(false)
  const sat = i === 3,
    speaking = i === 5
  const listen =
    'From the entrance, walk straight ahead past the fountain. The library is on your left, opposite the café.'
  if (i === 0)
    return (
      <>
        <article>
          <small>Academic Reading　 /　 Passage 1</small>
          <h3>How cities stay cool</h3>As summer temperatures rise, urban planners are turning to trees. Shade
          keeps sunlight off the pavement, but that is only part of the story.{' '}
          <mark className={choice ? 'evidence' : ''}>
            Trees also cool the air by releasing water vapour through their leaves.
          </mark>{' '}
          This process is known as transpiration.
        </article>
        <article>
          <small>Question 01　 /　 Single choice</small>
          <h3>Besides shade, how do trees cool cities?</h3>
          {['By absorbing rainwater', 'By releasing water vapour', 'By reflecting more light'].map((x, j) => (
            <button key={x} aria-pressed={choice === x} onClick={() => choose(x)}>
              {'ABC'[j]}　{x}
            </button>
          ))}
          {choice && (
            <p role="status">
              <b>Answer review · {choice.includes('vapour') ? 'Correct' : 'Try again'} · B</b>
              <br />
              “Besides shade” points to the second mechanism. The highlighted sentence describes
              transpiration.
            </p>
          )}
        </article>
      </>
    )
  if (i === 1)
    return (
      <>
        <article>
          <small>Part 2　 /　 Map labelling</small>
          <h3>Where is the library?</h3>
          <div className="tourMap">
            {['A', 'Café', 'B', 'Fountain', 'C', 'Entrance ↑'].map((x) =>
              x.length === 1 ? (
                <button key={x} aria-pressed={choice === x} onClick={() => choose(x)}>
                  <MapPin size={16} />
                  {x}
                </button>
              ) : (
                <b key={x}>{x}</b>
              ),
            )}
          </div>
        </article>
        <article>
          <small>Track 02　 /　 Campus tour</small>
          <h3>Follow the directions</h3>
          <Speech text={listen} />
          <button onClick={() => flip(!show)}>{show ? 'Hide' : 'Show'} transcript</button>
          {show && <p>{listen}</p>}
          {choice && <p>{choice === 'A' ? 'Correct · A' : 'Try again · Pass the fountain first.'}</p>}
        </article>
      </>
    )
  if (i === 2 || sat)
    return (
      <>
        <article>
          <small>Full mock　 /　 Exam mode</small>
          <h3>{sat ? 'Digital SAT' : 'IELTS Academic'}</h3>
          {(sat
            ? ['Reading & Writing · 64 min', 'Break · 10 min', 'Math · 70 min']
            : ['Listening · 30 min', 'Reading · 60 min', 'Writing · 60 min', 'Speaking · 11–14 min']
          ).map((x, j) => (
            <p key={x}>
              0{j + 1}　{x}
            </p>
          ))}
        </article>
        <article>
          <small>Sample report　 /　 Score breakdown</small>
          <h3>{sat ? '1480 / 1600' : 'Band 7.5 / 9'}</h3>
          {(sat
            ? ['Reading & Writing · 710', 'Math · 770']
            : ['Listening · 8.0', 'Reading · 8.0', 'Writing · 7.0', 'Speaking · 7.0']
          ).map((x, j) => (
            <div key={x}>
              {x}
              <progress value={sat ? [710, 770][j] : j < 2 ? 8 : 7} max={sat ? 800 : 9} />
            </div>
          ))}
          <button onClick={() => flip(!show)}>Review focus →</button>
          {show &&
            (sat
              ? 'Algebra · Revisit linear equations and compare both sides after substitution.'
              : 'Writing · Support each claim with a concrete example.')}
        </article>
      </>
    )
  if (i === 4 || speaking)
    return (
      <>
        <article>
          <small>{speaking ? 'Part 1　 /　 Transcript' : 'Task 2　 /　 Essay excerpt'}</small>
          <h3>{speaking ? 'What do you do on weekends?' : 'Should cities invest in public transport?'}</h3>
          {speaking ? (
            <>
              I <del>am usually go</del> to the park. It’s <del>very, very good</del>.
            </>
          ) : (
            <>
              Better bus services <del>reduces</del> traffic. This is because people <del>use less cars</del>.
            </>
          )}
          <button onClick={() => flip(!show)}>{show ? 'Hide revision' : 'See improved answer'} →</button>
          {show && (
            <p>
              {speaking
                ? 'I usually go to the park. A short walk by the lake helps me unwind.'
                : 'Better bus services reduce traffic. For example, frequent buses let commuters leave their cars at home.'}
            </p>
          )}
        </article>
        <article>
          <small>AI deep check　 /　 Illustrative feedback</small>
          <h3>{speaking ? 'Fluency & grammar' : 'Grammar & task response'}</h3>
          <p>
            {speaking
              ? 'Use the present simple for habits. Say “I usually go” in one phrase.'
              : '“Services” is plural. Use “reduce” without an s.'}
          </p>
          <p>
            {speaking
              ? 'Replace repeated “very” with a reason. Explain how a walk makes you feel.'
              : 'Use “fewer cars” for countable nouns. Give a specific reason why commuters might switch.'}
          </p>
          {speaking && <Speech text="I usually go to the park. A short walk by the lake helps me unwind." />}
        </article>
      </>
    )
  const vocab = i === 6
  const phrase = vocab
    ? 'The benefits outweigh the risks.'
    : i === 7
      ? 'I used to drive, but now I cycle to work.'
      : 'My neighbourhood has changed quite a bit. The old station is now a library, so I read there every Saturday.'
  return (
    <>
      <article>
        <small>{tools[i][0]}　 /　 Daily practice</small>
        <h3>{vocab ? 'outweigh · verb' : i === 7 ? 'Changing habits' : 'Speaking podcast · My city'}</h3>
        {phrase}
        <Speech text={phrase} />
      </article>
      <article>
        <small>Practice prompt</small>
        <h3>
          {vocab
            ? 'What does “outweigh” mean?'
            : i === 7
              ? 'Repeat with the speaker'
              : 'How has your area changed?'}
        </h3>
        {vocab
          ? 'Recall the meaning before turning the card.'
          : i === 7
            ? 'Listen, then copy the rhythm and pause after “drive”.'
            : 'Listen for the change and its effect. Use both in your answer.'}
        <button onClick={() => flip(!show)}>
          {vocab ? 'Flip flashcard' : i === 7 ? 'Show stress' : 'Sample response'} →
        </button>
        {show && (
          <p>
            {vocab
              ? 'To be more important than something else. The benefits matter more than the risks.'
              : i === 7
                ? 'I used to DRIVE / but NOW I CYCLE to WORK.'
                : 'A new bike lane opened last year, so I can finally cycle to school safely.'}
          </p>
        )}
      </article>
    </>
  )
}
export function PremiumTour() {
  const [i, set] = useState(0),
    t = useBillingText()
  const cards = [
    [BookMarked, 'Past exam practice', 'Work through past exam sets under timed conditions.', 0],
    [Clock, 'Full mock exams', 'Rehearse the order and timing of each section.', 2],
    [Calculator, 'Digital SAT', 'Review Math and Reading & Writing separately.', 3],
    [MapPin, 'Maps & transcripts', 'Trace a route, then check the exact words you heard.', 1],
    [PenLine, 'AI deep Writing check', 'Compare your draft with a clearer revision.', 4],
    [Mic, 'AI Speaking', 'Spot hesitation, repetition and grammar slips.', 5],
    [Layers, 'Vocabulary', 'Recall words from context with flashcards.', 6],
    [AudioLines, 'Shadowing', 'Imitate the pace and stress of a sentence.', 7],
    [Podcast, 'Podcasts for Speaking', 'Turn ideas from a short episode into your own answer.', 8],
  ] as const
  return (
    <>
      <section className="peak">
        <ProductObject kind="listening" />
        <ProductObject kind="sat" />
        <ProductObject kind="writing" />
        <ProductObject kind="vocabulary" />
        <small>IVYGOO　 /　 PREMIUM</small>
        <h1>
          IELTS &amp; Digital SAT
          <br />
          <em>{t('One membership.', 'Bitta obuna.', 'Одна подписка.')}</em>
        </h1>
        <p>
          {t(
            'Practise past exam tests, sit full mocks and get personal AI feedback on your writing and speaking.',
            'Avvalgi imtihon testlarini ishlang, to‘liq mock topshiring va Writing hamda Speaking uchun AI tahlilini oling.',
            'Решайте задания прошлых экзаменов, проходите пробные тесты и получайте разбор Writing и Speaking от ИИ.',
          )}
        </p>
        <div>
          <a href="#plans">
            {t('Get Premium', 'Premium olish', 'Купить Premium')} <ArrowRight size={18} />
          </a>
          <a href="#about">
            <Play size={15} />
            {t('Try a sample', 'Sinab ko‘rish', 'Попробовать')}
          </a>
        </div>
      </section>
      <section className="tour" id="about">
        <div className="tourBar">
          <b>
            <i /> IvyGoo　 /　 {tools[i][0]}
          </b>
          <span>{t('Interactive preview', 'Interaktiv namuna', 'Интерактивный пример')}</span>
        </div>
        <div className="tourBody">
          <nav>
            {tools.map(([label, Icon], j) => (
              <button key={label} aria-pressed={i === j} onClick={() => set(j)}>
                <Icon size={17} />
                {label}
              </button>
            ))}
          </nav>
          <div className="tourExample" key={i}>
            <Example index={i} />
          </div>
        </div>
      </section>
      <section className="tourGrid">
        <h2>{t('Inside Premium', 'Premium imkoniyatlari', 'Внутри Premium')}</h2>
        <div>
          {cards.map(([Icon, label, desc, j]) => (
            <a key={label} href="#about" onClick={() => set(j)}>
              <Icon />
              <h3>{label}</h3>
              {desc}
            </a>
          ))}
          {(
            [
              [CalendarDays, 'Study Plan', 'Set a target score and exam date to build your daily schedule.'],
              [Brain, 'Live AI', 'Talk through difficult questions with your AI tutor.'],
              [ChartNoAxesCombined, 'Progress', 'Track scores and return to mistakes by question type.'],
              [FileText, 'Articles', 'Read beyond test passages and collect unfamiliar words.'],
              [School, 'University admissions', 'Compare universities and explore application requirements.'],
              [Trophy, 'Community & leaderboard', 'Compare your weekly activity with other learners.'],
            ] as const
          ).map(([Icon, label, desc]) => (
            <article key={label}>
              <Icon />
              <h3>{label}</h3>
              {desc}
            </article>
          ))}
        </div>
      </section>
    </>
  )
}
export function Prices() {
  const user = useAuthStore((s) => s.user),
    t = useBillingText()
  return (
    <>
      <div className="offers">
        {BILLING_PRODUCTS.map((p, i) => {
          const price = membershipPrice(p, true)
          return (
            <article
              key={p.code}
              id={p.code}
              data-selected={new URLSearchParams(window.location.search).get('plan') === p.code}
            >
              <div>
                <small>
                  {
                    [
                      t('Monthly', 'Bir oylik', 'На месяц'),
                      t('Recommended', 'Tavsiya etamiz', 'Рекомендуем'),
                      t('Best value', 'Eng tejamkor', 'Выгоднее всего'),
                    ][i]
                  }
                </small>
                <b>−{p.discount}%</b>
              </div>
              <img alt="" src={[plane, rocket, cup][i]} />
              <h3>
                {p.months} {t(i ? 'months' : 'month', 'oy', ['месяц', 'месяца', 'месяцев'][i])}
              </h3>
              <strong>{money(price)}</strong> UZS
              <p>
                <s>{money(p.listAmountUzs!)}</s>　{t('Save', 'Tejaysiz', 'Экономия')}{' '}
                {money(p.listAmountUzs! - price)}
              </p>
              <Link to={user ? '/premium?plan=' + p.code : '/register?plan=' + p.code}>
                {t('Get Premium', 'Premium olish', 'Купить Premium')} <ArrowRight size={17} />
              </Link>
              <small>
                ≈ {money(Math.round(price / p.months))} UZS / {t('month', 'oy', 'мес.')}
              </small>
              <ul>
                {[
                  'IELTS + Digital SAT',
                  'Full mocks & past exams',
                  'Reading • Answer review',
                  'Listening • Maps & transcripts',
                  'AI Writing + Speaking',
                  'Live AI · 2 h / day',
                  'Vocabulary, podcasts & shadowing',
                  'Study Plan & analytics',
                ].map((x) => (
                  <li key={x}>
                    <Check size={15} />
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
      <a className="tourGroup" href={GROUP_BOT_URL}>
        {t(
          'Group of 10 or more? View group pricing',
          '10 kishi yoki ko‘proqmisiz? Guruh tarifi',
          'От 10 человек? Групповой тариф',
        )}{' '}
        ↗
      </a>
    </>
  )
}
