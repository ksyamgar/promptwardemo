import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import {
  GeminiApiError,
  generateStructuredJson,
  getConfiguredModel,
  isGeminiConfigured,
} from './gemini';
import {
  buildAnalyzePrompt,
  buildAskPrompt,
  buildChallengePrompt,
  buildPlanPrompt,
  buildSystemInstruction,
} from './prompts';
import {
  AnalyzeRequestSchema,
  AskRequestSchema,
  ChallengeRequestSchema,
  GeminiAnalyzeOutputSchema,
  GeminiAskOutputSchema,
  GeminiChallengeOutputSchema,
  GeminiPlanOutputSchema,
  PlanRequestSchema,
} from './schemas';
import { verifyEvidenceItem, verifyRecordIdList } from './validateEvidence';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 8080);

// Basic security headers (no extra bloat)
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '5mb' }));

// Lightweight sliding-window in-memory rate limiter for /api/* AI routes
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;

function apiRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const prev = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Too many requests in one minute. Please pause briefly and try again.',
      code: 'LOCAL_RATE_LIMIT',
    });
    return;
  }
  prev.push(now);
  rateBuckets.set(key, prev);
  next();
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'darpan-ai',
    model: getConfiguredModel(),
    geminiConfigured: isGeminiConfigured(),
    timestamp: new Date().toISOString(),
  });
});

