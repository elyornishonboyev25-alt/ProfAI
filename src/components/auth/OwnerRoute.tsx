import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'
import { hasOwnerAccess } from '@/utils/ownerAccess'

// ProtectedRoute resolves the session first. Check the same allowlist as the
// owner page before mounting its lazy component or issuing owner API requests.
export default function OwnerRoute({ children }: { children: ReactNode }) {
  const user = useAuthStore(state => state.user)
  return hasOwnerAccess(user?.email, user?.nickname) ? children : <Navigate to="/dashboard" replace />
}
