import { ProjectForm } from '@/components/form/ProjectForm';

export default function NewTestPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-electric-400">New stress test</p>
      <h1 className="mt-2 font-display text-3xl font-bold text-white">Submit your idea</h1>
      <p className="mb-8 mt-2 max-w-2xl text-ink-300">
        The more specific you are, the sharper the critique will be. Your project is saved the moment you create the session.
      </p>
      <ProjectForm />
    </div>
  );
}
