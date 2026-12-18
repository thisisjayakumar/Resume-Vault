import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import AppHeader from '@/components/layout/AppHeader'
import { errorMessage } from '@/lib/http'
import { listResumes, type ResumeSummary } from './api'
import NewResumeModal from './NewResumeModal'
import ResumeCard from './ResumeCard'

export default function DashboardPage() {
  const [resumes, setResumes] = useState<ResumeSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)

  const load = useCallback(async () => {
    try {
      setResumes(await listResumes())
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  return (
    <div>
      <AppHeader />
      <main className="container mx-auto px-4 py-10 max-w-5xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold text-white">My resumes</h1>
            <p className="text-gray-400 mt-1">Manage versions and share links.</p>
          </div>
          <button
            onClick={() => setShowNew(true)}
            className="px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-semibold hover:scale-[1.02] transition-transform"
          >
            New resume
          </button>
        </div>

        {loading ? (
          <div className="grid md:grid-cols-2 gap-6">
            {[1, 2].map((i) => (
              <div key={i} className="h-40 rounded-2xl bg-white/5 loading-shimmer" />
            ))}
          </div>
        ) : resumes.length > 0 ? (
          <div className="grid md:grid-cols-2 gap-6">
            {resumes.map((resume) => (
              <ResumeCard key={resume.id} resume={resume} />
            ))}
          </div>
        ) : (
          <div className="glass rounded-2xl p-12 text-center">
            <h2 className="text-xl font-semibold text-white mb-2">No resumes yet</h2>
            <p className="text-gray-400 mb-6">Create your first resume to start uploading versions.</p>
            <button
              onClick={() => setShowNew(true)}
              className="px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-semibold"
            >
              New resume
            </button>
          </div>
        )}
      </main>
      <NewResumeModal
        open={showNew}
        onClose={() => setShowNew(false)}
        onCreated={() => {
          setLoading(true)
          void load()
        }}
      />
    </div>
  )
}
