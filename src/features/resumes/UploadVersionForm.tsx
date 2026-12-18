import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { errorMessage } from '@/lib/http'
import { uploadResume } from './api'

interface Props {
  resumeId: string
  onUploaded: () => void
}

export default function UploadVersionForm({ resumeId, onUploaded }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0]
    if (!selected) return
    if (selected.type !== 'application/pdf') {
      toast.error('Please select a PDF file')
      return
    }
    setFile(selected)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) {
      toast.error('Please select a file')
      return
    }
    setLoading(true)
    setProgress(0)
    try {
      await uploadResume(resumeId, file, setProgress)
      toast.success('New version uploaded')
      setFile(null)
      setProgress(0)
      if (inputRef.current) inputRef.current.value = ''
      onUploaded()
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="glass rounded-2xl p-6">
      <h2 className="text-xl font-semibold text-white mb-4">Upload new version</h2>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={handleFileChange}
        className="hidden"
        id="version-upload"
        disabled={loading}
      />
      {/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
      <label
        htmlFor="version-upload"
        className="flex items-center justify-center w-full px-4 py-8 border-2 border-dashed border-white/30 rounded-xl cursor-pointer hover:border-primary transition-all bg-white/5"
      >
        <div className="text-center">
          <svg className="w-10 h-10 mx-auto mb-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
          <p className="text-gray-300">{file ? file.name : 'Click to select PDF'}</p>
          <p className="text-gray-500 text-sm mt-1">PDF only, up to 10 MB</p>
        </div>
      </label>

      {progress > 0 && progress < 100 && (
        <div className="mt-4">
          <div className="w-full bg-white/10 rounded-full h-2">
            <div
              className="bg-gradient-to-r from-primary to-secondary h-2 rounded-full transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-center text-gray-400 text-sm mt-2">Uploading: {progress}%</p>
        </div>
      )}

      <button
        type="submit"
        disabled={loading || !file}
        className="mt-4 w-full px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-semibold hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:hover:scale-100"
      >
        {loading ? 'Uploading...' : 'Upload version'}
      </button>
    </form>
  )
}
