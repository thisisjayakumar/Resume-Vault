import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import LoadingScreen from '@/components/ui/LoadingScreen'
import { errorMessageFromBlob, errorStatus } from '@/lib/http'
import { formatBytes, formatDate, saveBlob } from '@/lib/download'
import { downloadPublicResume, getPublicResume, type PublicResume } from './api'
import DownloadPasswordModal from './DownloadPasswordModal'

export default function PublicResumePage() {
  const { publicId } = useParams<{ publicId: string }>()
  const [resume, setResume] = useState<PublicResume | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    let active = true
    if (!publicId) return
    getPublicResume(publicId)
      .then((data) => {
        if (active) setResume(data)
      })
      .catch((error) => {
        if (active && errorStatus(error) === 404) setNotFound(true)
        else if (active) toast.error('Failed to load resume')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [publicId])

  const handleDownload = async () => {
    if (!publicId || !resume?.latestVersion) return
    if (resume.accessMode === 'password') {
      setShowPassword(true)
      return
    }
    setDownloading(true)
    try {
      const { blob, filename } = await downloadPublicResume(publicId)
      saveBlob(blob, filename)
      toast.success('Resume downloaded')
    } catch (error) {
      toast.error(await errorMessageFromBlob(error))
    } finally {
      setDownloading(false)
    }
  }

  if (loading && publicId) return <LoadingScreen />

  if (!publicId || notFound || !resume) {
    return (
      <div className="container mx-auto px-4 py-24 flex justify-center">
        <div className="glass rounded-3xl p-10 max-w-md w-full text-center">
          <h1 className="text-2xl font-bold text-white mb-2">Resume not found</h1>
          <p className="text-gray-400">This link is invalid or no longer shared.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-20 flex justify-center">
      <div className="glass rounded-3xl p-8 md:p-10 max-w-xl w-full shadow-2xl">
        <p className="text-sm uppercase tracking-wide text-gray-400 mb-2">
          {resume.ownerDisplayName}
        </p>
        <h1 className="text-3xl font-bold text-white mb-2">{resume.title}</h1>
        {resume.latestVersion ? (
          <>
            <p className="text-gray-400 mb-8">
              Latest: {resume.latestVersion.name} ({resume.latestVersion.versionLabel}) ·{' '}
              {formatDate(resume.latestVersion.date)} · {formatBytes(resume.latestVersion.size)}
            </p>
            <button
              onClick={handleDownload}
              disabled={downloading}
              className="w-full px-6 py-4 bg-gradient-to-r from-primary to-secondary text-white rounded-full font-semibold text-lg hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:hover:scale-100"
            >
              {downloading ? 'Downloading...' : 'Download Resume'}
            </button>
            {resume.accessMode === 'password' && (
              <p className="text-center text-gray-500 text-sm mt-4">
                Password protected download
              </p>
            )}
          </>
        ) : (
          <p className="text-gray-400">No resume has been uploaded yet.</p>
        )}
      </div>

      <DownloadPasswordModal
        open={showPassword}
        onClose={() => setShowPassword(false)}
        publicId={publicId}
      />
    </div>
  )
}
