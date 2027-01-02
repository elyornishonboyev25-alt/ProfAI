import stats from './catalogStats.json'
import { ArrowRight, Check } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { useBillingText } from '@/features/billing/copy'
import {
  BILLING_PRODUCTS,
  membershipPrice,
  GROUP_LIFETIME_UZS,
  GROUP_MIN_SIZE,
} from '@/features/billing/catalog'
import { money, GROUP_BOT_URL } from '@/features/billing/LaunchPlans'

export function Prices({ details = false }: { details?: boolean }) {
  const t = useBillingText()
  const user = useAuthStore((s) => s.user)
  const [params] = useSearchParams()
  const month = t('month', 'oy', 'мес.')
  const term = (n: number) => n + ' ' + t(n === 1 ? 'month' : 'months', 'oy', 'мес.')
  const amounts: Record<string, number | string> = {
    'IELTS Academic · Full Mock': stats.ieltsFullMocks,
    'Digital SAT · Full Mock': stats.satFullMocks,
    'Vocabulary · Flashcards': stats.vocabularyTerms,
    Podcasts: stats.podcastEpisodes,
    'Live AI': t('2 h/day', '2 soat/kun', '2 ч/день'),
  }
  const rows = [
    [
      t('Exams', 'Imtihonlar', 'Экзамены'),
      [
        'IELTS Academic · Full Mock',
        'Digital SAT · Full Mock',
        'IELTS Academic · Listening, Reading, Writing, Speaking',
        'Digital SAT · Reading & Writing, Math',
        t(
          'Past exam practice & full mocks',
          'Avvalgi imtihonlar va to‘liq mock testlar',
          'Практика прошлых экзаменов и пробные тесты',
        ),
        t('SAT question bank', 'SAT savollar banki', 'Банк заданий SAT'),
      ],
    ],
    [
      t('Feedback', 'Tahlil', 'Разбор'),
      [
        t(
          'Reading explanations & evidence',
          'Reading izohlari va matndagi dalil',
          'Объяснения Reading с цитатами',
        ),
        t(
          'Listening maps & available transcripts',
          'Listening xaritalari va mavjud transkriptlar',
          'Карты и доступные транскрипты Listening',
        ),
        'AI Writing · Deep Check',
        'AI Speaking · Feedback',
        'Live AI',
      ],
    ],
    [
      t('Daily study', 'Kunlik mashqlar', 'Ежедневная практика'),
      [
        'Vocabulary · Flashcards',
        'Shadowing',
        'Podcasts',
        'Study Plan',
        t('Results & progress', 'Natijalar va o‘sish', 'Результаты и прогресс'),
      ],
    ],
  ] as const
  const dateLabel = t(
    'One payment. No automatic renewal.',
    'Bir martalik to‘lov. Avtomatik uzaymaydi.',
    'Один платёж. Без автопродления.',
  )
  return (
    <section className="studioWrap studioPlans" id="plans">
      <span className="studioLabel">IvyGoo Premium</span>
      <h2>
        {t(
          'Two exams. Choose your duration.',
          'Ikki imtihon. Muddatni tanlang.',
          'Два экзамена. Выберите срок.',
        )}
      </h2>
      <p>
        {t(
          'Every plan includes the same tools.',
          'Har bir tarifda bir xil imkoniyatlar bor.',
          'Все инструменты входят в каждый тариф.',
        )}{' '}
        {dateLabel}
      </p>
      <div className="studioPrices">
        {BILLING_PRODUCTS.map((p, i) => {
          const price = membershipPrice(p, true),
            selected = params.get('plan') === p.code
          return (
            <article key={p.code} id={p.code} data-featured={selected || (!params.get('plan') && i === 1)}>
              <div>
                <b>
                  {selected
                    ? t('Your choice', 'Tanlovingiz', 'Ваш выбор')
                    : [
                        t('Short sprint', 'Qisqa muddat', 'Короткий срок'),
                        t('Recommended', 'Tavsiya etamiz', 'Рекомендуем'),
                        t('Best monthly rate', 'Eng arzon oylik narx', 'Выгоднее за месяц'),
                      ][i]}
                </b>
                <span>−{p.discount}%</span>
              </div>
              <h3>{term(p.months)}</h3>
              <strong>{money(price)}</strong> UZS
              <p>
                <s>{money(p.listAmountUzs!)}</s> · {t('Save', 'Tejaysiz', 'Экономия')}{' '}
                {money(p.listAmountUzs! - price)} UZS
              </p>
              <Link to={(user ? '/premium' : '/register') + '?plan=' + p.code} className="studioButton">
                {t('Get Premium', 'Premium olish', 'Купить Premium')} <ArrowRight size={17} />
              </Link>
              <small>
                {money(Math.round(price / p.months))} UZS / {month}
              </small>
              <ul>
                {[
                  'IELTS + Digital SAT',
                  t('Full mock exams', 'To‘liq sinov imtihonlari', 'Пробные экзамены'),
                  'AI Writing + Speaking',
                  'Study Plan + Vocabulary',
                ].map((name) => (
                  <li key={name}>
                    <Check size={16} />
                    {name}
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
      {details ? (
        <div className="studioCompare" id="compare">
          <h2>{t('What’s included?', 'Tarifga nimalar kiradi?', 'Что входит в тариф?')}</h2>
          <table>
            <thead>
              <tr>
                <th>{t('Features', 'Imkoniyatlar', 'Возможности')}</th>
                {BILLING_PRODUCTS.map((p) => (
                  <th key={p.code}>{term(p.months)}</th>
                ))}
              </tr>
            </thead>
            {rows.map(([title, list]) => (
              <tbody key={title}>
                <tr>
                  <th colSpan={4} scope="rowgroup">
                    {title}
                  </th>
                </tr>
                {list.map((item) => (
                  <tr key={item}>
                    <th scope="row">{item}</th>
                    {BILLING_PRODUCTS.map((p) => (
                      <td key={p.code}>
                        {amounts[item] ?? (
                          <Check size={17} aria-label={t('Included', 'Mavjud', 'Включено')} />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
          <a href={GROUP_BOT_URL}>
            {t('Group plan', 'Guruh tarifi', 'Групповой тариф')} · {GROUP_MIN_SIZE}+ ·{' '}
            {money(GROUP_LIFETIME_UZS)} UZS {t('per learner', 'har bir kishi uchun', 'за человека')} ↗
          </a>
        </div>
      ) : (
        <Link className="studioText" to="/pricing#compare">
          {t('Compare all features', 'Barcha imkoniyatlarni solishtirish', 'Сравнить тарифы')} →
        </Link>
      )}
    </section>
  )
}
