import { useEffect, useRef, useState } from 'react'
import { Laptop, Smartphone, X, ZoomIn } from 'lucide-react'
import type { Copy, TourFeature } from './productTour'

export default function DeviceShowcase({ feature, text }: { feature: TourFeature; text: (copy: Copy) => string }) {
  const [preview, setPreview] = useState<{ src: string; label: string; phone: boolean; trigger: HTMLButtonElement } | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const enlarge = text(['View larger', 'Kattaroq ko‘rish', 'Увеличить'])
  useEffect(() => {
    if (!preview || !dialogRef.current) return
    const dialog = dialogRef.current
    const previousOverflow = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      if (dialog.open) dialog.close()
      document.body.style.overflow = previousOverflow
      preview.trigger.focus()
    }
  }, [preview])
  return <div className="lx-device-showcase">
    <div className="lx-device-duo">
      <figure className="lx-laptop">
        <div className="lx-laptop-lid">
          <i className="lx-laptop-camera" aria-hidden="true" />
          <button type="button" className="lx-laptop-screen" aria-label={`${enlarge}: ${text(feature.laptopScreen)}`} onClick={event => setPreview({ src: feature.image, label: text(feature.laptopScreen), phone: false, trigger: event.currentTarget })}><img src={feature.image} alt={text(feature.alt)} width={1800} height={1125} loading="lazy" decoding="async" draggable={false} /></button>
        </div>
        <div className="lx-laptop-base" aria-hidden="true"><i /></div>
        <figcaption><Laptop size={15} /> {text(feature.laptopScreen)}</figcaption>
      </figure>
      <figure className="lx-phone">
        <div className="lx-phone-shell">
          <i className="lx-phone-side lx-phone-side-a" aria-hidden="true" />
          <i className="lx-phone-side lx-phone-side-b" aria-hidden="true" />
          <i className="lx-phone-side lx-phone-side-c" aria-hidden="true" />
          <i className="lx-phone-island" aria-hidden="true" />
          <button type="button" className="lx-phone-screen" aria-label={`${enlarge}: ${text(feature.phoneScreen)}`} onClick={event => setPreview({ src: feature.phoneImage, label: text(feature.phoneScreen), phone: true, trigger: event.currentTarget })}><img src={feature.phoneImage} alt={`${text(feature.label)} — ${text(feature.phoneScreen)}`} width={390} height={844} loading="lazy" decoding="async" draggable={false} /></button>
          <i className="lx-phone-home" aria-hidden="true" />
        </div>
        <figcaption><Smartphone size={14} /> {text(feature.phoneScreen)}</figcaption>
      </figure>
    </div>
    <p className="lx-device-caption"><ZoomIn size={15} aria-hidden="true" /><span>{text(['Tap a screen to view larger.', 'Kattaroq ko‘rish uchun ekranni bosing.', 'Нажмите на экран, чтобы увеличить.'])}</span></p>
    {preview && <dialog ref={dialogRef} className={`lx-device-dialog ${preview.phone ? 'is-phone' : ''}`} aria-labelledby={`preview-${feature.id}`} onCancel={event => { event.preventDefault(); setPreview(null) }} onClick={event => { if (event.target === event.currentTarget) setPreview(null) }}>
      <div className="lx-device-dialog-content">
        <header><strong id={`preview-${feature.id}`}>{text(feature.label)} · {preview.label}</strong><button type="button" autoFocus aria-label={text(['Close preview', 'Ko‘rinishni yopish', 'Закрыть просмотр'])} onClick={() => setPreview(null)}><X size={21} /></button></header>
        <div className="lx-device-dialog-image"><img src={preview.src} alt={preview.label} width={preview.phone ? 390 : 1800} height={preview.phone ? 844 : 1125} /></div>
      </div>
    </dialog>}
  </div>
}
