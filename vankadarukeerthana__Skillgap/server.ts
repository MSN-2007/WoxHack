import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 15000,
    },
  });
}

async function createInteractionWithModelFallback(
  ai: GoogleGenAI,
  params: {
    input: string;
    system_instruction?: string;
    response_format?: Record<string, unknown>;
    stream?: boolean;
  }
) {
  const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
  let lastError: unknown;

  for (const model of modelsToTry) {
    try {
      const generationConfig =
        model === 'gemini-4-hydrogen' ? { thinking_level: 'low' as const } : undefined;
      return await ai.interactions.create({
        model,
        input: params.input,
        system_instruction: params.system_instruction,
        ...(generationConfig ? { generation_config: generationConfig } : {}),
        ...(params.response_format ? { response_format: params.response_format as never } : {}),
        ...(params.stream ? { stream: true } : {}),
        store: false,
      });
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isFallbackable =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('429') ||
        msg.includes('NOT_FOUND') ||
        msg.includes('404') ||
        msg.toLowerCase().includes('not supported');

      if (!isFallbackable) {
        throw err;
      }
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/anti-toy-projects', async (req, res) => {
    const { targetRole, missingSkills, lagAlerts, syllabusExcerpt, focusSkills } = req.body ?? {};

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured in Settings > Secrets.',
        code: 'NO_API_KEY',
      });
    }

    const skillsToTarget: string[] =
      Array.isArray(focusSkills) && focusSkills.length > 0
        ? focusSkills.slice(0, 2)
        : Array.isArray(missingSkills)
          ? missingSkills.slice(0, 2).map((s: { keyword?: string } | string) =>
              typeof s === 'string' ? s : s.keyword ?? ''
            )
          : ['SQL', 'Docker'];

    const lagList: string[] = Array.isArray(lagAlerts)
      ? lagAlerts.slice(0, 5).map((l: { keyword?: string } | string) =>
          typeof l === 'string' ? l : l.keyword ?? ''
        )
      : [];

    const prompt = `
Generate exactly 2 realistic "Anti-Toy Problem" portfolio mini-projects for a student preparing for the target role: "${targetRole || 'Data & Software Engineer'}".

Target missing skills to build these 2 projects around:
- Project 1 must focus on: ${skillsToTarget[0] || 'Production Tooling'}
- Project 2 must focus on: ${skillsToTarget[1] || skillsToTarget[0] || 'Reliability & Validation'}

Industry real-world constraints/failure modes missing from their syllabus:
${lagList.length > 0 ? lagList.join(', ') : 'dirty data, schema drift, audit logging, downtime recovery'}

Student syllabus excerpt (for contrast):
${String(syllabusExcerpt || '').slice(0, 1400)}

Rules for each project card:
1. "whatItReplaces": Explicitly name the clean academic "toy" problem it replaces (e.g., "Instead of practicing on a clean, pre-sorted Titanic CSV...").
2. "realWorldChallenge": Concrete, messy, production-style build task using realistic data or infrastructure.
3. "whatGoesWrong": A specific failure mode or constraint the student MUST handle gracefully without crashing (logging bad rows, retries, schema checks, compliance audit trail, etc.).
4. "deliverable", "suggestedDataset", and "resumeBullet": Concrete artifact, realistic messy public dataset type (e.g. NYC 311 dirty logs, SEC EDGAR filings, NOAA raw sensor streams, GitHub Archive events), and a quantified ATS-ready resume bullet.
`.trim();

    try {
      const interaction = await createInteractionWithModelFallback(ai, {
        input: prompt,
        system_instruction:
          'You are a principal industry engineering hiring manager and curriculum bridge architect. Return crisp, practical, non-generic projects in valid JSON matching the requested schema.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              projects: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    targetSkill: { type: 'string' },
                    title: { type: 'string' },
                    difficulty: { type: 'string' },
                    estimatedHours: { type: 'string' },
                    whatItReplaces: { type: 'string' },
                    realWorldChallenge: { type: 'string' },
                    whatGoesWrong: { type: 'string' },
                    deliverable: { type: 'string' },
                    suggestedDataset: { type: 'string' },
                    resumeBullet: { type: 'string' },
                  },
                  required: [
                    'id',
                    'targetSkill',
                    'title',
                    'difficulty',
                    'estimatedHours',
                    'whatItReplaces',
                    'realWorldChallenge',
                    'whatGoesWrong',
                    'deliverable',
                    'suggestedDataset',
                    'resumeBullet',
                  ],
                },
              },
            },
            required: ['projects'],
          },
        },
      });

      const rawText = (interaction as { output_text?: string }).output_text?.trim() || '{}';
      const parsed = JSON.parse(rawText);
      const projects = Array.isArray(parsed.projects) ? parsed.projects.slice(0, 2) : [];

      if (projects.length === 0) {
        return res.status(502).json({ error: 'Model returned empty project list.' });
      }

      return res.json({ source: 'gemini', projects });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate projects with Gemini.';
      console.error('Gemini anti-toy error:', message);
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/advisor-chat', async (req, res) => {
    const { message, history, context } = req.body ?? {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini API key is not configured. Please verify GEMINI_API_KEY in Settings > Secrets.',
        code: 'NO_API_KEY',
      });
    }

    const ctx = context ?? {};
    const missingList = Array.isArray(ctx.missingSkills)
      ? ctx.missingSkills
          .slice(0, 10)
          .map((s: { keyword: string; mentionCount: number }) => `${s.keyword} (${s.mentionCount} postings)`)
          .join(', ')
      : 'None detected';
    const coveredList = Array.isArray(ctx.coveredTopics)
      ? ctx.coveredTopics
          .slice(0, 10)
          .map((s: { keyword: string }) => s.keyword)
          .join(', ')
      : 'None detected';
    const lagList = Array.isArray(ctx.lagAlerts)
      ? ctx.lagAlerts
          .slice(0, 8)
          .map((s: { keyword: string; mentionCount: number }) => `${s.keyword} (${s.mentionCount} postings)`)
          .join(', ')
      : 'None detected';
    const projectSummary = Array.isArray(ctx.antiToyProjects)
      ? ctx.antiToyProjects
          .map((p: { title: string; targetSkill: string; whatGoesWrong: string }, idx: number) =>
            `Project ${idx + 1}: "${p.title}" (Skill: ${p.targetSkill}; Failure Mode: ${p.whatGoesWrong})`
          )
          .join('\n')
      : 'Not generated yet';

    const systemInstruction = `
You are the SyllabusBridge AI Career & Syllabus Mentor—a pragmatic senior hiring engineer and academic career advisor.
Give concrete, direct, high-signal guidance grounded strictly in the student's live dataset and syllabus context below.
Avoid vague motivational fluff. Cite specific skills, posting counts, syllabus gaps, and failure modes when answering.
Keep responses well-structured with concise headings or bullet points under ~280 words unless the user asks for a deep dive.

LIVE STUDENT CONTEXT:
- Target Role / Domain: ${ctx.targetRole || 'All Roles'} (${ctx.matchingJobCount ?? 0} matching job postings analyzed)
- Industry Readiness Score: ${ctx.readinessScore ?? 0}%
- Topics Already Covered in Syllabus: ${coveredList}
- Top Missing High-Demand Skills & Production Tools: ${missingList}
- Static Syllabus Lag Alerts (Production Constraints Missing): ${lagList}
- Active Anti-Toy Projects:
${projectSummary}
- 4-Week Placement Prep Progress: ${ctx.checklistProgress ?? 0}% complete (${ctx.completedTaskCount ?? 0}/${ctx.totalTaskCount ?? 0} tasks checked)
- Student Syllabus Text (excerpt):
${String(ctx.syllabusText || '').slice(0, 1800)}
`.trim();

    const conversationLines: string[] = [];
    if (Array.isArray(history) && history.length > 0) {
      for (const turn of history.slice(-8)) {
        if (turn && typeof turn.content === 'string') {
          const speaker = turn.role === 'assistant' ? 'Mentor' : 'Student';
          conversationLines.push(`${speaker}: ${turn.content}`);
        }
      }
    }
    conversationLines.push(`Student: ${message}`);

    const inputPrompt =
      conversationLines.length > 1
        ? `Previous conversation:\n${conversationLines.slice(0, -1).join('\n\n')}\n\nRespond to the latest student message:\n${message}`
        : message;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    try {
      const stream = (await createInteractionWithModelFallback(ai, {
        input: inputPrompt,
        system_instruction: systemInstruction,
        stream: true,
      })) as AsyncIterable<{
        event_type?: string;
        delta?: { type?: string; text?: string };
      }>;

      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Gemini API request failed.';
      console.error('Gemini advisor error:', errMsg);
      res.write(`data: ${JSON.stringify({ type: 'error', error: errMsg })}\n\n`);
      res.end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SyllabusBridge server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
