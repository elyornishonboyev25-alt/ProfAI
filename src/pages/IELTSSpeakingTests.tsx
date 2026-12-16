import { useCopy } from '@/i18n/interface'
import UiText from '@/components/common/UiText'
import { useDeferredValue, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Crown, Sparkles } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'

import CompactIeltsCatalog from '@/components/catalog/TestLibraryCatalog'
import type { CompactIeltsTestRow } from '@/components/catalog/CompactIeltsCatalog'
import { useFeatureTrial } from '@/hooks/useFeatureTrial'
import { getCompletedSpeakingTestIds, getIeltsSpeakingDayCatalog, getIeltsSpeakingFullMockCatalog } from '@/utils/ieltsSpeakingCatalog'
import { useAuthStore, type AuthState } from '@/store/authStore'
import { useAccountDataRevision } from '@/hooks/useAccountDataRevision'
import { accountStorageFor } from '@/utils/accountStorage'
import { recoverSpeakingDayHistory } from '@/utils/speakingDayHistory'
import { useSpeakingStore } from '@/store/speakingStore'
import { getCatalogMockResults, speakingCatalogResult } from '@/utils/ieltsCatalogResults'
import { orderProductiveLibrary } from '@/data/cambridgeProductiveTests'

export default function IELTSSpeakingTests({ embedded = false }: { embedded?: boolean } = {}) {
  const { c: uiCopy } = useCopy()
  const navigate = useNavigate()
  const location = useLocation()
  const user = useAuthStore((state: AuthState) => state.user)
  const navigationState = location.state as { entry?: string; from?: string; catalogFilter?: string; catalogSkill?: string } | null
  const fromMock = navigationState?.entry === 'mock-ielts'
  const speakingTrial = useFeatureTrial('speakingDaily')
  const [showTrialGate, setShowTrialGate] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [activeFilter, setActiveFilter] = useState(embedded ? 'full' : navigationState?.catalogSkill === 'speaking' ? navigationState.catalogFilter ?? 'full' : 'full')
  const deferredSearchTerm = useDeferredValue(searchTerm)
  const revision = useAccountDataRevision('catalog')
  const completedTestIds = useMemo(() => getCompletedSpeakingTestIds(user?.id), [user?.id, revision])
  const sessions = useSpeakingStore(state => state.sessions)
  const mockResults = useMemo(() => getCatalogMockResults(user?.id, 'speaking'), [user?.id, revision])

  const rows = useMemo<CompactIeltsTestRow[]>(
    () => activeFilter === 'full'
      ? orderProductiveLibrary(getIeltsSpeakingFullMockCatalog()).map(({ test, number, coverNumber }) => ({
        id: test.id,
        number,
        cambridge: test.cambridge,
        coverNumber,
        title: `Speaking Full Test ${number}`,
        subtitle: test.subtitle,
        badge: 'Full test',
        durationMinutes: test.durationMinutes,
        detail: '3 parts · AI feedback',
        available: test.available,
        completed: false,
        ...(completedTestIds.has(test.id) ? { assessmentPending: true, progressLabel: 'Assessment pending' } : {}),
        ...speakingCatalogResult(sessions, user?.id, test, mockResults),
      }))
      : getIeltsSpeakingDayCatalog()
        .filter((test) => `part-${test.part}` === activeFilter)
        .map((test) => ({
          id: test.id,
          number: test.day,
          title: `Speaking Part ${test.part} · Day ${test.day}`,
          subtitle: test.subtitle,
          badge: `Part ${test.part}`,
          durationMinutes: test.durationMinutes,
          detail: 'AI feedback',
          available: test.available,
          completed: false,
          ...(completedTestIds.has(test.id) ? { assessmentPending: true, progressLabel: 'Assessment pending' } : {}),
          ...speakingCatalogResult(sessions, user?.id, test, mockResults),
        })),
    [activeFilter, completedTestIds, sessions, user?.id, mockResults],
  )

  const visibleRows = useMemo(() => {
    const query = deferredSearchTerm.trim().toLowerCase()
    if (!query) return rows
    return rows.filter((row) => `${row.title} ${row.subtitle} ${row.badge}`.toLowerCase().includes(query))
  }, [deferredSearchTerm, rows])

  const handleLaunch = (row: CompactIeltsTestRow) => {
    if (!row.available) return
    if (activeFilter !== 'full' && speakingTrial.locked) {
      setShowTrialGate(true)
      return
    }
    if (activeFilter !== 'full') speakingTrial.consume()
    if (row.completed && activeFilter !== 'full') {
      recoverSpeakingDayHistory(user?.id ?? 'guest')
      const storage = accountStorageFor(user?.id ?? 'guest')
      const key = `profai:speaking:day:${row.id}`
      try {
        const session = JSON.parse(storage.getItem(key) ?? 'null')
        if (session?.finished) storage.removeItem(key)
      } catch { /* Keep an unfinished attempt available for recovery. */ }
    }
    navigate(`/ielts/speaking/test/${row.id}`, {
      state: fromMock
        ? { entry: 'mock-ielts', from: navigationState?.from ?? 'tests', catalogFilter: activeFilter, catalogSkill: 'speaking' }
        : { entry: 'ielts-speaking', catalogFilter: activeFilter, catalogSkill: 'speaking' },
    })
  }

  return (
    <>
      <AnimatePresence>
        {showTrialGate ? (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.button
              type="button"
              aria-label={uiCopy("Close")}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
              onClick={() => setShowTrialGate(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              className="relative w-full max-w-md rounded-[1.75rem] bg-white p-7 text-center shadow-2xl"
            >
              <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-amber-700">
                <Crown className="h-3.5 w-3.5" /> <UiText text={"Premium access"} />
              </p>
              <h2 className="mt-4 text-2xl font-black text-slate-950"><UiText text={"Free sessions used"} /></h2>
              <p className="mt-2 text-sm text-slate-600"><UiText text={"Premium gives you unlimited AI speaking feedback."} /></p>
              <div className="mt-5 flex justify-center gap-2">
                <button type="button" onClick={() => setShowTrialGate(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700"> <UiText text={"Close"} /> </button>
                <button type="button" onClick={() => navigate('/premium')} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white"> <UiText text={"View Premium"} /> </button>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <CompactIeltsCatalog
        embedded={embedded}
        section="speaking"
        rows={visibleRows}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        filters={[{ value: 'full', label: 'Full Test' }, { value: 'part-1', label: 'Part 1' }, { value: 'part-2', label: 'Part 2' }, { value: 'part-3', label: 'Part 3' }]}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        onBack={() => navigate(fromMock ? '/ielts/tests#mocks' : '/ielts', fromMock ? { state: { from: navigationState?.from } } : undefined)}
        onLaunch={handleLaunch}
        headerExtra={activeFilter !== 'full' && !speakingTrial.isPremium && Number.isFinite(speakingTrial.remaining) ? (
          <span className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-bold text-amber-700">
            <Sparkles className="h-3.5 w-3.5" />
            {Math.max(0, speakingTrial.remaining)} <UiText text={"free"} />
          </span>
        ) : undefined}
      />
    </>
  )
}
