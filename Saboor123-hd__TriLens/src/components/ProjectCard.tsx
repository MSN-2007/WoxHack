import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { getMode } from '@/constants/modes';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/Badge';
import { LensIcon } from '@/components/ui/LensIcon';
import { timeAgo } from '@/lib/utils';
import type { Project } from '@/types';

export function ProjectCard({ project }: { project: Project }) {
  const mode = getMode(project.session.mode);
  return (
    <Link to={`/results/${project.id}`} className="group block rounded-xl">
      <Card interactive className="h-full p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="truncate font-display text-lg font-semibold text-white">{project.input.name}</h3>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-400 transition-colors group-hover:text-electric-400" aria-hidden />
        </div>
        <p className="mt-2 line-clamp-2 text-sm text-ink-300">{project.input.problemStatement}</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <StatusBadge status={project.session.status} />
          <span className="flex items-center gap-1.5 rounded-full border border-ink-600 px-2.5 py-0.5 text-xs text-ink-200">
            {mode.lenses.map((l) => <LensIcon key={l} id={l} className="h-3 w-3" />)}
            {mode.name}
          </span>
        </div>
        <p className="mt-3 font-mono text-[11px] text-ink-400">Created {timeAgo(project.createdAt)}</p>
      </Card>
    </Link>
  );
}
