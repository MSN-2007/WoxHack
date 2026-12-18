import Papa from 'papaparse';
import {
  AntiToyProjectCard,
  ChecklistTask,
  GapAnalysisResult,
  MergedJobPosting,
  RawJobPostingRow,
  RawJobSkillRow,
  SkillFrequencyItem,
} from '../types';

export const SKILL_ABR_MAP: Record<string, string> = {
  IT: 'Information Technology',
  ENG: 'Engineering',
  ANLS: 'Data & Analytics',
  RSCH: 'Research & Data Science',
  QA: 'Quality Assurance',
  PRJM: 'Project Management',
  FIN: 'Finance',
  ACCT: 'Accounting',
  SALE: 'Sales & Revenue Ops',
  MRKT: 'Marketing',
  MGMT: 'Management & Operations',
  DSGN: 'Design',
  HCPR: 'Healthcare & Clinical',
  ADM: 'Administration',
  LGL: 'Legal & Governance',
  HR: 'Human Resources',
  CUST: 'Customer Operations',
  BD: 'Business Development',
};

interface KeywordRule {
  label: string;
  category: 'tool' | 'constraint';
  patterns: RegExp[];
}

export const KEYWORD_RULES: KeywordRule[] = [
  // Core Production Tools & Platforms
  { label: 'SQL', category: 'tool', patterns: [/\bsql\b/i, /\bpostgresql\b/i, /\bpostgres\b/i, /\btsql\b/i] },
  { label: 'Python', category: 'tool', patterns: [/\bpython\b/i] },
  { label: 'Excel', category: 'tool', patterns: [/\bexcel\b/i, /\bpower query\b/i] },
  { label: 'Docker', category: 'tool', patterns: [/\bdocker\b/i, /\bcontaineriz/i] },
  { label: 'AWS', category: 'tool', patterns: [/\baws\b/i, /amazon web services/i] },
  { label: 'Azure', category: 'tool', patterns: [/\bazure\b/i] },
  { label: 'Kubernetes', category: 'tool', patterns: [/\bkubernetes\b/i, /\bk8s\b/i] },
  { label: 'ETL', category: 'tool', patterns: [/\betl\b/i, /\belt\b/i] },
  { label: 'CI/CD', category: 'tool', patterns: [/ci\/cd/i, /\bcicd\b/i, /github actions/i] },
  { label: 'Git', category: 'tool', patterns: [/\bgit\b/i, /\bgitops\b/i] },
  { label: 'Tableau', category: 'tool', patterns: [/\btableau\b/i] },
  { label: 'Power BI', category: 'tool', patterns: [/\bpower bi\b/i, /\bpowerbi\b/i] },
  { label: 'SAP', category: 'tool', patterns: [/\bsap\b/i] },
  { label: 'Salesforce', category: 'tool', patterns: [/\bsalesforce\b/i] },
  { label: 'AutoCAD', category: 'tool', patterns: [/\bautocad\b/i] },
  { label: 'Revit', category: 'tool', patterns: [/\brevit\b/i] },
  { label: 'ERP', category: 'tool', patterns: [/\berp\b/i] },
  { label: 'CRM', category: 'tool', patterns: [/\bcrm\b/i] },
  { label: 'API', category: 'tool', patterns: [/\bapis?\b/i, /\brest\b/i, /\bfhir\b/i, /\bhl7\b/i] },
  { label: 'Snowflake', category: 'tool', patterns: [/\bsnowflake\b/i] },
  { label: 'TypeScript', category: 'tool', patterns: [/\btypescript\b/i] },

  // Production Constraints, Standards & Failure Modes (Static Syllabus Lag Signals)
  { label: 'HIPAA', category: 'constraint', patterns: [/\bhipaa\b/i] },
  { label: 'GAAP', category: 'constraint', patterns: [/\bgaap\b/i] },
  { label: 'SOX', category: 'constraint', patterns: [/\bsox\b/i] },
  { label: 'Data Quality', category: 'constraint', patterns: [/data quality/i, /freshness/i, /duplicate/i] },
  { label: 'Dirty Data', category: 'constraint', patterns: [/dirty data/i, /malformed/i, /messy/i, /missing foreign/i, /dead-letter/i] },
  { label: 'Validation', category: 'constraint', patterns: [/\bvalidation\b/i, /schema drift/i, /regression/i] },
  { label: 'Troubleshooting', category: 'constraint', patterns: [/troubleshoot/i, /incident/i, /triage/i, /debug/i] },
  { label: 'Root Cause Analysis', category: 'constraint', patterns: [/root cause/i, /postmortem/i] },
  { label: 'Audit Trails', category: 'constraint', patterns: [/\baudit/i, /lineage/i, /evidence/i] },
  { label: 'Compliance', category: 'constraint', patterns: [/compliance/i, /governance/i, /controls testing/i] },
  { label: 'Legacy Migrations', category: 'constraint', patterns: [/legacy migration/i, /zero-downtime/i, /schema migration/i] },
  { label: 'SLA & Downtime', category: 'constraint', patterns: [/\bsla\b/i, /downtime/i, /uptime/i, /latency/i] },
  { label: 'Reconciliation', category: 'constraint', patterns: [/reconciliation/i, /variance/i] },
];

