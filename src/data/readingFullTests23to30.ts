import type { IELTSTest } from '../types/ieltsTypes'
import content from './readingFullTests23to30.json'
import { readingDinosaurDiagramSvg } from './readingDinosaurDiagram'

export const readingFullTests23to30 = (content as IELTSTest[]).map(test => ({
  ...test,
  sections: test.sections.map(section => section.sourceQuestionsHtml?.includes('data-reading-diagram-mount="dinosaurs"') ? {
    ...section,
    sourceQuestionsHtml: section.sourceQuestionsHtml.replace(
      '<div class="reading-source-diagram" data-reading-diagram-mount="dinosaurs"></div>',
      `<div class="reading-source-diagram">${readingDinosaurDiagramSvg}</div>`,
    ),
  } : section),
}))
