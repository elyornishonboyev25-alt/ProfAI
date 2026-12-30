import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Cpu, Database, CreditCard, Laptop, Mail } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import './privacy.css'

const icons: Record<string, typeof Cpu> = {
  terms: Laptop,
  ai: Cpu,
  data: Database,
  payments: CreditCard,
  contact: Mail,
}

export function PrivacyFrame({
  mode,
  title,
  sections,
  active,
  children,
}: {
  mode: 'privacy' | 'terms'
  title: string
  sections: string[][]
  active: string
  children: ReactNode
}) {
  const t = useBillingText()
  const navigate = useNavigate()
  const contents = t('Page contents', 'Sahifa bo‘limlari', 'Содержание страницы')
  return (
    <div className="privacy-view" data-mode={mode}>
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
              {mode === 'terms'
                ? t(
                    'Guidelines for your account and study materials.',
                    'Akkaunt va o‘quv materiallaridan foydalanish qoidalari.',
                    'Правила использования аккаунта и учебных материалов.',
                  )
                : t(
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

export function TermsSummary() {
  const t = useBillingText()
  return (
    <ul className="terms-list">
      {[
        t(
          'Keep your sign-in details private.',
          'Kirish ma’lumotlaringizni sir saqlang.',
          'Не раскрывайте данные для входа.',
        ),
        t(
          'Only submit content you can use.',
          'Faqat foydalanish huquqingiz bor materiallarni yuboring.',
          'Загружайте только разрешённые вам материалы.',
        ),
        t(
          'Use scores and AI feedback for practice.',
          'Ballar va AI tavsiyalaridan mashq qilish uchun foydalaning.',
          'Используйте баллы и отзывы ИИ для подготовки.',
        ),
      ].map((rule) => (
        <li key={rule}>
          <i aria-hidden="true" />
          {rule}
        </li>
      ))}
    </ul>
  )
}
