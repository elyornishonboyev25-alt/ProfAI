import { ArrowRight, Check, Users, Sparkles } from 'lucide-react'
import { BILLING_PRODUCTS, membershipPrice, type BillingProduct } from './catalog'
import { useBillingText } from './copy'
import '@/styles/launch.css'

export const GROUP_BOT_URL = 'https://t.me/IvyGoo_bot?start=group'
export const money = (amount: number) => new Intl.NumberFormat('en-US').format(amount).replace(/,/g, ' ')

export default function LaunchPlans({
  selected,
  onChoose,
  disabled = false,
  specialOffer = false,
}: {
  selected?: string
  onChoose: (product: BillingProduct) => void
  disabled?: boolean
  specialOffer?: boolean
}) {
  const t = useBillingText()
  const benefits = [
    t('Unlimited IELTS & SAT tests', 'Cheksiz IELTS va SAT testlari', 'Все тесты IELTS и SAT'),
    t('Writing & Speaking feedback', 'Writing va Speaking tahlili', 'Разбор Writing и Speaking'),
    t('Live AI · 2 hours per day', 'Live AI · kuniga 2 soat', 'Live AI · 2 часа в день'),
  ]
  return (
    <div className="launch-price-grid">
      {BILLING_PRODUCTS.map((product) => {
        const recommended = product.months === 3
        const price = membershipPrice(product, specialOffer)
        return (
          <article
            key={product.code}
            className={`launch-price-card ${recommended ? 'recommended' : ''} ${selected === product.code ? 'selected' : ''}`}
          >
            {recommended && (
              <div className="launch-recommend">
                <Sparkles size={15} />
                {t('Recommended for you', 'Siz uchun tavsiya', 'Рекомендуем вам')}
              </div>
            )}
            <h3>
              {product.months} {t(product.months === 1 ? 'month' : 'months', 'oy', 'мес.')}
            </h3>
            <div className="launch-price-discount">
              <s>{money(specialOffer ? product.amountUzs! : product.listAmountUzs!)} UZS</s>
              <span>{specialOffer ? t('Extra −20%', 'Qo‘shimcha −20%', 'Доп. −20%') : '−50%'}</span>
            </div>
            <div className="launch-price-big">
              {product.months === 12 ? '≈ ' : ''}
              {money(specialOffer ? Math.round(product.dailyUzs! * 0.8) : product.dailyUzs!)}
              <small> {t('UZS/day', 'so‘m/kun', 'сум/день')}</small>
            </div>
            <p className="launch-price-total">
              {money(price)} UZS {t('total', 'jami', 'всего')}
            </p>
            <ul>
              {benefits.map((benefit) => (
                <li key={benefit}>
                  <Check size={17} />
                  {benefit}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={recommended || selected === product.code ? 'launch-primary' : 'launch-secondary'}
              disabled={disabled}
              onClick={() => onChoose(product)}
            >
              {t('Choose plan', 'Tarifni tanlash', 'Выбрать тариф')}
              <ArrowRight size={17} />
            </button>
          </article>
        )
      })}
      <article className="launch-price-card launch-group-card">
        <div className="launch-group-icon">
          <Users size={25} />
        </div>
        <h3>{t('Group lifetime', 'Guruh uchun umrbod', 'Группа навсегда')}</h3>
        <div className="launch-price-big">
          105 000<small> {t('UZS/person', 'so‘m/kishi', 'сум/чел.')}</small>
        </div>
        <p className="launch-price-total">
          {t(
            'One payment · at least 10 learners',
            'Bir martalik · kamida 10 o‘quvchi',
            'Один платёж · от 10 человек'
          )}
        </p>
        <ul>
          <li>
            <Check size={17} />
            {t(
              'Lifetime Premium for every member',
              'Har bir a’zoga umrbod Premium',
              'Premium навсегда каждому'
            )}
          </li>
          {benefits.slice(1).map((benefit) => (
            <li key={benefit}>
              <Check size={17} />
              {benefit}
            </li>
          ))}
        </ul>
        <a href={GROUP_BOT_URL} className="launch-primary" target="_blank" rel="noopener noreferrer">
          {t('Start in Telegram', 'Telegramda boshlash', 'Начать в Telegram')}
          <ArrowRight size={17} />
        </a>
      </article>
    </div>
  )
}
