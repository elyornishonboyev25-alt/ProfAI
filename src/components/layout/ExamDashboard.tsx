import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useExamNavigation, type Exam } from './examNavigation'

export default function ExamDashboard({ exam }: { exam: Exam }) {
  const groups = useExamNavigation(exam)
  return <div className="exam-overview">
    <h1>{exam === 'ielts' ? 'IELTS' : 'Digital SAT'}</h1>
    {groups.map(({ title, items }) => <section key={title}>
      <h2>{title}</h2>
      <div className="exam-grid">{items.map(([label, path, Icon]) =>
        <Link key={path} to={path}><Icon aria-hidden="true"/><span>{label}</span><ArrowUpRight aria-hidden="true"/></Link>
      )}</div>
    </section>)}
  </div>
}
