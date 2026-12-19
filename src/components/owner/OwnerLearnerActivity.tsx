import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, BookOpen, CalendarDays, CheckCheck, ChevronRight, Clock3, Flame, Headphones, Info, Layers3, MessageCircle, Mic, Search, ShieldCheck, Sparkles, Users, Volume2 } from 'lucide-react'
import { apiClient } from '@/lib/apiClient'
import type { OwnerLanguage } from '@/i18n/owner'
import { useAuthStore } from '@/store/authStore'
import { hasLearnerActivityAccess } from '@/utils/learnerActivity'
import './OwnerLearnerActivity.css'

const copy = {
  en: { title: 'Learning activity', intro: 'All accounts and their saved learning history. Only your account can open this section.', search: 'Name, email or nickname', accounts: 'Accounts', joined: 'Joined', last: 'Last active', history: 'Learning history', all: 'All activities', tests: 'Tests', speaking: 'Speaking', ai: 'AI conversations', articles: 'Articles', podcast: 'Podcasts', vocabulary: 'Vocabulary', shadowing: 'Shadowing', other: 'Other', loading: 'Loading…', error: 'Could not load this data.', retry: 'Retry', empty: 'No saved activity for this filter.', noUsers: 'No accounts found.', previous: 'Previous', next: 'Next', back: 'Back to accounts', duration: 'Recorded learning time', chats: 'AI chats / voice sessions', results: 'results', unknown: 'Not recorded', minutes: 'min', seconds: 'sec', hours: 'hr', allTime: 'All time', day: 'Last 24 hours', week: 'Last 7 days', month: 'Last 30 days', messages: 'messages', correct: 'Correct', partial: 'Partial practice', visit: 'Active page time', playback: 'Playback time', daily: 'Daily page time', estimated: 'Estimated call duration', note: 'Only saved and synced activity is available. Page time measures active use, not completion. Historical page time and result durations may overlap; totals use the greater daily duration per category. Live AI duration is an estimate from session records. Missing time is not treated as zero.', usage: 'AI requests (all time)', success: 'Status', total: 'activities', period: 'Time period', time: 'Duration', result: 'Result', score: 'Score', skill: 'Skill', fluency: 'Fluency', lexical: 'Vocabulary', grammar: 'Grammar', pronunciation: 'Pronunciation', words: 'Words', private: 'Private to your account' },
  uz: { title: 'O‘quv faoliyati', intro: 'Barcha akkauntlar va ularning saqlangan faoliyat tarixi. Bu bo‘limni faqat sizning akkauntingiz ochadi.', search: 'Ism, email yoki taxallus', accounts: 'Akkauntlar', joined: 'Qo‘shilgan', last: 'Oxirgi faollik', history: 'Faoliyat tarixi', all: 'Barcha faoliyatlar', tests: 'Testlar', speaking: 'Speaking', ai: 'AI bilan suhbatlar', articles: 'Maqolalar', podcast: 'Podcastlar', vocabulary: 'Lug‘at', shadowing: 'Shadowing', other: 'Boshqa', loading: 'Yuklanmoqda…', error: 'Ma’lumotni yuklab bo‘lmadi.', retry: 'Qayta urinish', empty: 'Bu filtr uchun saqlangan faoliyat yo‘q.', noUsers: 'Akkaunt topilmadi.', previous: 'Oldingi', next: 'Keyingi', back: 'Akkauntlarga qaytish', duration: 'Qayd etilgan o‘qish vaqti', chats: 'AI chatlar / ovozli suhbatlar', results: 'ta natija', unknown: 'Qayd etilmagan', minutes: 'daq', seconds: 'son', hours: 'soat', allTime: 'Barcha vaqt', day: 'Oxirgi 24 soat', week: 'Oxirgi 7 kun', month: 'Oxirgi 30 kun', messages: 'ta xabar', correct: 'To‘g‘ri javoblar', partial: 'Qisman mashq', visit: 'Sahifada faol vaqt', playback: 'Tinglangan vaqt', daily: 'Kunlik sahifa vaqti', estimated: 'Taxminiy suhbat vaqti', note: 'Faqat saqlangan va serverga yuborilgan faoliyat ko‘rinadi. Sahifadagi vaqt mashq tugatilganini bildirmaydi. Eski sahifa vaqti va natija davomiyligi ustma-ust kelishi mumkin; jami uchun har bir yo‘nalishning kundagi kattaroq vaqti olinadi. Live AI vaqti seans yozuvlaridan taxmin qilinadi. Qayd etilmagan vaqt nol deb hisoblanmaydi.', usage: 'AI so‘rovlari (barcha vaqt)', success: 'Holat', total: 'ta faoliyat', period: 'Vaqt oralig‘i', time: 'Davomiylik', result: 'Natija', score: 'Ball', skill: 'Yo‘nalish', fluency: 'Ravonlik', lexical: 'Lug‘at boyligi', grammar: 'Grammatika', pronunciation: 'Talaffuz', words: 'So‘zlar', private: 'Faqat sizning akkauntingiz uchun' },
  ru: { title: 'Учебная активность', intro: 'Все аккаунты и сохранённая история обучения. Раздел доступен только вашему аккаунту.', search: 'Имя, почта или ник', accounts: 'Аккаунты', joined: 'Регистрация', last: 'Последняя активность', history: 'История обучения', all: 'Все действия', tests: 'Тесты', speaking: 'Speaking', ai: 'Разговоры с ИИ', articles: 'Статьи', podcast: 'Подкасты', vocabulary: 'Словарь', shadowing: 'Shadowing', other: 'Другое', loading: 'Загрузка…', error: 'Не удалось загрузить данные.', retry: 'Повторить', empty: 'Нет сохранённых действий по этому фильтру.', noUsers: 'Аккаунты не найдены.', previous: 'Назад', next: 'Далее', back: 'К аккаунтам', duration: 'Учтённое время обучения', chats: 'ИИ чаты / голосовые сессии', results: 'результатов', unknown: 'Не записано', minutes: 'мин', seconds: 'сек', hours: 'ч', allTime: 'Всё время', day: 'Последние 24 часа', week: 'Последние 7 дней', month: 'Последние 30 дней', messages: 'сообщений', correct: 'Правильные ответы', partial: 'Частичная практика', visit: 'Активное время на странице', playback: 'Время прослушивания', daily: 'Время на страницах за день', estimated: 'Примерная длительность звонка', note: 'Доступна только сохранённая и синхронизированная активность. Время на странице не означает завершение задания. Старые таймеры и длительность результатов могут пересекаться: итог использует большее дневное время по категории. Время Live AI приблизительное. Отсутствующее время не считается нулевым.', usage: 'Запросы к ИИ (всё время)', success: 'Статус', total: 'действий', period: 'Период', time: 'Длительность', result: 'Результат', score: 'Балл', skill: 'Навык', fluency: 'Беглость', lexical: 'Лексика', grammar: 'Грамматика', pronunciation: 'Произношение', words: 'Слова', private: 'Только для вашего аккаунта' },
}
type Person = { id: string; fullName: string; email: string; nickname: string | null; createdAt: string; lastSeenAt?: string | null }
type Entry = { id: string; category: string; kind: string; title: string; at: string; durationSec: number | null; score: number | null; maxScore: number | null; details: Record<string, string | number | boolean | null> }
type List = { items: Person[]; total: number; pageSize: number }
type Detail = { user: Person & { xp: number; level: number; currentStreak: number }; items: Entry[]; total: number; pageSize: number; summary: { tests: number; speaking: number; aiChats: number; aiVoice: number; durationSec: number; categories: Record<string, { events: number; durationSec: number }> }; aiUsage: { purpose: string; status: string; count: number }[] }
const categoryKeys = ['tests', 'speaking', 'ai', 'articles', 'podcast', 'vocabulary', 'shadowing', 'other'] as const
const categoryIcons = { tests: BookOpen, speaking: Mic, ai: MessageCircle, articles: BookOpen, podcast: Headphones, vocabulary: Layers3, shadowing: Volume2, other: Sparkles }
const designCopy = {
  en: { open: 'View activity', timing: 'How study time is calculated', level: 'Level', streak: 'Day streak', historyIntro: 'Results and learning sessions, in one timeline.', directory: 'Account directory' },
  uz: { open: 'Faoliyatni ko‘rish', timing: 'O‘qish vaqti qanday hisoblanadi?', level: 'Daraja', streak: 'Kunlik seriya', historyIntro: 'Natijalar va mashg‘ulotlar bir tarixda.', directory: 'Foydalanuvchilar' },
  ru: { open: 'Смотреть активность', timing: 'Как считается время обучения', level: 'Уровень', streak: 'Дней подряд', historyIntro: 'Результаты и занятия в одной истории.', directory: 'Пользователи' },
}

