import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import type { AuthUser } from '@/types/platform'
import { isPremiumUser } from '@/utils/premiumAccess'
import { useAccountUsageStore } from '@/store/accountUsageStore'

function protectStreak(incoming: AuthUser | null, current: AuthUser | null) {
  if (!incoming || incoming.id !== current?.id) return incoming
  const before = current?.currentStreak
  const after = incoming.currentStreak
  if (!Number.isFinite(before) && !Number.isFinite(after)) return incoming
  return { ...incoming, currentStreak: Math.max(Number.isFinite(before) ? before! : 0, Number.isFinite(after) ? after : 0) }
}

// Safari can expose localStorage while temporarily throwing on access (private
// browsing, storage pressure, or a damaged value). Zustand otherwise skips its
// hydration callback and the application waits on the loading screen forever.
const AUTH_STORE_KEY = 'smart-test-pro-auth-v2'
let memoryOnly = false
const resilientLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return typeof window === 'undefined' ? null : window.localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value)
      memoryOnly = false
    } catch {
      // Photos and billing details are re-fetched after login. Make room for
      // the credentials first, without deleting the only valid copy on failure.
      try {
        const snapshot = JSON.parse(value)
        const state = snapshot.state
        if (state?.user && state.refreshToken) {
          delete state.user.avatarUrl
          delete state.user.access
          window.localStorage.setItem(name, JSON.stringify(snapshot))
          memoryOnly = false
          return
        }
      } catch {
        try {
          const previous = JSON.parse(window.localStorage.getItem(name) || 'null')?.state
          const next = JSON.parse(value).state
          if (previous?.refreshToken && previous.refreshToken === next.refreshToken &&
              previous.accessToken === next.accessToken && previous.user?.id === next.user?.id) return
        } catch { /* Storage is unavailable. */ }
      }
      // Never restore stale credentials after a quota error.
      memoryOnly = true
      try { window.localStorage.removeItem(name) } catch { /* Storage is blocked. */ }
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name)
    } catch {
      // There is nothing else to clear when browser storage is unavailable.
    }
  },
}

