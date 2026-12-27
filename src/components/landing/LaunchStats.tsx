import { useEffect, useRef, useState } from 'react'
import { BookOpen, Target, AudioLines, MonitorSmartphone } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'

export default function LaunchStats() {
  const ref = useRef<HTMLDivElement>(null),
    t = useBillingText()
  const [counts, setCounts] = useState<{ ielts: number; sat: number } | null>(null)
  useEffect(() => {
    if (!ref.current) return
    let alive = true
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return
        observer.disconnect()
        void Promise.all([import('@/utils/ieltsMockCatalog'), import('@/features/sat/catalog')])
          .then(([ielts, sat]) => {
            if (alive)
              setCounts({ ielts: ielts.TOTAL_FULL_MOCKS, sat: Object.keys(sat.SAT_TEST_CATALOG).length })
          })
          .catch(() => {})
      },
      { rootMargin: '120px' }
    )
    observer.observe(ref.current)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [])
  const rows = [
    {
      icon: BookOpen,
      value: counts?.ielts ?? 'IELTS',
      title: t('Full mock exams', 'To‘liq mock imtihonlar', 'Полные пробные экзамены'),
    },
    {
      icon: Target,
      value: counts?.sat ?? 'SAT',
      title: t('Digital SAT mock exams', 'Digital SAT mocklari', 'Пробные Digital SAT'),
    },
    {
      icon: AudioLines,
      value: '2h',
      title: t('Live AI every day', 'Har kuni Live AI', 'Live AI каждый день'),
    },
    {
      icon: MonitorSmartphone,
      value: 3,
      title: t('Linked devices per account', 'Akkauntga ulangan qurilmalar', 'Устройства на аккаунт'),
    },
  ]
  return (
    <div className="launch-stat-grid" ref={ref}>
      {rows.map(({ icon: Icon, value, title }) => (
        <div key={title}>
          <Icon size={21} />
          <strong>{value}</strong>
          <span>{title}</span>
        </div>
      ))}
    </div>
  )
}
