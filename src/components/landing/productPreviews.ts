import type { ProductObjectKind } from '@/components/brand/ProductObject'
import type { FREE_TOOLS } from '@/components/tools/FreeToolsGrid'

type ToolPath = (typeof FREE_TOOLS)[number]['path']
type ToolPreview = { screen: string; object: ProductObjectKind }

/** Each public chapter points to a capture of the corresponding implemented tool. */
export const TOOL_PREVIEWS = {
  '/shadowing-lab': { screen: 'shadowing', object: 'listening' },
  '/articles': { screen: 'articles', object: 'vocabulary' },
  '/podcast': { screen: 'podcast', object: 'listening' },
  '/vocabulary': { screen: 'vocabulary', object: 'vocabulary' },
  '/sat/question-bank': { screen: 'sat-bank', object: 'sat' },
  '/sat/hard-questions': { screen: 'sat-hard', object: 'target' },
  '/tools/ielts-band': { screen: 'ielts-calculator', object: 'target' },
  '/tools/listening-band': {
    screen: 'listening-calculator',
    object: 'listening',
  },
  '/tools/reading-band': { screen: 'reading-calculator', object: 'vocabulary' },
  '/sat/calculator': { screen: 'sat-calculator', object: 'sat' },
} satisfies Record<ToolPath, ToolPreview>
