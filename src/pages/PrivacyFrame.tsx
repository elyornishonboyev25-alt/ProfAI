import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Cpu, Database, CreditCard, Mail } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import './privacy.css'

const icons: Record<string, typeof Cpu> = { ai: Cpu, data: Database, payments: CreditCard, contact: Mail }

export function PrivacyFrame({
  title,
  sections,
  active,
  children,
}: {
  title: string
  sections: string[][]
  active: string
  children: ReactNode
}) {
  const t = useBillingText()
  const navigate = useNavigate()
  const contents = t('Page contents', 'Sahifa bo‘limlari', 'Содержание страницы')
  return (
    <div className="privacy-view">
      <header>
        <Link to="/" aria-label="IvyGoo" />
        <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}>
          <ArrowLeft />
          {t('Back', 'Orqaga', 'Назад')}
        </button>
      </header>
      <main>
        <div className="privacy-cover">
          <div>
            <h1>{title}</h1>
            <p>
              {t(
                'Understand the platform you study with.',
                'Tayyorlanayotgan platformangizni yaqindan biling.',
                'Узнайте, как устроена ваша учебная платформа.',
              )}
            </p>
          </div>
          <i aria-hidden="true" />
        </div>
        <div className="privacy-layout">
          <nav aria-label={contents}>
            <strong>{contents}</strong>
            {sections.map(([id, label]) => {
              const Icon = icons[id]
              return (
                <Link to={'#' + id} replace key={id} aria-current={id === active ? 'location' : undefined}>
                  <Icon aria-hidden="true" />
                  {label}
                </Link>
              )
            })}
          </nav>
          <article aria-live="polite">{children}</article>
        </div>
      </main>
    </div>
  )
}

export function PrivacySummary() {
  const t = useBillingText()
  const content = t('Content processed', 'Yuboriladigan ma’lumot', 'Обрабатываемые данные')
  const service = t('AI service', 'AI xizmati', 'AI-сервис')
  return (
    <div className="privacy-summary">
      <table>
        <thead>
          <tr>
            <th>{t('Feature', 'Imkoniyat', 'Функция')}</th>
            <th>{content}</th>
            <th>{service}</th>
          </tr>
        </thead>
        <tbody>
          {[
            ['Writing', t('Your written answers', 'Yozma javoblaringiz', 'Ваши письменные ответы')],
            ['Speaking', t('Voice recordings', 'Ovozli yozuvlar', 'Голосовые записи')],
          ].map(([name, value]) => (
            <tr key={name}>
              <th scope="row">
                <span>
                  <i aria-hidden="true" />
                  {name}
                </span>
              </th>
              <td data-label={content}>{value}</td>
              <td data-label={service}>{t('Assessment provider', 'Baholash xizmati', 'Сервис оценки')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
