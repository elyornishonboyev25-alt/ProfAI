import { ArrowLeft, BookOpen, CheckCircle2, Clock3, Loader2, Mic, RotateCcw, ShieldCheck } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'
import './speaking-connection.css'

export default function SpeakingConnectionGate({ starting, error, onRetry, onCancel, onExit, onViewResults }: {
  starting: boolean
  error: string | null
  onRetry: () => void
  onCancel: () => void
  onExit: () => void
  onViewResults?: () => void
}) {
  const text = useBillingText()
  const { c } = useCopy()
  return <main className="speaking-connection">
    <header><button type="button" onClick={onExit}><ArrowLeft size={17} />{text('Exam overview', 'Imtihon sahifasi', 'Обзор экзамена')}</button><span>IELTS Speaking</span><span><Clock3 size={15} />11–14 min</span></header>
    <section className="speaking-connection-card" aria-labelledby="speaking-connection-title" aria-busy={starting}>
      <div className="speaking-connection-main">
        <span className="speaking-connection-icon">{starting ? <Loader2 size={30} className="speaking-connection-spinner" /> : <Mic size={30} />}</span>
        <p className="speaking-connection-label">{text('Speaking room', 'Speaking xonasi', 'Устная часть')}</p>
        <h1 id="speaking-connection-title">{starting ? text('Connecting your microphone', 'Mikrofon ulanmoqda', 'Подключаем микрофон') : text('Let’s check your microphone', 'Mikrofonni tekshiramiz', 'Проверим ваш микрофон')}</h1>
        <p role={error ? 'alert' : 'status'}>{error ? c(error) : starting ? text('Choose Allow in your browser’s microphone prompt. Your Speaking timer starts after the examiner’s instructions.', 'Brauzerning mikrofon so‘rovida Allow tugmasini bosing. Speaking vaqti imtihonchi ko‘rsatmasidan keyin boshlanadi.', 'Разрешите доступ к микрофону в браузере. Отсчёт Speaking начнётся после инструкций экзаменатора.') : text('Connect a microphone and allow access in the site settings near the address bar.', 'Mikrofonni ulang va manzil satri yonidagi sayt sozlamalarida ruxsat bering.', 'Подключите микрофон и разрешите доступ в настройках сайта рядом с адресной строкой.')}</p>
        <div className="speaking-connection-actions">
          {starting ? <button type="button" className="speaking-connection-secondary" onClick={onCancel}>{text('Cancel connection', 'Ulanishni bekor qilish', 'Отменить подключение')}</button> : <button type="button" className="speaking-connection-primary" onClick={onRetry}><RotateCcw size={17} />{text('Connect microphone', 'Mikrofonni ulash', 'Подключить микрофон')}</button>}
          {onViewResults && <button type="button" className="speaking-connection-secondary" onClick={onViewResults}><BookOpen size={17} />{text('View saved results', 'Saqlangan natijalar', 'Сохранённые результаты')}</button>}
        </div>
        <div className="speaking-connection-safety"><ShieldCheck size={19} /><p>{text('Your completed sections stay saved. You can return to Speaking later; your overall band appears when all four scores are ready.', 'Tugallangan bo‘limlaringiz saqlanadi. Speakingni keyin davom ettirishingiz mumkin; umumiy band to‘rtta ball tayyor bo‘lgach chiqadi.', 'Завершённые разделы сохранены. К Speaking можно вернуться позже; общий балл появится, когда будут готовы все четыре оценки.')}</p></div>
      </div>
      <aside aria-label={text('Speaking test structure', 'Speaking tuzilishi', 'Структура Speaking')}>
        <h2>{text('Your speaking session', 'Speaking sessiyangiz', 'Ваша устная сессия')}</h2>
        <ol><li><span>1</span><div><strong>{text('Interview', 'Suhbat', 'Интервью')}</strong><p>{text('Familiar topics · 4–5 minutes', 'Tanish mavzular · 4–5 daqiqa', 'Знакомые темы · 4–5 минут')}</p></div></li><li><span>2</span><div><strong>{text('Long turn', 'Mustaqil nutq', 'Монолог')}</strong><p>{text('1 minute to prepare, up to 2 minutes to speak', '1 daqiqa tayyorgarlik, 2 daqiqagacha nutq', '1 минута подготовки, до 2 минут ответа')}</p></div></li><li><span>3</span><div><strong>{text('Discussion', 'Muhokama', 'Обсуждение')}</strong><p>{text('Explore the topic · 4–5 minutes', 'Mavzuni muhokama qilish · 4–5 daqiqa', 'Обсуждение темы · 4–5 минут')}</p></div></li></ol>
        <p className="speaking-connection-note"><CheckCircle2 size={17} />{text('AI practice with IELTS criteria', 'IELTS mezonlari asosida AI mashqi', 'Практика с ИИ по критериям IELTS')}</p>
      </aside>
    </section>
  </main>
}
