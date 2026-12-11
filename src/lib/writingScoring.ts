import { radio, television } from '@/data/writingAudienceSource'
import type { WritingEvaluation } from '@/services/geminiAI'
import type { WritingTask } from '@/data/writingTestData'

type WritingBands = Pick<WritingEvaluation, 'taskAchievement' | 'coherenceCohesion' | 'lexicalResource' | 'grammaticalRange'>

export function writingTaskMean(evaluation?: WritingBands): number {
  if (!evaluation) return 0
  return (evaluation.taskAchievement + evaluation.coherenceCohesion + evaluation.lexicalResource + evaluation.grammaticalRange) / 4
}

// Preserve criterion means until the final section band is rounded.
export function writingSectionBand(task1?: WritingBands, task2?: WritingBands): number {
  return Math.round((writingTaskMean(task1) + 2 * writingTaskMean(task2)) / 3 * 2) / 2
}

export function writingVisualContext(task: WritingTask): string | undefined {
  const parts: string[] = []
  if (task.visualContext && task.diagram !== 'radio-tv-audiences') parts.push(task.visualContext)
  if (task.diagram === 'radio-tv-audiences') {
    parts.push('Radio and television audiences in UK, October–December 1992. Percentage of population aged over 4. Time is a continuous 24-hour period: hours 6–23 on day one, 24=midnight, 25=1 a.m., 30=6 a.m. next day. Values are approximate graph readings, not printed measurements; accept reasonable rounding, including radio peak at roughly 8:30–9 a.m. and television at about 40% by 6 p.m.')
    parts.push('Radio (hour: percentage): ' + radio.map(([hour, value]) => `${hour}: ${value}%`).join('; '))
    parts.push('Television (hour: percentage): ' + television.map(([hour, value]) => `${hour}: ${value}%`).join('; '))
  }
  if (task.diagram === 'riverside-park') parts.push('Riverside Park maps, 2000 and 2025; north is up. The river crosses the southern part of both maps; north and south entrances remain. Woodland in the west becomes a sports court; the central lawn becomes a playground; the picnic area southeast of the pond becomes a café. The pond in the east remains. A cycle path near the north edge and a bridge over the river connecting to the south entrance are added in 2025.')
  if (task.chart) parts.push(JSON.stringify({ title: task.chart.title, unit: task.chart.yAxisLabel, series: task.chart.series.map(({ label, data }) => ({ label, data })) }))
  if (task.visual) parts.push(JSON.stringify({ title: task.visual.title, unit: task.visual.unit, categories: task.visual.years, series: task.visual.series, note: task.visual.note }))
  return parts.length ? parts.join('\n') : undefined
}
