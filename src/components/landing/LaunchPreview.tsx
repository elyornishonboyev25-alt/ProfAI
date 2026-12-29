import PracticeScene from './PracticeScene'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  FileText,
  Headphones,
  LayoutDashboard,
  PenLine,
  Sparkles,
  Target,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand/BrandLogo'
import { useBillingText } from '@/features/billing/copy'

const tabs = [
  { name: 'Dashboard', icon: LayoutDashboard, key: 'dashboard' },
  { name: 'IELTS Full Mock', icon: BookOpen, key: 'ielts' },
  { name: 'SAT Full Mock', icon: Target, key: 'sat' },
  { name: 'Writing feedback', icon: PenLine, key: 'writing' },
  { name: 'Nova AI', icon: Sparkles, key: 'ai' },
] as const
export default function LaunchPreview({ initialTab = 'writing' }: { initialTab?: (typeof tabs)[number]['key'] }) {
  const [tab, setTab] = useState<(typeof tabs)[number]['key']>(initialTab)
  const [showRevision, setShowRevision] = useState(false)
  const [aiTopic, setAiTopic] = useState<'ielts' | 'sat'>('ielts')
  const t = useBillingText()
  return (
    <section id="platform" className="launch-section launch-preview-section">
      <div className="launch-section-head">
        <h2>
          {initialTab === 'dashboard' ? t('Inside IvyGoo', 'IvyGoo ichida', 'Внутри IvyGoo') : t('See what to improve.', 'Nimani yaxshilashni ko‘ring.', 'Узнайте, что улучшить.')}
        </h2>
        <p>
          {initialTab === 'dashboard' ? t('Explore the dashboard, try an exam and review sample feedback.', 'Kabinet bilan tanishing, imtihon va tahlil namunalarini ko‘ring.', 'Изучите кабинет, экзамены и примеры разбора.') : t(
            'Open a marked phrase to see the suggested revision. Explore how your essay scores for task response, coherence, vocabulary and grammar.',
            'Belgilangan iborani bosib, tuzatish sababini ko‘ring. Essengizning vazifaga javobi, izchilligi, lug‘ati va grammatikasi alohida baholanadi.',
            'Нажмите на выделенную фразу, чтобы увидеть правку. Посмотрите оценки за раскрытие темы, связность, лексику и грамматику.'
          )}
        </p>
      </div>
      <div className="launch-preview-tabs" role="tablist" aria-label="Platform preview">
        {tabs.map(({ name, key, icon: Icon }) => (
          <button
            key={key}
            id={`preview-${key}`}
            role="tab"
            aria-controls="launch-preview-content"
            aria-selected={tab === key}
            tabIndex={tab === key ? 0 : -1}
            onKeyDown={event => {
              const index = tabs.findIndex(item => item.key === key)
              const next = event.key === 'ArrowRight' ? (index + 1) % tabs.length
                : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
                : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1
              if (next < 0) return
              event.preventDefault()
              setTab(tabs[next].key)
              document.getElementById(`preview-${tabs[next].key}`)?.focus()
            }}
            onClick={() => setTab(key)}
          >
            <Icon size={18} />
            {name}
          </button>
        ))}
      </div>
      <div
        className="launch-browser"
        id="launch-preview-content"
        role="tabpanel"
        aria-labelledby={`preview-${tab}`}
      >
        <div className="launch-browser-bar">
          <div>
            <i />
            <i />
            <i />
          </div>
          <span>ivygoo.com / {tabs.find((x) => x.key === tab)?.name}</span>
          <small>Demo preview</small>
        </div>
        <div className="launch-demo-layout">
          <aside className="launch-demo-sidebar">
            <BrandLogo height={30} />
            {tabs.map(({ name, key, icon: Icon }) => (
              <button key={key} onClick={() => setTab(key)} className={key === tab ? 'active' : ''}>
                <Icon size={17} />
                {name}
              </button>
            ))}
            <div className="launch-demo-user">
              <span>AM</span>
              <div>
                <b>Alex Morgan</b>
                <small>Demo learner</small>
              </div>
            </div>
          </aside>
          <div className="launch-demo-content" key={tab}>
            {tab === 'dashboard' && (
              <>
                <div className="launch-demo-title">
                  <div>
                    <small>Your learning dashboard</small>
                    <h3>Welcome back, Alex.</h3>
                  </div>
                  <span className="launch-demo-pill">IELTS 7.5 · SAT 1500</span>
                </div>
                <div className="launch-demo-overview">
                  <div className="launch-demo-target">
                    <span>Progress toward your goal</span>
                    <div className="launch-progress-ring">
                      <strong>85%</strong>
                      <small>On track</small>
                    </div>
                    <div>IELTS 6.5 → 7.5</div>
                  </div>
                  <div className="launch-demo-chart">
                    <h4>Weekly study activity</h4>
                    <p>7 hours of focused preparation</p>
                    <div className="launch-bars">
                      {[42, 68, 35, 85, 55, 92, 63].map((v, i) => (
                        <div key={i}>
                          <i style={{ height: `${v}%` }} />
                          <small>{['M', 'T', 'W', 'T', 'F', 'S', 'S'][i]}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="launch-demo-tiles">
                  {[
                    ['19', 'Tests completed'],
                    ['74%', 'Practice accuracy'],
                    ['7', 'Day streak'],
                  ].map(([n, l]) => (
                    <div key={l}>
                      <strong>{n}</strong>
                      <small>{l}</small>
                    </div>
                  ))}
                </div>
              </>
            )}
            {(tab === 'ielts' || tab === 'sat') && (
              <>
                <div className="launch-demo-title">
                  <div>
                    <small>Exam preparation</small>
                    <h3>{tab === 'ielts' ? 'IELTS Mock Tests' : 'Digital SAT Mock Tests'}</h3>
                  </div>
                  <span className="launch-demo-pill">Exam mode</span>
                </div>
                <div className="launch-demo-banner">
                  <div>
                    <strong>Full exam simulation</strong>
                    <p>{tab === 'ielts' ? 'All four skills in one session' : 'Reading & Writing and Math'}</p>
                  </div>
                  <Link to="/register" className="launch-primary">
                    Try it <ArrowRight size={15} />
                  </Link>
                </div>
                <div className="launch-demo-tiles launch-demo-tests">
                  {(tab === 'ielts'
                    ? ['Listening', 'Reading', 'Writing', 'Speaking']
                    : ['Reading & Writing', 'Math', 'Full Mock']
                  ).map((skill, i) => (
                    <div key={skill}>
                      <span className="launch-demo-test-icon">
                        {i === 0 ? <Headphones /> : i === 1 ? <BookOpen /> : <FileText />}
                      </span>
                      <strong>{skill}</strong>
                      <small>Practice test · Exam format</small>
                      <Link to="/register">
                        Start practice <ArrowRight size={15} />
                      </Link>
                    </div>
                  ))}
                </div>
              </>
            )}
            {tab === 'writing' && (
              <>
                <div className="launch-demo-title">
                  <div>
                    <small>Detailed assessment</small>
                    <h3>Writing result</h3>
                  </div>
                  <span className="launch-demo-pill">Sample feedback</span>
                </div>
                <div className="launch-demo-banner launch-writing-banner">
                  <strong>
                    7.0 <small>/ 9.0</small>
                  </strong>
                  <div>
                    <h4>Overall IELTS band</h4>
                    <p>Clear argument. Improve lexical precision.</p>
                  </div>
                </div>
                <PracticeScene kind="writing" label={t('Writing feedback', 'Writing tahlili', 'Разбор Writing')}/>
                <div className="launch-demo-tiles launch-criteria">
                  {[
                    ['7.0', 'Task response'],
                    ['7.5', 'Coherence'],
                    ['6.5', 'Lexical resource'],
                    ['7.0', 'Grammar'],
                  ].map(([score, label]) => (
                    <div key={label}>
                      <small>{label}</small>
                      <strong>{score}</strong>
                      <div className="launch-meter">
                        <i style={{ width: `${(Number(score) / 9) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="launch-demo-feedback">
                  <h4>{t('Word choice in your essay', 'Essedagi so‘z tanlovi', 'Выбор слов в эссе')}</h4>
                  <p>Affordable public transport can <button className="essay-mark" aria-expanded={showRevision}
                    onClick={() => setShowRevision(!showRevision)}>make life better</button> for commuters.</p>
                  {showRevision && <p className="essay-revision"><b>reduce commuting costs</b> · {t(
                    'Name the specific benefit. This makes the link to affordability clear.',
                    'Aniq foydani ayting. Bu narx bilan bog‘liqlikni ochib beradi.',
                    'Уточните пользу. Так понятнее связь со стоимостью проезда.')}</p>}
                </div>
              </>
            )}
            {tab === 'ai' && (
              <div className="launch-ai-preview">
                <div className="launch-ai-orb">
                  <AudioLines size={46} />
                </div>
                <h3>Meet Nova, your AI tutor.</h3>
                <p>Practice speaking, ask questions about mistakes and get guidance as you study.</p>
                <div className="demo-topic-switch">
                  <button aria-pressed={aiTopic === 'ielts'} onClick={() => setAiTopic('ielts')}>IELTS Speaking</button>
                  <button aria-pressed={aiTopic === 'sat'} onClick={() => setAiTopic('sat')}>SAT Math</button>
                </div>
                <div className="launch-ai-chat" aria-live="polite">
                  <span>Nova</span>
                  <p>{aiTopic === 'ielts' ? 'Describe a goal you are working toward. Include one specific step you took this week.' : 'If 3x + 7 = 22, subtract 7 from both sides. Then divide by 3. Try checking your answer in the original equation.'}</p>
                </div>
                <Link to="/register" className="launch-primary">
                  Start learning <ArrowRight size={17} />
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
