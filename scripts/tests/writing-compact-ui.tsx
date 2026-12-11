import assert from 'node:assert/strict'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import i18n from '@/i18n'
import WritingMockResponse from '@/components/writing/WritingMockResponse'
import WritingResultModal from '@/components/WritingResultModal'
import { writingVisualContext } from '@/lib/writingScoring'
import { getWritingTaskById } from '@/data/writingTestData'
import { television, radio } from '@/data/writingAudienceSource'
import { saveWritingAnalysis, getWritingAnalysisHistory } from '@/utils/writingAnalysisStorage'
import { useAuthStore } from '@/store/authStore'
import { useWritingReviewShellStore } from '@/hooks/useWritingReviewShell'

export async function run() {
  await i18n.changeLanguage('en')
  const root = createRoot(document.getElementById('root')!)
  const previousUser = useAuthStore.getState().user
  try {
    const task = getWritingTaskById('writing-full-21-task-1')!
    assert.equal(task.diagram, 'museum-1957-2007')
    assert.ok(writingVisualContext(task)?.includes('2007'))
    const audienceTask = { ...task, diagram: 'radio-tv-audiences' as const, visualContext: 'A sparse, obsolete summary.' }
    const audience = writingVisualContext(audienceTask)!
    for (const [hour, value] of [...radio, ...television]) assert.ok(audience.includes(`${hour}: ${value}%`))
    assert.ok(audience.includes('reasonable rounding'))
    assert.equal(audience.includes('obsolete'), false)
    const combined = writingVisualContext({ ...task, diagram: undefined, visualContext: 'Source note.', visual: { kind: 'bar', title: 'Both sources', unit: 'people', years: [2000], series: [{label:'Group',values:[123]}], sourceLabel:'', sourceUrl:'' } })!
    assert.ok(combined.includes('Source note.') && combined.includes('123'), 'Structured data must accompany a short source note')
    const original = 'The museum had no café in 2007. The building was extended and the garden became smaller.'
    const errors = [{ original: 'no café', corrected: 'a café', explanation: 'The 2007 plan includes a café.', category: 'task' as const, sourceEvidence: 'café', impact: 'key' as const }]
    const evaluation = { overallBand: 6.5, taskAchievement: 5, coherenceCohesion: 7, lexicalResource: 7, grammaticalRange: 7, summary: 'Long legacy summary.', strengths: ['Legacy strength.'], improvements: ['Legacy step.'], errors, correctedVersion: original, improvedVersion: 'Hidden paid rewrite.', xpAwarded: 60 }
    const entry = saveWritingAnalysis('compact-ui', task.id, task.title, 'task1', 18, 100, false, original, evaluation, { id: 'writing-full-21', overallBand: 6.5 }, task)
    await act(async () => root.render(<MemoryRouter><WritingResultModal entry={entry} onClose={() => {}} /></MemoryRouter>))
    assert.equal(document.querySelector('.assessment-annotated del')?.textContent, 'no café')
    assert.equal(document.querySelector('.assessment-annotated ins')?.textContent, 'a café')
    assert.equal(document.querySelectorAll('.writing-review-heading strong').length, 1)
    assert.equal(document.querySelectorAll('[role="tab"]').length, 0)
    assert.equal(document.body.textContent?.includes('Long legacy summary.'), false)
    assert.equal(document.body.textContent?.includes('Hidden paid rewrite.'), false)
    assert.ok(document.querySelector('svg[data-supplied-writing-diagram="museum"]'), 'Saved attempts retain the source map as inline SVG')
    const saved = getWritingAnalysisHistory('compact-ui')[0]
    await act(async () => root.render(<MemoryRouter><WritingMockResponse item={{ label: 'Task 1', response: saved.studentResponse, writing: { overallBand: saved.overallBand, errors: saved.errors }, writingTask: saved.taskSnapshot, improvedVersion: evaluation.improvedVersion }} /></MemoryRouter>))
    assert.ok(document.body.textContent?.includes('Band 6.5'))
    assert.equal(document.querySelector('.assessment-annotated del')?.textContent, 'no café')
    assert.ok(document.querySelector('svg[data-supplied-writing-diagram="museum"]'))
    assert.equal(document.body.textContent?.includes('Hidden paid rewrite.'), false)
    await act(async () => root.render(<MemoryRouter><WritingMockResponse item={{ label: 'Task 1', response: original, improvedVersion: evaluation.improvedVersion }} /></MemoryRouter>))
    assert.ok(document.body.textContent?.includes(original))
    assert.equal(document.body.textContent?.includes('Hidden paid rewrite.'), false)
    assert.equal(document.querySelector('.writing-review-heading'), null, 'Old mocks without individual bands cannot invent a new grade')
    await act(async () => { useAuthStore.setState({ user: { id: 'compact-ui' } as any }) })
    await act(async () => root.render(<MemoryRouter><WritingMockResponse item={{ label: 'Task 1', response: original }} testId="writing-full-21" completedAt={entry.savedAt} /></MemoryRouter>))
    assert.ok(document.body.textContent?.includes('Band 6.5'), 'An exact legacy attempt can recover its original saved grade locally')
    assert.equal(document.querySelector('.assessment-annotated del')?.textContent, 'no café')
    assert.ok(document.querySelector('svg[data-supplied-writing-diagram="museum"]'))
    await act(async () => root.render(<MemoryRouter><WritingMockResponse item={{ label: 'Task 1', response: original }} testId="writing-full-21" completedAt="2000-01-01T00:00:00.000Z" /></MemoryRouter>))
    assert.equal(document.querySelector('.writing-review-heading'), null, 'A different attempt cannot supply a missing grade')
    console.log('PASS: compact saved and full-mock Writing, factual red/green edits, inline source maps and shared chart context without paid regrading')
  } finally {
    await act(async () => root.unmount())
    assert.deepEqual(useWritingReviewShellStore.getState().leases, {}, 'Closing Writing review releases its route shell')
    useAuthStore.setState({ user: previousUser })
  }
}
