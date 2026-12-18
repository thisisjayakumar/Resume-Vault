import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import AppHeader from '@/components/layout/AppHeader'
import { errorMessage } from '@/lib/http'
import { formatBytes, formatDate } from '@/lib/download'
import { getResume, type ResumeDetail } from './api'
import UploadVersionForm from './UploadVersionForm'
import VersionList from './VersionList'
import ResumeSettings from './ResumeSettings'

export default function ResumeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [resume, setResume] = useState<ResumeDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    try {
      setResume(await getResume(id))
      setError(null)
    } catch (err) {
      const message = errorMessage(err)
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  return (
    <div>
      <AppHeader />
      <main className="container mx-auto px-4 py-10 max-w-5xl">
        <Link to="/dashboard" className="text-sm text-gray-400 hover:text-white transition-colors">
          ← Back to resumes
        </Link>

        {loading ? (
          <div className="mt-6 h-56 rounded-2xl bg-white/5 loading-shimmer" />
        ) : error || !resume ? (
          <div className="glass rounded-2xl p-10 mt-6 text-center">
            <h1 className="text-xl font-semibold text-white mb-2">Resume not found</h1>
            <p className="text-gray-400">{error || 'This resume may have been deleted.'}</p>
          </div>
        ) : (
          <>
            <div className="mt-6 mb-8">
              <h1 className="text-3xl font-bold text-white">{resume.title}</h1>
              <p className="text-gray-400 mt-1">
                {resume.latestVersion
                  ? `Latest: ${resume.latestVersion.name} (${resume.latestVersion.versionLabel}) · ${formatDate(resume.latestVersion.date)} · ${formatBytes(resume.latestVersion.size)}`
                  : 'No versions uploaded yet'}
              </p>
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              <div className="space-y-6">
                <UploadVersionForm
                  resumeId={resume.id}
                  onUploaded={() => {
                    setLoading(true)
                    void load()
                  }}
                />
                <VersionList resumeId={resume.id} versions={resume.versions} />
              </div>
              <ResumeSettings resume={resume} onUpdated={setResume} />
            </div>
          </>
        )}
      </main>
    </div>
  )
}
