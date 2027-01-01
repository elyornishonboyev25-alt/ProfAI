import type { WritingTask } from '@/data/writingTestData'

export const WRITING_TASK1_CATEGORIES = [
  { id: 'change-chart', label: 'Change chart', description: 'Describe trends and changes over time.' },
  { id: 'comparative-chart', label: 'Comparative chart', description: 'Compare groups, categories and figures.' },
  { id: 'map', label: 'Map', description: 'Describe places, layouts and planned changes.' },
  { id: 'processes', label: 'Processes', description: 'Explain stages, production and life cycles.' },
  { id: 'mixed', label: 'Mixed', description: 'Connect information from different visual types.' },
] as const

export const WRITING_TASK2_CATEGORIES = [
  { id: 'opinion', label: 'Opinion', description: 'Take a position and explain your reasons.' },
  { id: 'discussion', label: 'Discussion', description: 'Discuss both views and give your opinion.' },
  { id: 'advantages-disadvantages', label: 'Advantages & disadvantages', description: 'Weigh the benefits against the drawbacks.' },
  { id: 'problem-solution', label: 'Problems & solutions', description: 'Explain problems or causes and propose solutions.' },
  { id: 'two-part', label: 'Two-part questions', description: 'Answer two different questions in one essay.' },
  { id: 'positive-negative', label: 'Positive / negative', description: 'Evaluate whether a development is positive or negative.' },
  { id: 'causes-effects', label: 'Causes & effects', description: 'Explore reasons, effects and consequences.' },
] as const

export type WritingCategory = (typeof WRITING_TASK1_CATEGORIES)[number] | (typeof WRITING_TASK2_CATEGORIES)[number]
export type WritingCategoryId = WritingCategory['id']
export type WritingCatalogMode = 'full' | 'task1' | 'task2'

// Audited against each current prompt and its supplied visual. Chart shape alone
// cannot distinguish a time series from a static comparison; essay keywords can
// also hide a second question. Keep these assignments explicit and reviewable.
const task1Assignments: Record<number, (typeof WRITING_TASK1_CATEGORIES)[number]['id']> = {
  1: 'processes', 2: 'change-chart', 3: 'change-chart', 4: 'change-chart',
  5: 'mixed', 6: 'change-chart', 7: 'map', 8: 'change-chart',
  9: 'comparative-chart', 10: 'processes', 11: 'comparative-chart', 12: 'change-chart',
  13: 'processes', 14: 'change-chart', 15: 'processes', 16: 'change-chart',
  17: 'comparative-chart', 18: 'change-chart', 19: 'change-chart', 20: 'processes',
  21: 'map', 22: 'change-chart', 23: 'mixed', 24: 'comparative-chart',
  25: 'map', 26: 'change-chart', 27: 'change-chart', 28: 'processes',
  29: 'comparative-chart', 30: 'comparative-chart', 31: 'mixed', 32: 'change-chart',
  33: 'change-chart', 34: 'change-chart', 35: 'change-chart',
}

const task2Assignments: Record<number, (typeof WRITING_TASK2_CATEGORIES)[number]['id']> = {
  1: 'two-part', 2: 'two-part', 3: 'opinion', 4: 'advantages-disadvantages',
  5: 'opinion', 6: 'opinion', 7: 'opinion', 8: 'opinion',
  9: 'problem-solution', 10: 'opinion', 11: 'discussion', 12: 'causes-effects',
  13: 'discussion', 14: 'two-part', 15: 'causes-effects', 16: 'causes-effects',
  17: 'problem-solution', 18: 'two-part', 19: 'opinion', 20: 'discussion',
  21: 'problem-solution', 22: 'advantages-disadvantages', 23: 'discussion', 24: 'opinion',
  25: 'opinion', 26: 'opinion', 27: 'opinion', 28: 'advantages-disadvantages',
  29: 'advantages-disadvantages', 30: 'problem-solution', 31: 'positive-negative', 32: 'opinion',
  33: 'opinion', 34: 'opinion', 35: 'discussion',
}