export type AuthState = {
  user: AuthUser | null
  accessToken: string | null
  refreshToken: string | null
  refreshRequestId?: string
  hydrated: boolean
  setSession: (payload: { user: AuthUser; accessToken: string; refreshToken: string }) => void
  updateUserProgress: (payload: { xp?: number; level?: number; currentStreak?: number }) => void
  setUserNickname: (nickname: string) => void
  setUserAvatar: (avatarUrl: string | null) => void
  setUserFullName: (fullName: string) => void
  setOnboardingCompleted: (completed: boolean) => void
  clearSession: () => void
  setHydrated: (value: boolean) => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (rawSet, get, api) => {
      // Storage events can arrive after a background tab updates profile/XP.
      // Adopt the latest credentials before every non-session write, including
      // direct setState calls, so that write cannot persist a revoked token.
      const guard = (write: typeof rawSet): typeof rawSet => ((partial, replace) => {
        const explicitSession = typeof partial !== 'function' &&
          ('accessToken' in partial || 'refreshToken' in partial)
        if (!explicitSession) {
          const current = get()
          const saved = readStoredSession()
          if (current && saved && (saved.accessToken !== current.accessToken || saved.refreshToken !== current.refreshToken || saved.refreshRequestId !== current.refreshRequestId)) {
            if (saved.user?.id !== current.user?.id || !saved.accessToken) useAccountUsageStore.getState().resetUsage()
            rawSet({ ...saved, user: protectStreak(saved.user, current.user) })
            // A queued update belongs to the account that initiated it.
            if (saved.user?.id !== current.user?.id) return
          }
        }
        const protectedUpdate = (state: AuthState) => {
          const patch = typeof partial === 'function' ? partial(state) : partial
          return patch && 'user' in patch ? { ...patch, user: protectStreak(patch.user ?? null, state.user) } : patch
        }
        if (replace === true) write(protectedUpdate as (state: AuthState) => AuthState, true)
        else write(protectedUpdate, false)
      }) as typeof rawSet
      const set = guard(rawSet)
      api.setState = guard(api.setState)
      return {
        user: null,
        accessToken: null,
        refreshToken: null,
        hydrated: false,
        setSession: ({ user, accessToken, refreshToken }: { user: AuthUser; accessToken: string; refreshToken: string }) => {
          set({
            user: {
              ...user,
              premium: isPremiumUser(user),
            },
            accessToken,
            refreshToken,
            refreshRequestId: globalThis.crypto?.randomUUID?.(),
          })
          // A friend's invitation link is applied once the visitor has an account.
        },
        updateUserProgress: ({ xp, level, currentStreak }: { xp?: number; level?: number; currentStreak?: number }) =>
          set((state) => {
            if (!state.user) return {}
            return {
              user: {
                ...state.user,
                xp: xp ?? state.user.xp,
                level: level ?? state.user.level,
                currentStreak: currentStreak ?? state.user.currentStreak,
              },
            }
          }),
        setUserNickname: (nickname: string) =>
          set((state) => (state.user ? { user: { ...state.user, nickname } } : {})),
        setUserAvatar: (avatarUrl: string | null) =>
          set((state) => (state.user ? { user: { ...state.user, avatarUrl } } : {})),
        setUserFullName: (fullName: string) =>
          set((state) => (state.user ? { user: { ...state.user, fullName } } : {})),
        setOnboardingCompleted: (completed: boolean) =>
          set((state) => (state.user ? { user: { ...state.user, onboardingCompleted: completed } } : {})),
        clearSession: () => {
          useAccountUsageStore.getState().resetUsage()
          set({
            user: null,
            accessToken: null,
            refreshToken: null,
            refreshRequestId: undefined,
          })
        },
        setHydrated: (value: boolean) => set({ hydrated: value }),
      }
    },
    {
      // This key belongs to the browser profile, not a particular release.
      name: AUTH_STORE_KEY,
      storage: createJSONStorage(() => resilientLocalStorage),
      partialize: (state: AuthState) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        refreshRequestId: state.refreshRequestId,
      }),
      onRehydrateStorage: () => (state?: AuthState) => {
        if (state?.user) {
          state.user = {
            ...state.user,
            premium: isPremiumUser(state.user),
          }
        }
        // Hydration is a read. Persisting an empty snapshot here could erase
        // the login after a temporary storage read failure during a reload.
        if (state) state.hydrated = true
      },
    },
  ),
)

type StoredSession = Pick<AuthState, 'user' | 'accessToken' | 'refreshToken' | 'refreshRequestId'>

export function isSessionPersisted() {
  const token = useAuthStore.getState().refreshToken
  return Boolean(token && readStoredSession()?.refreshToken === token)
}

function readStoredSession(): StoredSession | null {
  if (memoryOnly) return null
  try {
    const raw = resilientLocalStorage.getItem(AUTH_STORE_KEY)
    if (typeof raw !== 'string') return null
    const saved = JSON.parse(raw).state as StoredSession
    if (!saved || !(saved.accessToken === null || typeof saved.accessToken === 'string') ||
        !(saved.refreshToken === null || typeof saved.refreshToken === 'string')) return null
    return {
      user: saved.user ? { ...saved.user, premium: isPremiumUser(saved.user) } : null,
      accessToken: saved.accessToken,
      refreshToken: saved.refreshToken,
      refreshRequestId: saved.refreshRequestId,
    }
  } catch {
    // Unavailable or damaged storage must not destroy the in-memory session.
    return null
  }
}

// Refresh tokens rotate after use. Other tabs must adopt the replacement before
// sending requests, otherwise they will try to reuse an already revoked token.
export function syncStoredSession() {
  const saved = readStoredSession()
  if (!saved) return
  const current = useAuthStore.getState()
  if (saved.accessToken === current.accessToken && saved.refreshToken === current.refreshToken && saved.refreshRequestId === current.refreshRequestId) return
  if (saved.user?.id !== current.user?.id || !saved.accessToken) useAccountUsageStore.getState().resetUsage()
  useAuthStore.setState(saved)
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (event) => {
    if (event.key === AUTH_STORE_KEY && event.newValue) {
      memoryOnly = false
      syncStoredSession()
    }
  })
}