export function formatSkillAbrLabel(abr: string): string {
  const clean = abr.trim().toUpperCase();
  return SKILL_ABR_MAP[clean] || clean;
}

function formatSalarySummary(row: RawJobPostingRow): string {
  const currency = row.currency || 'USD';
  const period = row.pay_period ? row.pay_period.toLowerCase() : 'yearly';
  const min = row.min_salary ? Number(row.min_salary) : null;
  const max = row.max_salary ? Number(row.max_salary) : null;
  const med = row.med_salary ? Number(row.med_salary) : null;

  const fmt = (n: number) =>
    currency === 'USD' ? `$${Math.round(n / 1000)}k` : `${n.toLocaleString()} ${currency}`;

  if (min && max && !Number.isNaN(min) && !Number.isNaN(max)) {
    return `${fmt(min)}–${fmt(max)} / ${period}`;
  }
  if (med && !Number.isNaN(med)) {
    return `${fmt(med)} / ${period}`;
  }
  return 'Not disclosed';
}

function extractKeywordsFromText(text: string): { tools: string[]; constraints: string[] } {
  const tools: string[] = [];
  const constraints: string[] = [];

  for (const rule of KEYWORD_RULES) {
    if (rule.patterns.some((re) => re.test(text))) {
      if (rule.category === 'tool') {
        tools.push(rule.label);
      } else {
        constraints.push(rule.label);
      }
    }
  }
  return { tools, constraints };
}

function extractSnippetForRule(description: string, rule: KeywordRule): string {
  const sentences = description
    .replace(/\r?\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const sentence of sentences) {
    if (rule.patterns.some((re) => re.test(sentence))) {
      return sentence.length > 170 ? `${sentence.slice(0, 167)}...` : sentence;
    }
  }
  return '';
}

