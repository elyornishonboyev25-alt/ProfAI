import { Link } from 'react-router-dom'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { lessonPhases } from '@/data/admission'
import './hub.css'

export function HubBack({ explore = false }: { explore?: boolean }) {
  const t = useBillingText()
  return (
    <Link className="hub-back" to={explore ? '/explore' : '/admission'}>
      <ArrowLeft />
      {explore
        ? t('Back to Explore', 'Bo‘limlarga qaytish', 'К разделам')
        : t('Back to Admissions', 'Qabul bo‘limiga qaytish', 'К поступлению')}
    </Link>
  )
}
export function Journey({ step = 0 }: { step?: number }) {
  const t = useBillingText()
  const steps = [
    [t('Choose', 'Tanlash', 'Выбор'), 'universities'],
    [t('Shortlist', 'Saralash', 'Избранное'), 'shortlist'],
    [t('Prepare', 'Tayyorgarlik', 'Подготовка'), 'lessons'],
    [t('Apply', 'Ariza', 'Заявка'), 'lessons#phase-' + lessonPhases[2].id],
    [t('Admitted', 'Qabul', 'Зачисление'), 'lessons#phase-' + lessonPhases[4].id],
  ]
  return (
    <nav className="hub-steps">
      {steps.map(([title, path], i) => (
        <Link key={path} aria-current={step === i + 1 ? 'step' : undefined} to={'/admission/' + path}>
          <b>{i + 1}</b>
          {title}
          {i < 4 && <ChevronRight />}
        </Link>
      ))}
    </nav>
  )
}
