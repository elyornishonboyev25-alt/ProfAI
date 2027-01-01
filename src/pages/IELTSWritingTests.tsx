import { useDeferredValue, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import CompactIeltsCatalog from '@/components/catalog/TestLibraryCatalog'
import WritingCatalogFilters from '@/components/catalog/WritingCatalogFilters'
import { getWritingTaskCategory, readWritingCatalogFilters, writingTaskTopic, type WritingCatalogMode, type WritingCategoryId } from '@/utils/writingCatalogCategories'
import type { CompactIeltsTestRow } from '@/components/catalog/CompactIeltsCatalog'
import { getWritingFullTestCatalog, standaloneWritingTasks } from '@/data/writingTestData'
import { orderProductiveLibrary } from '@/data/cambridgeProductiveTests'
import { useAuthStore, type AuthState } from '@/store/authStore'
import { getWritingAnalysisHistory } from '@/utils/writingAnalysisStorage'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { getCatalogMockResults, writingCatalogResult } from '@/utils/ieltsCatalogResults'

export default function IELTSWritingTests({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state: AuthState) => state.user)
  const navigationState = location.state as { entry?: string; from?: string; catalogFilter?: string; catalogSkill?: string; mock?: { id: string; section: string } } | null
  const fromMock = navigationState?.entry === 'mock-ielts'
  const [searchTerm, setSearchTerm] = useState('')
  const { mode: activeFilter, category: activeCategory } = readWritingCatalogFilters(
    location.search,
    embedded ? 'full' : navigationState?.catalogSkill === 'writing' ? navigationState.catalogFilter : 'full',
  )
  const catalog = useMemo(() => getWritingFullTestCatalog(), [])
  const { counts, modeCounts } = useMemo(() => {
    const counts: Record<string, number> = {}
    const modeCounts = { full: 0, task1: 0, task2: 0 }
    for (const test of catalog) {
      if (!test.available) continue
      modeCounts.full++
      for (const task of test.tasks) {
        if (!task.available) continue
        modeCounts[task.taskType]++
        const category = getWritingTaskCategory(task)
        if (category) counts[category.id] = (counts[category.id] ?? 0) + 1
      }
    }
    for (const task of standaloneWritingTasks) {
      modeCounts.task1++
      const category = getWritingTaskCategory(task)
      if (category) counts[category.id] = (counts[category.id] ?? 0) + 1
    }
    return { counts, modeCounts }
  }, [catalog])
  const selectFilters = (mode: WritingCatalogMode, category: WritingCategoryId | 'all') => {
    const params = new URLSearchParams(location.search)
    params.set('writingTask', mode)
    if (mode !== 'full' && category !== 'all') params.set('writingType', category)
    else params.delete('writingType')
    navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, {
      replace: true, state: location.state, preventScrollReset: true,
    })
  }
  const deferredSearchTerm = useDeferredValue(searchTerm)
  const revision = useAccountDataRevision('catalog')
  const history = useMemo(
    () => getWritingAnalysisHistory(user?.id),
    [user?.id, revision],
  )
  const mockResults = useMemo(() => getCatalogMockResults(user?.id, 'writing'), [user?.id, revision])

  const rows = useMemo<CompactIeltsTestRow[]>(
    () => {
      const full = orderProductiveLibrary(catalog).flatMap<CompactIeltsTestRow>(({ test, number, coverNumber }) => {
      if (activeFilter !== 'full') {
        return test.tasks
          .filter((task) => task.taskType === activeFilter && (activeCategory === 'all' || getWritingTaskCategory(task)?.id === activeCategory))
          .map((task) => ({
            id: task.id,
            number,
            cambridge: test.cambridge,
            coverNumber,
            title: `Writing Task ${activeFilter === 'task1' ? 1 : 2} · Test ${number}`,
            subtitle: test.cambridge ? `Cambridge IELTS ${test.cambridge.book} · Test ${test.cambridge.test} · ${writingTaskTopic(task)}` : writingTaskTopic(task),
            badge: [activeFilter === 'task1' ? 'Task 1' : 'Task 2', getWritingTaskCategory(task)?.label].filter(Boolean).join(' · '),
            durationMinutes: task.durationMinutes,
            detail: `${task.suggestedWordCount.min}+ words`,
            available: test.available && task.available,
            ...writingCatalogResult(history, test, task.id, mockResults),
          }))
      }
      return [{
        id: test.id,
        practice: test.tasks.filter(task => task.available).map(task => ({
          part: task.taskType === 'task1' ? 1 : 2,
          label: writingTaskTopic(task),
          taskId: task.id,
        })),
        keywords: test.tasks.map(task => task.prompt).join(' '),
        number,
        cambridge: test.cambridge,
        coverNumber,
        title: `Writing Full Test ${number}`,
        subtitle: test.cambridge ? `Cambridge IELTS ${test.cambridge.book} · Test ${test.cambridge.test}`
          : test.available ? test.tasks.map(task => `${task.taskType === 'task1' ? 'Task 1' : 'Task 2'}: ${getWritingTaskCategory(task)?.label ?? 'Writing'}`).join(' · ') : 'New full test in preparation',
        badge: 'Full test',
        durationMinutes: 60,
        detail: '2 tasks · 400+ words',
        available: test.available,
        ...writingCatalogResult(history, test, undefined, mockResults),
      }]
      })
      if (activeFilter === 'task2') return full
      const topics = standaloneWritingTasks.flatMap<CompactIeltsTestRow>((task, i) => {
        const category = getWritingTaskCategory(task)
        if (activeFilter !== 'full' && activeCategory !== 'all' && activeCategory !== category?.id) return []
        return [{
          id: task.id, number: catalog.length + i + 1, isNew: true,
          title: task.title, subtitle: task.prompt.split('\n')[0],
          badge: 'Writing Task 1', detail: '150+ words',
          durationMinutes: task.durationMinutes, available: task.available,
          keywords: category?.label,
          ...writingCatalogResult(history, { id: task.id, tasks: [task] }, task.id, mockResults),
        }]
      })
      return [...full, ...topics]
    },
    [catalog, activeFilter, activeCategory, history, mockResults],
  )

  const visibleRows = useMemo(() => {
    const query = deferredSearchTerm.trim().toLowerCase()
    if (!query) return rows
    return rows.filter((row) => `${row.title} ${row.subtitle} ${row.badge}`.toLowerCase().includes(query))
  }, [deferredSearchTerm, rows])

  return (
    <CompactIeltsCatalog
      embedded={embedded}
      section="writing"
      rows={visibleRows}
      searchTerm={searchTerm}
      onSearchChange={setSearchTerm}
      activeFilter={activeFilter}
      contentFilterCount={Number(activeFilter !== 'full') + Number(activeCategory !== 'all')}
      contentFilters={<WritingCatalogFilters mode={activeFilter} category={activeCategory} counts={counts} modeCounts={modeCounts} onChange={selectFilters} />}
      onResetFilters={() => selectFilters('full', 'all')}
      onBack={() => navigate(fromMock ? '/ielts/tests#mocks' : '/ielts', fromMock ? { state: { from: navigationState?.from } } : undefined)}
      onLaunch={(row) => row.available && navigate(`/ielts/writing/test/${row.id}`, { state: { ...navigationState, catalogFilter: row.id.startsWith('writing-topic-') ? 'task1' : activeFilter, catalogSkill: 'writing', returnTo: `${location.pathname}${location.search}${location.hash}` } })}
    />
  )
}
