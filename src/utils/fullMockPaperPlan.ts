import { getIeltsVisibleFullTestCatalog, isAvailableIeltsTrackTest } from './ieltsTrackCatalog'
import { getWritingFullTestCatalog } from '@/data/writingTestData'
import { getIeltsSpeakingFullMockCatalog } from './ieltsSpeakingCatalog'
import { resolveIeltsTestById } from './ieltsTestCatalog'
import { getQuestionSlotCount } from './ieltsQuestionSlots'
import type { CambridgeCoordinate } from './cambridgeIelts'

export type FullMockPaperPlan = {
  /** A new ID namespace preserves every legacy mock's paper assignments. */
  id: string
  index: number
  cambridge?: CambridgeCoordinate
  listening: string
  reading: string
  writing: string
  speaking: string
}

function completeObjectivePaper(track: 'reading' | 'listening', id: string) {
  if (!isAvailableIeltsTrackTest(track, id)) return false
  const paper = resolveIeltsTestById(id)
  if (!paper || paper.type !== 'Academic' || paper.totalQuestions !== 40
    || paper.sections.length !== (track === 'reading' ? 3 : 4)) return false
  const slots = paper.sections.flatMap(section => section.questions.flatMap(question =>
    Array.from({ length: getQuestionSlotCount(question) }, (_, offset) => question.number + offset)))
  return slots.length === 40 && slots.every((number, index) => number === index + 1)
    && (track !== 'listening' || Boolean(paper.continuousAudioUrl)
      || paper.sections.every(section => Boolean(section.audioUrl)))
}

/** Each complete paper is used once. Cambridge always keeps all four skills
 * together by book/test; remaining independent Academic papers fill the rest.
 * Display order is independent of storage IDs and historical catalog order.
 */
export function buildFullMockPaperPlans(): FullMockPaperPlan[] {
  const listening = getIeltsVisibleFullTestCatalog('listening').filter(entry => completeObjectivePaper('listening', entry.testId))
  const reading = getIeltsVisibleFullTestCatalog('reading').filter(entry => completeObjectivePaper('reading', entry.testId))
  const writing = getWritingFullTestCatalog().filter(entry => entry.available && entry.tasks.length === 2
    && ['task1', 'task2'].every(kind => entry.tasks.some(task => task.taskType === kind && task.available && task.prompt.trim())))
  const speaking = getIeltsSpeakingFullMockCatalog().filter(entry => entry.available
    && entry.parts.part1.questions.length && entry.parts.part2.title.trim()
    && entry.parts.part2.bullets.length && entry.parts.part3.questions.length)
  const plans: FullMockPaperPlan[] = []
  const used = new Set<string>()
  const sameSource = (left: CambridgeCoordinate | undefined, right: CambridgeCoordinate) =>
    left?.book === right.book && left.test === right.test
  const add = (papers: Omit<FullMockPaperPlan, 'id' | 'index'>, stableNumber: number) => {
    const ids = [papers.listening, papers.reading, papers.writing, papers.speaking]
    if (ids.some(id => used.has(id))) return
    ids.forEach(id => used.add(id))
    plans.push({ ...papers, id: `full-mock-${stableNumber}`, index: plans.length + 1 })
  }
  for (const paper of reading) {
    if (!paper.cambridge) continue
    const coordinate = paper.cambridge
    const l = listening.find(entry => sameSource(entry.cambridge, coordinate))
    const w = writing.find(entry => sameSource(entry.cambridge, coordinate))
    const s = speaking.find(entry => sameSource(entry.cambridge, coordinate))
    if (l && w && s) add({ cambridge: coordinate, listening: l.testId, reading: paper.testId, writing: w.id, speaking: s.id }, 35 + paper.index)
  }
  const remainingL = listening.filter(entry => !used.has(entry.testId))
  const remainingR = reading.filter(entry => !used.has(entry.testId))
  const remainingW = writing.filter(entry => !used.has(entry.id))
  const remainingS = speaking.filter(entry => !used.has(entry.id))
  const count = Math.min(remainingL.length, remainingR.length, remainingW.length, remainingS.length)
  for (let offset = 0; offset < count; offset++) {
    add({ listening: remainingL[offset].testId, reading: remainingR[offset].testId,
      writing: remainingW[offset].id, speaking: remainingS[offset].id }, 80 + offset)
  }
  return plans
}
