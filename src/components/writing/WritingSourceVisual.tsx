import type { WritingTask } from '@/data/writingTestData'
import { useCopy } from '@/i18n/interface'
import WritingTaskDiagram from './WritingTaskDiagram'
import WritingTaskImage from './WritingTaskImage'
import WritingDataVisual from './WritingDataVisual'

const maps = ['riverside-park', 'museum-1957-2007', 'university-sports-centre']
const processes = ['smoked-fish', 'brick-making', 'supplied-brick-manufacturing', 'geothermal-power-plant', 'aluminium-can-recycling']

export default function WritingSourceVisual({ task, allVisuals = false }: { task?: WritingTask | null; allVisuals?: boolean }) {
  const { language } = useCopy()
  if (!task || task.taskType !== 'task1') return null
  const isMap = maps.includes(task.diagram ?? '')
  if (!allVisuals && task.source?.publisher !== 'Cambridge University Press' && !isMap && !processes.includes(task.diagram ?? '')) return null
  if (!task.diagram && !task.visual && !task.chart && !task.imageUrl) return null
  const label = isMap
    ? language.startsWith('uz') ? 'Asl xarita' : language.startsWith('ru') ? 'Исходная карта' : 'Source map'
    : language.startsWith('uz') ? 'Asl diagramma' : language.startsWith('ru') ? 'Исходная диаграмма' : 'Source diagram'
  return <details className="mt-3 rounded-2xl border border-slate-200 bg-white p-4">
    <summary className="cursor-pointer text-sm font-semibold text-slate-600">{label}</summary>
    <div className="mx-auto mt-3 max-w-3xl">
      {task.diagram ? <WritingTaskDiagram diagram={task.diagram} />
        : task.visual ? <WritingDataVisual visual={task.visual} />
        : task.chart ? <WritingDataVisual visual={{ kind: 'line', title: task.chart.title, unit: task.chart.yAxisLabel,
          years: task.chart.series[0].data.map(point => point.year),
          series: task.chart.series.map(series => ({ label: series.label, values: series.data.map(point => point.value) })), sourceLabel: '', sourceUrl: '' }} />
        : <WritingTaskImage task={task} className="h-auto max-w-full" />}
    </div>
  </details>
}
