import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useCopy } from '@/i18n/interface'
import { useBillingText } from '@/features/billing/copy'
import './academic-skills.css'

export default function AcademicSkills() {
  const { c } = useCopy()
  const t = useBillingText()
  const resources = [
    [
      '/community',
      c('Speaking Zone'),
      t('Practice speaking with other learners.', 'Boshqalar bilan suhbatlashib mashq qiling.', 'Практикуйте речь с другими учениками.'),
    ],
    [
      '/articles',
      c('Articles'),
      t(
        'Read and discover new words.',
        'O‘qing va yangi so‘zlarni o‘rganing.',
        'Читайте и узнавайте новые слова.',
      ),
    ],
    ['/podcast', c('Podcasts'), c('Listen with transcripts at your own pace.')],
    ['/shadowing-lab', c('Shadowing'), c('Repeat, record, and refine your pronunciation.')],
  ]
  return (
    <div className="skills-page">
      <div className="skills-shell skills-directory">
        <section aria-labelledby="skills-title">
          <header>
            <i aria-hidden="true" />
            <div>
              <h1 id="skills-title">{c('Academic Skills')}</h1>
              <p>
                {t(
                  'Build your English skills with short, focused exercises.',
                  'Qisqa va maqsadli mashqlar bilan ingliz tilingizni rivojlantiring.',
                  'Развивайте английский с помощью коротких упражнений.',
                )}
              </p>
            </div>
          </header>
          <div className="skills-cards">
            {resources.map(([path, name, description]) => (
              <Link key={path} to={path}>
                <i aria-hidden="true" />
                <div>
                  <h2>{name}</h2>
                  <p>{description}</p>
                  <span>
                    {c('Open')}
                    <ArrowRight aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
