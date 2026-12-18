import { Link } from 'react-router-dom'
import { formatDate } from '@/lib/download'
import type { AccessMode, ResumeSummary } from './api'

const modeLabel: Record<AccessMode, string> = {
  private: 'Private',
  password: 'Password',
  public: 'Public',
}

const modeStyle: Record<AccessMode, string> = {
  private: 'bg-gray-500/20 text-gray-300 border-gray-500/30',
  password: 'bg-amber-500/20 text-amber-200 border-amber-500/30',
  public: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/30',
}

export default function ResumeCard({ resume }: { resume: ResumeSummary }) {
  return (
    <Link
      to={`/dashboard/resumes/${resume.id}`}
      className="glass rounded-2xl p-6 block hover:bg-white/10 hover:border-primary/40 transition-all group"
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <h2 className="text-xl font-semibold text-white group-hover:text-primary transition-colors">
          {resume.title}
        </h2>
        <span className={`text-xs px-2.5 py-1 rounded-full border ${modeStyle[resume.accessMode]}`}>
          {modeLabel[resume.accessMode]}
        </span>
      </div>
      {resume.latestVersion ? (
        <div className="space-y-1 text-sm">
          <p className="text-gray-300">
            {resume.latestVersion.name}{' '}
            <span className="text-gray-500">({resume.latestVersion.versionLabel})</span>
          </p>
          <p className="text-gray-500">
            Updated {formatDate(resume.latestVersion.date)} · {resume.versionCount}{' '}
            {resume.versionCount === 1 ? 'version' : 'versions'}
          </p>
        </div>
      ) : (
        <p className="text-gray-500 text-sm">No versions uploaded yet</p>
      )}
    </Link>
  )
}
