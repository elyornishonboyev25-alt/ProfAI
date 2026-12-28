import { Link } from 'react-router-dom'
import { ArrowUpRight, AudioLines, BookOpen, Calculator, FileText, Headphones, Layers3, LibraryBig, Target } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/free-tools.css'

export const FREE_TOOLS = [
  { title: 'Shadowing', path: '/shadowing-lab', icon: AudioLines, group: 'English', description: ['Listen, repeat and develop natural pronunciation.', 'Tinglang, takrorlang va talaffuzni rivojlantiring.', 'Слушайте, повторяйте и улучшайте произношение.'] },
  { title: 'Articles', path: '/articles', icon: FileText, group: 'English', description: ['Read engaging English articles and learn in context.', 'Inglizcha maqolalarni o‘qib, kontekstda o‘rganing.', 'Читайте английские статьи и учитесь в контексте.'] },
  { title: 'Podcasts', path: '/podcast', icon: Headphones, group: 'English', description: ['Build listening skills through authentic conversations.', 'Suhbatlar orqali tinglab tushunishni rivojlantiring.', 'Развивайте навыки аудирования на диалогах.'] },
  { title: 'Vocabulary', path: '/vocabulary', icon: BookOpen, group: 'English', description: ['Study IELTS and SAT words with interactive activities.', 'IELTS va SAT so‘zlarini interaktiv mashqlar bilan o‘rganing.', 'Учите слова IELTS и SAT в интерактивных упражнениях.'] },
  { title: 'SAT Question Bank', path: '/sat/question-bank', icon: LibraryBig, group: 'SAT', description: ['Build practice sets by topic, skill and difficulty.', 'Mavzu, ko‘nikma va daraja bo‘yicha mashq tuzing.', 'Составляйте наборы вопросов по темам и сложности.'] },
  { title: 'SAT Hard Questions', path: '/sat/hard-questions', icon: Target, group: 'SAT', description: ['Challenge yourself with difficult SAT problems.', 'Murakkab SAT savollari bilan bilimingizni sinang.', 'Решайте сложные задачи SAT.'] },
  { title: 'IELTS Band Calculator', path: '/tools/ielts-band', icon: Calculator, group: 'IELTS', description: ['Calculate your overall score across all four skills.', 'To‘rt ko‘nikma bo‘yicha umumiy ballni hisoblang.', 'Рассчитайте общий балл по четырём навыкам.'] },
  { title: 'Listening Calculator', path: '/tools/listening-band', icon: Headphones, group: 'IELTS', description: ['Convert correct answers to a Listening band.', 'To‘g‘ri javoblar sonidan Listening ballini aniqlang.', 'Переведите число верных ответов в балл Listening.'] },
  { title: 'Reading Calculator', path: '/tools/reading-band', icon: BookOpen, group: 'IELTS', description: ['Estimate your Academic or General Reading band.', 'Academic yoki General Reading ballini hisoblang.', 'Рассчитайте балл Academic или General Reading.'] },
  { title: 'SAT Calculator', path: '/sat/calculator', icon: Layers3, group: 'SAT', description: ['Estimate your SAT score and plan your next target.', 'SAT ballingizni hisoblab, maqsadingizni belgilang.', 'Оцените результат SAT и поставьте следующую цель.'] },
] as const

export function FreeToolBadge() {
  const t = useBillingText()
  return <span className="free-tool-badge">{t('Free', 'Bepul', 'Бесплатно')}</span>
}

export default function FreeToolsGrid() {
  const t = useBillingText()
  return <section id="free-tools" className="free-tools-section" aria-labelledby="free-tools-title">
    <div className="free-tools-heading">
      <div><h2 id="free-tools-title">{t('Free tools', 'Bepul vositalar', 'Бесплатные инструменты')}</h2>
        <p>{t('Build your skills every day with these free study tools.', 'Har kuni bepul vositalar yordamida bilimlaringizni rivojlantiring.', 'Развивайте навыки каждый день с бесплатными инструментами.')}</p></div>
      <span className="free-tools-access"><span />{t('No Premium required', 'Premium talab qilinmaydi', 'Premium не требуется')}</span>
    </div>
    <div className="free-tools-grid">
      {FREE_TOOLS.map(({ title, path, icon: Icon, group, description }) => <Link key={path} to={path} className="free-tool-card">
        <div className="free-tool-card-top"><span className="free-tool-icon"><Icon size={24} strokeWidth={1.7} /></span><FreeToolBadge /></div>
        <div><span className="free-tool-group">{group}</span><h3>{title}</h3><p>{t(description[0], description[1], description[2])}</p></div>
        <span className="free-tool-action">{t('Open tool', 'Vosita ochish', 'Открыть')}<ArrowUpRight size={17} /></span>
      </Link>)}
    </div>
  </section>
}
