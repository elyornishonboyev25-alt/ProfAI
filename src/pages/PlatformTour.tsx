import { LaunchFooter, LaunchHeader } from '@/components/landing/LaunchNavigation'
import LaunchPreview from '@/components/landing/LaunchPreview'
import '@/styles/launch.css'
import '@/components/landing/score-hero.css'

export default function PlatformTour() {
  return <div className="launch-page ivy-landing">
    <LaunchHeader />
    <main><LaunchPreview initialTab="dashboard" /></main>
    <LaunchFooter />
  </div>
}
