import { Navigate, useLocation } from 'react-router-dom'
import IELTSFullMockCatalog from '@/components/catalog/IELTSFullMockCatalog'

export default function MockIELTS({ embedded = false }: { embedded?: boolean }) {
  const location = useLocation()
  if (!embedded) return <Navigate to="/ielts/tests#mocks" replace state={location.state} />
  return <IELTSFullMockCatalog />
}
