import React from 'react';
import { Check, RotateCcw, Award } from 'lucide-react';
import { ChecklistTask } from '../types';

interface RoadmapChecklistViewProps {
  tasks: ChecklistTask[];
  completedIds: Record<string, boolean>;
  onToggleTask: (taskId: string) => void;
  onResetProgress: () => void;
  onOpenMentorWithPrompt: (prompt: string) => void;
}

const MILESTONES = [
  { threshold: 0, label: 'Getting Started', desc: 'Baseline gap audit complete' },
  { threshold: 25, label: 'Foundation Ready', desc: 'Week 1 failure handling mastered' },
  { threshold: 50, label: 'Builder Stage', desc: 'Anti-Toy Project #1 shipped' },
  { threshold: 75, label: 'Tooling Proficient', desc: 'Industry workflows integrated' },
  { threshold: 100, label: 'Interview Ready', desc: 'Portfolio & talking points complete' },
];

export const RoadmapChecklistView: React.FC<RoadmapChecklistViewProps> = ({
  tasks,
  completedIds,
  onToggleTask,
  onResetProgress,
  onOpenMentorWithPrompt,
}) => {
  const totalCount = tasks.length;
  const completedCount = tasks.filter((t) => Boolean(completedIds[t.id])).length;
  const progressPct = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  const activeMilestone = [...MILESTONES]
    .reverse()
    .find((m) => progressPct >= m.threshold) || MILESTONES[0];

  const weeks: Array<1 | 2 | 3 | 4> = [1, 2, 3, 4];

  return (
    <div className="space-y-6">
      {/* Interactive Progress Header */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Personal 4-Week Roadmap</span>
              <span aria-hidden="true">·</span>
              <span>Saved automatically in browser</span>
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">
              4-Week Placement Prep Checklist
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() =>
                onOpenMentorWithPrompt(
                  'Give me a 30-minute daily study schedule for Week 1'
                )
              }
              className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0"
            >
              Get 30-Min Week 1 Schedule
            </button>
            <button
              type="button"
              onClick={onResetProgress}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Progress
            </button>
          </div>
        </div>

        {/* Animated Progress Bar */}
        <div className="mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-blue-700" />
              <span className="text-sm font-semibold text-slate-900">
                {activeMilestone.label}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-xs text-slate-600">{activeMilestone.desc}</span>
            </div>
            <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {progressPct}% Interview Ready ({completedCount}/{totalCount} tasks)
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="4-Week Interview Readiness Progress"
            className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100 border border-slate-200"
          >
            <div
              className={`h-full transition-all duration-300 ease-out ${
                progressPct === 100 ? 'bg-emerald-600' : 'bg-blue-700'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Milestone Track */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {MILESTONES.map((m) => {
              const reached = progressPct >= m.threshold;
              return (
                <div
                  key={m.label}
                  className={`rounded-md border px-3 py-2 transition-colors ${
                    reached
                      ? 'border-blue-200 bg-blue-50/50 text-slate-900'
                      : 'border-slate-200 bg-slate-50/40 text-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[11px] font-semibold tabular-nums">
                      {m.threshold}%
                    </span>
                    {reached && <Check className="h-3.5 w-3.5 text-blue-700" />}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold truncate">
                    {m.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Weekly Task Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {weeks.map((weekNum) => {
          const weekTasks = tasks.filter((t) => t.week === weekNum);
          const weekDone = weekTasks.filter((t) => Boolean(completedIds[t.id])).length;
          const weekTitle = weekTasks[0]?.weekTitle || `Week ${weekNum}`;
          const allWeekDone = weekTasks.length > 0 && weekDone === weekTasks.length;

          return (
            <section
              key={weekNum}
              className="rounded-lg border border-slate-200 bg-white"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                <h3 className="text-base font-semibold text-slate-900">
                  {weekTitle}
                </h3>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    allWeekDone ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  {weekDone}/{weekTasks.length} complete
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {weekTasks.map((task) => {
                  const checked = Boolean(completedIds[task.id]);
                  return (
                    <label
                      key={task.id}
                      className="flex cursor-pointer items-start gap-3.5 px-5 py-4 transition-colors hover:bg-slate-50/70"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleTask(task.id)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              checked
                                ? 'text-slate-400 line-through'
                                : 'text-slate-900'
                            }`}
                          >
                            {task.label}
                          </span>
                          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                            {task.skillTag}
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-xs leading-relaxed ${
                            checked ? 'text-slate-400' : 'text-slate-600'
                          }`}
                        >
                          {task.detail}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