// Cambridge Academic 11–21: preserve the stable source IDs and catalogue order.
// Each pair describes Task 1's supplied visual and Task 2's complete question.
const cambridgeAssignments: Record<string, readonly [
  (typeof WRITING_TASK1_CATEGORIES)[number]['id'],
  (typeof WRITING_TASK2_CATEGORIES)[number]['id'],
]> = {
  '11-1': ['comparative-chart', 'opinion'],
  '11-2': ['change-chart', 'opinion'],
  '11-3': ['change-chart', 'discussion'],
  '11-4': ['mixed', 'discussion'],
  '12-1': ['comparative-chart', 'discussion'],
  '12-2': ['map', 'advantages-disadvantages'],
  '12-3': ['change-chart', 'discussion'],
  '12-4': ['processes', 'discussion'],
  '13-1': ['map', 'opinion'],
  '13-2': ['change-chart', 'opinion'],
  '13-3': ['comparative-chart', 'discussion'],
  '13-4': ['map', 'problem-solution'],
  '14-1': ['comparative-chart', 'discussion'],
  '14-2': ['mixed', 'discussion'],
  '14-3': ['processes', 'opinion'],
  '14-4': ['map', 'two-part'],
  '15-1': ['comparative-chart', 'two-part'],
  '15-2': ['change-chart', 'opinion'],
  '15-3': ['processes', 'discussion'],
  '15-4': ['mixed', 'advantages-disadvantages'],
  '16-1': ['change-chart', 'two-part'],
  '16-2': ['processes', 'two-part'],
  '16-3': ['map', 'opinion'],
  '16-4': ['processes', 'advantages-disadvantages'],
  '17-1': ['map', 'advantages-disadvantages'],
  '17-2': ['mixed', 'two-part'],
  '17-3': ['change-chart', 'discussion'],
  '17-4': ['change-chart', 'positive-negative'],
  '18-1': ['change-chart', 'opinion'],
  '18-2': ['change-chart', 'discussion'],
  '18-3': ['map', 'positive-negative'],
  '18-4': ['change-chart', 'advantages-disadvantages'],
  '19-1': ['change-chart', 'discussion'],
  '19-2': ['map', 'opinion'],
  '19-3': ['processes', 'opinion'],
  '19-4': ['mixed', 'positive-negative'],
  '20-1': ['change-chart', 'opinion'],
  '20-2': ['map', 'two-part'],
  '20-3': ['mixed', 'advantages-disadvantages'],
  '20-4': ['processes', 'two-part'],
  '21-1': ['change-chart', 'opinion'],
  '21-2': ['map', 'discussion'],
  '21-3': ['processes', 'advantages-disadvantages'],
  '21-4': ['mixed', 'two-part'],
}

export function writingCategories(mode: WritingCatalogMode): readonly WritingCategory[] {
  return mode === 'task1' ? WRITING_TASK1_CATEGORIES : mode === 'task2' ? WRITING_TASK2_CATEGORIES : []
}

export function getWritingTaskCategory(task: WritingTask): WritingCategory | undefined {
  if (task.id.startsWith('writing-topic-')) {
    const topic = Number(task.id.slice('writing-topic-'.length))
    const category = [2, 4, 9, 10, 12].includes(topic) ? 'map'
      : [5, 6, 7, 8].includes(topic) ? 'processes'
      : [1, 3].includes(topic) ? 'comparative-chart' : 'change-chart'
    return WRITING_TASK1_CATEGORIES.find(item => item.id === category)
  }
  if (task.id === 'writing-day-1') return WRITING_TASK1_CATEGORIES[0]
  const cambridge = /^cambridge-(\d+)-test-([1-4])-writing-task-([12])$/.exec(task.id)
  if (cambridge) {
    if (task.taskType !== `task${cambridge[3]}`) return undefined
    const categories = cambridgeAssignments[`${cambridge[1]}-${cambridge[2]}`]
    const id = categories?.[task.taskType === 'task1' ? 0 : 1]
    return writingCategories(task.taskType).find(category => category.id === id)
  }
  const match = /^writing-full-(\d+)-task-([12])$/.exec(task.id)
  if (!match || task.taskType !== `task${match[2]}`) return undefined
  const id = (task.taskType === 'task1' ? task1Assignments : task2Assignments)[Number(match[1])]
  return writingCategories(task.taskType).find(category => category.id === id)
}

export function readWritingCatalogFilters(search: string, fallback: string = 'full') {
  const params = new URLSearchParams(search)
  const requested = params.get('writingTask') ?? fallback
  const mode: WritingCatalogMode = requested === 'task1' || requested === 'task2' ? requested : 'full'
  const category = writingCategories(mode).find(item => item.id === params.get('writingType'))?.id ?? 'all'
  return { mode, category } as const
}

export function writingTaskTopic(task: WritingTask): string {
  if (task.id.startsWith('cambridge-')) return task.promptLead || task.subtitle
  const parts = task.subtitle.split(/\s*·\s*/)
  return parts.length > 2 ? parts.slice(2).join(' · ') : task.promptLead || task.subtitle
}
