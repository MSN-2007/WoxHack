import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { MergedJobPosting } from '../types';

interface DatasetExplorerViewProps {
  jobs: MergedJobPosting[];
}

export const DatasetExplorerView: React.FC<DatasetExplorerViewProps> = ({ jobs }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (j) =>
        j.job_id.toLowerCase().includes(q) ||
        j.title.toLowerCase().includes(q) ||
        j.skill_abrs.some((a) => a.toLowerCase().includes(q)) ||
        j.extractedTools.some((t) => t.toLowerCase().includes(q))
    );
  }, [jobs, searchQuery]);

  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Merged Job Postings & Deduplicated Skills
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            One-to-many join on <span className="font-mono">job_id</span> grouping{' '}
            <span className="font-mono">skill_abr</span> codes into deduplicated arrays so postings never duplicate.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search job_id, title, skill..."
            className="w-full min-h-[38px] rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-500">
          No merged job postings match “{searchQuery}”.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-2.5 pl-5 pr-3">job_id</th>
                <th className="px-3 py-2.5">Title & Location</th>
                <th className="px-3 py-2.5">Joined skill_abr</th>
                <th className="px-3 py-2.5">Extracted Tools</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Salary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((job) => {
                const isExpanded = expandedJobId === job.job_id;
                return (
                  <React.Fragment key={job.job_id}>
                    <tr
                      onClick={() =>
                        setExpandedJobId(isExpanded ? null : job.job_id)
                      }
                      className="cursor-pointer transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                          )}
                          <span>{job.job_id}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">
                          {job.title}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {job.location} · {job.formatted_experience_level}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-700">
                        {job.skill_abrs.length > 0
                          ? job.skill_abrs.join(' · ')
                          : 'Unmapped'}
                      </td>
                      <td className="max-w-[260px] truncate px-3 py-3 text-xs text-slate-600">
                        {job.extractedTools.join(', ') || 'None detected'}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {job.salarySummary}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/60">
                        <td colSpan={5} className="px-5 py-4 text-xs text-slate-700">
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                              <span>
                                <strong className="text-slate-800">Domains:</strong>{' '}
                                {job.skillLabels.join(' / ') || 'None'}
                              </span>
                              <span>
                                <strong className="text-slate-800">Constraints Detected:</strong>{' '}
                                {job.extractedConstraints.join(', ') || 'None'}
                              </span>
                            </div>
                            <p className="whitespace-pre-line leading-relaxed text-slate-700 border-t border-slate-200 pt-2.5">
                              {job.description}
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
