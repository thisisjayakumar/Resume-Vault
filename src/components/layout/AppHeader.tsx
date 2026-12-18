import { Link } from 'react-router-dom'
import { useAuth } from '@/features/auth/AuthProvider'

export default function AppHeader() {
  const { user, logout } = useAuth()
  return (
    <header className="border-b border-white/10 bg-black/20 backdrop-blur-md">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between gap-4">
        <Link to="/dashboard" className="text-xl font-bold text-white tracking-tight">
          Resume<span className="text-accent">Vault</span>
        </Link>
        <div className="flex items-center gap-4">
          {user && (
            <span className="hidden sm:inline text-gray-300 text-sm">
              {user.displayName}
            </span>
          )}
          <button
            onClick={logout}
            className="px-4 py-2 text-sm rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    </header>
  )
}
