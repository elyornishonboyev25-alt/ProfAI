import ConfirmDialog from '@/components/common/ConfirmDialog'
import { flushSync } from 'react-dom'
import { useAuthStore } from '@/store/authStore'
import { discardCurrentIeltsAnswers } from '@/utils/discardCurrentIeltsAnswers'
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { UNSAFE_NavigationContext, parsePath, useLocation, type To } from 'react-router-dom'
import { hasActiveTest } from '@/hooks/useActiveTest'
import { useTestExitGuard } from '@/hooks/useTestExitGuard'
import { useBillingText } from '@/features/billing/copy'
import { getFullMockCompletedSections, getFullMockPendingSection, getFullMockSectionRedirect, type MockSectionKey } from '@/utils/ieltsMockCatalog'

/** Protect button, link, browser-history and document exits with one confirmation. */
export default function IeltsTestExitGuard({ children, mockId, active }: {
  children: ReactNode
  mockId?: string
  active?: () => boolean
}) {
  const text = useBillingText()
  const owner = useAuthStore(state => state.user?.id ?? 'guest')
  const location = useLocation()
  const { navigator } = useContext(UNSAFE_NavigationContext)
  const [open, setOpen] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const pending = useRef<(() => void) | null>(null)
  const focus = useRef<HTMLElement | null>(null)
  const leaving = useRef(false)
  const current = useRef({ location, mockId, active })
  current.current = { location, mockId, active }
  const isActive = () => !leaving.current && (current.current.active?.() ?? hasActiveTest())
  const show = () => { if (!open) focus.current = document.activeElement as HTMLElement | null; setOpen(true) }
  const { cancelExit, confirmExit } = useTestExitGuard(isActive, show)
  const close = () => { pending.current = null; cancelExit(); setOpen(false); focus.current?.focus() }
  useLayoutEffect(() => { leaving.current = false; pending.current = null; setOpen(false); setDiscarding(false) }, [location.key])

  useLayoutEffect(() => {
    const push = navigator.push
    const replace = navigator.replace
    const go = navigator.go
    const allowed = (to: To, state?: unknown) => {
      if (!isActive()) return true
      const { location: route, mockId: id } = current.current
      const target = typeof to === 'string' ? parsePath(to) : to
      // Canonical URL changes, section transitions and a submitted result keep
      // the same attempt; they must work even when an exam timer submits it.
      if (!target.pathname || target.pathname === route.pathname) return true
      const payload = state as { mock?: { id?: string; section?: MockSectionKey }; result?: { testId?: string }; completedSection?: MockSectionKey; savedResults?: boolean } | null
      if (payload?.result?.testId && target.pathname === `/results/${payload.result.testId}`) return true
      if (id && payload?.mock?.id === id && payload.mock.section && getFullMockSectionRedirect(id, payload.mock.section, target.pathname) === null) return true
      if (id && payload?.mock?.id === id && target.pathname === getFullMockPendingSection(id)?.launchPath) return true
      if (id && payload?.mock?.id === id && payload.mock.section && target.pathname === `/mock/ielts/${id}`
        && getFullMockSectionRedirect(id, payload.mock.section, route.pathname) === target.pathname) return true
      // A submitted section hands off to the mock page, which asks before the next one.
      if (id && target.pathname === `/mock/ielts/${id}` && payload?.completedSection) return true
      // Reading the current attempt's saved report preserves its unfinished Speaking session.
      if (id && target.pathname === `/mock/ielts/${id}` && payload?.savedResults && getFullMockCompletedSections(id).length > 0) return true
      return !!id && target.pathname === `/mock/ielts/${id}` && getFullMockCompletedSections(id).length === 4
    }
    const block = (leave: () => void) => { pending.current = leave; show() }
    const exitState = (to: To, state: unknown) => {
      const target = typeof to === 'string' ? parsePath(to) : to
      // Returning to this attempt's overview does not start/replace a draft.
      return current.current.mockId && target.pathname === `/mock/ielts/${current.current.mockId}`
        ? { ...(state && typeof state === 'object' ? state : {}), resumeIntent: true }
        : state
    }
    navigator.push = (to, state, options) => {
      if (allowed(to, state)) push(to, state, options)
      else block(() => push(to, exitState(to, state), options))
    }
    navigator.replace = (to, state, options) => {
      if (allowed(to, state)) replace(to, state, options)
      else block(() => replace(to, exitState(to, state), options))
    }
    navigator.go = delta => { if (isActive()) block(() => go(delta)); else go(delta) }
    return () => { navigator.push = push; navigator.replace = replace; navigator.go = go }
  }, [navigator])

  return <>{!discarding && children}<ConfirmDialog open={open}
    title={text('Save and exit?', 'Saqlash va chiqish?', 'Сохранить и выйти?')}
    description={text('Save to resume later, or discard this unfinished section’s answers, notes and recordings. Completed results stay saved. Saved timed tests keep their original deadline.', 'Keyin davom ettirish uchun saqlang yoki joriy tugallanmagan bo‘limning javoblari, qaydlari va audio yozuvlarini o‘chiring. Topshirilgan natijalar saqlanadi. Saqlangan vaqtli testning muddati o‘zgarmaydi.', 'Сохраните для продолжения позже или удалите ответы, заметки и записи текущего незавершённого раздела. Завершённые результаты сохранятся. Срок сохранённого теста не меняется.')}
    confirmLabel={text('Save & exit', 'Saqlash va chiqish', 'Сохранить и выйти')}
    cancelLabel={text('Continue test', 'Testni davom ettirish', 'Продолжить тест')}
    discardLabel={text('Discard & exit', 'Saqlamasdan chiqish', 'Удалить и выйти')}
    onDiscard={async () => {
      const leave = pending.current
      // Flush and detach autosave/recording callbacks before deleting their data.
      flushSync(() => setDiscarding(true))
      await discardCurrentIeltsAnswers(owner, current.current.location, current.current.mockId)
      pending.current = null; leaving.current = true
      confirmExit(() => setOpen(false), () => leave?.())
    }}
    onClose={close} onConfirm={() => {
      const leave = pending.current; pending.current = null; leaving.current = true
      confirmExit(() => { setOpen(false) }, () => leave?.())
    }} /></>
}
