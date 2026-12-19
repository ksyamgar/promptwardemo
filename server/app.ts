import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BoundedTtlCache, sha256PayloadKey } from './cache';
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
  createRateLimitMiddleware,
  createRateLimitStoreFromEnv,
  type RateLimitStore,
} from './rateLimiter';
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

const HASHED_ASSET_RE = /-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/;

export interface CreateAppOptions {
  rateLimitStore?: RateLimitStore;
  rateLimitMaxRequests?: number;
  rateLimitWindowMs?: number;
  rateLimitMaxEntries?: number;
  analyzeCacheMaxEntries?: number;
  analyzeCacheTtlMs?: number;
  distDir?: string;
  trustProxy?: boolean | number;
}

interface CachedAnalyzePayload {
  executiveSummary: string;
  overallConfidence: 'high' | 'medium' | 'low' | 'insufficient';
  model: string;
  generatedAt: string;
  analyzedRecordCount: number;
  excludedRecordCount: number;
  strippedTotalCount: number;
  insights: Array<{
    id: string;
    kind: 'highlight' | 'pattern' | 'turning_point' | 'blind_spot' | 'limitation';
    title: string;
    summary: string;
    whyItMatters: string;
    evidenceIds: string[];
    invalidIdsStripped: string[];
    confidence: 'high' | 'medium' | 'low' | 'insufficient';
    limitation: string;
    relatedMonths: number[];
    version: number;
    revisions: never[];
  }>;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // Cloud Run sits behind a single Google load balancer hop
  app.set('trust proxy', options.trustProxy ?? 1);

  const rateLimitStore =
    options.rateLimitStore ??
    createRateLimitStoreFromEnv(process.env, {
      maxEntries: options.rateLimitMaxEntries ?? 1000,
    });
  app.locals.rateLimitStoreName = rateLimitStore.name;

  const analyzeCache = new BoundedTtlCache<CachedAnalyzePayload>({
    maxEntries: options.analyzeCacheMaxEntries ?? 64,
    ttlMs: options.analyzeCacheTtlMs ?? 10 * 60_000,
  });

  // Basic security headers (no extra bloat)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Never allow shared/browser caching of dynamic API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  const apiRateLimiter = createRateLimitMiddleware({
    store: rateLimitStore,
    limit: options.rateLimitMaxRequests ?? 30,
    windowMs: options.rateLimitWindowMs ?? 60_000,
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'darpan-ai',
      model: getConfiguredModel(),
      geminiConfigured: isGeminiConfigured(),
      rateLimitStore: rateLimitStore.name,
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
      const configuredModel = getConfiguredModel();

      // Canonical SHA-256 cache key over the sanitized payload (post-exclusion)
      const cacheKey = sha256PayloadKey({
        model: configuredModel,
        mode: parsed.data.mode,
        year: parsed.data.year,
        statsSummary: parsed.data.statsSummary,
        coverageGaps: [...parsed.data.coverageGaps].sort((a, b) => a - b),
        excludedCount: totalExcluded,
        records: publicRecords.map((r) => ({
          id: r.id,
          date: r.date,
          month: r.month,
          category: r.category,
          title: r.title,
          content: r.content,
          amount: r.amount ?? null,
          durationHours: r.durationHours ?? null,
          tags: r.tags ?? [],
          sourceFile: r.sourceFile,
        })),
      });

      const cached = analyzeCache.get(cacheKey);
      if (cached) {
        res.setHeader('X-Darpan-Cache', 'HIT');
        res.json(cached);
        return;
      }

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

      const responsePayload: CachedAnalyzePayload = {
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
      };

      analyzeCache.set(cacheKey, responsePayload);
      res.setHeader('X-Darpan-Cache', 'MISS');
      res.json(responsePayload);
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

  // Serve static Vite build in production with proper Cache-Control headers
  const distDir = options.distDir ?? path.resolve(__dirname, '../dist');
  const assetsDir = path.join(distDir, 'assets');
  if (existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const normalized = path.normalize(filePath);
          const baseName = path.basename(normalized);
          if (normalized.startsWith(assetsDir + path.sep) || HASHED_ASSET_RE.test(baseName)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (baseName.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Centralized error handler (no fake fallbacks, no stack leaks)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof GeminiApiError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    const isMalformedJson = err instanceof SyntaxError;
    const message = isMalformedJson
      ? 'Malformed JSON body.'
      : 'Unexpected server error. Please try again.';
    res.status(isMalformedJson ? 400 : 500).json({ error: message });
  });

  return app;
}
