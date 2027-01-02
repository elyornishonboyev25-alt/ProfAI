import { emphasizeAnswerLimits } from '@/utils/examInstructions'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DOMPurify from 'dompurify'
import type { Question } from '@/types/ieltsTypes'
import { formatCorrectAnswer } from '@/utils/readingReview'
import SourceListeningMap, { sourceListeningMapFor, type SourceMap } from './SourceListeningMap'
import SourceReadingDiagram, { sourceReadingDiagramNumbers } from './SourceReadingDiagram'
import CambridgeSourcePanel from './CambridgeSourcePanel'
import '@/styles/ielts-source-paper.css'

type Props = {
  renderReview?: (question: Question) => React.ReactNode
  html: string
  questions: Question[]
  answers: Record<string, unknown>
  onAnswer: (id: string, value: string | string[]) => void
  onQuestionFocus?: (id: string) => void
  flaggedQuestionIds?: ReadonlySet<string>
  onFlagQuestion?: (id: string) => void
  review?: boolean
  showCorrectAnswers?: boolean
  reviewQuestions?: Map<string, { status: 'correct' | 'incorrect' | 'skipped'; correctAnswer: string | string[] }>
}

export function sanitizeSourcePaper(html: string) {
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'button', 'audio', 'video', 'link', 'style'],
    FORBID_ATTR: ['autofocus', 'form', 'formaction', 'srcset', 'style'],
  })
}

// Convert contiguous source prompts with identical choice sets without
// rewriting prompts, saved answer IDs or the surrounding instructions.
function buildChoiceTables(fragment: DocumentFragment) {
  const choices = (row: Element) => {
    const select = row.querySelector<HTMLSelectElement>('select[data-source-question]')
    if (!select || select.hasAttribute('data-source-answer-index')) return []
    return Array.from(select.options, option => option.value).filter(Boolean)
  }
  for (const first of fragment.querySelectorAll<HTMLElement>('.help-select-row,.tfng-row')) {
    if (!fragment.contains(first)) continue
    const labels = choices(first)
    if (!labels.length || !labels.every(value => /^(?:[a-z]|[ivx]+|true|false|not given|yes|no)$/i.test(value))) continue
    if (labels.some(label => /^(YES|TRUE|NOT GIVEN)$/i.test(label))) {
      const select = first.querySelector<HTMLSelectElement>('select[data-source-question]')!
      const options = document.createElement('div')
      options.className = 'truth-options'
      for (const value of labels) {
        const label = document.createElement('label')
        const input = document.createElement('input')
        input.type = 'radio'
        input.name = 'truth-' + select.dataset.sourceQuestion
        input.value = value
        input.dataset.sourceQuestion = select.dataset.sourceQuestion
        label.append(input, value)
        options.append(label)
      }
      select.replaceWith(options)
      continue
    }
    const table = document.createElement('table')
    table.className = 'choice-matrix'
    const head = table.createTHead().insertRow()
    for (const value of ['', ...labels]) {
      const th = document.createElement('th')
      th.scope = 'col'
      th.textContent = value
      head.append(th)
    }
    const body = table.createTBody()
    first.before(table)
    let prompt: Element | null = first
    while (prompt?.matches('.help-select-row,.tfng-row') && choices(prompt).join('|') === labels.join('|')) {
      const next: Element | null = prompt.nextElementSibling
      const select = prompt.querySelector<HTMLSelectElement>('select[data-source-question]')!
      const id = select.dataset.sourceQuestion!
      const row = body.insertRow()
      const cell = row.insertCell()
      select.remove()
      cell.append(...prompt.childNodes)
      prompt.remove()
      for (const value of labels) {
        const label = document.createElement('label')
        const input = document.createElement('input')
        input.type = 'radio'
        input.name = 'choice-' + id
        input.value = value
        input.dataset.sourceQuestion = id
        label.append(input)
        row.insertCell().append(label)
      }
      prompt = next
    }
  }
}

