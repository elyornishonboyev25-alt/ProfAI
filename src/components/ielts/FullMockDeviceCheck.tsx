import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Headphones, Loader2, Mic } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'
import { canRecordAudio, microphoneError, requestSpeakingMicrophone } from '@/lib/speakingMedia'
import './full-mock-device-check.css'

/** Check permissions before a long mock without keeping the microphone open. */
export default function FullMockDeviceCheck() {
  const text = useBillingText()
  const { c } = useCopy()
  const [status, setStatus] = useState<'idle' | 'checking' | 'ready' | 'error'>('idle')
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const check = async () => {
    if (status === 'checking') return
    const controller = new AbortController()
    request.current = controller
    setStatus('checking'); setError('')
    try {
      if (!canRecordAudio()) throw new Error('This browser cannot record audio. Try Chrome, Edge or Safari with microphone access enabled.')
      const stream = await requestSpeakingMicrophone({ signal: controller.signal })
      stream.getTracks().forEach(track => track.stop())
      if (!controller.signal.aborted) setStatus('ready')
    } catch (failure) {
      if (controller.signal.aborted) return
      setError(canRecordAudio() ? microphoneError(failure) : (failure as Error).message)
      setStatus('error')
    }
  }
  return <section className="full-mock-device-check" aria-labelledby="full-mock-device-title">
    <div><Headphones size={21} /><h3 id="full-mock-device-title">{text('Before you start', 'Boshlashdan oldin', 'Перед началом')}</h3></div>
    <p>{text('Use headphones, check your volume and choose a quiet place. Check microphone access now so Speaking is ready after Writing.', 'Quloqchin taqing, ovoz balandligini tekshiring va tinch joy tanlang. Writingdan keyin Speakingga tayyor bo‘lish uchun mikrofon ruxsatini hozir tekshiring.', 'Наденьте наушники, проверьте громкость и выберите тихое место. Проверьте доступ к микрофону заранее, до начала Speaking.')}</p>
    <button type="button" className="mrp-secondary" onClick={() => void check()} disabled={status === 'checking'}>{status === 'checking' ? <Loader2 size={16} className="animate-spin motion-reduce:animate-none" /> : status === 'ready' ? <CheckCircle2 size={16} /> : <Mic size={16} />}{status === 'ready' ? text('Microphone permission checked', 'Mikrofon ruxsati tekshirildi', 'Доступ к микрофону проверен') : status === 'checking' ? text('Checking microphone…', 'Mikrofon tekshirilmoqda…', 'Проверяем микрофон…') : text('Check microphone', 'Mikrofonni tekshirish', 'Проверить микрофон')}</button>
    {error && <p role="alert">{c(error)}</p>}
    {status === 'ready' && <p role="status">{text('Access works. Your microphone is released until Speaking starts.', 'Ruxsat mavjud. Speaking boshlanguncha mikrofon o‘chiq turadi.', 'Доступ работает. Микрофон выключен до начала Speaking.')}</p>}
  </section>
}
