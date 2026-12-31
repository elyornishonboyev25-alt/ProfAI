import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { StudyMenu } from '@/components/dashboard/crystal/StudyMenu'
import { useAuthStore } from '@/store/authStore'
import { useAsyncData } from '@/hooks/useAsyncData'
import { useBillingText } from '@/features/billing/copy'
import './hub.css'

export default function StudyHub({ explore = false }: { explore?: boolean }) {
  const t = useBillingText()
  const owner = useAuthStore((s) => s.user?.id) ?? 'guest'
  const { data } = useAsyncData(async () => {
    if (explore) return []
    const { getInProcessAttempts } = await import('@/utils/inProcessAttempts')
    return (['IELTS', 'SAT'] as const)
      .flatMap((exam) => getInProcessAttempts(exam, owner))
      .sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
  }, [explore, owner])
  const drafts = explore ? [] : (data ?? [])
  return (
    <main className="hub-shell" data-view={explore ? 'explore' : 'practice'}>
      <header className="hub-heading">
        <h1>{explore ? t('Explore', 'Bo‘limlar', 'Разделы') : t('Practice', 'Mashq', 'Практика')}</h1>
      </header>
      <StudyMenu explore={explore} />
      {drafts.length > 0 && (
        <section className="hub-resume">
          <h2>{t('Continue practice', 'Mashqni davom ettirish', 'Продолжить практику')}</h2>
          {drafts.map((a) => (
            <Link
              key={a.exam + a.id}
              to={{ pathname: a.pathname, search: a.search }}
              state={{ ...(a.state as object), resumeIntent: true, returnTo: '/practice' }}
            >
              {a.title}
              <ArrowRight />
            </Link>
          ))}
        </section>
      )}
    </main>
  )
}
