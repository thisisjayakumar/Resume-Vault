import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from './AuthProvider'
import { errorMessage, errorShape, errorStatus } from '@/lib/http'

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  if (user) return <Navigate to="/dashboard" replace />

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await login(email, password)
      navigate('/dashboard')
    } catch (error) {
      const shape = errorShape(error)
      if (errorStatus(error) === 429 && shape?.timeRemaining) {
        const hours = Math.floor(shape.timeRemaining / (1000 * 60 * 60))
        const minutes = Math.floor((shape.timeRemaining % (1000 * 60 * 60)) / (1000 * 60))
        toast.error(`Too many attempts. Try again in ${hours}h ${minutes}m.`)
      } else if (shape?.remainingAttempts !== undefined) {
        toast.error(`${errorMessage(error)}. ${shape.remainingAttempts} attempts remaining.`)
      } else {
        toast.error(errorMessage(error))
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="container mx-auto px-4 py-16 flex justify-center">
      <div className="glass rounded-3xl p-8 max-w-md w-full shadow-2xl">
        <h1 className="text-3xl font-bold text-white mb-2">Welcome back</h1>
        <p className="text-gray-400 mb-8">Sign in to manage your resumes.</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-gray-300 mb-2 font-medium">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="you@example.com"
              disabled={loading}
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-gray-300 mb-2 font-medium">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Enter password"
              disabled={loading}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-semibold hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:hover:scale-100"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
        <p className="text-gray-400 text-sm mt-6 text-center">
          Need an account?{' '}
          <Link to="/register" className="text-primary hover:text-white transition-colors">
            Create one
          </Link>
        </p>
      </div>
    </div>
  )
}
