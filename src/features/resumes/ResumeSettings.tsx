import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { errorMessage } from '@/lib/http'
import { deleteResume, updateResume, type AccessMode, type ResumeDetail } from './api'
import ShareLinkBox from './ShareLinkBox'

interface Props {
  resume: ResumeDetail
  onUpdated: (resume: ResumeDetail) => void
}

export default function ResumeSettings({ resume, onUpdated }: Props) {
  const navigate = useNavigate()
  const [title, setTitle] = useState(resume.title)
  const [accessMode, setAccessMode] = useState<AccessMode>(resume.accessMode)
  const [accessPassword, setAccessPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await updateResume(resume.id, {
        title,
        accessMode,
        accessPassword: accessMode === 'password' && accessPassword ? accessPassword : undefined,
      })
      setAccessPassword('')
      toast.success('Settings saved')
      onUpdated(updated)
    } catch (error) {
      toast.error(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${resume.title}" and all its versions? This cannot be undone.`)) {
      return
    }
    setDeleting(true)
    try {
      await deleteResume(resume.id)
      toast.success('Resume deleted')
      navigate('/dashboard')
    } catch (error) {
      toast.error(errorMessage(error))
      setDeleting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="glass rounded-2xl p-6 space-y-4">
      <h2 className="text-xl font-semibold text-white">Settings</h2>

      <div>
        <label htmlFor="resume-title" className="block text-gray-300 mb-2 font-medium">Title</label>
        <input
          id="resume-title"
          type="text"
          required
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary"
          disabled={saving}
        />
      </div>

      <div>
        <label htmlFor="resume-mode" className="block text-gray-300 mb-2 font-medium">Sharing</label>
        <select
          id="resume-mode"
          value={accessMode}
          onChange={(e) => setAccessMode(e.target.value as AccessMode)}
          className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-primary"
          disabled={saving}
        >
          <option value="private" className="bg-[#1a1a2e]">Private — only me</option>
          <option value="password" className="bg-[#1a1a2e]">Password-protected link</option>
          <option value="public" className="bg-[#1a1a2e]">Public link</option>
        </select>
      </div>

      {accessMode === 'password' && (
        <div>
          <label htmlFor="resume-access-password" className="block text-gray-300 mb-2 font-medium">
            {resume.hasAccessPassword ? 'New access password (optional)' : 'Access password'}
          </label>
          <input
            id="resume-access-password"
            type="password"
            required={!resume.hasAccessPassword}
            value={accessPassword}
            onChange={(e) => setAccessPassword(e.target.value)}
            className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder={resume.hasAccessPassword ? 'Leave blank to keep current' : 'Shared download password'}
            disabled={saving}
          />
        </div>
      )}

      <ShareLinkBox publicId={resume.publicId} accessMode={resume.accessMode} />

      <button
        type="submit"
        disabled={saving}
        className="w-full px-6 py-3 bg-gradient-to-r from-primary to-secondary text-white rounded-xl font-semibold hover:scale-[1.02] transition-transform disabled:opacity-50 disabled:hover:scale-100"
      >
        {saving ? 'Saving...' : 'Save changes'}
      </button>

      <button
        type="button"
        onClick={handleDelete}
        disabled={deleting}
        className="w-full px-6 py-3 rounded-xl font-semibold border border-red-500/40 text-red-300 hover:bg-red-500/10 transition-colors disabled:opacity-50"
      >
        {deleting ? 'Deleting...' : 'Delete resume'}
      </button>
    </form>
  )
}
