import { studyEvent } from '@/features/planner/activity'
export const completedEvent = 'ivygoo:exam-completed'
export type Completion = { resource: string; title: string }

export function reportCompletedExam(resource: string, title: string) {
  if (typeof window !== 'undefined') {
    if(/^test:(writing|speaking):/.test(resource))void studyEvent(resource,'test')
    window.dispatchEvent(new CustomEvent<Completion>(completedEvent, { detail: { resource, title } }))
  }
}
