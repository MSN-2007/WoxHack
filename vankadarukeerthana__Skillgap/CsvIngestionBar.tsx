import React, { useRef, useState } from 'react';
import { Upload, RotateCcw, FileSpreadsheet, AlertCircle, Check } from 'lucide-react';

interface CsvIngestionBarProps {
  postingsFileName: string;
  skillsFileName: string;
  isDemoMode: boolean;
  totalJobs: number;
  skillRowCount: number;
  joinMatchCount: number;
  parseErrors: string[];
  onUploadPostings: (file: File) => void;
  onUploadSkills: (file: File) => void;
  onLoadDemo: () => void;
}

export const CsvIngestionBar: React.FC<CsvIngestionBarProps> = ({
  postingsFileName,
  skillsFileName,
  isDemoMode,
  totalJobs,
  skillRowCount,
  joinMatchCount,
  parseErrors,
  onUploadPostings,
  onUploadSkills,
  onLoadDemo,
}) => {
  const postingsInputRef = useRef<HTMLInputElement>(null);
  const skillsInputRef = useRef<HTMLInputElement>(null);
  const [dragTarget, setDragTarget] = useState<'postings' | 'skills' | null>(null);

  const handleDrop = (e: React.DragEvent, target: 'postings' | 'skills') => {
    e.preventDefault();
    setDragTarget(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (target === 'postings') {
      onUploadPostings(file);
    } else {
      onUploadSkills(file);
    }
  };

  return (
    <section
      aria-label="CSV Dataset Ingestion"
      className="border-b border-slate-200 bg-white"
    >
      <div className="mx-auto max-w-[1360px] px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:flex-1 lg:items-center lg:gap-4">
            {/* job_postings.csv Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragTarget('postings');
              }}
              onDragLeave={() => setDragTarget(null)}
              onDrop={(e) => handleDrop(e, 'postings')}
              onClick={() => postingsInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  postingsInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              className={`group flex min-h-[54px] flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                dragTarget === 'postings'
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={postingsInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadPostings(file);
                  e.target.value = '';
                }}
              />
              <div className="flex min-w-0 items-center gap-2.5">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-blue-700" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900">
                    Dataset 1: job_postings.csv
                  </div>
                  <div className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                    <Check className="h-3 w-3 shrink-0 text-emerald-700" />
                    <span className="truncate">{postingsFileName}</span>
                  </div>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-700 group-hover:text-blue-800 whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                Upload CSV
              </span>
            </div>

            {/* job_skills.csv Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragTarget('skills');
              }}
              onDragLeave={() => setDragTarget(null)}
              onDrop={(e) => handleDrop(e, 'skills')}
              onClick={() => skillsInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  skillsInputRef.current?.click();
                }
              }}
              role="button"
              tabIndex={0}
              className={`group flex min-h-[54px] flex-1 cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed px-3.5 py-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                dragTarget === 'skills'
                  ? 'border-blue-600 bg-blue-50/70'
                  : 'border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={skillsInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadSkills(file);
                  e.target.value = '';
                }}
              />
              <div className="flex min-w-0 items-center gap-2.5">
                <FileSpreadsheet className="h-4 w-4 shrink-0 text-slate-500 group-hover:text-blue-700" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900">
                    Dataset 2: job_skills.csv
                  </div>
                  <div className="flex items-center gap-1.5 truncate text-xs text-slate-500">
                    <Check className="h-3 w-3 shrink-0 text-emerald-700" />
                    <span className="truncate">{skillsFileName}</span>
                  </div>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-700 group-hover:text-blue-800 whitespace-nowrap">
                <Upload className="h-3.5 w-3.5" />
                Upload CSV
              </span>
            </div>
          </div>

          {/* Merge Summary & Demo Loader */}
          <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-mono tabular-nums">
              <span className="font-semibold text-slate-900">{totalJobs}</span>
              <span>unique jobs</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-semibold text-slate-900">{skillRowCount}</span>
              <span>skill rows</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-semibold text-emerald-700">{joinMatchCount}</span>
              <span>joined on job_id</span>
              {isDemoMode && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-sans font-medium text-slate-500">Demo active</span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onLoadDemo}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-600" />
              Load Built-in Demo Dataset
            </button>
          </div>
        </div>

        {parseErrors.length > 0 && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <span className="font-semibold">CSV parse notice: </span>
              {parseErrors.join(' | ')}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