/** Preserve the source copy and tables while giving controls the shared exam presentation. */
function prepareSourcePaper(html: string, questions: Question[]) {
  const template = document.createElement('template')
  template.innerHTML = sanitizeSourcePaper(html)
  const fragment = template.content
  emphasizeAnswerLimits(fragment)
  for (const row of fragment.querySelectorAll('.mc-question,.tfng-row,.help-select-row,.source-line')) {
    const number = row.querySelector('b,strong')
    if (number && /^\s*\d+(?:\s*[-\u2013]\s*\d+)?[.)]?\s*$/.test(number.textContent ?? '')) number.classList.add('exam-question-number')
  }
  const maps: { key: string; map: SourceMap; alt: string }[] = []
  const readingDiagrams: string[] = []
  for (const placeholder of fragment.querySelectorAll<HTMLElement>('[data-source-reading-diagram]')) {
    const key = placeholder.dataset.sourceReadingDiagram!
    if (sourceReadingDiagramNumbers(key)) readingDiagrams.push(key)
  }
  for (const image of fragment.querySelectorAll<HTMLImageElement>('img')) {
    const map = sourceListeningMapFor(image.getAttribute('src') ?? '')
    if (!map || maps.some(item => item.map.id === map.id)) continue
    const key = `${map.id}-${maps.length}`
    const mount = document.createElement('div')
    mount.dataset.sourceMapHost = key
    const wrapper = image.closest('.task-img-wrap') ?? image
    wrapper.replaceWith(mount)
    maps.push({ key, map, alt: image.alt })
    for (const question of questions.filter(item => map.numbers.includes(item.number))) {
      const control = [...fragment.querySelectorAll<HTMLElement>('[data-source-question]')].find(item => item.dataset.sourceQuestion === question.id)
      if (!control) continue
      const row = control.closest<HTMLElement>('.help-select-row,.source-line,li,tr,p')
      if (row) {
        // Keep the source text leaves for older saved annotation offsets, with
        // no second set of answer controls or navigation anchors below the map.
        row.hidden = true
        row.setAttribute('aria-hidden', 'true')
        row.classList.add('source-map-legacy-row')
        if (map.kind === 'words') row.closest('.notes-block')?.classList.add('source-map-review-list')
        const answer = document.createElement('span')
        answer.textContent = control.textContent
        control.replaceWith(answer)
      } else control.remove()
    }
  }
  buildChoiceTables(fragment)
  const seen = new Set<string>()
  for (const control of fragment.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-source-question]')) {
    control.classList.add('source-answer-control')
    control.setAttribute('autocomplete', 'off')
    control.setAttribute('spellcheck', 'false')
    const id = control.dataset.sourceQuestion!
    const row = control.closest<HTMLElement>('.mc-question,.tfng-row,.help-select-row,.source-line,tr,li,p')
    row?.setAttribute('data-source-row', id)
    if (seen.has(id)) continue
    seen.add(id)
    control.id = `question-card-${id}`
    const host = document.createElement('span')
    host.dataset.reviewMount = id
    host.dataset.annotationIgnore = 'true'
    const parent = row?.matches('tr') ? row.querySelector('td') : row
    if (parent) parent.append(host)
    else control.after(host)
  }
  for (const table of fragment.querySelectorAll('table')) {
    const scroll = document.createElement('div')
    scroll.className = 'source-table-scroll'
    scroll.tabIndex = 0
    scroll.setAttribute('aria-label', 'Questions table. Scroll horizontally on small screens.')
    table.replaceWith(scroll)
    scroll.append(table)
  }
  return { html: template.innerHTML, maps, readingDiagrams }
}

