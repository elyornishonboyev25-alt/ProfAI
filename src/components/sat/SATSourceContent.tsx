import { useMemo, useRef } from 'react'
import DOMPurify from 'dompurify'
import { emphasizeAnswerLimits } from '@/utils/examInstructions'
import { normalizeSATNoteLists } from '@/features/sat/sourceMarkup'
import { useSATMathLayout } from './useSATMathLayout'
import './SATSourceContent.css'

/** Source documents are content, never executable markup. */
export default function SATSourceContent({ html, className = '' }: { html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useSATMathLayout(ref, html)
  const safeHTML = useMemo(() => {
    const template = document.createElement('template')
    template.innerHTML = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, mathMl: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe', 'a'],
    FORBID_ATTR: ['style', 'id', 'name'],
    })
    template.content.querySelectorAll('div.overflow-x-auto').forEach(element => {
      if (element.children.length === 1 && element.firstElementChild?.localName === 'math') element.classList.remove('overflow-x-auto')
    })
    normalizeSATNoteLists(template.content)
    emphasizeAnswerLimits(template.content)
    return template.innerHTML
  }, [html])
  return <div ref={ref} className={`sat-source-content ${className}`} dangerouslySetInnerHTML={{ __html: safeHTML }} />
}
