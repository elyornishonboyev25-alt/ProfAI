import ScoreHero from './ScoreHero'
import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  Sparkles,
  Target,
} from 'lucide-react'
import Testimonials from './Testimonials'
import { LaunchHeader, LaunchFooter } from './LaunchNavigation'
import LaunchPreview from './LaunchPreview'
import FreeToolsGrid from '@/components/tools/FreeToolsGrid'
import LaunchStats from './LaunchStats'
import LaunchPlans from '@/features/billing/LaunchPlans'
import { useBillingText } from '@/features/billing/copy'
import '@/styles/launch.css'
import '@/styles/landing-arena.css'
const faq = [
  [
    'I lost the Click confirmation. Should I pay again?',
    'Open Plans and refresh your existing order first. If Click charged your card and access is still pending, contact support with the order ID.',
  ],
  [
    'How does Writing and Speaking feedback work?',
    'AI reviews your responses against IELTS criteria and provides estimated bands and specific suggestions. You can review your saved work as you improve.',
  ],
  [
    'Can I try a test before paying?',
    'Yes. Create an account, choose your exam and try one eligible test for free. Premium opens the full test library.',
  ],
  [
    'What happens when my plan expires?',
    'Your saved results remain in your account. Renew Premium to continue opening paid practice tests and Live AI.',
  ],
  [
    'How does group lifetime access work?',
    'At least 10 learners join a group in our Telegram bot. One payment of 105,000 UZS per learner opens lifetime Premium for each linked account.',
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
    'Click pulni yechdi, Premium ochilmadi. Nima qilaman?',
    'Tariflar bo‘limida buyurtma holatini yangilang. Pul yechilgan bo‘lsa va buyurtma kutilayotgan bo‘lsa, yordam xizmatiga buyurtma raqamini yuboring.',
  ],
  [
    'Writing va Speaking javoblari qanday baholanadi?',
    'AI javoblaringizni IELTS mezonlari asosida baholaydi, taxminiy ball va aniq tavsiyalar beradi. Saqlangan ishlaringizni qayta tahlil qilishingiz mumkin.',
  ],
  [
    'Xarid qilishdan oldin sinab ko‘rsam bo‘ladimi?',
    'Ha. Akkaunt ochib, imtihoningizni tanlang va bitta testni bepul ishlang. Barcha testlarni Premium orqali ochasiz.',
  ],
  [
    'Premium muddati tugasa nima bo‘ladi?',
    'Saqlangan natijalaringiz akkauntingizda qoladi. Pullik testlar va Live AI’dan foydalanishni davom ettirish uchun Premiumni yangilang.',
  ],
  [
    'Guruh uchun umrbod Premium qanday ishlaydi?',
    'Telegram botda kamida 10 kishi to‘planadi. Tashkilotchi har bir a’zo uchun 105 000 so‘mdan bir marta to‘laydi. Ulangan akkauntlarga umrbod Premium ochiladi.',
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
    'Click списал деньги, но Premium ещё не открыт. Что делать?',
    'Обновите статус заказа в разделе тарифов. Если деньги списаны, а заказ ожидает подтверждения, отправьте номер заказа в поддержку.',
  ],
  [
    'Как оцениваются Writing и Speaking?',
    'ИИ проверяет ответы по критериям IELTS, выставляет примерный балл и предлагает улучшения. Сохранённые работы можно пересматривать.',
  ],
  [
    'Можно попробовать до оплаты?',
    'Да. Создайте аккаунт, выберите экзамен и пройдите один тест бесплатно. Premium открывает весь каталог.',
  ],
  [
    'Что происходит после окончания Premium?',
    'Сохранённые результаты остаются в аккаунте. Продлите Premium для доступа к платным тестам и Live AI.',
  ],
  [
    'Как работает групповой бессрочный Premium?',
    'Минимум 10 участников объединяются в Telegram-боте. Организатор один раз платит 105 000 сум за каждого, и привязанные аккаунты получают бессрочный Premium.',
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
  const t = useBillingText(),
    navigate = useNavigate(),
    { hash } = useLocation()
  useEffect(() => {
    if (hash)
      requestAnimationFrame(() =>
        document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
      )
  }, [hash])
  return (
    <div className="launch-page ivy-landing">
      <LaunchHeader />
      <main>
        <ScoreHero />
        <LaunchPreview />
        <div className="launch-section"><FreeToolsGrid /></div>
        <section id="about" className="launch-section launch-about">
          <div className="launch-section-head">
            <h2>
              {t(
                'A complete workspace for your next score.',
                'Keyingi balingiz uchun mukammal platforma.',
                'Всё для вашего следующего результата.'
              )}
            </h2>
            <p>
              {t(
                'Your practice, feedback and results stay in one account across up to three linked devices.',
                'Mashqlar, tahlillar va natijalar bitta akkauntda saqlanadi. Uchtagacha qurilma ulashingiz mumkin.',
                'Тренировки, разборы и результаты доступны в одном аккаунте на трёх привязанных устройствах.'
              )}
            </p>
          </div>
          <LaunchStats />
          <div className="launch-feature-grid">
            {[
              {
                icon: BookOpen,
                title: 'IELTS',
                body: 'Listening, Reading, Writing, Speaking and full mock exams.',
                path: '/ielts',
                img: '/assets/landing/mock.webp',
              },
              {
                icon: Target,
                title: 'Digital SAT',
                body: 'Adaptive full mocks, Math, Reading & Writing and question bank.',
                path: '/sat',
                img: '/assets/landing/sat-run.webp',
              },
              {
                icon: Sparkles,
                title: 'Nova AI',
                body: 'Personal feedback, speaking practice and study guidance.',
                path: '/ai-tutor',
                img: '/assets/landing/aitutor.webp',
              },
            ].map(({ icon: Icon, title, body, path, img }) => (
              <Link key={title} to={path} className="launch-feature">
                <div>
                  <Icon size={23} />
                  <h3>{title}</h3>
                  <p>{body}</p>
                  <span>
                    Explore <ArrowRight size={16} />
                  </span>
                </div>
                <img src={img} alt={title + ' platform interface'} loading="lazy" decoding="async" />
              </Link>
            ))}
          </div>
          <div className="launch-device-note">
            <Check size={18} />
            {t(
              'One account, up to three linked devices. One active device at a time.',
              'Bitta akkaunt, uchtagacha qurilma. Bir vaqtning o‘zida bitta faol qurilma.',
              'Один аккаунт, до трёх устройств. Одно активное устройство одновременно.'
            )}
          </div>
        </section>
        <section id="voices" className="launch-section">
          <Testimonials />
        </section>
        <section id="plans" className="launch-section">
          <div className="launch-section-head">
            <h2>
              {t(
                'Choose the plan that fits your goal.',
                'Maqsadingizga mos tarifni tanlang.',
                'Выберите тариф для вашей цели.'
              )}
            </h2>
            <p>
              {t(
                'Welcome prices apply for 10 minutes after you claim your bonus.',
                'Bonus olingach, individual chegirmali narxlar 10 daqiqa amal qiladi.',
                'Цены со скидкой действуют 10 минут после получения бонуса.'
              )}
            </p>
          </div>
          <LaunchPlans onChoose={(product) => navigate('/register', { state: { from: { pathname: '/premium', search: `?plan=${product.code}` } } })} />
        </section>
        <section id="faq" className="launch-section launch-faq">
          <div>
            <CircleHelp size={30} />
            <h2>
              {t(
                'Questions before you begin?',
                'Boshlashdan oldin savollaringiz bormi?',
                'Есть вопросы перед стартом?'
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
              ([q, a]) => (
                <details key={q}>
                  <summary>
                    {q}
                    <ChevronDown size={19} />
                  </summary>
                  <p>{a}</p>
                </details>
              )
            )}
          </div>
        </section>
        <section className="launch-final-cta">
          <h2>
            {t('Make your next step count.', 'Keyingi qadamingizni boshlang.', 'Сделайте следующий шаг.')}
          </h2>
          <Link to="/register" className="launch-primary">
            {t('Start preparation', 'Tayyorgarlikni boshlash', 'Начать подготовку')}
            <ArrowRight size={18} />
          </Link>
        </section>
      </main>
      <LaunchFooter />
    </div>
  )
}
