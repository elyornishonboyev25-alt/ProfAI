import { Link } from 'react-router-dom'
import { Landmark, Compass, Bookmark, BookOpen, ArrowRight } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { HubBack, Journey } from './Journey'

export default function Admission() {
  const t = useBillingText()
  const cards = [
    {
      title: t('Universities', 'Universitetlar', 'Университеты'),
      action: t('Browse', 'Ko‘rish', 'Каталог'),
      icon: Landmark,
      path: 'universities',
    },
    {
      title: t('Find Matches', 'Mosini topish', 'Подбор вузов'),
      action: t('Find matches', 'Izlash', 'Подобрать'),
      icon: Compass,
      path: 'matches',
    },
    {
      title: t('My Shortlist', 'Tanlanganlar', 'Избранное'),
      action: t('View list', 'Ro‘yxat', 'Список'),
      icon: Bookmark,
      path: 'shortlist',
    },
    {
      title: t('Lessons', 'Darslar', 'Уроки'),
      action: t('Start learning', 'O‘rganish', 'К урокам'),
      icon: BookOpen,
      path: 'lessons',
    },
  ]
  return (
    <main className="admission-home" data-view="admission">
      <HubBack explore />
      <header>
        <h1>{t('Admissions', 'Qabul', 'Поступление')}</h1>
        <p>
          {t(
            'Plan your path to university.',
            'Universitetga kirishni rejalashtiring.',
            'Спланируйте поступление.',
          )}
        </p>
        <Journey />
      </header>
      <div className="admission-links">
        {cards.map(({ title, action, icon: Icon, path }) => (
          <Link key={path} to={'/admission/' + path}>
            <Icon />
            <h2>{title}</h2>
            <span>
              {action} <ArrowRight />
            </span>
          </Link>
        ))}
      </div>
    </main>
  )
}
