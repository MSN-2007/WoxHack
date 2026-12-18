import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import {
  DEMO_JOB_POSTINGS_CSV,
  DEMO_JOB_SKILLS_CSV,
  SAMPLE_SYLLABUS_CS_DATA,
} from './data/demoDataset';
import {
  analyzeSkillGap,
  buildFourWeekRoadmap,
  buildRuleBasedAntiToyProjects,
  filterJobsByRoleAndDomain,
  formatSkillAbrLabel,
  parseAndMergeDatasets,
} from './lib/analyzer';
import { AntiToyProjectCard } from './types';
import { CsvIngestionBar } from './components/CsvIngestionBar';
import { SkillGapView } from './components/SkillGapView';
import { AntiToyProjectsView } from './components/AntiToyProjectsView';
import { RoadmapChecklistView } from './components/RoadmapChecklistView';
import { DatasetExplorerView } from './components/DatasetExplorerView';
import { MentorDrawer } from './components/MentorDrawer';

type ActiveTab = 'gap' | 'projects' | 'roadmap' | 'dataset';

const CHECKLIST_STORAGE_KEY = 'syllabusbridge_checklist_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('gap');

  // Raw CSV state (defaults to built-in demo dataset so app works immediately)
  const [postingsCsv, setPostingsCsv] = useState<string>(DEMO_JOB_POSTINGS_CSV);
  const [skillsCsv, setSkillsCsv] = useState<string>(DEMO_JOB_SKILLS_CSV);
  const [postingsFileName, setPostingsFileName] = useState<string>('Built-in Demo (16 rows)');
  const [skillsFileName, setSkillsFileName] = useState<string>('Built-in Demo (45 rows)');
  const [isDemoMode, setIsDemoMode] = useState<boolean>(true);

  // Role, domain, and syllabus state
  const [roleKeyword, setRoleKeyword] = useState<string>('');
  const [selectedDomain, setSelectedDomain] = useState<string>('ALL');
  const [syllabusText, setSyllabusText] = useState<string>(SAMPLE_SYLLABUS_CS_DATA);

  // Anti-Toy project cards state
  const [projects, setProjects] = useState<AntiToyProjectCard[]>([]);
  const [projectSource, setProjectSource] = useState<'gemini' | 'fallback'>('fallback');
  const [projectNotice, setProjectNotice] = useState<string | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [isGeneratingProjects, setIsGeneratingProjects] = useState<boolean>(false);

  // 4-Week checklist persistence in localStorage
  const [completedTaskIds, setCompletedTaskIds] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Mentor Drawer state
  const [isMentorOpen, setIsMentorOpen] = useState<boolean>(false);
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(completedTaskIds));
    } catch {
      // Ignore storage errors
    }
  }, [completedTaskIds]);

  // 1. Parse & Merge CSVs safely with PapaParse
  const mergedResult = useMemo(
    () => parseAndMergeDatasets(postingsCsv, skillsCsv),
    [postingsCsv, skillsCsv]
  );

  // 2. Filter matching job postings by role keyword and skill_abr domain
  const matchingJobs = useMemo(
    () => filterJobsByRoleAndDomain(mergedResult.jobs, roleKeyword, selectedDomain),
    [mergedResult.jobs, roleKeyword, selectedDomain]
  );

  // 3. Compute Gap Analysis
  const analysis = useMemo(
    () => analyzeSkillGap(matchingJobs, mergedResult.jobs.length, syllabusText),
    [matchingJobs, mergedResult.jobs.length, syllabusText]
  );

  const effectiveTargetRole = useMemo(() => {
    if (roleKeyword.trim()) return roleKeyword.trim();
    if (selectedDomain !== 'ALL') return formatSkillAbrLabel(selectedDomain);
    return 'Software, Data & Operations Roles';
  }, [roleKeyword, selectedDomain]);

  // Keep fallback projects synchronized whenever analysis inputs change (and user hasn't fetched custom Gemini cards yet, or when refreshing)
  const fallbackProjects = useMemo(
    () =>
      buildRuleBasedAntiToyProjects(
        effectiveTargetRole,
        analysis.missingSkills,
        analysis.lagAlerts
      ),
    [effectiveTargetRole, analysis.missingSkills, analysis.lagAlerts]
  );

  useEffect(() => {
    setProjects(fallbackProjects);
    setProjectSource('fallback');
    setProjectNotice(null);
    setProjectError(null);
  }, [fallbackProjects]);

  const generateAntiToyProjects = async (overrideSkills?: string[]) => {
    setIsGeneratingProjects(true);
    setProjectError(null);
    setProjectNotice(null);

    try {
      const response = await fetch('/api/anti-toy-projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetRole: effectiveTargetRole,
          missingSkills: analysis.missingSkills,
          lagAlerts: analysis.lagAlerts,
          syllabusExcerpt: syllabusText,
          focusSkills: overrideSkills,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const fallback = buildRuleBasedAntiToyProjects(
          effectiveTargetRole,
          analysis.missingSkills,
          analysis.lagAlerts,
          overrideSkills
        );
        setProjects(fallback);
        setProjectSource('fallback');
        if (data.code === 'NO_API_KEY') {
          setProjectNotice(
            'Gemini API key is not configured — displaying rule-based projects tailored to your missing skills.'
          );
        } else {
          setProjectError(data.error || `Server error (${response.status})`);
        }
        return;
      }

      if (Array.isArray(data.projects) && data.projects.length > 0) {
        setProjects(data.projects);
        setProjectSource('gemini');
      }
    } catch (err: unknown) {
      const fallback = buildRuleBasedAntiToyProjects(
        effectiveTargetRole,
        analysis.missingSkills,
        analysis.lagAlerts,
        overrideSkills
      );
      setProjects(fallback);
      setProjectSource('fallback');
      setProjectError(
        err instanceof Error ? err.message : 'Network error calling Gemini API.'
      );
    } finally {
      setIsGeneratingProjects(false);
    }
  };

  // Auto-upgrade to Gemini Anti-Toy cards when opening Projects tab if API key is active
  const [hasTriedGeminiOnTab, setHasTriedGeminiOnTab] = useState(false);
  useEffect(() => {
    if (activeTab === 'projects' && !hasTriedGeminiOnTab && analysis.missingSkills.length > 0) {
      setHasTriedGeminiOnTab(true);
      generateAntiToyProjects();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // 4. Build 4-Week Placement Prep Checklist from top 3 missing skills + 2 Anti-Toy projects
  const roadmapTasks = useMemo(
    () => buildFourWeekRoadmap(analysis.missingSkills, projects),
    [analysis.missingSkills, projects]
  );

  const completedTaskCount = useMemo(
    () => roadmapTasks.filter((t) => Boolean(completedTaskIds[t.id])).length,
    [roadmapTasks, completedTaskIds]
  );

  const checklistProgress =
    roadmapTasks.length === 0
      ? 0
      : Math.round((completedTaskCount / roadmapTasks.length) * 100);

  const handleUploadPostings = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPostingsCsv(reader.result);
        setPostingsFileName(file.name);
        setIsDemoMode(false);
        setHasTriedGeminiOnTab(false);
      }
    };
    reader.readAsText(file);
  };

  const handleUploadSkills = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSkillsCsv(reader.result);
        setSkillsFileName(file.name);
        setIsDemoMode(false);
        setHasTriedGeminiOnTab(false);
      }
    };
    reader.readAsText(file);
  };

  const handleLoadDemo = () => {
    setPostingsCsv(DEMO_JOB_POSTINGS_CSV);
    setSkillsCsv(DEMO_JOB_SKILLS_CSV);
    setPostingsFileName('Built-in Demo (16 rows)');
    setSkillsFileName('Built-in Demo (45 rows)');
    setIsDemoMode(true);
    setRoleKeyword('');
    setSelectedDomain('ALL');
    setHasTriedGeminiOnTab(false);
  };

  const handleToggleTask = (taskId: string) => {
    setCompletedTaskIds((prev) => ({
      ...prev,
      [taskId]: !prev[taskId],
    }));
  };

  const handleOpenMentorWithPrompt = (prompt: string) => {
    setQueuedPrompt(prompt);
    setIsMentorOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('gap');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            SyllabusBridge
          </a>

          {/* Zone 2: 4 single-line navigation links */}
          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => setActiveTab('gap')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'gap'
                  ? 'border-blue-700 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Skill Gap
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'projects'
                  ? 'border-blue-700 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Anti-Toy Projects
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('roadmap')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'roadmap'
                  ? 'border-blue-700 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              4-Week Roadmap
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dataset')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === 'dataset'
                  ? 'border-blue-700 text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Dataset Explorer
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setIsMentorOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              AI Career Mentor
            </button>
          </div>
        </div>

        {/* Mobile Section Switcher (non-fixed, compact single row) */}
        <nav
          aria-label="Mobile sections"
          className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2"
        >
          {(
            [
              ['gap', 'Skill Gap'],
              ['projects', 'Anti-Toy Projects'],
              ['roadmap', '4-Week Roadmap'],
              ['dataset', 'Dataset Explorer'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'bg-blue-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* CSV Ingestion & Merge Workspace Bar */}
      <CsvIngestionBar
        postingsFileName={postingsFileName}
        skillsFileName={skillsFileName}
        isDemoMode={isDemoMode}
        totalJobs={mergedResult.jobs.length}
        skillRowCount={mergedResult.skillRowCount}
        joinMatchCount={mergedResult.joinMatchCount}
        parseErrors={mergedResult.parseErrors}
        onUploadPostings={handleUploadPostings}
        onUploadSkills={handleUploadSkills}
        onLoadDemo={handleLoadDemo}
      />

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Curriculum-to-Industry Skill Gap Analyzer
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Benchmark your university syllabus against real job postings, uncover production failure-mode lag, and ship Anti-Toy portfolio proof.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums shrink-0">
            <span>Prep Progress: {checklistProgress}%</span>
            <span aria-hidden="true">·</span>
            <span>Readiness: {analysis.readinessScore}%</span>
          </div>
        </div>

        {activeTab === 'gap' && (
          <SkillGapView
            allJobs={mergedResult.jobs}
            matchingJobs={matchingJobs}
            analysis={analysis}
            roleKeyword={roleKeyword}
            selectedDomain={selectedDomain}
            syllabusText={syllabusText}
            onRoleKeywordChange={setRoleKeyword}
            onDomainChange={setSelectedDomain}
            onSyllabusChange={setSyllabusText}
            onLoadSampleSyllabus={() => setSyllabusText(SAMPLE_SYLLABUS_CS_DATA)}
            onNavigateToProjects={() => setActiveTab('projects')}
            onNavigateToRoadmap={() => setActiveTab('roadmap')}
          />
        )}

        {activeTab === 'projects' && (
          <AntiToyProjectsView
            targetRole={effectiveTargetRole}
            missingSkills={analysis.missingSkills}
            projects={projects}
            projectSource={projectSource}
            projectNotice={projectNotice}
            projectError={projectError}
            isLoading={isGeneratingProjects}
            onRegenerate={generateAntiToyProjects}
            onOpenMentorWithPrompt={handleOpenMentorWithPrompt}
            onNavigateToRoadmap={() => setActiveTab('roadmap')}
          />
        )}

        {activeTab === 'roadmap' && (
          <RoadmapChecklistView
            tasks={roadmapTasks}
            completedIds={completedTaskIds}
            onToggleTask={handleToggleTask}
            onResetProgress={() => setCompletedTaskIds({})}
            onOpenMentorWithPrompt={handleOpenMentorWithPrompt}
          />
        )}

        {activeTab === 'dataset' && (
          <DatasetExplorerView jobs={mergedResult.jobs} />
        )}
      </main>

      {/* Collapsible Gemini Career & Syllabus Mentor Drawer */}
      <MentorDrawer
        isOpen={isMentorOpen}
        onClose={() => setIsMentorOpen(false)}
        targetRole={effectiveTargetRole}
        syllabusText={syllabusText}
        analysis={analysis}
        antiToyProjects={projects}
        checklistProgress={checklistProgress}
        completedTaskCount={completedTaskCount}
        totalTaskCount={roadmapTasks.length}
        queuedPrompt={queuedPrompt}
        onClearQueuedPrompt={() => setQueuedPrompt(null)}
      />
    </div>
  );
}
