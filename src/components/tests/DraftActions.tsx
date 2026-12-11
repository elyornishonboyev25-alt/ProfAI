import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MoreHorizontal, RotateCcw, Trash2 } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useBillingText } from '@/features/billing/copy'
import { discardInProcessAttempt, type InProcessAttempt } from '@/utils/inProcessAttempts'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import '@/styles/draft-actions.css'

export default function DraftActions({ attempt, restartOnly = false }: { attempt: InProcessAttempt; restartOnly?: boolean }) {
  const owner = useAuthStore(state => state.user?.id ?? 'guest')
  const navigate = useNavigate()
  const text = useBillingText()
  const menu = useRef<HTMLDetailsElement>(null)
  const [pending, setPending] = useState<{ owner: string; restart: boolean } | null>(null)
  const restart = text('Start again', 'Boshidan boshlash', 'Начать заново')
  const remove = text('Remove progress', 'Jarayonni olib tashlash', 'Удалить прогресс')
  const choose = (restart: boolean) => { if (menu.current) menu.current.open = false; setPending({ owner, restart }) }
  return <>
    {restartOnly ? <button type="button" className="in-process-delete" aria-label={`${restart}: ${attempt.title}`} title={restart} onClick={() => choose(true)}><RotateCcw size={16} /></button>
      : <details className="draft-actions" ref={menu} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }} onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus() } }}>
        <summary aria-label={`${text('Saved test options', 'Saqlangan test amallari', 'Сохранённый тест')}: ${attempt.title}`}><MoreHorizontal size={20} /></summary>
        <div className="draft-actions-menu"><button type="button" onClick={() => choose(true)}><RotateCcw size={16} />{restart}</button><button type="button" onClick={() => choose(false)}><Trash2 size={16} />{remove}</button></div>
      </details>}
    <ConfirmDialog open={pending?.owner === owner} title={pending?.restart ? text('Start this test again?', 'Test boshidan boshlansinmi?', 'Начать тест заново?') : text('Remove saved progress?', 'Saqlangan jarayon olib tashlansinmi?', 'Удалить прогресс?')}
      description={`${attempt.title}. ${text('This clears the unfinished answers and notes. Completed results stay in My Results.', 'Tugallanmagan javoblar va qaydlar o‘chadi. Tugallangan natijalar My Results bo‘limida saqlanadi.', 'Незавершённые ответы и заметки будут удалены. Завершённые результаты останутся в My Results.')}`}
      confirmLabel={pending?.restart ? restart : remove} destructive onClose={() => setPending(null)} onConfirm={async () => {
        if (!pending || pending.owner !== (useAuthStore.getState().user?.id ?? 'guest')) return
        await discardInProcessAttempt(owner, attempt)
        if (pending.restart) {
          const path = attempt.mockId ? `/mock/ielts/${attempt.mockId}`
            : attempt.bankId ? '/sat/question-bank'
              : attempt.satId ? attempt.pathname.replace('/sat/mock/', '/mock/sat/').replace('/run', '') + (attempt.search ?? '')
                : attempt.pathname + (attempt.search ?? '')
          navigate(path, { state: { ...(attempt.state as object ?? {}), resumeIntent: false } })
        }
        setPending(null)
      }} />
  </>
}
