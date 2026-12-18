import { useState } from 'react'
import toast from 'react-hot-toast'
import { errorMessageFromBlob } from '@/lib/http'
import { formatBytes, formatDate, saveBlob } from '@/lib/download'
import { downloadOwnResume, type ResumeVersion } from './api'

interface Props {
  resumeId: string
  versions: ResumeVersion[]
}

export default function VersionList({ resumeId, versions }: Props) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const handleDownload = async (version: ResumeVersion) => {
    setDownloadingId(version.id)
    try {
      const { blob, filename } = await downloadOwnResume(resumeId, version.id)
      saveBlob(blob, filename || version.name)
      toast.success('Download started')
    } catch (error) {
      toast.error(await errorMessageFromBlob(error))
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <div className="glass rounded-2xl p-6">
      <h2 className="text-xl font-semibold text-white mb-4">Version history</h2>
      {versions.length === 0 ? (
        <p className="text-gray-400 text-sm">No versions uploaded yet.</p>
      ) : (
        <div className="space-y-3">
          {versions.map((version) => (
            <div
              key={version.id}
              className="flex items-center justify-between gap-4 p-4 bg-white/5 rounded-xl"
            >
              <div className="min-w-0">
                <p className="text-white font-medium truncate">
                  {version.name}{' '}
                  {version.isLatest && (
                    <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-primary/20 text-primary">
                      Latest
                    </span>
                  )}
                </p>
                <p className="text-gray-400 text-sm">
                  {version.versionLabel} · {formatDate(version.date)} · {formatBytes(version.size)}
                </p>
              </div>
              <button
                onClick={() => handleDownload(version)}
                disabled={downloadingId === version.id}
                className="shrink-0 px-4 py-2 bg-white/10 text-white text-sm rounded-full hover:bg-white/20 transition-colors disabled:opacity-50"
              >
                {downloadingId === version.id ? 'Downloading...' : 'Download'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
