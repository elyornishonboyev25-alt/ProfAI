import PracticeScene from './PracticeScene'
import { Link } from 'react-router-dom'
import { ArrowUpRight, AudioLines, BookOpen, Compass, Headphones, GraduationCap, MessageCircle, PenLine, Users, ChartNoAxesCombined } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'

export default function StudyAtlas() {
  const t = useBillingText()
  const groups = [
    {
      id: 'ielts-practice', label: 'IELTS', icon: Headphones,
      title: t('Hear it. Read it. Say it.', 'Tinglang. O‘qing. Gapiring.', 'Слушайте. Читайте. Говорите.'),
      body: t('Rehearse all four skills in a timed full mock, then revisit the exact part that held you back.', 'To‘rt ko‘nikmani vaqtli mockda sinang. Keyin qiynalgan qismingizga qayting.', 'Пройдите четыре части на время, затем вернитесь к самому трудному моменту.'),
      links: [
        [t('Listening with transcripts','Transkriptli Listening','Listening с транскриптом'), '/ielts/listening/tests'],
        [t('Reading with explanations','Izohli Reading','Reading с пояснениями'), '/ielts/reading/tests'],
        [t('Writing by IELTS criteria','IELTS mezonlari bilan Writing','Writing по критериям IELTS'),'/ielts/writing/tests'],
        [t('AI Speaking interview','AI bilan Speaking imtihoni','Устное интервью с ИИ'),'/ielts/speaking/tests'],
        [t('Full exam simulation','To‘liq sinov imtihoni','Полный пробный экзамен'),'/mock/ielts'],
      ],
    },
    {
      id: 'digital-sat', label: 'Digital SAT', icon: PenLine,
      title: t('Work through the hard ones.', 'Murakkab savollarni yeching.', 'Разберите сложные задачи.'),
      body: t('Practise the digital exam format with adaptive modules. Isolate a weak skill or take a full timed mock.', 'Adaptiv modullarda mashq qiling. Bir ko‘nikma ustida ishlang yoki vaqtli to‘liq mockni tanlang.', 'Тренируйтесь в адаптивных модулях. Выберите отдельный навык или пройдите полный тест на время.'),
      links: [
        [t('Digital SAT full mocks','Digital SAT to‘liq mocklari','Полные тесты Digital SAT'), '/mock/sat'],
        [t('Question bank','Savollar banki','Банк вопросов'),'/sat/question-bank'],
        [t('Hard questions','Murakkab savollar','Сложные задачи'),'/sat/hard-questions'],
        [t('SAT score calculator','SAT ball kalkulyatori','Калькулятор баллов SAT'),'/sat/calculator'],
      ],
    },
    {
      id: 'daily-english', label: t('Everyday English','Kundalik ingliz tili','Английский каждый день'), icon: MessageCircle,
      title: t('Find your English voice.', 'Inglizcha erkinroq gapiring.', 'Говорите свободнее.'),
      body: t('Shadow a speaker, pick up an expression from a podcast, or take a break and trade jokes with Nova in English.', 'Shadowing bilan talaffuzni mashq qiling, podkastdan yangi ibora o‘rganing yoki Nova bilan inglizcha hazillashing.', 'Повторяйте за диктором, находите выражения в подкастах или отдохните за шутками с Nova на английском.'),
      links: [
        ['Shadowing','/shadowing-lab'],[t('Podcasts & listening','Podkastlar','Подкасты'),'/podcast'],
        [t('Articles','Maqolalar','Статьи'),'/articles'],
        [t('5,000+ vocabulary entries','5 000+ lug‘at birligi','5 000+ словарных карточек'),'/vocabulary'],
        [t('Talk to Nova AI','Nova AI bilan suhbat','Разговор с Nova AI'),'/ai-tutor'],
      ],
    },
  ]
  const nextSteps = [
    {icon: Users, path:'/speaking-community', title:t('Speaking partners','Suhbatdoshlar','Собеседники'), body:t('Practise with people in the app.','Ilovada odamlar bilan gaplashing.','Общайтесь с людьми в приложении.')},
    {icon: BookOpen, path:'/learning-center', title:t('Group classes','Guruh darslari','Занятия в группе'), body:t('Keep assignments and class results together.','Topshiriqlar va sinf natijalarini birga ko‘ring.','Задания и результаты всего класса.')},
    {icon: GraduationCap, path:'/admission/universities', title:t('University requirements','Universitet talablari','Требования вузов'), body:t('Explore admission and language requirements.','Qabul va til talablarini ko‘ring.','Изучите условия поступления.')},
    {icon: ChartNoAxesCombined, path:'/profile', title:t('Your test history','Testlar tarixi','История результатов'), body:t('Reopen saved attempts and analyse your answers.','Saqlangan urinishlar va javoblarni tahlil qiling.','Открывайте завершённые тесты и разбирайте ответы.')},
    {icon: Compass, path:'/dashboard', title:t('Track your progress','O‘sishni kuzatish','Ваш прогресс'), body:t('Follow your weekly practice and targets.','Haftalik mashqlar va maqsadlarni kuzating.','Следите за практикой и целями на неделю.')},
    {icon: AudioLines, path:'/tools/ielts-band', title:t('IELTS band calculator','IELTS band kalkulyatori','Калькулятор IELTS'), body:t('Combine four skills into an overall band.','To‘rt ko‘nikma bo‘yicha umumiy bandni hisoblang.','Рассчитайте общий балл по четырём навыкам.')},
  ]
  return <section id="study-atlas" className="studio-atlas">
    <div className="studio-heading"><h2>{t('Choose your practice.','Mashqingizni tanlang.','Выберите практику.')}</h2>
      <p>{t('Start with one skill or sit the whole exam.','Bitta ko‘nikmadan boshlang yoki to‘liq imtihon topshiring.','Выберите один навык или пройдите весь экзамен.')}</p></div>
    <div className="studio-shelves">{groups.map(({id,label,title,body,links}) => <article className="studio-shelf" id={id} key={id}>
      <PracticeScene kind={id === 'ielts-practice' ? 'listening' : id === 'digital-sat' ? 'math' : 'conversation'} label={label}/>
      <div className="studio-shelf-content"><h3>{title}</h3><p>{body}</p>
      <ul>{links.map(([name,path]) => <li key={path}><Link to={path}>{name}<ArrowUpRight size={16}/></Link></li>)}</ul></div>
    </article>)}</div>
    <div className="studio-workspace" id="about"><h2>{t('Beyond the mock.','Mockdan tashqari.','После теста.')}</h2>
      <div>{nextSteps.map(({icon:Icon,path,title,body}) => <Link key={path} to={path}><Icon size={24}/><span><strong>{title}</strong><small>{body}</small></span><ArrowUpRight size={16}/></Link>)}</div>
      <p>{t('One account connects up to three devices. Use one active device at a time.', 'Bitta akkauntga uchtagacha qurilma ulang. Bir vaqtda bitta qurilmadan foydalaning.', 'Подключайте до трёх устройств. Одновременно можно пользоваться одним.')}</p>
    </div>
  </section>
}
