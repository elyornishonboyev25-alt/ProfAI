import { BrandLogo } from '../brand/BrandLogo'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { BookOpenText, Headphones, LoaderCircle, Mic, PenLine, Play } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import '@/styles/ielts-ready-overlay.css'

type Module = 'Listening' | 'Reading' | 'Writing' | 'Speaking'
type Props = {
  module: Module
  title: string
  practice?: boolean
  timed?: boolean
  onStart: () => void | Promise<unknown>
  onExit?: () => void
  error?: string | null
  pending?: boolean
  onCancel?: () => void
  onViewResults?: () => void
}

const copy = {
  en: {
    Listening: ['You will listen to the original recording and answer the questions.', 'In practice, you can pause, seek and repeat a passage.', 'During the exam, the recording plays continuously.'],
    Reading: ['Read the passages and answer the questions.', 'Your selected time limit begins when you press Start.', 'Your exam time begins when you press Start.'],
    Writing: ['Read the task carefully, then write your response.', 'Your selected time limit begins when you press Start.', 'Your exam time begins when you press Start.'],
    Speaking: ['Get comfortable and check that your microphone is ready.', 'Start when you are ready to practise speaking.', 'The examiner session begins after you press Start.'],
    play: 'Play', start: 'Start', continuePlay: 'To begin, click Play.', continueStart: 'To begin, click Start.', back: 'Back to tests', wait: 'Starting…', failed: 'The test could not start. Please try again.', untimed: 'Take your time. This practice has no time limit.',
    cancel: 'Cancel connection', results: 'View saved results', allowMic: 'Choose Allow in your browser’s microphone prompt to continue.',
  },
  uz: {
    Listening: ['Original audioni tinglab, savollarga javob berasiz.', 'Mashqda audioni to‘xtatish, kerakli joyga o‘tish va takrorlash mumkin.', 'Imtihonda audio uzluksiz ijro etiladi.'],
    Reading: ['Matnlarni diqqat bilan o‘qing va savollarga javob bering.', 'Tanlangan vaqt Start tugmasini bosganingizda boshlanadi.', 'Imtihon vaqti Start tugmasini bosganingizda boshlanadi.'],
    Writing: ['Topshiriqni diqqat bilan o‘qib, javobingizni yozing.', 'Tanlangan vaqt Start tugmasini bosganingizda boshlanadi.', 'Imtihon vaqti Start tugmasini bosganingizda boshlanadi.'],
    Speaking: ['Qulay joylashib, mikrofoningiz tayyorligini tekshiring.', 'Gapirishni mashq qilishga tayyor bo‘lganda boshlang.', 'Imtihon oluvchi bilan suhbat Start bosilgandan keyin boshlanadi.'],
    play: 'Play', start: 'Start', continuePlay: 'Boshlash uchun Play tugmasini bosing.', continueStart: 'Boshlash uchun Start tugmasini bosing.', back: 'Testlarga qaytish', wait: 'Boshlanmoqda…', failed: 'Testni boshlab bo‘lmadi. Qayta urinib ko‘ring.', untimed: 'Shoshilmasdan ishlang. Bu mashqda vaqt chegarasi yo‘q.',
    cancel: 'Ulanishni bekor qilish', results: 'Saqlangan natijalar', allowMic: 'Davom etish uchun brauzerning mikrofon so‘rovida Allow tugmasini bosing.',
  },
  ru: {
    Listening: ['Прослушайте оригинальную запись и ответьте на вопросы.', 'В практике можно делать паузу, перематывать и повторять фрагмент.', 'Во время экзамена запись воспроизводится непрерывно.'],
    Reading: ['Внимательно прочитайте тексты и ответьте на вопросы.', 'Выбранное время начнётся после нажатия Start.', 'Экзаменационное время начнётся после нажатия Start.'],
    Writing: ['Внимательно прочитайте задание и напишите ответ.', 'Выбранное время начнётся после нажатия Start.', 'Экзаменационное время начнётся после нажатия Start.'],
    Speaking: ['Устройтесь удобно и проверьте готовность микрофона.', 'Начните, когда будете готовы практиковать речь.', 'Сессия с экзаменатором начнётся после нажатия Start.'],
    play: 'Play', start: 'Start', continuePlay: 'Чтобы начать, нажмите Play.', continueStart: 'Чтобы начать, нажмите Start.', back: 'К тестам', wait: 'Запуск…', failed: 'Не удалось начать тест. Попробуйте ещё раз.', untimed: 'Не спешите. В этой практике нет ограничения по времени.',
    cancel: 'Отменить подключение', results: 'Сохранённые результаты', allowMic: 'Чтобы продолжить, разрешите доступ к микрофону в браузере.',
  },
}

