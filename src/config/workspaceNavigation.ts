import { BookOpen, Building2, ChartNoAxesCombined, GraduationCap, Wrench, LayoutDashboard, NotebookPen } from 'lucide-react'

export const WORKSPACE_NAVIGATION = [
  { label: 'Dashboard', mobile: 'Dashboard', path: '/dashboard', icon: LayoutDashboard,
    matches: (p: string) => p === '/' || p === '/dashboard' },
  { label: 'IELTS', mobile: 'IELTS', path: '/ielts/tests', icon: BookOpen,
    matches: (p: string) => /^\/(ielts|mock\/ielts|writing-lab|speaking-lab|shadowing-lab|podcast|articles)(\/|$)/.test(p) },
  { label: 'SAT', mobile: 'SAT', path: '/sat/mocks', icon: NotebookPen,
    matches: (p: string) => /^\/(sat|mock\/sat|vocabulary\/sat)(\/|$)/.test(p) },
  { label: 'Free Tools', mobile: 'Tools', path: '/free-tools', icon: Wrench, matches: (p: string) => p === '/free-tools' },
  { label: 'Classes', mobile: 'Classes', path: '/learning-center', icon: GraduationCap,
    matches: (p: string) => p === '/learning-center' || p.startsWith('/learning-center/') },
  { label: 'University Applications', mobile: 'Apply', path: '/admission', icon: Building2,
    matches: (p: string) => p.startsWith('/admission') },
  { label: 'My Results', mobile: 'Results', path: '/profile', icon: ChartNoAxesCombined,
    matches: (p: string) => /^\/(profile|results)(\/|$)/.test(p) },
]
