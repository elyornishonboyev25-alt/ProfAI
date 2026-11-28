import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
﻿import { memo, useMemo } from 'react'
import { ChevronLeftIcon, ChevronRightIcon, FlagIcon } from '@heroicons/react/24/outline'

export interface SectionMeta {
    id: string
    title: string
    partNumber: number
    startIndex: number
    questionCount: number
    questionIds: string[]
    questionNumbers: number[]
}

interface QuestionNavigationProps {
    sections: SectionMeta[]
    currentSectionIndex: number
    currentQuestionIndex: number
    answers: Record<string, any>
    onNavigate: (index: number) => void
    onSectionChange: (index: number) => void
    onFlag?: (index: number) => void
    flagged?: number[]
}

function isAnsweredValue(value: any): boolean {
    if (value === undefined || value === null || value === '') return false
    if (Array.isArray(value)) return countFilledArrayItems(value) > 0
    return true
}

function countFilledArrayItems(values: any[]): number {
    return values.filter((entry) => String(entry ?? '').trim().length > 0).length
}

const QuestionNavigation = memo(function QuestionNavigation({
    sections,
    currentSectionIndex,
    currentQuestionIndex,
    answers,
    onNavigate,
    onSectionChange,
    onFlag,
    flagged = []
}: QuestionNavigationProps) {
  const { c: uiCopy } = useCopy()

    const totalQuestions = useMemo(() =>
        sections.reduce((acc, section) => acc + section.questionCount, 0),
        [sections])

    return (
        <div className="ielts-question-navigation border-t border-ivy-100 bg-white p-3">
            <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 md:flex-row">
                <div className="mask-linear-fade no-scrollbar flex w-full flex-1 items-center gap-3 overflow-x-auto overflow-y-hidden pb-1">
                    {sections.map((section, idx) => {
                        const isActive = idx === currentSectionIndex
                        const sectionStart = section.startIndex
                        const sectionEnd = section.startIndex + section.questionCount
                        const flaggedInSection = flagged.filter((entry) => entry >= sectionStart && entry < sectionEnd).length

                        const slotFrequency = new Map<string, number>()
                        section.questionIds.forEach((questionId) => {
                            slotFrequency.set(questionId, (slotFrequency.get(questionId) ?? 0) + 1)
                        })

                        let answeredInSection = 0
                        slotFrequency.forEach((slotCount, questionId) => {
                            const answer = answers[questionId]
                            if (Array.isArray(answer)) {
                                answeredInSection += Math.min(slotCount, countFilledArrayItems(answer))
                                return
                            }
                            if (isAnsweredValue(answer)) {
                                answeredInSection += slotCount
                            }
                        })

                        return (
                            <div
                                key={section.id}
                                className={`
                                    flex shrink-0 cursor-pointer items-center overflow-hidden rounded-xl border transition-all duration-300 ease-in-out
                                    ${isActive
                                        ? 'flex-grow border-ivy-400 bg-white shadow-[0_10px_22px_rgb(var(--ivy-primary-600-rgb)/0.12)] ring-1 ring-ivy-500/20'
                                        : 'w-auto border-ivy-100 text-slate-500 hover:bg-ivy-50/60'}
                                `}
                                onClick={() => !isActive && onSectionChange(idx)}
                            >
                                <button type="button" aria-label={uiCopy("Go to Part {{value1}}", { value1: String(section.partNumber) })} aria-pressed={isActive} onClick={event => { event.stopPropagation(); onSectionChange(idx) }} className={`flex items-center gap-2 whitespace-nowrap px-4 py-2.5 ${isActive ? 'border-r border-ivy-100 bg-ivy-50/50' : ''}`}>
                                    <span className={`text-sm font-bold ${isActive ? 'text-slate-900' : 'text-slate-500'}`}>
                                        <UiText text={"Part"} /> <UiText text={section.partNumber} />
                                    </span>
                                    <span className="text-xs font-medium text-slate-400">
                                        {isActive ? ':' : <UiText text={"| {{value1}} of {{value2}} solved"} values={{ value1: String(answeredInSection), value2: String(section.questionCount) }} />}
                                    </span>
                                    {flaggedInSection > 0 ? (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-amber-700">
                                            <FlagIcon className="h-3 w-3" />
                                            {flaggedInSection}
                                        </span>
                                    ) : null}
                                </button>

                                {isActive && (
                                    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overflow-y-hidden p-2">
                                        {section.questionIds.map((questionId, localIndex) => {
                                            const globalIndex = section.startIndex + localIndex
                                            const slotCount = slotFrequency.get(questionId) ?? 1
                                            const answer = answers[questionId]
                                            const answeredSlots = Array.isArray(answer)
                                                ? Math.min(slotCount, countFilledArrayItems(answer))
                                                : isAnsweredValue(answer)
                                                    ? slotCount
                                                    : 0
                                            const slotPosition = section.questionIds
                                                .slice(0, localIndex + 1)
                                                .filter((entry) => entry === questionId).length
                                            const isAnswered = slotPosition <= answeredSlots
                                            const isCurrent = currentQuestionIndex === globalIndex
                                            const isFlagged = flagged.includes(globalIndex)
                                            const questionNumber = section.questionNumbers[localIndex] ?? (globalIndex + 1)

                                            return (
                                                <button type="button"
                                                    key={`${questionId}-${localIndex}`}
                                                    aria-label={uiCopy("Question {{value1}}{{value2}}{{value3}}", { value1: String(questionNumber), value2: String(isAnswered ? ', answered' : ', unanswered'), value3: String(isFlagged ? ', bookmarked' : '') })}
                                                    aria-current={isCurrent ? 'step' : undefined}
                                                    onClick={(event) => {
                                                        event.stopPropagation()
                                                        onNavigate(globalIndex)
                                                    }}
                                                    className={`
                                                        relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold transition-all
                                                        ${isCurrent
                                                            ? 'z-10 border-ivy-600 bg-ivy-600 text-white'
                                                            : isAnswered
                                                                ? 'border-ivy-200 bg-ivy-50 text-ivy-600'
                                                                : 'border-ivy-100 bg-white text-slate-500 hover:border-ivy-300'}
                                                    `}
                                                >
                                                    {questionNumber}
                                                    {isFlagged && (
                                                        <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border-2 border-white bg-amber-500" />
                                                    )}
                                                </button>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>

                <div className="flex shrink-0 items-center gap-2 border-l border-ivy-100 pl-4">
                    {onFlag && (
                        <button type="button"
                            onClick={() => onFlag(currentQuestionIndex)}
                            className={`flex h-9 w-9 items-center justify-center rounded-lg border shadow-sm transition-colors ${flagged.includes(currentQuestionIndex)
                                ? 'border-amber-200 bg-amber-50 text-amber-600'
                                : 'border-ivy-100 bg-white text-slate-400 hover:bg-ivy-50 hover:text-ivy-500'
                                }`}
                            title={uiCopy("Flag Question")}
                            aria-label={uiCopy("Bookmark current question")}
                            aria-pressed={flagged.includes(currentQuestionIndex)}
                        >
                            <FlagIcon className="h-4 w-4" />
                        </button>
                    )}

                    <button type="button"
                        onClick={() => onNavigate(Math.max(0, currentQuestionIndex - 1))}
                        disabled={currentQuestionIndex === 0}
                        aria-label={uiCopy("Previous question")}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-ivy-100 bg-white text-slate-600 shadow-sm hover:bg-ivy-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <ChevronLeftIcon className="h-4 w-4" />
                    </button>

                    <button type="button"
                        onClick={() => onNavigate(Math.min(totalQuestions - 1, currentQuestionIndex + 1))}
                        disabled={currentQuestionIndex >= totalQuestions - 1}
                        aria-label={uiCopy("Next question")}
                        className="flex h-9 items-center gap-1 rounded-lg bg-gradient-to-r from-ivy-600 to-ivy-600 px-4 text-sm font-semibold text-white shadow-[0_10px_20px_rgb(var(--ivy-primary-600-rgb)/0.3)] transition-colors hover:from-ivy-500 hover:to-ivy-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <span><UiText text={"Next"} /></span>
                        <ChevronRightIcon className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </div>
    )
})

export default QuestionNavigation

