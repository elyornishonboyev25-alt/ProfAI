import { AudioLines, BookOpen, Bot, CalendarDays, ChartColumn, ClipboardList, Database, Headphones, Layers, Library, Mic, Newspaper, PenLine, Radio, Trophy, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useBillingText } from '@/features/billing/copy'
import { useCopy } from '@/i18n/interface'

export type Exam = 'ielts' | 'sat'
type Item = [string, string, LucideIcon]
type Group = { title: string; items: Item[]; collapsible?: boolean }

export function useExamNavigation(exam: Exam): Group[] {
  const t = useBillingText()
  const { c } = useCopy()
  const ielts = exam === 'ielts'
  const practice: Item[] = [[t('Full Mock Tests', 'To‘liq sinovlar', 'Пробные экзамены'), ielts ? '/ielts/tests#mocks' : '/sat/mocks?collection=full', Layers]]
  if (ielts) {
    practice.push([c('Listening'), '/ielts/listening/tests', Headphones], [c('Reading'), '/ielts/reading/tests', BookOpen],
      [c('Writing'), '/ielts/writing/tests', PenLine], [c('Speaking'), '/ielts/speaking/tests', Mic])
  } else {
    practice.push([c('Question Bank'), '/sat/question-bank', Database], [c('Hard Questions'), '/sat/hard-questions', ClipboardList])
  }
  const skills: Item[] = [[c('Vocabulary'), '/vocabulary/' + exam, Library]]
  if (ielts) skills.push([c('Shadowing'), '/shadowing-lab', AudioLines], [c('Articles'), '/articles', Newspaper],
    [t('Listening podcasts', 'Tinglash podkastlari', 'Подкасты для аудирования'), '/podcast?track=listening', Headphones],
    [t('Speaking podcasts', 'Suhbat podkastlari', 'Подкасты для речи'), '/podcast?track=speaking', Radio])
  const groups: Group[] = [
    { title: t('Practice', 'Mashq', 'Практика'), items: ielts ? practice : [...practice, ...skills] },
    ...(ielts ? [{ title: c('Academic Skills'), items: skills, collapsible: true }] : []),
    { title: t('Progress', 'O‘zlashtirish', 'Прогресс'), items: [
      [t('Study plan', 'O‘quv rejasi', 'Учебный план'), '/dashboard?view=plan', CalendarDays],
      [c('Results'), '/profile?exam=' + exam, ChartColumn],
    ] },
  ]
  if (ielts) groups.push({ title: c('Community'), items: [[c('Speaking Zone'), '/community', Users], [c('Leaderboard'), '/leaderboard', Trophy]] })
  return [...groups, { title: 'AI', items: [[c('AI Coach'), '/ai-tutor?exam=' + exam, Bot]] }]
}
