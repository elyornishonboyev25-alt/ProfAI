import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, Maximize2, X } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { BILLING_PRODUCTS } from '@/features/billing/catalog'
import { LaunchHeader, LaunchFooter } from './LaunchNavigation'
import { Prices } from './PremiumTour'
import Testimonials from './Testimonials'
import Questions from './Questions'
import '@/styles/launch.css'
import '@/styles/landing-arena.css'
import './tour.css'

type Shot = [string, string]
function Screens({ items, hero = false }: { items: Shot[]; hero?: boolean }) {
  const [index, select] = useState(0)
  const modal = useRef<HTMLDialogElement>(null)
  const t = useBillingText()
  const [file, label] = items[index]
  const move = (delta: number) => {
    select((current) => (current + delta + items.length) % items.length)
    modal.current?.querySelector('figure')?.scrollTo(0, 0)
  }
  const caption = file.endsWith('-feedback')
    ? t(
        'Sample assessment from IvyGoo’s test data',
        'IvyGoo sinov ma’lumotlari asosidagi tahlil namunasi',
        'Пример оценки на тестовых данных IvyGoo',
      )
    : ''
  const url = '/showcase/' + file + '.webp'
  return (
    <div className="studioScreens">
      {items.length > 1 && (
        <div className="studioTabs">
          {items.map(([key, name], i) => (
            <button key={key} aria-pressed={index === i} onClick={() => select(i)}>
              {name}
            </button>
          ))}
        </div>
      )}
      <button
        className="studioShot"
        aria-label={t('Enlarge', 'Kattalashtirish', 'Увеличить') + ' · ' + label}
        onClick={() => modal.current?.showModal()}
      >
        <img
          key={file}
          src={url}
          alt={'IvyGoo · ' + label}
          loading={hero ? 'eager' : 'lazy'}
          width="1440"
          height="900"
        />
        <Maximize2 size={18} />
      </button>
      <dialog
        ref={modal}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') move(1)
          if (event.key === 'ArrowLeft') move(-1)
        }}
        aria-label={label}
        onClick={(e) => {
          if (e.target === e.currentTarget) modal.current?.close()
        }}
      >
        <div>
          <b aria-live="polite">{label}</b>
          {items.length > 1 && (
            <>
              <button
                onClick={() => move(-1)}
                aria-label={t('Previous screen', 'Oldingi ekran', 'Предыдущий экран')}
              >
                <ArrowLeft size={19} />
              </button>
              <span>
                {index + 1} / {items.length}
              </span>
              <button
                onClick={() => move(1)}
                aria-label={t('Next screen', 'Keyingi ekran', 'Следующий экран')}
              >
                <ArrowRight size={19} />
              </button>
            </>
          )}
          <button aria-label={t('Close', 'Yopish', 'Закрыть')} onClick={() => modal.current?.close()}>
            <X />
          </button>
        </div>
        <figure>
          <img src={url} loading="lazy" width="1440" height="900" alt={label} />
        </figure>
        {caption && <small>{caption}</small>}
      </dialog>
      {caption && <small>{caption}</small>}
    </div>
  )
}

function Hero() {
  const t = useBillingText()
  return (
    <section className="studioHero">
      <span className="studioLabel">IvyGoo Premium</span>
      <h1>
        IELTS &amp; Digital SAT
        <br />
        <em>{t('One subscription.', 'Bitta obuna.', 'Одна подписка.')}</em>
      </h1>
      <p>
        {t(
          'Practise past exam questions, take full mocks and see exactly why you missed an answer.',
          'Avvalgi imtihon savollarini ishlang, to‘liq sinov topshiring va qayerda xato qilganingizni ko‘ring.',
          'Решайте задания прошлых экзаменов, проходите пробные тесты и разбирайте каждую ошибку.',
        )}
      </p>
      <div className="studioActions">
        <Link to="/pricing" className="studioButton">
          {t('Get Premium', 'Premium olish', 'Купить Premium')} <ArrowRight size={18} />
        </Link>
        <Link to="/features">
          {t('Explore features', 'Imkoniyatlar', 'Возможности')} <ArrowUpRight size={17} />
        </Link>
      </div>
      <Screens
        hero
        items={[
          ['mock', 'IELTS Mock'],
          ['sat-mocks', 'Digital SAT'],
          ['analysis', 'Answer Review'],
          ['vocabulary', 'Vocabulary'],
        ]}
      />
    </section>
  )
}

