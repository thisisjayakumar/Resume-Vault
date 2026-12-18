import { Navigate, Outlet } from 'react-router-dom'
import LoadingScreen from '@/components/ui/LoadingScreen'
import { useAuth } from './AuthProvider'

export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace />
  return <Outlet />
}
