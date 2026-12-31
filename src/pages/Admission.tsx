import { Link } from 'react-router-dom'
import { Search, Layers, ListChecks, CirclePlay } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { HubBack, Journey } from './Journey'

export default function Admission() {
  const t = useBillingText()
  const cards = [
    {
      title: t('Universities', 'Universitetlar', 'Университеты'),
      action: t('Browse', 'Ko‘rish', 'Каталог'),
      icon: Search,
      path: 'universities',
    },
    {
      title: t('Find Matches', 'Mosini topish', 'Подбор вузов'),
      action: t('Find matches', 'Izlash', 'Подобрать'),
      icon: Search,
      path: 'matches',
    },
    {
      title: t('My Shortlist', 'Tanlanganlar', 'Избранное'),
      action: t('View list', 'Ro‘yxat', 'Список'),
      icon: ListChecks,
      path: 'shortlist',
    },
    {
      title: t('Lessons', 'Darslar', 'Уроки'),
      action: t('Start learning', 'O‘rganish', 'К урокам'),
      icon: CirclePlay,
      path: 'lessons',
    },
  ]
  return (
    <main className="hub-shell" data-view="admission">
      <HubBack explore />
      <header className="hub-heading">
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
      <div className="hub-cards">
        {cards.map(({ title, action, icon: Icon, path }) => (
          <Link key={path} to={'/admission/' + path}>
            <i />
            <h2>{title}</h2>
            <span>
              <Icon />
              {action}
            </span>
          </Link>
        ))}
      </div>
      <section className="hub-guide">
        <h2>{t('How the journey works', 'Qabul bosqichlari', 'Этапы поступления')}</h2>
        <Link to="/admission/lessons">
          <Layers />
          {t('Learn the path', 'Bosqichlarni o‘rganing', 'Изучите этапы')}
        </Link>
        <Link to="/admission/universities">
          <Search />
          {t('Choose your universities', 'Universitet tanlang', 'Выберите вузы')}
        </Link>
        <Link to="/admission/matches">
          <ListChecks />
          {t('Check your fit', 'Moslikni tekshiring', 'Проверьте шансы')}
        </Link>
      </section>
    </main>
  )
}