export function parseAndMergeDatasets(
  postingsCsvText: string,
  skillsCsvText: string
): {
  jobs: MergedJobPosting[];
  skillRowCount: number;
  joinMatchCount: number;
  parseErrors: string[];
} {
  const parseErrors: string[] = [];

  const postingsParsed = Papa.parse<RawJobPostingRow>(postingsCsvText, {
    header: true,
    skipEmptyLines: true,
  });

  if (postingsParsed.errors.length > 0) {
    parseErrors.push(
      ...postingsParsed.errors.slice(0, 3).map((e) => `job_postings.csv row ${e.row ?? '?'}: ${e.message}`)
    );
  }

  const skillsParsed = Papa.parse<RawJobSkillRow>(skillsCsvText, {
    header: true,
    skipEmptyLines: true,
  });

  if (skillsParsed.errors.length > 0) {
    parseErrors.push(
      ...skillsParsed.errors.slice(0, 3).map((e) => `job_skills.csv row ${e.row ?? '?'}: ${e.message}`)
    );
  }

  // Group job_skills.csv by job_id into deduplicated array of skill_abr tags
  const skillsByJobId = new Map<string, Set<string>>();
  for (const row of skillsParsed.data) {
    const jobId = String(row.job_id ?? '').trim();
    const abr = String(row.skill_abr ?? '').trim().toUpperCase();
    if (!jobId || !abr) continue;
    if (!skillsByJobId.has(jobId)) {
      skillsByJobId.set(jobId, new Set<string>());
    }
    skillsByJobId.get(jobId)!.add(abr);
  }

  // Deduplicate postings by job_id as well so a job never appears twice
  const seenJobIds = new Set<string>();
  const jobs: MergedJobPosting[] = [];
  let joinMatchCount = 0;

  for (const row of postingsParsed.data) {
    const jobId = String(row.job_id ?? '').trim();
    if (!jobId || seenJobIds.has(jobId)) continue;
    seenJobIds.add(jobId);

    const title = String(row.title ?? 'Untitled Role').trim();
    const description = String(row.description ?? '').trim();
    const skillsDesc = String(row.skills_desc ?? '').trim();
    const combinedText = `${title}\n${description}\n${skillsDesc}`;

    const abrSet = skillsByJobId.get(jobId);
    const skill_abrs = abrSet ? Array.from(abrSet) : [];
    if (skill_abrs.length > 0) joinMatchCount++;

    const skillLabels = skill_abrs.map(formatSkillAbrLabel);
    const { tools, constraints } = extractKeywordsFromText(combinedText);

    const appliesNum = row.applies ? Number(row.applies) : null;
    const viewsNum = row.views ? Number(row.views) : null;

    jobs.push({
      job_id: jobId,
      company_id: String(row.company_id ?? '').trim(),
      title,
      description,
      location: String(row.location ?? 'Location unspecified').trim(),
      formatted_work_type: String(row.formatted_work_type || row.work_type || 'Full-time').trim(),
      formatted_experience_level: String(row.formatted_experience_level || 'Unspecified').trim(),
      remote_allowed: String(row.remote_allowed ?? '').trim() === '1' || String(row.remote_allowed ?? '').toLowerCase() === 'true',
      salarySummary: formatSalarySummary(row),
      applies: appliesNum !== null && !Number.isNaN(appliesNum) ? appliesNum : null,
      views: viewsNum !== null && !Number.isNaN(viewsNum) ? viewsNum : null,
      skills_desc: skillsDesc,
      skill_abrs,
      skillLabels,
      extractedTools: tools,
      extractedConstraints: constraints,
    });
  }

  return {
    jobs,
    skillRowCount: skillsParsed.data.length,
    joinMatchCount,
    parseErrors,
  };
}

export function filterJobsByRoleAndDomain(
  jobs: MergedJobPosting[],
  roleKeyword: string,
  domainAbr: string
): MergedJobPosting[] {
  const query = roleKeyword.trim().toLowerCase();
  return jobs.filter((job) => {
    const matchesDomain =
      !domainAbr || domainAbr === 'ALL' || job.skill_abrs.includes(domainAbr);

    if (!matchesDomain) return false;
    if (!query) return true;

    const terms = query.split(/\s+/).filter(Boolean);
    const haystack = `${job.title} ${job.skillLabels.join(' ')} ${job.skills_desc} ${job.description.slice(0, 500)}`.toLowerCase();

    // Match if title/skills contain at least one primary term or all short terms
    return terms.every((t) => haystack.includes(t)) ||
      (terms.length > 1 && terms.some((t) => t.length > 3 && job.title.toLowerCase().includes(t)));
  });
}

export function analyzeSkillGap(
  matchingJobs: MergedJobPosting[],
  totalJobCount: number,
  syllabusText: string
): GapAnalysisResult {
  const syllabusClean = syllabusText.trim();
  const jobCount = matchingJobs.length;

  const domainCountMap = new Map<string, number>();
  for (const job of matchingJobs) {
    for (const abr of job.skill_abrs) {
      domainCountMap.set(abr, (domainCountMap.get(abr) ?? 0) + 1);
    }
  }
  const domainBreakdown = Array.from(domainCountMap.entries())
    .map(([abr, count]) => ({ abr, label: formatSkillAbrLabel(abr), count }))
    .sort((a, b) => b.count - a.count);

  if (jobCount === 0) {
    return {
      matchingJobCount: 0,
      totalJobCount,
      readinessScore: 0,
      coveredCount: 0,
      totalTargetSignals: 0,
      coveredTopics: [],
      missingSkills: [],
      lagAlerts: [],
      domainBreakdown,
    };
  }

  const items: SkillFrequencyItem[] = [];

  for (const rule of KEYWORD_RULES) {
    const matchedJobs = matchingJobs.filter((job) => {
      const text = `${job.title}\n${job.description}\n${job.skills_desc}`;
      return rule.patterns.some((re) => re.test(text));
    });

    if (matchedJobs.length === 0) continue;

    const inSyllabus = syllabusClean.length > 0 && rule.patterns.some((re) => re.test(syllabusClean));
    const sampleSnippet = extractSnippetForRule(matchedJobs[0].description, rule);

    items.push({
      keyword: rule.label,
      category: rule.category,
      mentionCount: matchedJobs.length,
      jobPercentage: Math.round((matchedJobs.length / jobCount) * 100),
      sampleJobTitles: matchedJobs.slice(0, 3).map((j) => j.title),
      sampleSnippet,
      inSyllabus,
    });
  }

  items.sort((a, b) => b.mentionCount - a.mentionCount || a.keyword.localeCompare(b.keyword));

  const coveredTopics = items.filter((item) => item.inSyllabus);
  const missingSkills = items.filter((item) => !item.inSyllabus && item.category === 'tool');
  const lagAlerts = items.filter((item) => !item.inSyllabus && item.category === 'constraint');

  // Weighted readiness score based on mention frequency across matching postings
  const totalWeight = items.reduce((acc, item) => acc + item.mentionCount, 0);
  const coveredWeight = coveredTopics.reduce((acc, item) => acc + item.mentionCount, 0);
  const readinessScore =
    syllabusClean.length === 0 || totalWeight === 0
      ? 0
      : Math.min(100, Math.round((coveredWeight / totalWeight) * 100));

  return {
    matchingJobCount: jobCount,
    totalJobCount,
    readinessScore,
    coveredCount: coveredTopics.length,
    totalTargetSignals: items.length,
    coveredTopics,
    missingSkills,
    lagAlerts,
    domainBreakdown,
  };
}

