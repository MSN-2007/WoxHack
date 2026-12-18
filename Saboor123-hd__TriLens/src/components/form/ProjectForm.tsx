import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Rocket, RotateCcw } from 'lucide-react';
import { FIELDS, EMPTY_INPUT } from '@/constants/fields';
import { DEFAULT_MODE, isModeId } from '@/constants/modes';
import { useProjects } from '@/context/ProjectContext';
import { storage } from '@/lib/storage';
import { hasErrors, validateField, validateInput } from '@/lib/validation';
import { Alert } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { ModeSelector } from './ModeSelector';
import type { FieldErrors, ProjectInput, ProjectInputKey, TestModeId } from '@/types';

export function ProjectForm() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { createProject, loadState } = useProjects();
  const formRef = useRef<HTMLFormElement>(null);

  const [initial] = useState(() => storage.loadDraft());
  const [input, setInput] = useState<ProjectInput>(initial?.input ?? EMPTY_INPUT);
  const queryMode = params.get('mode');
  const [mode, setMode] = useState<TestModeId>(isModeId(queryMode) ? queryMode : initial?.mode ?? DEFAULT_MODE);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Partial<Record<ProjectInputKey, boolean>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showRestored, setShowRestored] = useState(!!initial && Object.values(initial.input).some(Boolean));

  // Persist the unsent draft so a refresh never loses typing.
  useEffect(() => {
    const t = setTimeout(() => {
      if (Object.values(input).some((v) => v.trim())) storage.saveDraft({ input, mode });
    }, 300);
    return () => clearTimeout(t);
  }, [input, mode]);

  const update = (key: ProjectInputKey, value: string) => {
    setInput((prev) => ({ ...prev, [key]: value }));
    if (touched[key]) setErrors((prev) => ({ ...prev, [key]: validateField(key, value) }));
    if (submitError) setSubmitError(null);
  };

  const blur = (key: ProjectInputKey) => {
    setTouched((t) => ({ ...t, [key]: true }));
    setErrors((prev) => ({ ...prev, [key]: validateField(key, input[key]) }));
  };

  const reset = () => {
    storage.clearDraft();
    setInput(EMPTY_INPUT);
    setErrors({});
    setTouched({});
    setSubmitError(null);
    setShowRestored(false);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const found = validateInput(input);
    setErrors(found);
    setTouched(Object.fromEntries(FIELDS.map((f) => [f.key, true])));
    if (hasErrors(found)) {
      setSubmitError(`Please fix ${Object.keys(found).length} field${Object.keys(found).length > 1 ? 's' : ''} before submitting.`);
      const first = FIELDS.find((f) => found[f.key]);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first.key}"]`)?.focus();
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const project = await createProject(input, mode);
      navigate(`/results/${project.id}`, { state: { justCreated: true } });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong while saving your project.');
      setSubmitting(false);
    }
  };

  const blocked = loadState === 'error';

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-8" aria-label="New stress test">
      {showRestored && (
        <Alert tone="info" onDismiss={() => setShowRestored(false)}>
          We restored your unsent draft. <button type="button" onClick={reset} className="font-medium text-electric-300 underline underline-offset-2">Start over</button>
        </Alert>
      )}

      <section aria-labelledby="mode-h">
        <h2 id="mode-h" className="mb-3 font-display text-lg font-semibold text-white">1. Choose a testing mode</h2>
        <ModeSelector value={mode} onChange={setMode} disabled={submitting} />
      </section>

      <section aria-labelledby="details-h">
        <h2 id="details-h" className="mb-3 font-display text-lg font-semibold text-white">2. Describe your project</h2>
        <div className="grid gap-5 rounded-xl border border-ink-600/70 bg-ink-800/60 p-5 sm:p-6 md:grid-cols-2">
          {FIELDS.map((f) => (
            <FormField
              key={f.key}
              name={f.key}
              label={f.label}
              hint={f.hint}
              placeholder={f.placeholder}
              required={f.required}
              multiline={f.multiline}
              rows={f.rows}
              max={f.max}
              value={input[f.key]}
              error={errors[f.key]}
              disabled={submitting}
              onChange={(v) => update(f.key, v)}
              onBlur={() => blur(f.key)}
              className={f.wide ? 'md:col-span-2' : undefined}
            />
          ))}
        </div>
      </section>

      {submitError && <Alert tone="error" title="Could not submit">{submitError}</Alert>}

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button type="button" variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={reset} disabled={submitting}>Clear form</Button>
        <Button type="submit" size="lg" loading={submitting} disabled={blocked} icon={<Rocket className="h-5 w-5" />}>
          {submitting ? 'Creating session…' : 'Create project session'}
        </Button>
      </div>
    </form>
  );
}
