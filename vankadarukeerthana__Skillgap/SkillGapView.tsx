import React, { useState } from 'react';
import {
  Search,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  Eraser,
} from 'lucide-react';
import { GapAnalysisResult, MergedJobPosting } from '../types';
import { formatSkillAbrLabel } from '../lib/analyzer';

interface SkillGapViewProps {
  allJobs: MergedJobPosting[];
  matchingJobs: MergedJobPosting[];
  analysis: GapAnalysisResult;
  roleKeyword: string;
  selectedDomain: string;
  syllabusText: string;
  onRoleKeywordChange: (val: string) => void;
  onDomainChange: (abr: string) => void;
  onSyllabusChange: (text: string) => void;
  onLoadSampleSyllabus: () => void;
  onNavigateToProjects: () => void;
  onNavigateToRoadmap: () => void;
}

const ROLE_PRESETS = [
  'Data Engineer',
  'Software Engineer',
  'Financial Analyst',
  'Project Manager',
  'Healthcare',
];

export const SkillGapView: React.FC<SkillGapViewProps> = ({
  allJobs,
  matchingJobs,
  analysis,
  roleKeyword,
  selectedDomain,
  syllabusText,
  onRoleKeywordChange,
  onDomainChange,
  onSyllabusChange,
  onLoadSampleSyllabus,
  onNavigateToProjects,
  onNavigateToRoadmap,
}) => {
  const [expandedKeyword, setExpandedKeyword] = useState<string | null>(null);

  // Collect unique skill_abr codes present in dataset
  const availableDomains = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const job of allJobs) {
      for (const abr of job.skill_abrs) {
        counts.set(abr, (counts.get(abr) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([abr, count]) => ({ abr, label: formatSkillAbrLabel(abr), count }))
      .sort((a, b) => b.count - a.count);
  }, [allJobs]);

  const maxMissingCount = Math.max(
    1,
    ...analysis.missingSkills.map((s) => s.mentionCount)
  );

  return (
    <div className="space-y-6">
      {/* Input + Output 12-column workspace split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Syllabus Input & Target Role Selector */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-semibold text-slate-900">
              Target Role & Syllabus Input
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Filter industry postings by role or domain, then paste your course syllabus to benchmark production readiness.
            </p>
          </div>

          <div className="mt-5 space-y-5">
            {/* Domain Selector */}
            <div>
              <label
                htmlFor="domain-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Industry Domain (skill_abr)
              </label>
              <select
                id="domain-select"
                value={selectedDomain}
                onChange={(e) => onDomainChange(e.target.value)}
                className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              >
                <option value="ALL">
                  All Domains ({allJobs.length} postings)
                </option>
                {availableDomains.map((d) => (
                  <option key={d.abr} value={d.abr}>
                    {d.label} ({d.abr}) — {d.count} postings
                  </option>
                ))}
              </select>
            </div>

            {/* Role Keyword Search */}
            <div>
              <label
                htmlFor="role-search"
                className="block text-xs font-semibold text-slate-700"
              >
                Target Role Keyword Filter
              </label>
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="role-search"
                  type="text"
                  value={roleKeyword}
                  onChange={(e) => onRoleKeywordChange(e.target.value)}
                  placeholder="e.g., Data Engineer, Software Engineer, Financial Analyst"
                  className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white pl-9 pr-16 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
                />
                {roleKeyword && (
                  <button
                    type="button"
                    onClick={() => onRoleKeywordChange('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Quick Interactive Filter Presets */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {ROLE_PRESETS.map((preset) => {
                  const active = roleKeyword.toLowerCase() === preset.toLowerCase();
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        onRoleKeywordChange(active ? '' : preset)
                      }
                      className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Syllabus Textarea */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="syllabus-textarea"
                  className="text-xs font-semibold text-slate-700"
                >
                  University Course Syllabus
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onLoadSampleSyllabus}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-200 hover:bg-blue-50 whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Load Sample CS/Data Syllabus
                  </button>
                  {syllabusText && (
                    <button
                      type="button"
                      onClick={() => onSyllabusChange('')}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <textarea
                id="syllabus-textarea"
                rows={12}
                value={syllabusText}
                onChange={(e) => onSyllabusChange(e.target.value)}
                placeholder="Paste your university syllabus modules, weekly topics, tools, and grading assignments here..."
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/15"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                <span>{syllabusText.trim() ? `${syllabusText.trim().split(/\s+/).length} words` : '0 words'}</span>
                <span>{matchingJobs.length} matching postings</span>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Gap Analysis Output */}
        <div className="space-y-6 lg:col-span-7">
          {/* 4-Column Readiness Metrics Strip */}
          <section
            aria-label="Readiness Summary"
            className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0"
          >
            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">
                Industry Readiness
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {analysis.readinessScore}%
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {analysis.coveredCount} of {analysis.totalTargetSignals} signals
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">
                Matching Postings
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {analysis.matchingJobCount}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                of {analysis.totalJobCount} total jobs
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">
                Missing Tools
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                {analysis.missingSkills.length}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                absent from syllabus
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <div className="text-xs font-medium text-slate-500">
                Syllabus Lag Alerts
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                {analysis.lagAlerts.length}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                production constraints
              </div>
            </div>
          </section>

          {/* Empty state if no matching jobs */}
          {analysis.matchingJobCount === 0 ? (
            <section className="rounded-lg border border-slate-200 bg-white p-8 text-center">
              <h3 className="text-base font-semibold text-slate-900">
                No matching job postings for this filter
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Try clearing the keyword filter or switching the Industry Domain back to All Domains.
              </p>
              <button
                type="button"
                onClick={() => {
                  onRoleKeywordChange('');
                  onDomainChange('ALL');
                }}
                className="mt-4 inline-flex items-center rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Reset Role & Domain Filters
              </button>
            </section>
          ) : !syllabusText.trim() ? (
            <section className="rounded-lg border border-slate-200 bg-white p-8 text-center">
              <h3 className="text-base font-semibold text-slate-900">
                Paste a syllabus to run the gap comparison
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                We have {analysis.matchingJobCount} matching job postings ready. Paste your course outline on the left or load the sample CS/Data syllabus.
              </p>
              <button
                type="button"
                onClick={onLoadSampleSyllabus}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Load Sample CS/Data Syllabus
              </button>
            </section>
          ) : (
            <>
              {/* Static Syllabus Lag Alert */}
              <section
                aria-label="Static Syllabus Lag Alert"
                className="rounded-lg border border-red-200 bg-red-50/40 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
                    <div>
                      <h3 className="text-sm font-semibold text-red-950">
                        Static Syllabus Lag Alert — Missing Production Constraints & Failure Modes
                      </h3>
                      <p className="mt-0.5 text-xs text-red-800/90">
                        Real-world operational constraints required in matching job postings that do not appear in your syllabus.
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-red-800 tabular-nums">
                    {analysis.lagAlerts.length} detected
                  </span>
                </div>

                {analysis.lagAlerts.length === 0 ? (
                  <p className="mt-3 text-xs font-medium text-emerald-800">
                    Your syllabus explicitly addresses the production failure modes and compliance constraints present in these postings.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-red-200/70 border-t border-red-200/70">
                    {analysis.lagAlerts.slice(0, 6).map((alert) => (
                      <div key={alert.keyword} className="py-2.5 first:pt-3 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              {alert.keyword}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-xs text-slate-600">
                              {alert.sampleJobTitles.slice(0, 2).join(', ')}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-semibold text-red-800 tabular-nums">
                            {alert.mentionCount} postings ({alert.jobPercentage}%)
                          </span>
                        </div>
                        {alert.sampleSnippet && (
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            “{alert.sampleSnippet}”
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Missing High-Demand Skills & Production Tools */}
              <section className="rounded-lg border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Missing High-Demand Skills & Production Tools
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Ranked by mention frequency across {analysis.matchingJobCount} matching job postings.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onNavigateToProjects}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      Build Anti-Toy Projects
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {analysis.missingSkills.length === 0 ? (
                  <div className="p-6 text-sm text-emerald-800">
                    All high-frequency production tools detected in the matching job postings are already mentioned in your syllabus.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                          <th className="py-2.5 pl-5 pr-3">Skill / Tool</th>
                          <th className="px-3 py-2.5">Sample Job Titles</th>
                          <th className="px-3 py-2.5 text-right">Mentions</th>
                          <th className="py-2.5 pl-3 pr-5 text-right">Job Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analysis.missingSkills.map((item) => {
                          const isExpanded = expandedKeyword === item.keyword;
                          const barWidth = Math.max(
                            8,
                            Math.round((item.mentionCount / maxMissingCount) * 100)
                          );
                          return (
                            <React.Fragment key={item.keyword}>
                              <tr
                                onClick={() =>
                                  setExpandedKeyword(isExpanded ? null : item.keyword)
                                }
                                className="cursor-pointer transition-colors hover:bg-slate-50/80"
                              >
                                <td className="py-3 pl-5 pr-3">
                                  <div className="flex items-center gap-2">
                                    <XCircle className="h-4 w-4 shrink-0 text-amber-600" />
                                    <span className="font-semibold text-slate-900">
                                      {item.keyword}
                                    </span>
                                    {isExpanded ? (
                                      <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                    )}
                                  </div>
                                </td>
                                <td className="max-w-[260px] truncate px-3 py-3 text-xs text-slate-600">
                                  {item.sampleJobTitles.join(' · ')}
                                </td>
                                <td className="px-3 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                  {item.mentionCount}
                                </td>
                                <td className="py-3 pl-3 pr-5 text-right">
                                  <div className="inline-flex items-center justify-end gap-2.5">
                                    <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 sm:block">
                                      <div
                                        className="h-full bg-amber-600"
                                        style={{ width: `${barWidth}%` }}
                                      />
                                    </div>
                                    <span className="w-9 text-right font-mono text-xs text-slate-700 tabular-nums">
                                      {item.jobPercentage}%
                                    </span>
                                  </div>
                                </td>
                              </tr>
                              {isExpanded && item.sampleSnippet && (
                                <tr className="bg-slate-50/60">
                                  <td colSpan={4} className="px-5 py-3 text-xs text-slate-600">
                                    <span className="font-semibold text-slate-800">
                                      Sample requirement excerpt:{' '}
                                    </span>
                                    “{item.sampleSnippet}”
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

              {/* Covered Topics */}
              <section className="rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      Covered Topics (Verified in Syllabus & Job Descriptions)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Foundational signals already present in your coursework.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onNavigateToRoadmap}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                  >
                    Open 4-Week Roadmap
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {analysis.coveredTopics.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No matching tool or constraint keywords found yet between this syllabus and the selected job postings.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {analysis.coveredTopics.map((topic) => (
                      <div
                        key={topic.keyword}
                        className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50/50 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                          <span className="truncate text-xs font-semibold text-slate-900">
                            {topic.keyword}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-xs text-slate-600 tabular-nums">
                          {topic.mentionCount} postings ({topic.jobPercentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