const RULE_BASED_TEMPLATES: Record<
  string,
  Omit<AntiToyProjectCard, 'id' | 'targetSkill'>
> = {
  Docker: {
    title: 'Reproducible Multi-Service Data & API Container Stack',
    difficulty: 'Intermediate',
    estimatedHours: '6–8 hrs',
    whatItReplaces:
      'Instead of running a single-file Python script inside a local Jupyter notebook that only works on your laptop...',
    realWorldChallenge:
      'Containerize a Python ingestion worker and a PostgreSQL database using Docker Compose with healthchecks, volume persistence, and environment-driven config.',
    whatGoesWrong:
      'Simulate the database container booting 5 seconds slower than the worker—implement exponential backoff retries and structured error logs instead of crashing on ConnectionRefusedError.',
    deliverable:
      'Git repository with multi-stage Dockerfile, compose.yaml, startup retry script, and automated container health test.',
    suggestedDataset: 'NYC 311 Service Requests messy CSV stream (bulk-loaded into containerized Postgres)',
    resumeBullet:
      'Containerized multi-service ingestion pipeline with Docker Compose, healthchecks, and exponential retry handling, eliminating environment drift across dev and CI.',
  },
  'CI/CD': {
    title: 'Automated Schema-Gate & Regression CI/CD Pipeline',
    difficulty: 'Intermediate',
    estimatedHours: '5–7 hrs',
    whatItReplaces:
      'Instead of emailing a zip file or pushing untested main-branch commits before a professor grades clean test cases...',
    realWorldChallenge:
      'Wire a GitHub Actions CI/CD workflow that runs unit tests, SQL/schema validation checks, and linting on every pull request before building a release artifact.',
    whatGoesWrong:
      'Introduce an upstream column rename or null spike in a fixture file; ensure the CI pipeline blocks the merge, emits a clear diff report, and preserves prior artifacts.',
    deliverable:
      '.github/workflows/ci.yml pipeline, pytest/validation suite, and documented PR failure-triage runbook.',
    suggestedDataset: 'NOAA Hourly Weather CSV snapshots with intentional schema drift fixtures',
    resumeBullet:
      'Engineered an automated GitHub Actions CI/CD quality gate catching schema drift and regression defects prior to production deployment.',
  },
  Git: {
    title: 'Branch-Protected Team Release & Hotfix Simulation',
    difficulty: 'Beginner–Intermediate',
    estimatedHours: '4–5 hrs',
    whatItReplaces:
      'Instead of committing directly to main once at the end of a semester project with messages like "final_v3"...',
    realWorldChallenge:
      'Structure a modular codebase using feature branches, pull request templates, semantic commit history, and conflict resolution across overlapping schema changes.',
    whatGoesWrong:
      'Simulate a broken config merged into release—execute a clean git revert and hotfix branch without losing in-progress feature work.',
    deliverable:
      'Clean commit graph, PR checklist template, CHANGELOG, and tagged v1.0.0 release notes.',
    suggestedDataset: 'Open-source retail transaction log repository with multi-contributor mock branches',
    resumeBullet:
      'Standardized Git feature-branching, peer review gates, and zero-loss hotfix rollback workflows across multi-module codebase releases.',
  },
  ETL: {
    title: 'Fault-Tolerant Dirty Log ETL & Dead-Letter Quarantine',
    difficulty: 'Intermediate',
    estimatedHours: '7–9 hrs',
    whatItReplaces:
      'Instead of practicing on a clean, pre-sorted Titanic or Iris CSV with uniform columns and zero corrupt rows...',
    realWorldChallenge:
      'Build an incremental ETL pipeline ingesting raw server access logs and vendor CSVs containing broken UTF-8 characters, inconsistent date formats, and duplicate IDs.',
    whatGoesWrong:
      'Quarantine malformed rows into a dead-letter table with failure reasons and row hashes so the pipeline keeps running and finishes cleanly instead of crashing mid-batch.',
    deliverable:
      'Idempotent ETL script, quarantine audit report, and SQL summary table of valid vs. rejected records.',
    suggestedDataset: 'NASA HTTP Server Access Logs + synthetic malformed vendor CSV rows',
    resumeBullet:
      'Built an idempotent Python/SQL ETL pipeline with dead-letter quarantine logging, processing messy multi-format logs with 100% batch completion.',
  },
  AWS: {
    title: 'Event-Driven S3 Ingestion & Cloud Audit Notifier',
    difficulty: 'Intermediate',
    estimatedHours: '6–8 hrs',
    whatItReplaces:
      'Instead of reading static files off your local Desktop folder with hardcoded file paths...',
    realWorldChallenge:
      'Build an event-driven ingestion workflow (using AWS S3/Lambda or LocalStack) that validates uploaded CSV drops, logs metadata to a warehouse table, and archives raw inputs.',
    whatGoesWrong:
      'Handle duplicate file triggers and truncated uploads gracefully by checking file checksums and alerting on zero-byte payloads without double-charging or duplicating rows.',
    deliverable:
      'Infrastructure-as-code template, idempotent Lambda/worker handler, and CloudWatch-style structured JSON logs.',
    suggestedDataset: 'SEC EDGAR quarterly filing index dumps or public transit GTFS feeds',
    resumeBullet:
      'Implemented event-driven AWS S3 ingestion with checksum deduplication and structured audit logging to prevent duplicate warehouse loads.',
  },
  'Power BI': {
    title: 'Executive Variance & Anomaly Drilldown Dashboard',
    difficulty: 'Beginner–Intermediate',
    estimatedHours: '5–6 hrs',
    whatItReplaces:
      'Instead of exporting static bar charts from a clean spreadsheet into a slide deck...',
    realWorldChallenge:
      'Connect Power BI (or interactive SQL-backed BI model) to multi-table operational ledger exports with unmapped cost centers and currency mismatches.',
    whatGoesWrong:
      'Surface an explicit "Unmapped / Reconciliation Exception" view whenever foreign keys fail to join instead of silently dropping revenue rows from totals.',
    deliverable:
      'Star-schema semantic model, DAX/SQL variance measures, and exception-monitoring report page.',
    suggestedDataset: 'Public municipal procurement & vendor invoice ledger CSVs',
    resumeBullet:
      'Designed an executive Power BI variance model with automated unmapped-key exception tracking for 100% financial reconciliation visibility.',
  },
  Tableau: {
    title: 'SLA Freshness & Operational Bottleneck Monitor',
    difficulty: 'Beginner–Intermediate',
    estimatedHours: '5–6 hrs',
    whatItReplaces:
      'Instead of plotting a one-off scatter plot on pre-aggregated classroom data...',
    realWorldChallenge:
      'Build a multi-view Tableau workbook tracking ticket turnaround times, SLA breach clusters, and weekly throughput across messy operational timestamps.',
    whatGoesWrong:
      'Handle null completion timestamps and timezone-shifted records cleanly with calculated SLA buckets so open backlog items are never misclassified as 0-hour completions.',
    deliverable:
      'Interactive Tableau dashboard with SLA breach filters, cohort drilldowns, and data dictionary.',
    suggestedDataset: 'Hospital ER wait-time or NYC 311 resolution timestamp dataset',
    resumeBullet:
      'Created an interactive Tableau SLA telemetry dashboard isolating bottleneck cohorts and eliminating null-timestamp skew.',
  },
  API: {
    title: 'Resilient Rate-Limited External API Sync Client',
    difficulty: 'Intermediate',
    estimatedHours: '6–7 hrs',
    whatItReplaces:
      'Instead of loading a local JSON file once with json.load() and assuming every record is complete...',
    realWorldChallenge:
      'Build a paginated REST API collector that syncs incremental records into a relational database while validating response schemas against Pydantic/Zod contracts.',
    whatGoesWrong:
      'Handle HTTP 429 rate limits, 503 timeouts, and partial JSON payloads using Retry-After backoff and checkpointed cursor state so interrupted syncs resume cleanly.',
    deliverable:
      'Resilient API sync CLI, schema validator, and integration test suite with mocked 429/503 responses.',
    suggestedDataset: 'OpenFDA Drug Adverse Events API or GitHub Public Events API',
    resumeBullet:
      'Developed a schema-validated REST API ingestion service with cursor checkpointing and HTTP 429/503 backoff recovery.',
  },
  SQL: {
    title: 'Multi-Table Reconciliation & Anomaly Audit Queries',
    difficulty: 'Beginner–Intermediate',
    estimatedHours: '5–6 hrs',
    whatItReplaces:
      'Instead of writing simple SELECT * FROM students JOIN courses queries on 20 clean rows...',
    realWorldChallenge:
      'Write window-function, CTE, and anti-join SQL pipelines to reconcile mismatched billing, CRM, and fulfillment tables containing duplicate IDs and late-arriving updates.',
    whatGoesWrong:
      'Catch orphan foreign keys, overlapping effective-date ranges, and penny-rounding drift via automated SQL assertion queries that emit actionable audit rows.',
    deliverable:
      'Annotated SQL diagnostic playbook with CTE reconciliation views and reproducible assertion tests.',
    suggestedDataset: 'Brazilian E-Commerce Olist public multi-table dataset with injected orphan keys',
    resumeBullet:
      'Authored CTE and window-function SQL reconciliation checks detecting orphan records, duplicate charges, and schema anomalies.',
  },
  Excel: {
    title: 'Audit-Ready Power Query Close & Reconciliation Workbook',
    difficulty: 'Beginner–Intermediate',
    estimatedHours: '4–6 hrs',
    whatItReplaces:
      'Instead of manual copy-pasting and fragile nested VLOOKUPs across clean classroom tables...',
    realWorldChallenge:
      'Build a repeatable Power Query + XLOOKUP close workbook that ingests messy multi-entity trial balance CSVs and flags variance exceptions automatically.',
    whatGoesWrong:
      'Protect against trailing spaces, text-formatted numbers, and missing account mappings using explicit exception flags and locked control-total checks.',
    deliverable:
      'Automated Excel/Power Query workbook with variance summary, error-check tab, and audit trail.',
    suggestedDataset: 'Public municipal general ledger & budget-vs-actual CSV exports',
    resumeBullet:
      'Automated monthly variance reconciliation in Excel Power Query with automated control-total checks and exception flagging.',
  },
};

