import type { IELTSTest } from '@/types/ieltsTypes'
import papers from './keebPapers.json'

export const keebReading = papers.reading as IELTSTest[]
export const keebListening = papers.listening as IELTSTest[]
