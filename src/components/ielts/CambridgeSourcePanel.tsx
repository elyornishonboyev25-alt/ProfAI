import { useEffect, useState } from 'react'
import { useCopy } from '@/i18n/interface'
import '@/styles/cambridge-source-panels.css'

type SourcePage = { width: number; height: number; path: string }
type Panel = { pages: SourcePage[]; transcript: string }
const cache = new Map<string, Promise<Panel>>()
const validKey = /^c(?:1[1-9]|2[01])-[rl][1-4]-p[1-4]-q\d{1,2}-\d{1,2}-[a-f0-9]{12}$/

function load(panel: string) {
  if (!validKey.test(panel)) return Promise.reject(new Error('Invalid source panel'))
  const cached = cache.get(panel)
  if (cached) return cached
  const request = fetch(`${import.meta.env.BASE_URL ?? '/'}assets/cambridge-ielts/panels/${panel}.json`).then(async response => {
    if (!response.ok) throw new Error('Question source unavailable')
    const data: Panel = await response.json()
    if (!Array.isArray(data.pages) || !data.pages.length || data.pages.some(page =>
      !Number.isFinite(page.width) || !Number.isFinite(page.height) || page.width < 1 || page.height < 1
      || typeof page.path !== 'string' || !/^[M0-9, z-]+$/.test(page.path))) throw new Error('Invalid question source')
    return data
  }).catch(error => { cache.delete(panel); throw error })
  cache.set(panel, request)
  return request
}

/** Immutable source geometry is drawn as inline SVG paths, never as an image.
 * The source key is retained in saved paper snapshots and used by review too.
 */
export default function CambridgeSourcePanel({ panel, label }: { panel: string; label: string }) {
  const { c } = useCopy()
  const [data, setData] = useState<Panel | null>(null)
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setData(null); setError(false)
    load(panel).then(value => { if (active) setData(value) }, () => { if (active) setError(true) })
    return () => { active = false }
  }, [panel, retry])
  if (error) return <div className="cambridge-source-status" role="alert">{c('Questions could not be loaded.')}
    <button type="button" onClick={() => setRetry(value => value + 1)}>{c('Try again')}</button></div>
  if (!data) return <div className="cambridge-source-status" role="status">{c('Loading questions…')}</div>
  return <div className="cambridge-source-scroll" tabIndex={0} aria-label={label}>
    <div className="cambridge-source-drawing">{data.pages.map((page, index) =>
      <svg key={index} viewBox={`0 0 ${page.width} ${page.height}`} xmlns="http://www.w3.org/2000/svg" role="img" aria-label={`${label}, ${index + 1}`}>
        <title>{label}</title><desc>{data.transcript}</desc><path d={page.path} fill="currentColor" fillRule="evenodd" />
      </svg>)}</div>
  </div>
}
