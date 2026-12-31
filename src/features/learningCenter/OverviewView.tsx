import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useBillingText } from '@/features/billing/copy'
import bag from '@/pages/hub/class-bag.webp'
import calculator from '@/pages/hub/class-math.webp'
import dictionary from '@/pages/hub/class-book.webp'
import progress from '@/pages/hub/coach-results.webp'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ClipboardCheck,
  Layers,
  TriangleAlert,
  Sparkles,
  Target,
  UserRoundCheck,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAsyncData } from '@/hooks/useAsyncData'
import { learningCenterApi } from './api'
import { Avatar, CenterPanel, CenterSkeleton, ErrorState, StatusBadge, Trend } from './components'

export default function OverviewView({ slug, days }: { slug: string; days: number }) {
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const text = useBillingText()
  const { data, loading, error, refetch } = useAsyncData(
    () => learningCenterApi.overview(slug, days),
    [slug, days],
  )

  if (loading && !data) return <CenterSkeleton blocks={8} />
  if (error) return <ErrorState message={error} onRetry={() => void refetch()} />
  if (!data) return null

  const chart = data.activity.map((point) => ({
    ...point,
    label: new Date(`${point.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  }))

  const m = data.metrics
  const metrics = [
    [bag, uiCopy('Total students'), m.totalStudents],
    [calculator, uiCopy('Average SAT'), m.averageSat ?? '—'],
    [dictionary, uiCopy('Average IELTS'), m.averageIelts?.toFixed(1) ?? '—'],
    [progress, uiCopy('Students improving'), m.studentsImproving + '%'],
  ] as const
  const attempts = text('Attempts', 'Urinishlar', 'Попытки')
  const students = uiCopy('Active students')
  const dots = chart.length <= 32 ? { r: 4, fill: 'white', strokeWidth: 2 } : false
  return (
    <div className="class-overview" aria-busy={loading}>
      <dl className="class-metrics">
        {metrics.map(([image, label, value]) => (
          <div key={label}>
            <dt>
              <img src={image} alt="" />
              <span>{label}</span>
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="class-data">
        <section className="class-activity">
          <header>
            <h2>
              <UiText text="Learning activity" />
            </h2>
            <div>
              <span>{attempts}</span>
              <span>{students}</span>
            </div>
          </header>
          <div className="class-chart">
            {chart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart} margin={{ left: -18, right: 31, top: 8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="centerAttempts" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#003dff" stopOpacity={0.28} />
                      <stop offset="1" stopColor="#003dff" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="centerStudents" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#8792a4" stopOpacity={0.2} />
                      <stop offset="1" stopColor="#8792a4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#c7d4f1" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: '0.94em', fill: '#64748b', fontWeight: 700 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={28}
                  />
                  <YAxis
                    tick={{ fontSize: '0.94em', fill: '#384568' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 14,
                      border: '1px solid #d8dce2',
                      boxShadow: '0 16px 40px rgba(15,23,42,.12)',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="linear"
                    isAnimationActive={false}
                    dot={dots}
                    name={attempts}
                    dataKey="attempts"
                    stroke="#003dff"
                    strokeWidth={3}
                    fill="url(#centerAttempts)"
                  />
                  <Area
                    type="linear"
                    isAnimationActive={false}
                    dot={dots}
                    name={students}
                    dataKey="activeStudents"
                    stroke="#8792a4"
                    strokeWidth={2}
                    fill="url(#centerStudents)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm font-semibold text-slate-400">
                <UiText text={'Activity appears after students complete their first test.'} />
              </div>
            )}
          </div>
        </section>
        <section className="class-performance">
          <h2>{text('Class performance', 'Sinf natijalari', 'Успеваемость')}</h2>
          <div>
            <ClipboardCheck />
            <span>
              <UiText text="Assignment completion" />
              <progress
                max={100}
                value={m.assignmentsCompleted}
                aria-label={uiCopy('Assignment completion')}
              />
            </span>
            <b>{m.assignmentsCompleted}%</b>
          </div>
          <div>
            <Layers />
            <span>
              <UiText text="Groups monitored" />
            </span>
            <b>{m.groups}</b>
          </div>
          <button onClick={() => navigate(`/learning-center/${slug}/students?status=NEEDS_ATTENTION`)}>
            <TriangleAlert />
            <span>{text('Needs attention', 'E’tibor kerak', 'Требуют внимания')}</span>
            <b>{data.needsAttention.length}</b>
          </button>
          <button className="class-open" onClick={() => navigate(`/learning-center/${slug}/students`)}>
            {text('View students', 'O‘quvchilarni ko‘rish', 'Все ученики')} <ArrowRight />
          </button>
        </section>
      </div>
      <details className="class-reports">
        <summary>
          {text(
            'Student and teacher reports',
            'O‘quvchi va o‘qituvchi hisobotlari',
            'Отчёты учеников и учителей',
          )}
        </summary>
        <p>
          {m.satStudents} SAT · {m.ieltsStudents} IELTS · {m.activeTeachers}{' '}
          {text('active teachers', 'faol o‘qituvchi', 'активных преподавателей')}
        </p>
        <div className="grid gap-5 xl:grid-cols-2">
          <StudentList
            title={uiCopy('Top improving students')}
            eyebrow="Momentum leaders"
            students={data.topImproving}
            icon={<Sparkles className="h-5 w-5" />}
            empty="Progress leaders appear after at least two test results."
            onOpen={(id) => navigate(`/learning-center/${slug}/students/${id}`)}
          />
          <StudentList
            title={uiCopy('Students who need attention')}
            eyebrow="Intervention queue"
            students={data.needsAttention}
            icon={<Target className="h-5 w-5" />}
            empty="No students currently require urgent attention."
            onOpen={(id) => navigate(`/learning-center/${slug}/students/${id}`)}
          />
        </div>

        {data.teacherPerformance.length ? (
          <CenterPanel className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-ivy-700">
                  <UiText text={'Team performance'} />
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-950">
                  <UiText text={'Teacher cohort outcomes'} />
                </h2>
              </div>
              <UserRoundCheck className="h-6 w-6 text-ivy-600" />
            </div>
            <div className="mt-5 grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
              {data.teacherPerformance.map((teacher) => (
                <article
                  key={`${teacher.id}-${teacher.groupName}`}
                  className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <div className="flex items-center gap-3">
                    <Avatar name={teacher.fullName} url={teacher.avatarUrl} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{teacher.fullName}</p>
                      <p className="truncate text-xs font-semibold text-slate-500">{teacher.groupName}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <UiText text="Normalized average" />
                      </p>
                      <p className="text-xl font-bold text-slate-950">{teacher.averageScore}%</p>
                    </div>
                    <p className="text-xs font-bold text-emerald-600">
                      {teacher.improving}/{teacher.students} <UiText text={'improving'} />
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </CenterPanel>
        ) : null}
      </details>
    </div>
  )
}

function StudentList({
  title,
  eyebrow,
  students,
  icon,
  empty,
  onOpen,
}: {
  title: string
  eyebrow: string
  students: CenterOverviewStudent[]
  icon: React.ReactNode
  empty: string
  onOpen: (id: string) => void
}) {
  return (
    <CenterPanel className="p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-ivy-700">
            <UiText text={eyebrow} />
          </p>
          <h2 className="mt-1 text-xl font-bold text-slate-950">
            <UiText text={title} />
          </h2>
        </div>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-ivy-50 text-ivy-700">{icon}</span>
      </div>
      <div className="mt-4 divide-y divide-slate-100">
        {students.length ? (
          students.map((student) => (
            <button
              key={student.id}
              type="button"
              onClick={() => onOpen(student.id)}
              className="group flex w-full items-center gap-3 py-3 text-left"
            >
              <Avatar name={student.fullName} url={student.avatarUrl} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-bold text-slate-900">{student.fullName}</p>
                  <StatusBadge status={student.status} />
                </div>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400">
                  {student.attempts} <UiText text={'attempts ·'} />{' '}
                  {[
                    student.currentIelts !== null ? `IELTS ${student.currentIelts.toFixed(1)}` : '',
                    student.currentSat !== null ? `SAT ${student.currentSat}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || <UiText text="Baseline pending" />}
                </p>
              </div>
              <Trend value={student.improvement} compact />
              <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-ivy-700" />
            </button>
          ))
        ) : (
          <p className="py-10 text-center text-sm font-semibold text-slate-400">
            <UiText text={empty} />
          </p>
        )}
      </div>
    </CenterPanel>
  )
}

type CenterOverviewStudent = Awaited<ReturnType<typeof learningCenterApi.overview>>['topImproving'][number]
