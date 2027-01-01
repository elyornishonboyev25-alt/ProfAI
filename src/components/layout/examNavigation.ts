import {
  BookOpen,
  Bot,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  Database,
  GraduationCap,
  House,
  Landmark,
  Layers,
  Library,
  PanelsTopLeft,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'
import { useAcademicSkills, useStudyGroups } from '../dashboard/crystal/StudyMenu'

export type Exam = 'ielts' | 'sat'
export type Section = {
  label: string
  icon: LucideIcon
  path?: string
  links?: [string, string, LucideIcon][]
}

export function useExamNavigation(exam: Exam): Section[] {
  const t = useBillingText()
  const { c } = useCopy()
  const skills = useAcademicSkills()
  const [, admissions] = useStudyGroups(true)
  const items: Section[] = [{ label: c('Dashboard'), icon: House, path: '/' + exam }]
  if (exam === 'ielts') {
    items.push(
      { label: t('Practice', 'Mashq', 'Практика'), icon: BookOpen, path: '/ielts/tests' },
      { label: t('Vocab', 'Lug‘at', 'Словарь'), icon: Library, path: '/vocabulary/ielts' },
    )
  } else {
    items.push(
      {
        label: t('Full Mock Tests', 'To‘liq sinovlar', 'Пробные экзамены'),
        icon: Layers,
        path: '/sat/mocks?collection=full',
      },
      { label: c('Question Bank'), icon: Database, path: '/sat/question-bank' },
      { label: c('Hard Questions'), icon: ClipboardList, path: '/sat/hard-questions' },
      { label: c('Vocabulary'), icon: Library, path: '/vocabulary/sat' },
    )
  }
  const tutor = t('AI Tutor', 'AI ustoz', 'ИИ-репетитор')
  items.push(
    {
      label: t('Study Plan', 'O‘quv rejasi', 'Учебный план'),
      icon: CalendarDays,
      path: '/dashboard?view=plan',
    },
    { label: c('Results'), icon: ChartColumn, path: '/profile?exam=' + exam },
  )
  if (exam === 'ielts') {
    items.push(
      { label: c('Leaderboard'), icon: Trophy, path: '/leaderboard' },
      { label: c('Classes'), icon: GraduationCap, path: '/learning-center' },
      { label: t('Application', 'Ariza', 'Поступление'), icon: Landmark, path: '/admission' },
      {
        label: t('Tools', 'Vositalar', 'Инструменты'),
        icon: PanelsTopLeft,
        links: [
          [c('Academic Skills'), '/academic-skills', BookOpen],
          [tutor, '/ai-tutor?exam=ielts', Bot],
          ...skills,
        ],
      },
    )
  } else {
    items.push(
      { label: tutor, icon: Bot, path: '/ai-tutor?exam=sat' },
      { label: admissions.title, icon: Landmark, path: admissions.path, links: admissions.items },
    )
  }
  return items
}
