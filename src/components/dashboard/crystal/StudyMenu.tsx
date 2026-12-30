import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowRight,
  Layers,
  ClipboardCheck,
  FilePenLine,
  MessageCircle,
  CircleCheck,
  Database,
  ChartColumnIncreasing,
  BookOpen,
  Newspaper,
  Mic,
  AudioLines,
  Cpu,
  GraduationCap,
  Trophy,
  UserRound,
  Landmark,
  Search,
  Bookmark,
  Gauge,
  Headphones,
  Calculator,
  type LucideIcon,
} from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'
import { useAuthStore } from '@/store/authStore'
import { hasOwnerAccess } from '@/utils/ownerAccess'
import { apiClient } from '@/lib/apiClient'
import './study-menu.css'

type Group = { title: string; path?: string; items: [string, string, LucideIcon][] }
export function StudyMenu({ explore, close }: { explore: boolean; close: () => void }) {
  const { c } = useCopy()
  const t = useBillingText()
  const user = useAuthStore((s) => s.user)
  const library = t('Test Library', 'Testlar kutubxonasi', 'Библиотека тестов')
  const mocks = t('Full Mock Tests', 'To‘liq testlar', 'Пробные экзамены')
  const progress = t('In Progress', 'Tugallanmagan', 'В процессе')
  const groups: Group[] = explore
    ? [
        {
          title: t('Community', 'Hamjamiyat', 'Сообщество'),
          items: [
            [c('Speaking Zone'), '/community', Mic],
            [c('Classes'), '/learning-center', GraduationCap],
            [c('Leaderboard'), '/leaderboard', Trophy],
            [t('My Profile', 'Profilim', 'Мой профиль'), user ? '/account' : '/login', UserRound],
          ],
        },
        {
          title: t('Admissions', 'Universitetlar', 'Поступление'),
          path: '/admission',
          items: [
            [t('Universities', 'Universitetlar', 'Университеты'), '/admission/universities', Landmark],
            [t('Find Matches', 'Mosini topish', 'Подбор вузов'), '/admission/matches', Search],
            [t('My Shortlist', 'Tanlanganlar', 'Избранное'), '/admission/shortlist', Bookmark],
            [t('Lessons', 'Darslar', 'Уроки'), '/admission/lessons', Layers],
          ],
        },
        {
          title: t('Calculators', 'Kalkulyatorlar', 'Калькуляторы'),
          items: [
            [t('IELTS Overall Band', 'IELTS umumiy ball', 'Общий балл IELTS'), '/tools/ielts-band', Gauge],
            ['IELTS Listening', '/tools/listening-band', Headphones],
            ['IELTS Reading', '/tools/reading-band', BookOpen],
            [t('SAT Score', 'SAT balli', 'Балл SAT'), '/sat/calculator', Calculator],
          ],
        },
      ]
    : [
        {
          title: 'IELTS',
          items: [
            [library, '/ielts/tests', Layers],
            [mocks, '/ielts/tests#mocks', ClipboardCheck],
            [t('Writing Lab', 'Yozish mashqlari', 'Практика письма'), '/writing-lab', FilePenLine],
            [t('Speaking Lab', 'Nutq mashqlari', 'Устная практика'), '/speaking-lab', MessageCircle],
            [progress, '/ielts/tests#in-process', CircleCheck],
          ],
        },
        {
          title: 'Digital SAT',
          items: [
            [library, '/sat/mocks', Layers],
            [mocks, '/sat/mocks?collection=full', ClipboardCheck],
            [c('Question Bank'), '/sat/question-bank', Database],
            [c('Hard Questions'), '/sat/hard-questions', ChartColumnIncreasing],
            [progress, '/sat/in-process', CircleCheck],
          ],
        },
        {
          title: c('Academic Skills'),
          path: '/academic-skills',
          items: [
            [c('Vocabulary'), '/vocabulary', BookOpen],
            [c('Articles'), '/articles', Newspaper],
            [c('Podcasts'), '/podcast', Mic],
            [c('Shadowing'), '/shadowing-lab', AudioLines],
            [c('AI Coach'), '/ai-tutor', Cpu],
          ],
        },
      ]
  return (
    <div className="study-columns">
      {groups.map((group) => (
        <section key={group.title}>
          <i aria-hidden="true" />
          <h3>
            {group.path ? (
              <Link onClick={close} to={group.path}>
                {group.title}
                <ArrowRight />
              </Link>
            ) : (
              group.title
            )}
          </h3>
          {group.items.map(([label, path, Icon]) => (
            <Link key={path} to={path} onClick={close}>
              <Icon aria-hidden="true" />
              {label}
            </Link>
          ))}
        </section>
      ))}
    </div>
  )
}

export function AccountMenu({ close }: { close: () => void }) {
  const { i18n } = useTranslation()
  const { c } = useCopy()
  const t = useBillingText()
  const user = useAuthStore((s) => s.user)
  async function logout() {
    const { refreshToken, clearSession } = useAuthStore.getState()
    try {
      if (refreshToken) await apiClient.post('/auth/logout', { refreshToken })
    } catch {
      /* Clear the local session even when offline. */
    } finally {
      clearSession()
      window.location.replace('/login')
    }
  }
  return (
    <div className="study-account">
      <Link onClick={close} to={user ? '/account' : '/login'}>
        {user ? c('Account settings') : t('Log in', 'Kirish', 'Войти')}
      </Link>
      <Link onClick={close} to="/premium">
        Premium
      </Link>
      {hasOwnerAccess(user?.email, user?.nickname) && (
        <Link onClick={close} to="/owner">
          {c('Owner dashboard')}
        </Link>
      )}
      <label>
        {t('Language', 'Til', 'Язык')}
        <select value={i18n.language.slice(0, 2)} onChange={(e) => void i18n.changeLanguage(e.target.value)}>
          <option value="en">English</option>
          <option value="uz">O‘zbekcha</option>
          <option value="ru">Русский</option>
        </select>
      </label>
      <button
        onClick={() => {
          close()
          window.dispatchEvent(new Event('profai:report-issue'))
        }}
      >
        {c('Report an issue')}
      </button>
      {user && (
        <button
          onClick={() => {
            close()
            void logout()
          }}
        >
          {t('Log out', 'Chiqish', 'Выйти')}
        </button>
      )}
    </div>
  )
}
