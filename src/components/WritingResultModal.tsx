import WritingReviewWorkbench from '@/components/writing/WritingReviewWorkbench'
import UiText from '@/components/common/UiText'

import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { X, Sparkles } from 'lucide-react'
import type { WritingAnalysisEntry } from '@/utils/writingAnalysisStorage'
import { getWritingTaskById } from '@/data/writingTestData'
import WritingSourceVisual from '@/components/writing/WritingSourceVisual'

export default function WritingResultModal({
  entry,
  onClose,
}: {
  entry: WritingAnalysisEntry
  onClose: () => void
}) {
  const task = entry.taskSnapshot ?? getWritingTaskById(entry.testId)
  const bandColor = (b: number) =>
    b >= 7 ? 'from-emerald-500 to-green-600' : b >= 5.5 ? 'from-amber-500 to-orange-500' : 'from-red-500 to-rose-600'

  const modal = (
    <div className="fixed inset-0 z-[260] bg-slate-950/55 px-4 py-6 overflow-y-auto" onClick={onClose}>
      <div className="flex min-h-full items-start justify-center">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-3xl rounded-[1.8rem] border border-ivy-200/85 bg-white shadow-[0_34px_80px_rgba(15,23,42,0.32)] overflow-hidden"
        >
          {/* Header */}
          <div className="relative border-b border-slate-100 px-6 py-4">
            <div className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${bandColor(entry.overallBand)}`} />
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-ivy-200 bg-ivy-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-ivy-700">
                  <Sparkles className="h-3 w-3" />
                  {entry.taskType === 'task1' ? 'Task 1' : 'Task 2'} <UiText text={"· Writing review"} />
                </div>
                <h3 className="mt-1.5 text-xl font-black text-slate-900">{entry.testTitle}</h3>
                {entry.fullTest ? <p className="mt-1 text-xs font-semibold text-ivy-700"><UiText text={"Full test estimated band"} /> {entry.fullTest.overallBand.toFixed(1)} <UiText text={"· Task 2 weighted twice"} /></p> : null}
                <p className="text-xs text-slate-500">
                  {new Date(entry.savedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  {' · '}{entry.wordCount} <UiText text={"words"} />
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-ivy-100 bg-white p-2 text-slate-500 hover:bg-ivy-50 hover:text-ivy-700 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="max-h-[70vh] overflow-y-auto px-6 py-5 space-y-5">
            <WritingReviewWorkbench evaluation={entry} original={entry.studentResponse} />
            <WritingSourceVisual task={task} allVisuals />


          </div>
        </motion.div>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal
}
