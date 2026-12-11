import { AlertCircle, ArrowLeft, PenLine, RotateCcw } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { useWritingReviewShell } from '@/hooks/useWritingReviewShell'
import type { WritingTask } from '@/data/writingTestData'
import WorkspaceToolbar from '@/components/layout/WorkspaceToolbar'
import SubmittedWritingAnswers from '@/components/ielts/SubmittedWritingAnswers'
import './writing-review.css'

export default function WritingSubmissionFailure({ title, error, tasks, answers, onRetry, onEdit, onExit }: {
  title: string; error: string; tasks: WritingTask[]; answers: Record<string, string>; onRetry: () => void; onEdit: () => void; onExit: () => void
}) {
  useWritingReviewShell()
  const { language } = useCopy()
  const t = (en: string, uz: string, ru: string) => language.startsWith('uz') ? uz : language.startsWith('ru') ? ru : en
  return <section className="writing-review-page">
    <div className="wr-topbar"><div className="wr-breadcrumbs"><button type="button" className="wr-icon-button" onClick={onExit} aria-label={t('Back to Tests', 'Testlarga qaytish', 'Назад к тестам')}><ArrowLeft size={19} /></button><span>IELTS / Writing</span><strong>{title}</strong></div><WorkspaceToolbar /></div>
    <div className="wr-page-content">
      <section className="wr-failure wr-glass" role="alert"><span className="wr-document-icon"><AlertCircle size={28} /></span><div><h1>{t('Evaluation failed', 'Tekshiruv yakunlanmadi', 'Проверка не завершена')}</h1><p>{error}</p><div className="wr-failure-actions"><button type="button" className="wr-primary" onClick={onRetry}><RotateCcw size={16} />{t('Retry Evaluation', 'Qayta tekshirish', 'Повторить проверку')}</button><button type="button" className="wr-secondary" onClick={onEdit}><PenLine size={16} />{t('Back to Editing', 'Tahrirlashga qaytish', 'Вернуться к редактированию')}</button></div></div></section>
      <SubmittedWritingAnswers tasks={tasks} answers={answers} />
    </div>
  </section>
}
