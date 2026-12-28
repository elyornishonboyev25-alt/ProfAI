import FreeToolsGrid from '@/components/tools/FreeToolsGrid'
import { LaunchHeader, LaunchFooter } from '@/components/landing/LaunchNavigation'
import { useAuthStore } from '@/store/authStore'
import '@/styles/launch.css'

export default function FreeToolsPage() {
  const user = useAuthStore(s => s.user)
  return <div className={user ? 'mx-auto w-full max-w-7xl px-4 py-4 md:px-8' : 'launch-page'}>
    {!user && <LaunchHeader />}
    <main className={user ? undefined : 'launch-section'}><FreeToolsGrid /></main>
    {!user && <LaunchFooter />}
  </div>
}