type Scene = { id: string; title: string; copy: string; items: Shot[] }
function Scenes({ data }: { data: Scene[] }) {
  return (
    <div className="studioWrap studioScenes">
      {data.map(({ id, title, copy, items }, i) => (
        <section key={id} id={id}>
          <div>
            <span className="studioLabel">
              {String(i + 1).padStart(2, '0')}　/　{items[0][1]}
            </span>
            <h2>{title}</h2>
            <p>{copy}</p>
          </div>
          <Screens items={items} />
        </section>
      ))}
    </div>
  )
}
function Features({ summary = false }: { summary?: boolean }) {
  const t = useBillingText()
  const scenes: Scene[] = [
    {
      id: 'reading',
      title: t('Find the evidence.', 'Javobning dalilini toping.', 'Найдите доказательство.'),
      copy: t(
        'Open Reading Test 45, then switch to Answer Review. See how the Nobel Prize dates in the Marie Curie passage rule out the first statement.',
        'Reading Test 45 dan Answer Review’ga o‘ting. Mari Kyuri haqidagi matnda Nobel mukofoti sanalari birinchi fikrni qanday inkor etishini ko‘ring.',
        'Переключитесь с Reading Test 45 на Answer Review. Даты вручения Нобелевской премии в тексте о Марии Кюри опровергают первое утверждение.',
      ),
      items: [
        ['reading', 'Reading Test 45'],
        ['analysis', 'Answer Review'],
      ],
    },
    {
      id: 'listening',
      title: t(
        'Follow the route. Replay the clues.',
        'Xaritani kuzating. Dalilni qayta tinglang.',
        'Проследите маршрут по карте.',
      ),
      copy: t(
        'Label the Race Village map in Part 2. The transcript shows which words point to the right car park and which choices are ruled out.',
        '2-qismda Race Village xaritasini belgilang. Transkriptda qaysi so‘zlar to‘g‘ri avtoturargohni ko‘rsatishini tekshiring.',
        'Отметьте точки на карте Race Village в части 2. В расшифровке выделены подсказки к выбору парковки.',
      ),
      items: [
        ['map', 'Listening Map'],
        ['transcript', 'Transcript'],
      ],
    },
    {
      id: 'feedback',
      title: t('Write, speak, revise.', 'Yozing, gapiring, tuzating.', 'Пишите, говорите, исправляйте.'),
      copy: t(
        'Describe how smoked fish is made in Writing Task 1 or answer the examiner in Speaking. Submit your work for AI feedback on grammar, vocabulary and clarity.',
        'Writing Task 1 da baliqni dudlash jarayonini tasvirlang yoki Speaking’da suhbatdoshga javob bering. AI grammatika, lug‘at va fikr ravonligini tahlil qiladi.',
        'Опишите процесс копчения рыбы в Writing Task 1 или ответьте экзаменатору в Speaking. ИИ разберёт грамматику, лексику и ясность ответа.',
      ),
      items: [
        ['writing', 'Writing Task 1'],
        ['writing-feedback', 'AI Writing · Deep Check'],
        ['speaking', 'Speaking'],
        ['speaking-feedback', 'AI Speaking · Feedback'],
      ],
    },
    {
      id: 'sat-practice',
      title: t('Build your own SAT set.', 'SAT savollarini o‘zingiz tanlang.', 'Соберите свой тест SAT.'),
      copy: t(
        'Choose Math or Reading & Writing. Filter by skill and difficulty, then mark questions to revisit.',
        'Math yoki Reading & Writing bo‘limini tanlang. Savollarni mavzu va murakkablik bo‘yicha saralang.',
        'Выберите Math или Reading & Writing. Фильтруйте по навыку и сложности и отмечайте задания для повторения.',
      ),
      items: [
        ['sat-question-bank', 'SAT Question Bank'],
        ['satrun', 'Math'],
      ],
    },
    {
      id: 'vocabulary',
      title: 'Vocabulary Arena',
      copy: t(
        'Explore IELTS and SAT words by topic or collect words from your reading in My Words.',
        'IELTS va SAT so‘zlarini mavzu bo‘yicha o‘rganing. Yangi so‘zlarni My Words’da saqlang.',
        'Изучайте слова IELTS и SAT по темам и сохраняйте их в My Words.',
      ),
      items: [['vocabulary', 'Vocabulary']],
    },
    {
      id: 'shadowing',
      title: 'Shadowing Lab',
      copy: t(
        'Listen to one line, record it and compare your rhythm with the speaker’s.',
        'Bir jumlani tinglang, takrorlab yozib oling va ohangni solishtiring.',
        'Прослушайте фразу, запишите себя и сравните ритм с оригиналом.',
      ),
      items: [['shadowing-lab', 'Shadowing']],
    },
    {
      id: 'podcasts',
      title: 'English Podcasts',
      copy: t(
        'Listen to a short episode and retell it in your own words before Speaking practice.',
        'Qisqa podkastni tinglang va Speaking oldidan mazmunini o‘z so‘zlaringiz bilan ayting.',
        'Послушайте выпуск и перескажите его перед тренировкой Speaking.',
      ),
      items: [['podcast', 'Podcasts']],
    },
    {
      id: 'articles',
      title: 'Reading Library',
      copy: t(
        'Read outside the timer. Choose an article by topic and reading time.',
        'Vaqt cheklovisiz o‘qing. Mavzu va davomiylik bo‘yicha maqola tanlang.',
        'Читайте без таймера. Выберите статью по теме и времени чтения.',
      ),
      items: [['articles', 'Articles']],
    },
    {
      id: 'ai-coach',
      title: 'AI Coach',
      copy: t(
        'Ask about a difficult question or practise a conversation with Live AI.',
        'Murakkab savolni tahlil qiling yoki Live AI bilan suhbatlashing.',
        'Разберите сложное задание или потренируйте диалог с Live AI.',
      ),
      items: [['ai-tutor', 'AI Coach']],
    },
    {
      id: 'study',
      title: 'Study Plan',
      copy: t(
        'After activation, set your dates and target scores for one exam or both. Open your daily plan from the dashboard.',
        'Premium ochilgach, bir yoki ikkala imtihon uchun sana va maqsadni belgilang. Kunlik reja kabinetingizda ochiladi.',
        'После активации выберите даты и цели для одного или двух экзаменов. Открывайте план на день в кабинете.',
      ),
      items: [['study', 'Study Plan']],
    },
  ]
  return (
    <>
      <div className="studioIntro">
        <span className="studioLabel">{t('Features', 'Imkoniyatlar', 'Возможности')}</span>
        <h2>{t('Inside IvyGoo', 'IvyGoo ichida', 'Внутри IvyGoo')}</h2>
        <p>
          {t(
            'Select a screen to see it full size.',
            'Kattalashtirish uchun ekranni bosing.',
            'Нажмите на экран, чтобы увеличить его.',
          )}
        </p>
      </div>
      {!summary && (
        <div className="studioJump">
          {scenes.map((s) => (
            <a key={s.id} href={'#' + s.id}>
              {s.items[0][1]}
            </a>
          ))}
        </div>
      )}
      <Scenes data={summary ? scenes.slice(0, 4) : scenes} />
      {summary && (
        <Link className="studioText" to="/features#vocabulary">
          {t('Explore all study tools', 'Barcha vositalarni ko‘rish', 'Все инструменты')} →
        </Link>
      )}
    </>
  )
}
function Materials() {
  const t = useBillingText()
  return (
    <>
      <div className="studioIntro">
        <span className="studioLabel">{t('Materials', 'Materiallar', 'Материалы')}</span>
        <h2>{t('Choose your next test', 'Keyingi testingizni tanlang', 'Выберите следующий тест')}</h2>
        <p>
          {t(
            'Browse the test libraries before you subscribe.',
            'Obunadan avval testlar katalogini ko‘ring.',
            'Изучите каталоги тестов до подписки.',
          )}
        </p>
      </div>
      <Scenes
        data={[
          {
            id: 'ielts',
            title: 'IELTS Academic',
            copy: t(
              'Explore past exam materials, full mocks and separate practice for all four skills.',
              'Avvalgi imtihon materiallari, to‘liq mock va har bir ko‘nikma uchun alohida mashqlar.',
              'Материалы прошлых экзаменов, пробные тесты и тренировки всех четырёх навыков.',
            ),
            items: [
              ['mock', 'IELTS Mock'],
              ['ielts-listening-tests', 'Listening'],
              ['ielts-reading-tests', 'Reading'],
              ['ielts-writing-tests', 'Writing'],
              ['ielts-speaking-tests', 'Speaking'],
            ],
          },
          {
            id: 'sat',
            title: 'Digital SAT',
            copy: t(
              'Take full mocks or build shorter drills from the Math and Reading & Writing question bank.',
              'To‘liq mock topshiring yoki savollar bankidan qisqa mashqlar tuzing.',
              'Пройдите пробный экзамен или соберите тренировку из банка заданий.',
            ),
            items: [
              ['sat-mocks', 'SAT Mock'],
              ['sat-question-bank', 'Question Bank'],
              ['satrun', 'Math'],
            ],
          },
        ]}
      />
    </>
  )
}