export function buildRuleBasedAntiToyProjects(
  targetRole: string,
  missingSkills: SkillFrequencyItem[],
  lagAlerts: SkillFrequencyItem[],
  focusSkills?: string[]
): AntiToyProjectCard[] {
  const chosenSkills =
    focusSkills && focusSkills.length > 0
      ? focusSkills.slice(0, 2)
      : missingSkills.slice(0, 2).map((s) => s.keyword);

  if (chosenSkills.length === 0) {
    chosenSkills.push('SQL', 'Docker');
  } else if (chosenSkills.length === 1) {
    chosenSkills.push(chosenSkills[0] === 'Docker' ? 'CI/CD' : 'Docker');
  }

  const topLag = lagAlerts[0]?.keyword || 'Data Quality & Validation';

  return chosenSkills.map((skill, index) => {
    const template = RULE_BASED_TEMPLATES[skill];
    if (template) {
      return {
        id: `fallback-${skill.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${index}`,
        targetSkill: skill,
        ...template,
      };
    }

    return {
      id: `fallback-${skill.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${index}`,
      targetSkill: skill,
      title: `Production ${skill} & ${topLag} Reliability Lab`,
      difficulty: 'Intermediate',
      estimatedHours: '6–8 hrs',
      whatItReplaces: `Instead of solving textbook exercises on clean, pre-sanitized inputs that hide ${skill} operational realities...`,
      realWorldChallenge: `Build a ${targetRole || 'production-ready'} workflow centered on ${skill} using noisy multi-source operational exports with inconsistent timestamps and duplicate entities.`,
      whatGoesWrong: `Inject malformed records, missing required fields, and ${topLag.toLowerCase()} failures—verify your system logs structured diagnostics and recovers gracefully without crashing.`,
      deliverable: `Tested ${skill} repository, structured error/audit log sample, and reproducible validation suite.`,
      suggestedDataset: 'Public municipal or financial operational CSV logs with injected edge-case anomalies',
      resumeBullet: `Built a fault-tolerant ${skill} workflow incorporating ${topLag.toLowerCase()} checks and structured failure logging for ${targetRole || 'production'} reliability.`,
    };
  });
}

