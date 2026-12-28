import { useState } from 'react'
import { ArrowDown, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useBillingText } from '@/features/billing/copy'
import './score-hero.css'

const universities = ['Stanford', 'Oxford', 'MIT', 'Cambridge', 'Yale', 'Columbia']

export default function ScoreHero() {
  const t = useBillingText()
  const [exam, setExam] = useState<'IELTS' | 'SAT'>('IELTS')
  return <section className="score-hero" id="top">
    <div className="score-switch" role="group" aria-label={t('Exam', 'Imtihon', 'Экзамен')}>
      {(['IELTS', 'SAT'] as const).map(option => <button key={option} type="button"
        aria-pressed={exam === option} onClick={() => setExam(option)}>{option}</button>)}
    </div>
    <div className="score-stage">
      <div className="score-orbit" aria-hidden="true">
        {universities.map(name => <span key={name}>{name}</span>)}
      </div>
      <div className="score-target" aria-live="polite">
        <small>{exam === 'IELTS' ? t('Target band', 'Maqsad bandi', 'Целевой балл IELTS') : t('Target score', 'Maqsad bali', 'Целевой балл SAT')}</small>
        <strong key={exam} data-exam={exam}>{exam === 'IELTS' ? '9.0' : '1600'}</strong>
      </div>
    </div>
    <h1>{t('Where will your score take you?', 'Balingiz sizni qayerga olib boradi?', 'Куда приведёт ваш результат?')}</h1>
    <p>{t('Prepare for IELTS and Digital SAT with timed mocks, writing feedback and AI coaching.',
      'IELTS va Digital SAT uchun vaqtli sinovlar, yozma ish tahlili va AI bilan tayyorlaning.',
      'Готовьтесь к IELTS и Digital SAT с пробными экзаменами, разбором эссе и ИИ-наставником.')}</p>
    <div className="score-actions">
      <Link className="launch-primary" to="/register" state={{ exam }}>{t('Start preparing', 'Tayyorgarlikni boshlash', 'Начать подготовку')} <ArrowRight size={17}/></Link>
      <a className="launch-secondary" href="#platform">{t('Explore IvyGoo', 'IvyGoo bilan tanishish', 'Посмотреть платформу')} <ArrowDown size={16}/></a>
    </div>
  </section>
}