export default function LaunchLanding() {
  const { pathname, hash, search } = useLocation()
  const home = pathname === '/' || pathname === '/about'
  const t = useBillingText()
  useEffect(() => {
    const plan = new URLSearchParams(search).get('plan')
    const id = hash === '#plans' && BILLING_PRODUCTS.some((p) => p.code === plan) ? plan : hash.slice(1)
    const frame = requestAnimationFrame(() => {
      if (id) document.getElementById(id)?.scrollIntoView()
      else window.scrollTo(0, 0)
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, pathname, search])
  return (
    <div className="market">
      <LaunchHeader />
      <main>
        {home && <Hero />}
        {(home || pathname === '/features') && (
          <div id="about">
            <Features summary={home} />
          </div>
        )}
        {pathname === '/materials' && <Materials />}
        {(home || pathname === '/reviews') && (
          <div id="voices">
            <Testimonials />
          </div>
        )}
        {(home || pathname === '/pricing') && <Prices details={!home} />}
        {(home || pathname === '/faq' || pathname === '/pricing') && <Questions />}
        {!home && pathname !== '/pricing' && (
          <Link to="/pricing" className="studioButton studioEnd">
            {t('See Premium plans', 'Premium tariflarini ko‘rish', 'Тарифы Premium')} <ArrowRight size={17} />
          </Link>
        )}
        <aside className="studioCreator studioWrap">
          <div>
            <h2>
              {t('Want to become a creator?', 'Bloger bo‘lishni xohlaysizmi?', 'Хотите стать автором?')}
            </h2>
            <p>
              {t(
                'Earn by sharing IvyGoo with your audience.',
                'IvyGoo’ni auditoriyangizga tavsiya qilib daromad oling.',
                'Зарабатывайте, рекомендуя IvyGoo своей аудитории.',
              )}
            </p>
          </div>
          <a className="studioButton" href="https://dayx.uz/" target="_blank" rel="noopener noreferrer">
            Dayx.uz <ArrowUpRight size={18} />
          </a>
        </aside>
      </main>
      <LaunchFooter />
    </div>
  )
}