/** A user gesture is the only action that starts a new attempt. */
export default function IeltsReadyOverlay({ module, title, practice = false, timed, onStart, onExit, error, pending = false, onCancel, onViewResults }: Props) {
  const { language } = useCopy()
  const text = copy[language.startsWith('uz') ? 'uz' : language.startsWith('ru') ? 'ru' : 'en']
  const root = useRef<HTMLDivElement>(null)
  const action = useRef<HTMLButtonElement>(null)
  const starting = useRef(false)
  const mounted = useRef(true)
  const description = useId()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const Icon = { Listening: Headphones, Reading: BookOpenText, Writing: PenLine, Speaking: Mic }[module]
  const listening = module === 'Listening'
  useLayoutEffect(() => {
    mounted.current = true
    const previous = document.activeElement as HTMLElement | null
    const hidden: Element[] = []
    let branch: Element | null = root.current
    while (branch?.parentElement && branch !== document.body) {
      for (const sibling of Array.from(branch.parentElement.children)) {
        if (sibling !== branch && !sibling.hasAttribute('inert')) { sibling.setAttribute('inert', ''); hidden.push(sibling) }
      }
      branch = branch.parentElement
    }
    action.current?.focus({ preventScroll: true })
    const keyboard = (event: KeyboardEvent) => {
      // Exit confirmations and other foreground dialogs own their keyboard focus.
      const foreground = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).some(dialog => dialog !== root.current && !root.current?.contains(dialog) && !dialog.closest('[inert]') && dialog.getAttribute('aria-hidden') !== 'true')
      if (foreground) return
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation() }
      if (event.key !== 'Tab') return
      const buttons = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])
      const first = buttons[0], last = buttons[buttons.length - 1]
      if (event.shiftKey && (document.activeElement === first || !root.current?.contains(document.activeElement))) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !root.current?.contains(document.activeElement))) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keyboard, true)
    return () => {
      mounted.current = false
      document.removeEventListener('keydown', keyboard, true)
      for (const sibling of hidden) sibling.removeAttribute('inert')
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  const begin = async () => {
    if (starting.current || pending) return
    starting.current = true
    setBusy(true); setFailure(null)
    try { await onStart() } catch { if (mounted.current) setFailure(text.failed) }
    finally { starting.current = false; if (mounted.current) setBusy(false) }
  }
  return <div ref={root} className="ielts-ready" role="dialog" aria-modal="true" aria-label={`${listening ? text.play : text.start} ${module}`} aria-describedby={description} data-ielts-ready={module}>
    <div className="ielts-ready__content">
      <BrandLogo height={46} /><div className="ielts-ready__identity"><span>{module}</span><p>{title}</p></div>
      <div className="ready-chips"><span>{module}</span><span>{practice ? 'Practice' : 'Simulation'}</span></div>
      <Icon className="ielts-ready__icon"  strokeWidth={1.7} aria-hidden="true" />
      <div id={description} className="ielts-ready__instructions"><p>{text[module][0]}</p><p>{timed === false && (module === 'Reading' || module === 'Writing') ? text.untimed : text[module][practice ? 1 : 2]}</p></div>
      <p className="ielts-ready__prompt">{listening ? text.continuePlay : text.continueStart}</p>
      <button ref={action} type="button" className="ielts-ready__start" onClick={() => void begin()} disabled={busy || pending} aria-busy={busy || pending}>
        {busy || pending ? <LoaderCircle size={23} className="ielts-ready__spinner" aria-hidden="true" /> : <Play size={23} fill="currentColor" aria-hidden="true" />}
        {busy || pending ? text.wait : listening ? text.play : text.start}
      </button>
      {(error || failure) && <p className="ielts-ready__error" role="alert">{error || failure}</p>}
      {pending && module === 'Speaking' && <p className="ielts-ready__permission" role="status">{text.allowMic}</p>}
      {pending && onCancel && <button type="button" className="ielts-ready__back" onClick={onCancel}>{text.cancel}</button>}
      {onViewResults && <button type="button" className="ielts-ready__back" onClick={onViewResults}>{text.results}</button>}
      {onExit && <button type="button" className="ielts-ready__back" onClick={onExit}>{text.back}</button>}
    </div>
  </div>
}
