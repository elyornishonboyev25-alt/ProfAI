import { PremiumTour, Prices } from './PremiumTour'
import './tour.css'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, ChevronDown, CircleHelp } from 'lucide-react'
import Testimonials from './Testimonials'
import { LaunchHeader, LaunchFooter } from './LaunchNavigation'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/launch.css'
import '@/styles/landing-arena.css'
const faq = [
  [
    'What exactly do I get with Premium?',
    'Premium opens the IELTS and Digital SAT test libraries, Writing and Speaking feedback, saved test analysis and two hours of Live AI each day. Your account keeps your progress across up to three linked devices.',
  ],
  [
    'How does Writing and Speaking feedback work?',
    'AI reviews your responses against IELTS criteria and provides estimated bands and specific suggestions. You can review your saved work as you improve.',
  ],
  [
    'Can I try a test before paying?',
    'Try the interactive samples above. Full tests and Study Plan require Premium.',
  ],
  [
    'What happens when my plan expires?',
    'Your saved results remain in your account. Renew Premium to continue opening paid practice tests and Live AI.',
  ],
  [
    'How does group lifetime access work?',
    'At least 10 learners join a group in our Telegram bot. One payment of 52,500 UZS per learner opens lifetime Premium for each linked account.',
  ],
  [
    'Can I use IvyGoo on my phone and laptop?',
    'You can link up to three devices to your account. Use one active device at a time, with your saved progress available across devices.',
  ],
  [
    'When does Premium start after payment?',
    'Premium activates once Click confirms your payment. You can check the order status on the plans page.',
  ],
  [
    'Is the AI band score an official result?',
    'AI estimates are preparation feedback. Your official result is issued by your exam provider.',
  ],
]
const faqUz = [
  [
    'Premium ichiga aynan nimalar kiradi?',
    'IELTS va Digital SAT testlari, Writing va Speaking tahlili, saqlangan natijalar hamda har kuni ikki soat Live AI ochiladi. Natijalaringiz uchtagacha ulangan qurilmada saqlanadi.',
  ],
  [
    'Writing va Speaking javoblari qanday baholanadi?',
    'AI javoblaringizni IELTS mezonlari asosida baholaydi, taxminiy ball va aniq tavsiyalar beradi. Saqlangan ishlaringizni qayta tahlil qilishingiz mumkin.',
  ],
  [
    'Xarid qilishdan oldin sinab ko‘rsam bo‘ladimi?',
    'Yuqoridagi namunalarni sinab ko‘ring. To‘liq testlar va Study Plan Premium bilan ochiladi.',
  ],
  [
    'Premium muddati tugasa nima bo‘ladi?',
    'Saqlangan natijalaringiz akkauntingizda qoladi. Pullik testlar va Live AI’dan foydalanishni davom ettirish uchun Premiumni yangilang.',
  ],
  [
    'Guruh uchun umrbod Premium qanday ishlaydi?',
    'Telegram botda kamida 10 kishi to‘planadi. Tashkilotchi har bir a’zo uchun 52 500 so‘mdan bir marta to‘laydi. Ulangan akkauntlarga umrbod Premium ochiladi.',
  ],
  [
    'Telefon va noutbukdan foydalanish mumkinmi?',
    'Bitta akkauntga uchtagacha qurilma ulash mumkin. Bir vaqtda bitta faol qurilmadan foydalanasiz, saqlangan natijalar qurilmalar orasida sinxronlanadi.',
  ],
  [
    'To‘lovdan keyin Premium qachon ochiladi?',
    'Click to‘lovni tasdiqlashi bilan Premium faollashadi. Tariflar sahifasida buyurtma holatini tekshirish mumkin.',
  ],
  [
    'AI bergan ball rasmiy natija hisoblanadimi?',
    'AI ballari tayyorgarlik uchun taxminiy bahodir. Rasmiy natijani imtihon tashkilotchisi beradi.',
  ],
]
const faqRu = [
  [
    'Что именно входит в Premium?',
    'Библиотеки IELTS и Digital SAT, разбор Writing и Speaking, сохранённые результаты и два часа Live AI ежедневно. Прогресс доступен на трёх привязанных устройствах.',
  ],
  [
    'Как оцениваются Writing и Speaking?',
    'ИИ проверяет ответы по критериям IELTS, выставляет примерный балл и предлагает улучшения. Сохранённые работы можно пересматривать.',
  ],
  ['Можно попробовать до оплаты?', 'Попробуйте примеры выше. Полные тесты и Study Plan доступны с Premium.'],
  [
    'Что происходит после окончания Premium?',
    'Сохранённые результаты остаются в аккаунте. Продлите Premium для доступа к платным тестам и Live AI.',
  ],
  [
    'Как работает групповой бессрочный Premium?',
    'Минимум 10 участников объединяются в Telegram-боте. Организатор один раз платит 52 500 сум за каждого, и привязанные аккаунты получают бессрочный Premium.',
  ],
  [
    'Можно пользоваться с телефона и ноутбука?',
    'К аккаунту можно привязать до трёх устройств. Одновременно работает одно активное устройство, а результаты синхронизируются.',
  ],
  [
    'Когда активируется Premium после оплаты?',
    'Сразу после подтверждения платежа Click. Состояние заказа доступно на странице тарифов.',
  ],
  [
    'Является ли балл ИИ официальным результатом?',
    'Баллы ИИ предназначены для подготовки. Официальный результат выдаёт организатор экзамена.',
  ],
]
export default function LaunchLanding() {
  const [open, setOpen] = useState(-1)
  const t = useBillingText(),
    { hash } = useLocation()
  useEffect(() => {
    if (hash)
      requestAnimationFrame(() =>
        document
          .getElementById(
            hash === '#plans' &&
              /^MAX_(1|3|12)$/.test(new URLSearchParams(window.location.search).get('plan') ?? '')
              ? new URLSearchParams(window.location.search).get('plan')!
              : hash.slice(1),
          )
          ?.scrollIntoView({
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
          }),
      )
  }, [hash])
  useEffect(() => {
    if (
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        target.classList.add('tourVisible')
        observer.unobserve(target)
      }
    })
    document
      .querySelectorAll(
        '.tourGrid > div > *, .offers article, .tourFaq',
      )
      .forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])
  return (
    <div className="launch-page ivy-landing">
      <LaunchHeader />
      <main>
        <PremiumTour />
        <section id="voices" className="launch-section">
          <Testimonials />
        </section>
        <section id="plans" className="launch-section">
          <div className="launch-section-head">
            <h2>
              {t(
                'Choose the plan that fits your goal.',
                'Maqsadingizga mos tarifni tanlang.',
                'Выберите тариф для вашей цели.',
              )}
            </h2>
            <p>
              {t(
                'One payment for both exams. No automatic renewal.',
                'Ikkala imtihon uchun bitta to‘lov. Avtomatik uzaytirilmaydi.',
                'Один платёж за оба экзамена. Без автопродления.',
              )}
            </p>
          </div>
          <Prices />
        </section>
        <section id="faq" className="launch-section launch-faq">
          <div>
            <CircleHelp size={30} />
            <h2>
              {t(
                'Questions before you begin?',
                'Boshlashdan oldin savollaringiz bormi?',
                'Есть вопросы перед стартом?',
              )}
            </h2>
            <a
              href="https://t.me/nishonboyev7"
              target="_blank"
              rel="noopener noreferrer"
              className="launch-secondary"
            >
              {t('Contact support', 'Yordam xizmatiga yozish', 'Поддержка')}
              <ArrowUpRight size={17} />
            </a>
          </div>
          <div>
            {(t('en', 'uz', 'ru') === 'uz' ? faqUz : t('en', 'uz', 'ru') === 'ru' ? faqRu : faq).map(
              ([q, a], index) => (
                <div key={q} className="tourFaq">
                  <button aria-expanded={open === index} onClick={() => setOpen(open === index ? -1 : index)}>
                    {q}
                    <ChevronDown size={19} />
                  </button>
                  <div aria-hidden={open !== index}>
                    <p>{a}</p>
                  </div>
                </div>
              ),
            )}
          </div>
        </section>
        <section className="launch-final-cta">
          <h2>
            {t('Make your next step count.', 'Keyingi qadamingizni boshlang.', 'Сделайте следующий шаг.')}
          </h2>
          <Link to="#plans" className="launch-primary">
            {t('Start preparation', 'Tayyorgarlikni boshlash', 'Начать подготовку')}
            <ArrowRight size={18} />
          </Link>
        </section>
      </main>
      <LaunchFooter />
    </div>
  )
}