// POST /api/analyze
app.post('/api/analyze', apiRateLimiter, async (req, res, next) => {
  try {
    const parsed = AnalyzeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid analysis request payload.',
        details: parsed.error.issues.slice(0, 4).map((i) => i.message),
      });
      return;
    }

    // Defense-in-depth: strip any excluded records even on the server
    const publicRecords = parsed.data.records.filter((r) => !r.excluded);
    const serverStrippedPrivate = parsed.data.records.length - publicRecords.length;
    if (publicRecords.length === 0) {
      res.status(400).json({
        error: 'All provided records are marked private/excluded. Unmask at least one record to analyze.',
      });
      return;
    }

    const validIdSet = new Set(publicRecords.map((r) => r.id));
    const totalExcluded = parsed.data.excludedCount + serverStrippedPrivate;

    const { data, model } = await generateStructuredJson({
      systemInstruction: buildSystemInstruction(parsed.data.mode),
      prompt: buildAnalyzePrompt({
        mode: parsed.data.mode,
        year: parsed.data.year,
        statsSummary: parsed.data.statsSummary,
        coverageGaps: parsed.data.coverageGaps,
        excludedCount: totalExcluded,
        records: publicRecords,
      }),
      schema: GeminiAnalyzeOutputSchema,
      schemaName: 'DarpanAnalysis',
    });

    let strippedTotalCount = 0;
    const insights = data.insights.map((ins, idx) => {
      const verified = verifyEvidenceItem(ins, validIdSet, 2);
      strippedTotalCount += verified.strippedCount;
      return {
        ...verified.item,
        id: verified.item.id || `ins_${String(idx + 1).padStart(2, '0')}`,
        version: 1,
        revisions: [],
      };
    });

    res.json({
      executiveSummary: data.executiveSummary,
      overallConfidence:
        insights.every((i) => i.confidence === 'insufficient' || i.confidence === 'low')
          ? 'low'
          : data.overallConfidence,
      model,
      generatedAt: new Date().toISOString(),
      analyzedRecordCount: publicRecords.length,
      excludedRecordCount: totalExcluded,
      strippedTotalCount,
      insights,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ask
app.post('/api/ask', apiRateLimiter, async (req, res, next) => {
  try {
    const parsed = AskRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter a valid question (3–1000 characters) with non-private records.',
        details: parsed.error.issues.slice(0, 4).map((i) => i.message),
      });
      return;
    }

    const publicRecords = parsed.data.records.filter((r) => !r.excluded);
    if (publicRecords.length === 0) {
      res.status(400).json({
        error: 'No non-private records available to answer this question.',
      });
      return;
    }

    const validIdSet = new Set(publicRecords.map((r) => r.id));

    const { data, model } = await generateStructuredJson({
      systemInstruction: buildSystemInstruction(parsed.data.mode),
      prompt: buildAskPrompt({
        mode: parsed.data.mode,
        year: parsed.data.year,
        question: parsed.data.question,
        sliceSummary: parsed.data.sliceSummary,
        records: publicRecords,
      }),
      schema: GeminiAskOutputSchema,
      schemaName: 'DarpanAskResponse',
    });

    const verified = verifyEvidenceItem(data, validIdSet, 1);

    res.json({
      ...verified.item,
      retrievedCount: publicRecords.length,
      model,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/challenge
app.post('/api/challenge', apiRateLimiter, async (req, res, next) => {
  try {
    const parsed = ChallengeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid challenge payload. Provide at least a brief reason (4–1000 chars).',
        details: parsed.error.issues.slice(0, 4).map((i) => i.message),
      });
      return;
    }

    const publicRecords = parsed.data.records.filter((r) => !r.excluded);
    if (publicRecords.length === 0) {
      res.status(400).json({
        error: 'No non-private records available to re-evaluate this insight.',
      });
      return;
    }

    const validIdSet = new Set(publicRecords.map((r) => r.id));

    const { data, model } = await generateStructuredJson({
      systemInstruction: buildSystemInstruction(parsed.data.mode),
      prompt: buildChallengePrompt({
        mode: parsed.data.mode,
        year: parsed.data.year,
        insight: parsed.data.insight,
        userChallenge: parsed.data.userChallenge,
        records: publicRecords,
      }),
      schema: GeminiChallengeOutputSchema,
      schemaName: 'DarpanChallengeResponse',
    });

    const verified = verifyEvidenceItem(
      {
        evidenceIds: data.evidenceIds,
        confidence: data.confidence,
        limitation: data.limitation,
      },
      validIdSet,
      1
    );

    res.json({
      verdict: data.verdict,
      updatedTitle: data.updatedTitle,
      updatedSummary: data.updatedSummary,
      reasoning: data.reasoning,
      evidenceIds: verified.item.evidenceIds,
      invalidIdsStripped: verified.item.invalidIdsStripped,
      confidence: verified.item.confidence,
      limitation: verified.item.limitation,
      model,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/plan
app.post('/api/plan', apiRateLimiter, async (req, res, next) => {
  try {
    const parsed = PlanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid planner payload. Generate insights first before building a plan.',
        details: parsed.error.issues.slice(0, 4).map((i) => i.message),
      });
      return;
    }

    const allowedIds = new Set<string>(parsed.data.validRecordIds);
    for (const ins of parsed.data.insights) {
      for (const id of ins.evidenceIds) allowedIds.add(id);
    }

    const { data, model } = await generateStructuredJson({
      systemInstruction: buildSystemInstruction(parsed.data.mode),
      prompt: buildPlanPrompt({
        mode: parsed.data.mode,
        year: parsed.data.year,
        capacity: parsed.data.capacity,
        priorities: parsed.data.priorities,
        insights: parsed.data.insights,
      }),
      schema: GeminiPlanOutputSchema,
      schemaName: 'DarpanPlanResponse',
    });

    const goals = data.goals.map((g, idx) => {
      const checked = verifyRecordIdList(g.linkedEvidenceIds, allowedIds);
      return {
        id: `goal_${Date.now()}_${idx + 1}`,
        quarter: g.quarter,
        objective: g.objective,
        why: g.why,
        metric: g.metric,
        target: g.target,
        firstAction: g.firstAction,
        linkedEvidenceIds: checked.valid,
        status: 'planned' as const,
        confidence: checked.valid.length === 0 ? 'low' : g.confidence,
      };
    });

    res.json({
      planningNote: data.planningNote,
      goals,
      model,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// Unknown API routes return clean JSON 404
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Serve static Vite build in production
const distDir = path.resolve(__dirname, '../dist');
if (existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Centralized error handler (no fake fallbacks, no stack leaks)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof GeminiApiError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  const message =
    err instanceof SyntaxError
      ? 'Malformed JSON body.'
      : 'Unexpected server error. Please try again.';
  res.status(err instanceof SyntaxError ? 400 : 500).json({ error: message });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Darpan AI listening on http://0.0.0.0:${PORT} (model=${getConfiguredModel()}, configured=${isGeminiConfigured()})`);
});