export default function OwnerLearnerActivity({ language, reload }: { language: OwnerLanguage; reload: number }) {
  const email = useAuthStore(state => state.user?.email)
  return hasLearnerActivityAccess(email) ? <Learners language={language} reload={reload} /> : null
}

function Learners({ language, reload }: { language: OwnerLanguage; reload: number }) {
  const c = copy[language]
  const d = designCopy[language]
  const locale = language === 'uz' ? 'uz-UZ' : language === 'ru' ? 'ru-RU' : 'en-US'
  const date = (at?: string | null) => at ? new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Tashkent' }).format(new Date(at)) : c.unknown
  const duration = (seconds: number | null) => {
    if (seconds === null) return c.unknown
    const n = Math.round(seconds)
    return n >= 3600 ? `${Math.floor(n / 3600)} ${c.hours} ${Math.floor(n % 3600 / 60)} ${c.minutes}` : n >= 60 ? `${Math.floor(n / 60)} ${c.minutes} ${n % 60} ${c.seconds}` : `${n} ${c.seconds}`
  }
  const [search, setSearch] = useState(''), [query, setQuery] = useState('')
  const [page, setPage] = useState(1), [selected, setSelected] = useState<string | null>(null)
  const [historyPage, setHistoryPage] = useState(1), [category, setCategory] = useState('all'), [days, setDays] = useState('all')
  const [list, setList] = useState<List | null>(null), [detail, setDetail] = useState<Detail | null>(null)
  const [error, setError] = useState(false), [loading, setLoading] = useState(true), [tick, setTick] = useState(0)
  useEffect(() => {
    const next = search.trim()
    if (next === query) return
    const timer = window.setTimeout(() => { setPage(1); setQuery(next) }, 300)
    return () => window.clearTimeout(timer)
  }, [search, query])
  useEffect(() => {
    const refresh = () => { if (!document.hidden) setTick(value => value + 1) }
    const timer = window.setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError(false); setDetail(null); setList(null)
    const path = selected ? `/owner/learners/${encodeURIComponent(selected)}?${new URLSearchParams({ page: String(historyPage), category, days })}` : `/owner/learners?${new URLSearchParams({ q: query, page: String(page) })}`
    void apiClient.get<List | Detail>(path, { signal: controller.signal }).then(data => {
      if (controller.signal.aborted) return
      if (selected) setDetail(data as Detail); else setList(data as List)
      const currentPage = selected ? historyPage : page
      const max = Math.max(1, Math.ceil(data.total / data.pageSize))
      if (currentPage > max) (selected ? setHistoryPage : setPage)(max)
    }).catch(() => { if (!controller.signal.aborted) setError(true) }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [query, page, selected, historyPage, category, days, reload, tick])
  const label = (key: string) => c[key as keyof typeof c] ?? key
  const pager = (current: number, total: number, size: number, change: (page: number) => void) => (
    <div className="learner-pager">
      <span><strong>{total.toLocaleString(locale)}</strong> {selected ? c.total : c.accounts.toLowerCase()}</span>
      <div>
        <button type="button" disabled={loading || current <= 1} onClick={() => change(current - 1)}><ArrowLeft size={15} />{c.previous}</button>
        <span>{current} / {Math.max(1, Math.ceil(total / size))}</span>
        <button type="button" disabled={loading || current * size >= total} onClick={() => change(current + 1)}>{c.next}<ChevronRight size={15} /></button>
      </div>
    </div>
  )
  return <section className={`learner-panel ${selected ? 'is-detail' : 'is-directory'}`} aria-labelledby="learner-panel-title">
    <header className="learner-heading">
      <div className="learner-heading-content"><span className="learner-heading-icon"><Users size={25} strokeWidth={1.6} /></span><div><h2 id="learner-panel-title">{c.title}</h2><p>{c.intro}</p></div></div>
      <span className="learner-private"><ShieldCheck size={16} />{c.private}</span>
    </header>
    <div className="learner-toolbar">
      {selected ? <button className="learner-back" type="button" onClick={() => { setSelected(null); setDetail(null) }}><ArrowLeft size={16} />{c.back}</button> : <div className="learner-directory-title"><h3>{d.directory}</h3>{list && <span>{list.total.toLocaleString(locale)}</span>}</div>}
      {selected ? <div className="learner-filters">
        <label><Layers3 size={16} /><select aria-label={c.all} value={category} onChange={event => { setCategory(event.target.value); setHistoryPage(1) }}><option value="all">{c.all}</option>{categoryKeys.map(key => <option key={key} value={key}>{c[key]}</option>)}</select></label>
        <label><CalendarDays size={16} /><select aria-label={c.period} value={days} onChange={event => { setDays(event.target.value); setHistoryPage(1) }}><option value="all">{c.allTime}</option><option value="1">{c.day}</option><option value="7">{c.week}</option><option value="30">{c.month}</option></select></label>
      </div> : <label className="learner-search"><Search size={18} /><input aria-label={c.search} placeholder={c.search} value={search} onChange={event => setSearch(event.target.value)} /></label>}
    </div>
    {error && <div className="learner-error" role="alert">{c.error} <button type="button" onClick={() => setTick(value => value + 1)}>{c.retry}</button></div>}
    {loading && <div className="learner-loading" role="status"><span className="learner-loading-mark"><Users size={25} strokeWidth={1.6} /></span><p>{c.loading}</p><div className="learner-skeletons" aria-hidden="true"><i /><i /><i /></div></div>}
    {list && <><div className="learner-accounts">{list.items.map(person => <button type="button" key={person.id} className="learner-account" onClick={() => { setSelected(person.id); setHistoryPage(1); setCategory('all'); setDays('all'); setList(null) }}>
      <span className="learner-account-top"><span className="learner-initial">{person.fullName.slice(0, 1).toUpperCase()}</span>{person.nickname && <span className="learner-handle">@{person.nickname}</span>}<ArrowUpRight size={18} aria-hidden="true" /></span>
      <span className="learner-identity"><strong>{person.fullName}</strong><span>{person.email}</span></span>
      <span className="learner-dates"><span><CalendarDays size={14} /><span>{c.joined}<strong>{date(person.createdAt)}</strong></span></span><span><Clock3 size={14} /><span>{c.last}<strong>{date(person.lastSeenAt)}</strong></span></span></span>
      <span className="learner-account-action">{d.open}<ChevronRight size={16} aria-hidden="true" /></span>
    </button>)}</div>{list.total === 0 && <div className="learner-empty"><Users size={29} /><p>{c.noUsers}</p></div>}{pager(page, list.total, list.pageSize, setPage)}</>}
    {detail && <><div className="learner-profile"><span className="learner-initial">{detail.user.fullName.slice(0, 1).toUpperCase()}</span><div className="learner-profile-name"><h3>{detail.user.fullName}</h3><p>{detail.user.email}{detail.user.nickname && <span className="learner-handle">@{detail.user.nickname}</span>}</p><small><CalendarDays size={13} />{c.joined}: {date(detail.user.createdAt)}</small></div><div className="learner-profile-badges"><span><Sparkles size={15} /><strong>{detail.user.xp.toLocaleString(locale)}</strong> XP</span><span><Layers3 size={15} />{d.level} <strong>{detail.user.level}</strong></span><span><Flame size={15} /><strong>{detail.user.currentStreak}</strong> {d.streak}</span></div></div>
      <div className="learner-stats">{[{ name: c.tests, value: detail.summary.tests, Icon: BookOpen }, { name: c.speaking, value: detail.summary.speaking, Icon: Mic }, { name: c.chats, value: `${detail.summary.aiChats} / ${detail.summary.aiVoice}`, Icon: MessageCircle }, { name: c.duration, value: duration(detail.summary.durationSec || null), Icon: Clock3 }].map((stat, index) => <div className={`learner-stat ${index === 3 ? 'is-highlight' : ''}`} key={stat.name}><span className="learner-stat-icon"><stat.Icon size={20} strokeWidth={1.7} /></span><span className="learner-stat-label">{stat.name}</span><strong>{stat.value}</strong></div>)}</div>
      <div className="learner-category-times">{categoryKeys.map(key => { const Icon = categoryIcons[key]; return <button type="button" key={key} aria-pressed={category === key} onClick={() => { setCategory(category === key ? 'all' : key); setHistoryPage(1) }}><span className="learner-time-icon"><Icon size={18} strokeWidth={1.7} /></span><span className="learner-time-copy"><span>{c[key]}</span><strong>{duration(detail.summary.categories[key]?.durationSec || null)}</strong></span><ChevronRight size={14} className="learner-time-chevron" /></button> })}</div>
      <details className="learner-note"><summary><Info size={15} />{d.timing}<ChevronRight size={14} /></summary><p>{c.note}</p></details>
      <div className="learner-history-header"><div><h3 className="learner-history-heading">{c.history}</h3><p>{d.historyIntro}</p></div><span><CheckCheck size={16} />{detail.total.toLocaleString(locale)} {c.total}</span></div>
      <div className="learner-history">{detail.items.map(entry => { const Icon = categoryIcons[entry.category as keyof typeof categoryIcons] ?? Sparkles; return <article className="learner-entry" key={entry.id}><div className="learner-entry-main"><span className="learner-entry-icon"><Icon size={21} strokeWidth={1.6} /></span><span className={`learner-category learner-category-${entry.category}`}>{label(entry.category)}</span><h4>{entry.kind === 'daily-time' ? `${label(entry.category)} · ${c.daily}` : entry.title}</h4><time dateTime={entry.at}><CalendarDays size={12} />{date(entry.at)}</time></div><dl><div className={entry.score !== null ? 'has-score' : ''}><dt>{c.result}</dt><dd>{entry.score !== null ? <strong className="learner-score">{entry.score.toLocaleString(locale, { maximumFractionDigits: 2 })}{entry.maxScore ? <small> / {entry.maxScore}</small> : ''}</strong> : entry.kind === 'chat' ? `${entry.details.messages} ${c.messages}` : entry.details.partial ? c.partial : '—'}</dd></div><div><dt><Clock3 size={12} />{c.time}</dt><dd>{duration(entry.durationSec)}{['visit', 'playback', 'daily-time'].includes(entry.kind) && <small>{entry.kind === 'playback' ? c.playback : c.visit}</small>}{entry.details.estimated && <small>{c.estimated}</small>}</dd></div></dl>
        <div className="learner-entry-details">{typeof entry.details.skill === 'string' && <span>{entry.details.skill}</span>}{typeof entry.details.correct === 'number' && <span>{c.correct}: {entry.details.correct}/{entry.details.total}</span>}{['fluency', 'lexical', 'grammar', 'pronunciation', 'words'].map(key => typeof entry.details[key] === 'number' && <span key={key}>{label(key)}: {entry.details[key]}</span>)}{entry.details.partial && <span>{c.partial}</span>}</div>
      </article> })}</div>{detail.items.length === 0 && <div className="learner-empty"><BookOpen size={29} /><p>{c.empty}</p></div>}{pager(historyPage, detail.total, detail.pageSize, setHistoryPage)}
      {detail.aiUsage.length > 0 && <details className="learner-ai-usage"><summary>{c.usage}</summary>{detail.aiUsage.map(row => <p key={`${row.purpose}:${row.status}`}><span>{row.purpose}</span><span>{c.success}: {row.status}</span><strong>{row.count}</strong></p>)}</details>}
    </>}
  </section>
}
