import type { ReactNode } from 'react'
import type { Goals, StudyTask } from '../../../backend/src/utils/studySchedule'
export type SavedPlan = Omit<Goals, 'dates'> & { dates: (string | null)[]; tz: string }
export type PlanView = {
  g: Goals | null
  paid: boolean
  tasks?: StudyTask[]
  wins?: number
  promote?: boolean
  serial?: number
}
export function Journey(props: {
  initial: Partial<Goals>
  save: (plan: SavedPlan) => void
  user: boolean
  children?: ReactNode
  busy: boolean
  error: string
}): JSX.Element
export type HomeProfile = {
  name: string
  streak: number
  draft?: { title: string; resume: () => void }
}
export function StudyHome(
  props: HomeProfile & {
    loading: boolean
    data?: PlanView | null
    day: number
    D: (day: number) => void
    retry: () => void
  },
): JSX.Element