export function buildFourWeekRoadmap(
  missingSkills: SkillFrequencyItem[],
  projects: AntiToyProjectCard[]
): ChecklistTask[] {
  const skill1 = missingSkills[0]?.keyword || projects[0]?.targetSkill || 'Production SQL & Data Quality';
  const skill2 = missingSkills[1]?.keyword || projects[1]?.targetSkill || 'Docker & Containerization';
  const skill3 = missingSkills[2]?.keyword || 'CI/CD & Git Workflows';

  const proj1Title = projects[0]?.title || `Anti-Toy Project #1 (${skill1})`;
  const proj2Title = projects[1]?.title || `Anti-Toy Project #2 (${skill2})`;

  return [
    {
      id: 'w1-learn-skill1',
      week: 1,
      weekTitle: 'Week 1 — Fix the Basics',
      label: `Learn ${skill1} & Messy Data / Error Handling`,
      detail: `Practice ${skill1} on malformed inputs, missing keys, and defensive validation rather than clean classroom fixtures.`,
      skillTag: skill1,
    },
    {
      id: 'w1-failure-drill',
      week: 1,
      weekTitle: 'Week 1 — Fix the Basics',
      label: `Build a structured error-logging & quarantine checklist for ${skill1}`,
      detail: 'Ensure invalid rows or exceptions are logged with context instead of halting execution.',
      skillTag: 'Failure Handling',
    },
    {
      id: 'w2-build-project1',
      week: 2,
      weekTitle: 'Week 2 — Build Real-World Project #1',
      label: `Complete "${proj1Title}" including failure-mode logging`,
      detail: projects[0]?.whatGoesWrong || 'Handle bad rows, missing timestamps, and retries gracefully.',
      skillTag: projects[0]?.targetSkill || skill1,
    },
    {
      id: 'w2-verify-dataset1',
      week: 2,
      weekTitle: 'Week 2 — Build Real-World Project #1',
      label: 'Document messy dataset quirks & publish clean README proof',
      detail: `Include sample audit output from ${projects[0]?.suggestedDataset || 'your messy dataset'}.`,
      skillTag: 'Portfolio Proof',
    },
    {
      id: 'w3-learn-skill2',
      week: 3,
      weekTitle: 'Week 3 — Learn Industry Tooling',
      label: `Learn ${skill2} production workflow & environment setup`,
      detail: `Configure repeatable ${skill2} builds and troubleshoot common runtime or permission errors.`,
      skillTag: skill2,
    },
    {
      id: 'w3-learn-skill3',
      week: 3,
      weekTitle: 'Week 3 — Learn Industry Tooling',
      label: `Learn ${skill3} & automated validation checks`,
      detail: `Integrate ${skill3} into your project pipeline so regressions fail fast before merge.`,
      skillTag: skill3,
    },
    {
      id: 'w4-build-project2',
      week: 4,
      weekTitle: 'Week 4 — Build Real-World Project #2 & Interview Prep',
      label: `Complete "${proj2Title}", package & run automated tests`,
      detail: projects[1]?.deliverable || 'Ship clean repository with automated verification.',
      skillTag: projects[1]?.targetSkill || skill2,
    },
    {
      id: 'w4-interview-talking-points',
      week: 4,
      weekTitle: 'Week 4 — Build Real-World Project #2 & Interview Prep',
      label: 'Prepare 3 interview talking points on failure handling & trade-offs',
      detail: 'Be ready to explain what broke, how you logged/quarantined bad state, and how you prevented silent corruption.',
      skillTag: 'Interview Prep',
    },
  ];
}
