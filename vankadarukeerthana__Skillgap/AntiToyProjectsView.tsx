import React, { useState } from 'react';
import { RefreshCw, Copy, Check, AlertCircle, ArrowRight } from 'lucide-react';
import { AntiToyProjectCard, SkillFrequencyItem } from '../types';

interface AntiToyProjectsViewProps {
  targetRole: string;
  missingSkills: SkillFrequencyItem[];
  projects: AntiToyProjectCard[];
  projectSource: 'gemini' | 'fallback';
  projectNotice: string | null;
  projectError: string | null;
  isLoading: boolean;
  onRegenerate: (overrideSkills?: string[]) => void;
  onOpenMentorWithPrompt: (prompt: string) => void;
  onNavigateToRoadmap: () => void;
}

export const AntiToyProjectsView: React.FC<AntiToyProjectsViewProps> = ({
  targetRole,
  missingSkills,
  projects,
  projectSource,
  projectNotice,
  projectError,
  isLoading,
  onRegenerate,
  onOpenMentorWithPrompt,
  onNavigateToRoadmap,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [skillPairOffset, setSkillPairOffset] = useState(0);

  const handleRegenerateNextSkillPair = () => {
    if (missingSkills.length <= 2) {
      onRegenerate();
      return;
    }
    const nextOffset = (skillPairOffset + 1) % missingSkills.length;
    setSkillPairOffset(nextOffset);
    const skillA = missingSkills[nextOffset].keyword;
    const skillB = missingSkills[(nextOffset + 1) % missingSkills.length].keyword;
    onRegenerate([skillA, skillB]);
  };

  const handleCopyBullet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>Target Role: {targetRole || 'All Roles'}</span>
              <span aria-hidden="true">·</span>
              <span>
                {projectSource === 'gemini'
                  ? 'Generated via Gemini structured JSON'
                  : 'Rule-based fallback active'}
              </span>
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">
              Anti-Toy Problem Portfolio Projects
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Replace clean classroom datasets with messy, production-style builds tailored to your highest-frequency missing skills.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleRegenerateNextSkillPair}
              disabled={isLoading}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              {isLoading ? 'Generating Projects...' : 'Regenerate for Different Missing Skill'}
            </button>

            <button
              type="button"
              onClick={onNavigateToRoadmap}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Sync to 4-Week Roadmap
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Interactive Focus Skill Switcher */}
        {missingSkills.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            <span className="text-xs font-semibold text-slate-600">
              Focus a specific missing skill:
            </span>
            {missingSkills.slice(0, 6).map((skill) => {
              const isTargeted = projects.some(
                (p) => p.targetSkill.toLowerCase() === skill.keyword.toLowerCase()
              );
              return (
                <button
                  key={skill.keyword}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    const second =
                      missingSkills.find((s) => s.keyword !== skill.keyword)?.keyword ||
                      skill.keyword;
                    onRegenerate([skill.keyword, second]);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    isTargeted
                      ? 'border-blue-700 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {skill.keyword} ({skill.mentionCount})
                </button>
              );
            })}
          </div>
        )}

        {(projectNotice || projectError) && (
          <div
            role="status"
            className={`mt-4 flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
              projectError
                ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              {projectError && (
                <p className="font-medium">
                  Gemini request notice: {projectError} Showing tailored rule-based fallback projects.
                </p>
              )}
              {!projectError && projectNotice && <p>{projectNotice}</p>}
            </div>
          </div>
        )}
      </section>

      {/* 2 Realistic Mini-Project Cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-200 bg-white p-6 space-y-4 animate-pulse"
            >
              <div className="h-3.5 w-40 rounded bg-slate-200" />
              <div className="h-6 w-3/4 rounded bg-slate-200" />
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="h-16 rounded bg-slate-100" />
                <div className="h-16 rounded bg-slate-100" />
                <div className="h-16 rounded bg-slate-100" />
                <div className="h-24 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
          {projects.map((project, index) => (
            <article
              key={project.id}
              className="flex flex-col rounded-lg border border-slate-200 bg-white"
            >
              {/* Card Header — Zero pill sandwich, clean unboxed metadata */}
              <div className="border-b border-slate-200 p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <span className="font-semibold text-blue-700">
                    Project 0{index + 1}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Skill: {project.targetSkill}</span>
                  <span aria-hidden="true">·</span>
                  <span>{project.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span>{project.estimatedHours}</span>
                </div>
                <h3 className="mt-2 text-lg font-semibold text-slate-900">
                  {project.title}
                </h3>
              </div>

              {/* Four Distinct Labeled Sections separated by hairline dividers */}
              <div className="flex-1 divide-y divide-slate-200 px-5 sm:px-6">
                <div className="py-4">
                  <div className="text-xs font-semibold text-slate-500">
                    1. What It Replaces (The “Toy” Problem)
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                    {project.whatItReplaces}
                  </p>
                </div>

                <div className="py-4">
                  <div className="text-xs font-semibold text-slate-800">
                    2. The Real-World Challenge
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                    {project.realWorldChallenge}
                  </p>
                </div>

                <div className="py-4">
                  <div className="text-xs font-semibold text-red-800">
                    3. What Goes Wrong (Failure Mode)
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                    {project.whatGoesWrong}
                  </p>
                </div>

                <div className="py-4 space-y-3">
                  <div className="text-xs font-semibold text-emerald-800">
                    4. What You Get Out of It (Portfolio & Dataset Proof)
                  </div>
                  <dl className="space-y-2.5 text-sm">
                    <div>
                      <dt className="text-xs font-semibold text-slate-600">
                        Concrete Deliverable
                      </dt>
                      <dd className="mt-0.5 text-slate-800">{project.deliverable}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-slate-600">
                        Suggested Messy Public Dataset
                      </dt>
                      <dd className="mt-0.5 text-slate-800">
                        {project.suggestedDataset}
                      </dd>
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-xs font-semibold text-slate-600">
                          Resume Bullet Point
                        </dt>
                        <button
                          type="button"
                          onClick={() => handleCopyBullet(project.id, project.resumeBullet)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
                        >
                          {copiedId === project.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copy bullet
                            </>
                          )}
                        </button>
                      </div>
                      <dd className="mt-1 font-mono text-xs leading-relaxed text-slate-700 bg-slate-50 border border-slate-200 rounded-md p-2.5">
                        {project.resumeBullet}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <div className="border-t border-slate-100 px-5 py-3.5 sm:px-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    onOpenMentorWithPrompt(
                      `How should I architect and explain my "${project.title}" project (${project.targetSkill}) in a technical interview?`
                    )
                  }
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                >
                  Ask AI Mentor how to pitch this project →
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
