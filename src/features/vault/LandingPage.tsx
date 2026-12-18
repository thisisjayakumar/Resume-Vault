import { Link, Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '@/features/auth/AuthProvider'

export default function LandingPage() {
  const { user } = useAuth()
  if (user) return <Navigate to="/dashboard" replace />

  return (
    <div className="container mx-auto px-4 py-20">
      <div className="max-w-4xl mx-auto text-center">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          <h1 className="text-5xl md:text-6xl font-bold mb-6 bg-clip-text text-transparent bg-gradient-to-r from-primary via-secondary to-accent">
            Resume Vault
          </h1>
          <p className="text-xl text-gray-300 mb-4">
            Versioned resumes. One private vault per person.
          </p>
          <p className="text-gray-400 mb-10 max-w-2xl mx-auto">
            Upload new versions, keep the last three automatically, and share a protected link
            with recruiters without exposing your account.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              to="/register"
              className="px-8 py-4 bg-gradient-to-r from-primary to-secondary text-white rounded-full font-semibold text-lg hover:scale-105 transition-transform shadow-lg"
            >
              Create your vault
            </Link>
            <Link
              to="/login"
              className="px-8 py-4 bg-white/10 text-white rounded-full font-semibold text-lg hover:bg-white/20 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="grid md:grid-cols-3 gap-6 mt-16 text-left"
        >
          {[
            {
              title: 'Multiple resumes',
              body: 'Separate histories for backend, full-stack, or any role-specific resume.',
            },
            {
              title: 'Per-resume sharing',
              body: 'Private by default, or shareable with a password or public link.',
            },
            {
              title: 'Safe downloads',
              body: 'Scoped rate limits and per-resume passwords protect every shared link.',
            },
          ].map((item) => (
            <div key={item.title} className="glass rounded-2xl p-6">
              <h2 className="text-white font-semibold text-lg mb-2">{item.title}</h2>
              <p className="text-gray-400 text-sm leading-relaxed">{item.body}</p>
            </div>
          ))}
        </motion.div>
      </div>
    </div>
  )
}
