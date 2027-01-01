import { listKnownIeltsTests } from './ieltsTestCatalog'
import { resolveGeneratedTestById } from './generatedIeltsTests'
import type { Section } from '@/types/ieltsTypes'

const catalog = new Map(listKnownIeltsTests().map(test => [test.id, test]))

function heading(section: Section, reading: boolean) {
  const title = section.title.replace(/^(?:Reading )?(?:Part|Passage|Section)\s*\d+\s*[:.·–—-]?\s*/i, '').trim()
  if (title) return title
  if (reading) {
    const firstLine = section.content?.split('\n')[0]?.trim()
    if (firstLine && firstLine.length <= 125 && section.content?.includes('\n')) return firstLine
  }
  for (const group of section.groups ?? []) {
    for (const block of group.blocks) if (block.kind === 'title') return block.text
  }
  const html = section.sourceQuestionsHtml ?? ''
  return html.match(/<h[234][^>]*>([^<]+)<\/h[234]>/i)?.[1]?.trim() ?? ''
}

export function getPracticeSections(id: string) {
  const paper = catalog.get(id) ?? resolveGeneratedTestById(id)
  return paper?.sections.map((section, index) => ({
    label: heading(section, paper.module === 'Reading'),
    part: index + 1,
  }))
}