/** Keeps source tables, wording and original images while using ProfAI's answer state. */
export default function SourceQuestionLayout({ renderReview, html, questions, answers, onAnswer, onQuestionFocus, flaggedQuestionIds, review = false, showCorrectAnswers = false, reviewQuestions }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const layout = useMemo(() => prepareSourcePaper(html, questions), [html, questions])
  const safeHtml = layout.html
  const sourceMarkup = useMemo(() => ({ __html: safeHtml }), [safeHtml])
  const byId = useMemo(() => new Map(questions.map(q => [q.id, q])), [questions])
  const [targets, setTargets] = useState<{ reviews: HTMLElement[]; maps: HTMLElement[]; readingDiagrams: HTMLElement[]; cambridgePanels: HTMLElement[] }>({ reviews: [], maps: [], readingDiagrams: [], cambridgePanels: [] })

  useLayoutEffect(() => {
    setTargets({
      reviews: [...root.current!.querySelectorAll<HTMLElement>('[data-review-mount]')],
      maps: [...root.current!.querySelectorAll<HTMLElement>('[data-source-map-host]')],
      readingDiagrams: [...root.current!.querySelectorAll<HTMLElement>('[data-source-reading-diagram]')],
      cambridgePanels: [...root.current!.querySelectorAll<HTMLElement>('[data-cambridge-panel]')],
    })
  }, [safeHtml])

  useEffect(() => {
    const element = root.current
    if (!element) return
    for (const control of element.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-source-question]')) {
      const id = control.dataset.sourceQuestion!
      const question = byId.get(id)
      if (!question) continue
      const answer = answers[id]
      if (control.disabled !== review) control.disabled = review
      const answerIndex = Number(control.dataset.sourceAnswerIndex ?? 0)
      const number = question.answerParts ? question.number : question.number + answerIndex
      if (!control.hasAttribute('aria-label')) control.setAttribute('aria-label', `Question ${number}${question.answerParts ? ` (${answerIndex + 1}/${question.answerParts})` : ''}: ${question.text}${control.type === "radio" ? " · " + control.value : ""}`)
      if (control instanceof HTMLInputElement && (control.type === 'radio' || control.type === 'checkbox')) {
        const checked = Array.isArray(answer) ? answer.includes(control.value) : answer === control.value
        if (control.checked !== checked) control.checked = checked
        const correct = Array.isArray(question.correctAnswer) ? question.correctAnswer : question.correctAnswer.split(' / ')
        const label = control.closest('label')
        if (label) {
          const state = review && showCorrectAnswers ? correct.includes(control.value) ? 'correct' : control.checked ? 'incorrect' : '' : control.checked ? 'selected' : ''
          if (state && label.dataset.sourceOptionState !== state) label.dataset.sourceOptionState = state
          else if (!state) delete label.dataset.sourceOptionState
        }
      } else {
        const slot = control.dataset.sourceAnswerIndex
        const legacyParts = question.answerParts && typeof answer === 'string' ? answer.trim().split(/\s+(?:and\s+)?/i) : null
        let value = slot !== undefined && Array.isArray(answer) ? String(answer[Number(slot)] ?? '')
          : slot !== undefined && legacyParts ? legacyParts[Number(slot)] ?? ''
          : typeof answer === 'string' || typeof answer === 'number' ? String(answer) : ''
        if (control instanceof window.HTMLSelectElement) value = [...control.options].find(option => option.value.toLowerCase() === value.toLowerCase())?.value ?? value
        if (control.value !== value) control.value = value
      }
      const status = review && showCorrectAnswers ? reviewQuestions?.get(id)?.status : undefined
      if (status) control.dataset.reviewStatus = status
      else delete control.dataset.reviewStatus
    }
    for (const hint of element.querySelectorAll<HTMLElement>('[data-source-feedback]')) {
      const question = byId.get(hint.dataset.sourceFeedback!)
      hint.hidden = !review || !showCorrectAnswers || !question
      hint.textContent = review && showCorrectAnswers && question ? `Correct: ${formatCorrectAnswer(question.correctAnswer)}` : ''
    }
    for (const answer of element.querySelectorAll<HTMLElement>('[data-source-user-answer]')) {
      answer.textContent = review ? String(answers[answer.dataset.sourceUserAnswer!] || '—') : ''
    }
    for (const row of element.querySelectorAll<HTMLElement>('[data-source-row]')) {
      row.dataset.flagged = String(flaggedQuestionIds?.has(row.dataset.sourceRow!) ?? false)
    }
  }, [safeHtml, answers, byId, review, showCorrectAnswers, reviewQuestions, flaggedQuestionIds, targets])

  useEffect(() => {
    const element = root.current
    if (!element || review) return
    const change = (event: Event) => {
      const control = event.target
      if (!(control instanceof HTMLInputElement || control instanceof window.HTMLSelectElement)) return
      const id = control.dataset.sourceQuestion
      if (!id || !byId.has(id)) return
      if (event.type === 'change' && control instanceof HTMLInputElement && control.type !== 'radio' && control.type !== 'checkbox') return
      if (event.type === 'input' && (control.type === 'radio' || control.type === 'checkbox' || control instanceof window.HTMLSelectElement)) return
      const slot = control.dataset.sourceAnswerIndex
      if (slot !== undefined) {
        const values: string[] = []
        for (const field of element.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-source-answer-index]')) {
          if (field.dataset.sourceQuestion === id) values[Number(field.dataset.sourceAnswerIndex)] = field.value
        }
        onAnswer(id, values)
        return
      }
      if (control instanceof HTMLInputElement && control.type === 'checkbox') {
        const checked = [...element.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-source-question]')].filter(input => input.dataset.sourceQuestion === id && input.checked)
        const correct = byId.get(id)!.correctAnswer
        const maximum = Array.isArray(correct) ? correct.length : 1
        if (checked.length > maximum) { control.checked = false; return }
        onAnswer(id, checked.map(input => input.value))
      } else if (!(control instanceof HTMLInputElement) || control.type !== 'radio' || control.checked) {
        onAnswer(id, control.value)
      }
    }
    const focus = (event: FocusEvent) => {
      const target = event.target
      if (target instanceof HTMLElement && target.dataset.sourceQuestion) onQuestionFocus?.(target.dataset.sourceQuestion)
    }
    element.addEventListener('input', change)
    element.addEventListener('change', change)
    element.addEventListener('focusin', focus)
    return () => {
      element.removeEventListener('input', change)
      element.removeEventListener('change', change)
      element.removeEventListener('focusin', focus)
    }
  }, [safeHtml, byId, onAnswer, onQuestionFocus, review])

  const flag = () => null

  return <>
    <div ref={root} className="ielts-source-paper" data-review={review} data-show-correct={showCorrectAnswers} dangerouslySetInnerHTML={sourceMarkup} />
    {review && showCorrectAnswers && renderReview && targets.reviews.map(host => {
      const question = byId.get(host.dataset.reviewMount!)
      return question ? createPortal(renderReview(question), host, question.id) : null
    })}
    {targets.maps.map(target => {
      const descriptor = layout.maps.find(item => item.key === target.dataset.sourceMapHost)
      return descriptor ? createPortal(<SourceListeningMap map={descriptor.map} alt={descriptor.alt} questions={questions} answers={answers} onAnswer={onAnswer}
        onQuestionFocus={onQuestionFocus} renderFlag={flag} review={review} showCorrectAnswers={showCorrectAnswers} reviewQuestions={reviewQuestions} />, target, descriptor.key) : null
    })}
    {targets.readingDiagrams.map(target => {
      const diagram = target.dataset.sourceReadingDiagram!
      return layout.readingDiagrams.includes(diagram) ? createPortal(<SourceReadingDiagram diagram={diagram} questions={questions} answers={answers}
        onAnswer={onAnswer} onQuestionFocus={onQuestionFocus} renderFlag={flag} review={review}
        showCorrectAnswers={showCorrectAnswers} reviewQuestions={reviewQuestions} />, target, diagram) : null
    })}
    {targets.cambridgePanels.map(target => createPortal(<CambridgeSourcePanel panel={target.dataset.cambridgePanel!}
      label={target.dataset.panelLabel ?? 'Cambridge IELTS questions'} />, target, target.dataset.cambridgePanel))}
  </>
}
