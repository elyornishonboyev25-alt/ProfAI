import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import i18n from '@/i18n'
import IELTSReadingInterface from '@/components/IELTSReadingInterface'
import { buildReadingDayTest, buildReadingRoadmapFullTest } from '@/utils/generatedIeltsTests'
import { listeningFullTest15 } from '@/data/listeningFullTest15'
import { telegramListeningTests } from '@/data/telegramIeltsPapers'
import { accountStorageFor } from '@/utils/accountStorage'
import { useAuthStore } from '@/store/authStore'
import { textRange } from '@/utils/textRanges'
import type { IELTSTest } from '@/types/ieltsTypes'

const root = createRoot(document.getElementById('root')!)
const owner = 'reference-browser-fixture'
const storage = accountStorageFor(owner)
let generation = 0
let current: IELTSTest

export async function mount(skill = 'reading', mode = 'practice', seconds = 3600, review = false) {
  flushSync(() => root.render(null))
  await i18n.changeLanguage('en')
  useAuthStore.setState({ user: { id: owner, fullName: 'Erkin Test Taker' } as never })
  const mapPaper = telegramListeningTests.find(paper => paper.sections.some(section => section.sourceQuestionsHtml?.includes('16428-image')))
  const source = skill === 'reading' ? buildReadingDayTest(1) : skill === 'reading-full' ? buildReadingRoadmapFullTest(2)! : skill === 'map' ? mapPaper! : listeningFullTest15
  if (!source) throw Error('Missing source-map fixture')
  current = { ...source, id: `reference-${skill}`, continuousAudioUrl: source.module === 'Listening' ? '/fixture-audio.wav' : undefined }
  storage.setItem(`ielts_test_session_${current.id}`, JSON.stringify({
    isTestActive: true, testMode: mode, selectedParts: source.sections.map((_, index) => index), partsSelectionVersion: 2,
    currentSectionIndex: skill === 'map' ? source.sections.findIndex(section => section.sourceQuestionsHtml?.includes('16428-image')) : 0,
    answers: {}, customTime: seconds / 60, timeRemaining: seconds, deadline: Date.now() + seconds * 1000,
  }))
  flushSync(() => root.render(<MemoryRouter key={++generation}><IELTSReadingInterface test={current}
    reviewPayload={review ? { result: { testId: current.id, date: '2026-12-29', answers: {}, correctAnswers: 0, totalQuestions: current.totalQuestions, score: 0, timeSpent: 3600 } } : undefined}
    onComplete={() => { throw Error('Unexpected submission') }} onExit={() => {}} /></MemoryRouter>))
}

export const saved = () => JSON.parse(storage.getItem(`ielts_test_session_${current.id}`) ?? '{}')
export const annotationKey = () => `ielts_test_session_${current.id}:annotations:${current.sections[saved().currentSectionIndex ?? 0].id}`
export const annotations = () => JSON.parse(storage.getItem(annotationKey()) ?? '[]')
export const unmount = () => flushSync(() => root.render(null))
export function select(start: number, end: number, crossPane = false) {
  const prose = document.querySelector<HTMLElement>('#reading-passage-pane .ielts-reading-prose')!
  const range = textRange(prose, start, end)!
  const selection = window.getSelection()!
  prose.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, pointerId: 1 }))
  selection.removeAllRanges()
  selection.addRange(range)
  if (crossPane) selection.extend(document.querySelector('#reading-questions-pane')!.firstChild!, 0)
  document.dispatchEvent(new Event('selectionchange'))
  document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, isPrimary: true, pointerId: 1 }))
}

export function annotateBurst(count = 150) {
  const prose = document.querySelector<HTMLElement>('#reading-passage-pane .ielts-reading-prose')!
  const original = prose.textContent
  const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT)
  const leaves: Text[] = []
  while (walker.nextNode()) if (walker.currentNode.textContent!.length > 10) leaves.push(walker.currentNode as Text)
  for (let i = 0; i < count; i++) {
    const node = leaves[i % leaves.length]
    const span = document.createElement('span')
    span.className = 'ielts-highlight'
    span.dataset.readingMark = '1'; span.dataset.markType = 'highlight'; span.dataset.markGroup = `burst-${i}`
    node.parentNode!.insertBefore(span, node); span.append(node)
  }
  if (prose.textContent !== original) throw Error('Annotation lost passage text')
}
