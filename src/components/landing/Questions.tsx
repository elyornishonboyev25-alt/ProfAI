import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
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
    'Open Features or Materials to view the actual test screens before paying. Starting a test and creating a study plan require Premium.',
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
    'Imkoniyatlar va Materiallar sahifalarida test ekranlarini oldindan ko‘rishingiz mumkin. To‘liq testlar va Study Plan Premium bilan ochiladi.',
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
  [
    'Можно попробовать до оплаты?',
    'Откройте разделы «Возможности» или «Материалы», чтобы увидеть экраны тестов. Полные тесты и Study Plan доступны с Premium.',
  ],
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
export default function Questions() {
  const t = useBillingText()
  const [open, setOpen] = useState<number | null>(null)
  const data = [
    [
      t(
        'Does one payment cover IELTS and SAT?',
        'Bitta to‘lov ikkala imtihon uchun ham yetadimi?',
        'Один платёж открывает оба экзамена?',
      ),
      t(
        'Yes. Every Premium term includes IELTS and Digital SAT. Choose Both in Study Plan to set separate targets and dates.',
        'Ha. Har bir Premium tarifda IELTS va Digital SAT bor. Study Plan’da Both tanlab, har bir imtihonga alohida sana va maqsad kiriting.',
        'Да. В каждом тарифе есть IELTS и Digital SAT. Выберите Both в Study Plan и укажите две даты и цели.',
      ),
    ],
    [
      t(
        'Will I be charged again automatically?',
        'Kartamdan keyingi oy ham pul yechiladimi?',
        'Деньги спишутся автоматически?',
      ),
      t(
        'No. Click charges the full price once for 1, 3 or 12 months. The monthly figure helps you compare the plans.',
        'Yo‘q. Click orqali tanlagan 1, 3 yoki 12 oy uchun jami summa bir marta olinadi. Oylik narx faqat solishtirish uchun.',
        'Нет. Click списывает всю сумму за 1, 3 или 12 месяцев один раз. Цена за месяц указана для сравнения.',
      ),
    ],
    [
      t(
        'I signed in. Why do I still see pricing?',
        'Akkauntga kirdim. Nega yana tariflar chiqyapti?',
        'Я вошёл. Почему вижу тарифы?',
      ),
      t(
        'Sign-in identifies your account. If you have paid, check that you used the same account and refresh your payment status in Premium. If payment was taken, contact support before paying again.',
        'Kirish faqat hisobni tasdiqlaydi. To‘lagan bo‘lsangiz, aynan o‘sha hisobda ekaningizni tekshiring va Premium’da to‘lov holatini yangilang. Pul yechilgan bo‘lsa, qayta to‘lashdan oldin yordam xizmatiga yozing.',
        'Вход подтверждает ваш аккаунт. Если уже оплатили, проверьте аккаунт и обновите статус платежа в Premium. Если деньги списаны, обратитесь в поддержку до повторной оплаты.',
      ),
    ],
    [
      t(
        'Can I use Telegram instead of Gmail?',
        'Gmail o‘rniga Telegram orqali kirsam bo‘ladimi?',
        'Можно войти через Telegram?',
      ),
      t(
        'Yes. Open @IvyGoo_bot from the sign-in page, press Start and paste the code within five minutes. An unlinked Telegram profile creates a separate account. Use the original sign-in method for an existing purchase.',
        'Ha. Kirish oynasidan @IvyGoo_bot’ni oching, Start bosing va kodni besh daqiqada kiriting. Ulanmagan Telegram profili uchun alohida hisob ochiladi. Oldingi xarid uchun avvalgi usul bilan kiring.',
        'Да. Откройте @IvyGoo_bot со страницы входа, нажмите Start и введите код в течение пяти минут. Непривязанный Telegram создаёт отдельный аккаунт. Для прежних покупок используйте прежний способ входа.',
      ),
    ],
    [
      t(
        'Is there a teacher or a fixed class schedule?',
        'Darslar ustoz bilan jadval asosida bo‘ladimi?',
        'Есть ли преподаватель и расписание уроков?',
      ),
      t(
        'Premium is for self-study. You choose when to practise. Study Plan suggests daily tasks and AI gives feedback on submitted work.',
        'Premium mustaqil o‘qish uchun. Vaqtni o‘zingiz tanlaysiz. Study Plan har kunlik vazifalarni taklif qiladi, AI topshirilgan ishlarni tahlil qiladi.',
        'Premium рассчитан на самостоятельную работу. Вы выбираете время, Study Plan предлагает задания, ИИ разбирает ваши ответы.',
      ),
    ],
    ...(t('en', 'uz', 'ru') === 'uz' ? faqUz : t('en', 'uz', 'ru') === 'ru' ? faqRu : faq),
  ]
  return (
    <section id="faq" className="studioQuestions studioWrap">
      <span className="studioLabel">FAQ</span>
      <h2>{t('Frequently asked questions', 'Ko‘p so‘raladigan savollar', 'Частые вопросы')}</h2>
      <div>
        {data.map(([q, a], i) => (
          <article key={q}>
            <button
              aria-expanded={open === i}
              aria-controls={'answer' + i}
              onClick={() => setOpen(i === open ? null : i)}
            >
              {q}
              <ChevronDown size={19} />
            </button>
            <div id={'answer' + i} aria-hidden={open !== i}>
              <p>{a}</p>
            </div>
          </article>
        ))}
      </div>
      <a className="studioText" href="https://t.me/nishonboyev7">
        {t('Contact support', 'Yordam xizmatiga yozing', 'Связаться с поддержкой')} ↗
      </a>
    </section>
  )
}
