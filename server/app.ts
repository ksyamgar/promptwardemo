import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BoundedRevocationList,
  SESSION_COOKIE_NAME,
  UserStoreFullError,
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createCorsMiddleware,
  createCsrfMiddleware,
  createRequireAuthMiddleware,
  createSessionToken,
  createUserStoreFromEnv,
  hashPassword,
  normalizeEmail,
  parseAllowedOrigins,
  parseCookieHeader,
  resolveSessionSecret,
  toPublicUser,
  verifyAgainstDummy,
  verifyPassword,
  verifySessionToken,
  type UserStore,
} from './auth';
import { gzipCompression } from './compression';
import {
  GeminiApiError,
  generateStructuredJson,
  getConfiguredModel,
  isGeminiConfigured,
} from './gemini';
import {
  PROMPT_BUDGETS,
  buildAnalyzePrompt,
  buildAskPrompt,
  buildChallengePrompt,
  buildPlanPrompt,
  buildSystemInstruction,
  trimRecordsToBudget,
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
  LoginRequestSchema,
  PlanRequestSchema,
  RegisterRequestSchema,
} from './schemas';
import { verifyEvidenceItem, verifyRecordIdList } from './validateEvidence';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HASHED_ASSET_RE = /-[A-Za-z0-9_-]{8,}\.[A-Za-z0-9]+$/;

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export interface CreateAppOptions {
  rateLimitStore?: RateLimitStore;
  rateLimitMaxRequests?: number;
  rateLimitWindowMs?: number;
  rateLimitMaxEntries?: number;
  authRateLimitMaxRequests?: number;
  authRateLimitWindowMs?: number;
  userStore?: UserStore;
  sessionSecret?: string;
  allowedOrigins?: string[];
  distDir?: string;
  trustProxy?: boolean | number;
  isProduction?: boolean;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const app = express();
  const isProd = options.isProduction ?? process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  // Cloud Run sits behind a single Google load balancer hop
  app.set('trust proxy', options.trustProxy ?? 1);

  const sessionSecret = resolveSessionSecret(process.env, options.sessionSecret);
  const userStore = options.userStore ?? createUserStoreFromEnv(process.env);
  const localRevocations = new BoundedRevocationList(2000);

  const rateLimitStore =
    options.rateLimitStore ??
    createRateLimitStoreFromEnv(process.env, {
      maxEntries: options.rateLimitMaxEntries ?? 1000,
    });

  const allowedOrigins =
    options.allowedOrigins !== undefined
      ? parseAllowedOrigins(options.allowedOrigins.join(','))
      : parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

  app.locals.rateLimitStoreName = rateLimitStore.name;
  app.locals.userStoreName = userStore.name;
  app.locals.userStore = userStore;

  // Strict security headers (CSP, HSTS in production, anti-sniff, clickjacking protection)
  app.use((_req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP_POLICY);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Zero-dependency gzip compression for text/JSON/JS/CSS/SVG responses >= 1 KB
  app.use(gzipCompression());

  // Never cache dynamic API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Strict allowlisted CORS (no `*` with credentials) + CSRF Origin/Referer checks
  app.use('/api', createCorsMiddleware(allowedOrigins));
  app.use('/api', createCsrfMiddleware(allowedOrigins));

  // Endpoint-specific JSON body limits
  const authJsonParser = express.json({ limit: '16kb' });
  const askJsonParser = express.json({ limit: '1mb' });
  const planJsonParser = express.json({ limit: '1mb' });
  const challengeJsonParser = express.json({ limit: '2mb' });
  const analyzeJsonParser = express.json({ limit: '5mb' });

  const authWindowMs = options.authRateLimitWindowMs ?? 15 * 60_000;
  const authMaxPerIp = options.authRateLimitMaxRequests ?? 15;
  const authMaxPerEmail = Math.max(3, Math.floor(options.authRateLimitMaxRequests ?? 10));

  const loginIpLimiter = createRateLimitMiddleware({
    store: rateLimitStore,
    limit: authMaxPerIp,
    windowMs: authWindowMs,
    keyGenerator: (req) => `auth_ip:${req.ip || 'unknown'}`,
    errorMessage: 'Too many authentication attempts. Please wait and try again.',
  });

  const registerIpLimiter = createRateLimitMiddleware({
    store: rateLimitStore,
    limit: Math.max(5, Math.floor(authMaxPerIp)),
    windowMs: authWindowMs,
    keyGenerator: (req) => `reg_ip:${req.ip || 'unknown'}`,
    errorMessage: 'Too many registration attempts. Please wait and try again.',
  });

  // AI route rate limiter scoped per authenticated user (falls back to req.ip only)
  const apiRateLimiter = createRateLimitMiddleware({
    store: rateLimitStore,
    limit: options.rateLimitMaxRequests ?? 30,
    windowMs: options.rateLimitWindowMs ?? 60_000,
    keyGenerator: (req) => (req.user?.id ? `usr:${req.user.id}` : `ip:${req.ip || 'unknown'}`),
  });

  const requireAuth = createRequireAuthMiddleware({
    sessionSecret,
    userStore,
    localRevocations,
  });

  // Health check (no PII, no auth required for Cloud Run probes)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'darpan-ai',
      model: getConfiguredModel(),
      geminiConfigured: isGeminiConfigured(),
      rateLimitStore: rateLimitStore.name,
      userStore: userStore.name,
      timestamp: new Date().toISOString(),
    });
  });

  // ---- Auth Endpoints ----

  app.post('/api/auth/register', registerIpLimiter, authJsonParser, async (req, res, next) => {
    try {
      const parsed = RegisterRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message ?? 'Invalid registration details.',
          details: parsed.error.issues.slice(0, 4).map((i) => i.message),
        });
        return;
      }

      const email = normalizeEmail(parsed.data.email);
      const existing = await userStore.findByEmail(email);
      if (existing) {
        res.status(409).json({
          error: 'An account with that email already exists.',
          code: 'EMAIL_EXISTS',
        });
        return;
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const created = await userStore.create({
        email,
        name: parsed.data.name ?? (email.split('@')[0] || 'User'),
        passwordHash,
      });

      if (!created) {
        res.status(409).json({
          error: 'An account with that email already exists.',
          code: 'EMAIL_EXISTS',
        });
        return;
      }

      const publicUser = toPublicUser(created);
      const { token } = createSessionToken(publicUser, sessionSecret);
      res.setHeader('Set-Cookie', buildSessionCookieHeader(token, { secure: isProd }));
      res.status(201).json({ user: publicUser });
    } catch (err) {
      if (err instanceof UserStoreFullError) {
        res.status(503).json({ error: err.message, code: 'STORE_CAPACITY_REACHED' });
        return;
      }
      next(err);
    }
  });

  app.post('/api/auth/login', loginIpLimiter, authJsonParser, async (req, res, next) => {
    try {
      const parsed = LoginRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Please enter a valid email and password.',
          details: parsed.error.issues.slice(0, 4).map((i) => i.message),
        });
        return;
      }

      const email = normalizeEmail(parsed.data.email);

      // Secondary per-email brute-force guard
      const emailDecision = await rateLimitStore.check(
        `auth_email:${email}`,
        authMaxPerEmail,
        authWindowMs
      );
      if (!emailDecision.allowed) {
        res.setHeader('Retry-After', String(emailDecision.retryAfterSec));
        res.status(429).json({
          error: 'Too many sign-in attempts for this account. Please wait and try again.',
          code: 'LOCAL_RATE_LIMIT',
          retryAfterSec: emailDecision.retryAfterSec,
        });
        return;
      }

      const user = await userStore.findByEmail(email);
      if (!user) {
        await verifyAgainstDummy(parsed.data.password);
        res.status(401).json({
          error: 'Invalid email or password.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      if (!(await verifyPassword(parsed.data.password, user.passwordHash))) {
        res.status(401).json({
          error: 'Invalid email or password.',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      const publicUser = toPublicUser(user);
      const { token } = createSessionToken(publicUser, sessionSecret);
      res.setHeader('Set-Cookie', buildSessionCookieHeader(token, { secure: isProd }));
      res.json({ user: publicUser });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/logout', authJsonParser, async (req, res) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (rawToken) {
      const payload = verifySessionToken(rawToken, sessionSecret);
      if (payload) {
        const expMs = payload.exp * 1000;
        localRevocations.revoke(payload.jti, expMs);
        if (userStore.revokeSession) {
          try {
            await userStore.revokeSession(payload.jti, expMs);
          } catch {
            console.warn('[auth] Distributed revocation write failed; session revoked locally.');
          }
        }
      }
    }
    res.setHeader('Set-Cookie', buildClearSessionCookieHeader({ secure: isProd }));
    res.json({ ok: true });
  });

  // Non-throwing session status check for initial browser boot (avoids 401 console noise)
  app.get('/api/auth/session', async (req, res) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) {
      res.json({ authenticated: false, user: null });
      return;
    }
    const payload = verifySessionToken(rawToken, sessionSecret);
    if (!payload || localRevocations.isRevoked(payload.jti)) {
      res.json({ authenticated: false, user: null });
      return;
    }
    if (userStore.isRevoked) {
      try {
        if (await userStore.isRevoked(payload.jti)) {
          res.json({ authenticated: false, user: null });
          return;
        }
      } catch {
        // Fall through to local revocation state
      }
    }
    res.json({
      authenticated: true,
      user: { id: payload.sub, email: payload.email, name: payload.name },
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // ---- Protected AI Endpoints (NO cross-request caching of user payloads) ----

  // POST /api/analyze
  app.post('/api/analyze', requireAuth, apiRateLimiter, analyzeJsonParser, async (req, res, next) => {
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

      const trimmed = trimRecordsToBudget(publicRecords, PROMPT_BUDGETS.analyze);
      const validIdSet = new Set(trimmed.kept.map((r) => r.id));
      const totalExcluded = parsed.data.excludedCount + serverStrippedPrivate;

      const { data, model } = await generateStructuredJson({
        systemInstruction: buildSystemInstruction(parsed.data.mode),
        prompt: buildAnalyzePrompt({
          mode: parsed.data.mode,
          year: parsed.data.year,
          statsSummary: parsed.data.statsSummary,
          coverageGaps: parsed.data.coverageGaps,
          excludedCount: totalExcluded,
          records: trimmed.kept,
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
        analyzedRecordCount: trimmed.kept.length,
        excludedRecordCount: totalExcluded,
        strippedTotalCount,
        insights,
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/ask
  app.post('/api/ask', requireAuth, apiRateLimiter, askJsonParser, async (req, res, next) => {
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

      const trimmed = trimRecordsToBudget(publicRecords, PROMPT_BUDGETS.ask);
      const validIdSet = new Set(trimmed.kept.map((r) => r.id));

      const { data, model } = await generateStructuredJson({
        systemInstruction: buildSystemInstruction(parsed.data.mode),
        prompt: buildAskPrompt({
          mode: parsed.data.mode,
          year: parsed.data.year,
          question: parsed.data.question,
          sliceSummary: parsed.data.sliceSummary,
          records: trimmed.kept,
        }),
        schema: GeminiAskOutputSchema,
        schemaName: 'DarpanAskResponse',
      });

      const verified = verifyEvidenceItem(data, validIdSet, 1);

      res.json({
        ...verified.item,
        retrievedCount: trimmed.kept.length,
        model,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // POST /api/challenge
  app.post('/api/challenge', requireAuth, apiRateLimiter, challengeJsonParser, async (req, res, next) => {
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

      const trimmed = trimRecordsToBudget(publicRecords, PROMPT_BUDGETS.challenge);
      const validIdSet = new Set(trimmed.kept.map((r) => r.id));

      const { data, model } = await generateStructuredJson({
        systemInstruction: buildSystemInstruction(parsed.data.mode),
        prompt: buildChallengePrompt({
          mode: parsed.data.mode,
          year: parsed.data.year,
          insight: parsed.data.insight,
          userChallenge: parsed.data.userChallenge,
          records: trimmed.kept,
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
  app.post('/api/plan', requireAuth, apiRateLimiter, planJsonParser, async (req, res, next) => {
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

  // Centralized error handler (no fake fallbacks, no stack leaks, no PII)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof GeminiApiError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    const isPayloadTooLarge =
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      (err as { type?: unknown }).type === 'entity.too.large';
    if (isPayloadTooLarge) {
      res.status(413).json({ error: 'Request payload is too large for this endpoint.' });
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
