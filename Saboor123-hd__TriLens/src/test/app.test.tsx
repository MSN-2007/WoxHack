import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '@/App';
import { ProjectProvider } from '@/context/ProjectContext';
import { STORAGE_KEYS } from '@/lib/storage';
import { validateField } from '@/lib/validation';

/** Mounting a fresh tree at a URL is how we simulate a full browser refresh. */
function mountAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ProjectProvider>
        <App />
      </ProjectProvider>
    </MemoryRouter>,
  );
}

const SAMPLE = {
  name: 'CampusCart',
  problemStatement: 'Students waste hours hunting for affordable second-hand textbooks and dorm supplies across scattered groups.',
  proposedSolution: 'A verified campus-only marketplace with escrow payments and pickup scheduling at known campus locations.',
  targetAudience: 'University students aged 18-25 in Indian metros',
  techStack: 'React, Node.js, PostgreSQL, Razorpay',
  businessModel: '3% transaction fee plus featured listings',
  expectedOutcomes: '5,000 active users within six months',
  constraints: 'Two developers, three months, limited budget',
};

const labels: Record<keyof typeof SAMPLE, RegExp> = {
  name: /^Project Name/, problemStatement: /^Problem Statement/, proposedSolution: /^Proposed Solution/,
  targetAudience: /^Target Audience/, techStack: /^Technology Stack/, businessModel: /^Business Model/,
  expectedOutcomes: /^Expected Outcomes/, constraints: /^Additional Constraints/,
};

function fillForm(values: Partial<typeof SAMPLE>) {
  (Object.keys(values) as Array<keyof typeof SAMPLE>).forEach((k) => {
    fireEvent.change(screen.getByLabelText(labels[k]), { target: { value: values[k] } });
  });
}

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('Hour 1 completion test', () => {
  it('submits a project, saves it, and still shows it after a simulated browser refresh', async () => {
    mountAt('/new');
    fireEvent.click(screen.getByRole('radio', { name: /Technical Stress Test/ }));
    fillForm(SAMPLE);
    fireEvent.click(screen.getByRole('button', { name: /Create project session/ }));

    // loading state while saving
    expect(await screen.findByRole('button', { name: /Creating session/ })).toBeDisabled();

    // lands on the results page with the saved project
    expect(await screen.findByText('Project saved', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'CampusCart' })).toBeInTheDocument();
    expect(screen.getByText(/No analysis has been run yet/)).toBeInTheDocument();

    // persisted to storage
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.projects)!);
    expect(stored).toHaveLength(1);
    expect(stored[0].input).toEqual(SAMPLE);
    expect(stored[0].session.mode).toBe('technical_stress');
    expect(stored[0].session.status).toBe('awaiting_analysis');
    const id: string = stored[0].id;

    // --- REFRESH: throw away the whole React tree, mount fresh ---
    cleanup();
    mountAt('/history');
    const item = await screen.findByRole('link', { name: 'CampusCart' });
    expect(item).toBeInTheDocument();
    expect(within(screen.getByRole('list')).getByText('Technical Stress Test')).toBeInTheDocument();

    cleanup();
    mountAt(`/results/${id}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'CampusCart' })).toBeInTheDocument();
    for (const v of Object.values(SAMPLE)) expect(screen.getAllByText(v).length).toBeGreaterThan(0);
    expect(screen.queryByText('Project saved')).not.toBeInTheDocument();

    // dashboard knows the active session
    cleanup();
    mountAt('/dashboard');
    expect(await screen.findByText('Active session')).toBeInTheDocument();
    expect(screen.getAllByText('CampusCart')).toHaveLength(2); // active session + recent projects
  });

  it('restores an unsent draft after a refresh', async () => {
    mountAt('/new');
    fillForm({ name: 'Half Written Idea' });
    await waitFor(() => expect(localStorage.getItem(STORAGE_KEYS.draft)).toContain('Half Written Idea'), { timeout: 2000 });
    cleanup();
    mountAt('/new');
    expect(screen.getByLabelText(labels.name)).toHaveValue('Half Written Idea');
    expect(screen.getByText(/restored your unsent draft/)).toBeInTheDocument();
  });
});

describe('validation and errors', () => {
  it('blocks an empty submission and shows field errors without saving', async () => {
    mountAt('/new');
    fireEvent.click(screen.getByRole('button', { name: /Create project session/ }));
    expect(await screen.findByText(/Please fix 7 fields/)).toBeInTheDocument();
    expect(screen.getByText('Project Name is required.')).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEYS.projects)).toBeNull();
  });

  it('flags too-short text and treats Additional Constraints as optional', () => {
    expect(validateField('problemStatement', 'too short')).toMatch(/at least 30/);
    expect(validateField('constraints', '')).toBeUndefined();
    expect(validateField('name', 'x'.repeat(81))).toMatch(/80 characters or fewer/);
  });

  it('survives corrupted saved data with a notice instead of crashing', async () => {
    localStorage.setItem(STORAGE_KEYS.projects, '{not valid json');
    mountAt('/history');
    expect(await screen.findByText(/could not be read/)).toBeInTheDocument();
    expect(screen.getByText('Nothing here yet')).toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEYS.corrupt)).toBe('{not valid json');
  });

  it('shows a not-found state for an unknown project id', async () => {
    mountAt('/results/prj_doesnotexist');
    expect(await screen.findByText('Project not found')).toBeInTheDocument();
  });

  it('shows an error when browser storage is full and does not claim success', async () => {
    mountAt('/new');
    fillForm(SAMPLE);
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === STORAGE_KEYS.projects) throw new DOMException('full', 'QuotaExceededError');
      return orig.call(this, k, v);
    };
    try {
      fireEvent.click(screen.getByRole('button', { name: /Create project session/ }));
      const alert = await screen.findByText(/Browser storage is full/, {}, { timeout: 3000 });
      expect(alert).toBeInTheDocument();
      expect(screen.queryByText('Project saved')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Create project session/ })).toBeEnabled();
    } finally {
      Storage.prototype.setItem = orig;
    }
  });
});

describe('landing and navigation', () => {
  it('introduces the three evaluation perspectives and three testing modes', () => {
    mountAt('/');
    for (const n of ['Security', 'Technical Feasibility', 'Market Viability']) {
      expect(screen.getAllByText(n).length).toBeGreaterThan(0);
    }
    const modes = document.getElementById('modes')!;
    for (const n of ['Startup Validation', 'Technical Stress Test', 'Full Adversarial Mode']) {
      expect(within(modes).getByText(n)).toBeInTheDocument();
    }
  });

  it('preselects the mode from the query string', () => {
    mountAt('/new?mode=startup_validation');
    expect(screen.getByRole('radio', { name: /Startup Validation/ })).toHaveAttribute('aria-checked', 'true');
  });
});
