import { Link, NavLink } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  ChartColumnBig,
  GraduationCap,
  House,
  Menu,
  Mic,
  Sparkle,
  Trophy,
  UserRound,
} from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import './academic-skills.css'

export default function AcademicSkills() {
  const { c } = useCopy()
  const t = useBillingText()
  const links = [
    ['/dashboard', c('Dashboard'), House],
    ['/ielts/tests', 'IELTS', BookOpen],
    ['/sat/mocks', 'SAT', GraduationCap],
    ['/profile', t('My Results', 'Natijalarim', 'Результаты'), ChartColumnBig],
    ['/academic-skills', c('Academic Skills'), GraduationCap],
    ['/ai-tutor', c('AI Coach'), Sparkle],
    ['/community', c('Speaking Zone'), Mic],
    ['/leaderboard', c('Leaderboard'), Trophy],
    ['/account', t('Account', 'Hisob', 'Аккаунт'), UserRound],
  ] as const
  const resources = [
    ['/vocabulary', c('Vocabulary'), c('Review saved words and build lasting recall.')],
    [
      '/articles',
      c('Articles'),
      t(
        'Read and discover new words.',
        'O‘qing va yangi so‘zlarni o‘rganing.',
        'Читайте и узнавайте новые слова.',
      ),
    ],
    ['/podcast', c('Podcasts'), c('Listen with transcripts at your own pace.')],
    ['/shadowing-lab', c('Shadowing'), c('Repeat, record, and refine your pronunciation.')],
  ]
  const menu = t('Menu', 'Menyu', 'Меню')
  const navigation = (
    <nav aria-label={menu}>
      {links.map(([path, label, Icon]) => (
        <NavLink key={path} to={path}>
          <Icon aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
  return (
    <div className="skills-page">
      <div className="skills-shell">
        <aside>
          <Link className="skills-brand" to="/dashboard" aria-label="IvyGoo" />
          {navigation}
          <details>
            <summary>
              <Menu />
              {menu}
            </summary>
            {navigation}
          </details>
        </aside>
        <section aria-labelledby="skills-title">
          <header>
            <strong>{c('Study tools')}</strong>
            <h1 id="skills-title">{c('Build your English skills')}</h1>
            <p>{c('Small exercises for the skills behind your score.')}</p>
          </header>
          <div className="skills-cards">
            {resources.map(([path, name, description]) => (
              <Link key={path} to={path}>
                <i aria-hidden="true" />
                <div>
                  <h2>{name}</h2>
                  <p>{description}</p>
                  <span>
                    {c('Open practice')}
                    <ArrowRight aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
