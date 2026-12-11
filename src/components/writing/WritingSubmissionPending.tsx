import { ArrowLeft, Check, CloudUpload, FilePenLine, LoaderCircle, RefreshCw } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { useWritingReviewShell } from '@/hooks/useWritingReviewShell'
import WorkspaceToolbar from '@/components/layout/WorkspaceToolbar'
import type { WritingProgress } from '@/services/writingSubmissionClient'
import './writing-review.css'

export default function WritingSubmissionPending({ progress, onLeave, title = 'Writing' }: { progress: WritingProgress; onLeave: () => void; title?: string }) {
  useWritingReviewShell()
  const { language } = useCopy()
  const t = (en: string, uz: string, ru: string) => language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  const processing = progress.stage === 'processing'
  const reconnecting = progress.stage === 'reconnecting'
  const heading = reconnecting ? t('Restoring your connection', 'Aloqa tiklanmoqda', 'Восстанавливаем соединение')
    : processing ? t('Reviewing your Writing', 'Writing javobingiz tekshirilmoqda', 'Проверяем ваш Writing')
    : progress.saved ? t('Your Writing is safely saved', 'Writing javobingiz saqlandi', 'Ваш Writing сохранён')
    : t('Saving your Writing', 'Writing javobingiz saqlanmoqda', 'Сохраняем ваш Writing')
  const description = reconnecting
    ? progress.saved ? t('Reconnecting automatically. Your original answer is safely saved.', 'Aloqa avtomatik tiklanmoqda. Asl javobingiz saqlangan.', 'Восстанавливаем соединение. Ваш исходный ответ сохранён.')
      : t('Keep this page open until your submission is confirmed.', 'Saqlash tasdiqlanguncha sahifani ochiq qoldiring.', 'Дождитесь подтверждения отправки на этой странице.')
    : processing ? t('We’re checking your response. Your original answer is safely saved.', 'Javobingiz tekshirilmoqda. Asl matningiz saqlangan.', 'Проверяем ваш ответ. Исходный текст сохранён.')
    : progress.saved ? t('Assessment is queued and will continue automatically. You can return to this test to see the result.', 'Tekshiruv navbatda va avtomatik davom etadi. Natijani ko‘rish uchun shu testga qaytishingiz mumkin.', 'Проверка в очереди и продолжится автоматически. Вернитесь к тесту, чтобы увидеть результат.')
    : t('Your original answer is being submitted securely.', 'Asl javobingiz xavfsiz yuborilmoqda.', 'Отправляем ваш исходный ответ.')
  const stages = [
    { label: progress.saved ? t('Answer saved', 'Javob saqlandi', 'Ответ сохранён') : t('Saving your answer', 'Javob saqlanmoqda', 'Сохраняем ответ'), done: progress.saved, active: !progress.saved },
    { label: processing ? t('Checking your response', 'Javob tekshirilmoqda', 'Проверяем ответ') : reconnecting ? t('Reconnecting', 'Aloqa tiklanmoqda', 'Восстанавливаем связь') : t('Waiting for assessment', 'Tekshiruv navbatida', 'Ожидаем проверку'), done: false, active: progress.saved },
    { label: t('Preparing result', 'Natija tayyorlanadi', 'Подготовка результата'), done: false, active: false },
  ]
  return <section className="writing-review-page wr-pending-page">
    <div className="wr-topbar"><div className="wr-breadcrumbs"><button type="button" className="wr-icon-button" disabled={!progress.saved} onClick={onLeave} aria-label={t('Return to tests', 'Testlarga qaytish', 'Вернуться к тестам')}><ArrowLeft size={19} /></button><span>IELTS</span><span aria-hidden="true">/</span><span>Writing</span><span aria-hidden="true">/</span><strong>{title}</strong></div><WorkspaceToolbar /></div>
    <div className="wr-page-content wr-pending-content">
      <section className="wr-pending-card wr-glass" role="status" aria-live="polite" aria-atomic="true">
        <header><span className="wr-document-icon"><FilePenLine size={31} strokeWidth={1.5} /></span><div><p className="wr-pending-test">{title}</p><h1>{heading}</h1><p>{description}</p></div></header>
        <ol className="wr-progress-stages">{stages.map((stage, index) => <li key={index} className={stage.active ? 'wr-step-active' : stage.done ? 'wr-step-complete' : undefined} data-active={stage.active || undefined} data-done={stage.done || undefined} aria-current={stage.active ? 'step' : undefined}>
          <span className="wr-progress-node" aria-hidden="true">{stage.done ? <Check size={19} /> : stage.active ? reconnecting ? <RefreshCw size={18} className="wr-spin" /> : index === 0 ? <CloudUpload size={18} /> : <LoaderCircle size={21} className="wr-spin" /> : <span />}</span><span>{stage.label}</span>
        </li>)}</ol>
        {progress.saved && <button type="button" className="wr-secondary" onClick={onLeave}>{t('Return to tests', 'Testlarga qaytish', 'Вернуться к тестам')}<ArrowLeft size={16} /></button>}
      </section>
    </div>
  </section>
}
