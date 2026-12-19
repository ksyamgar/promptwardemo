# stack.md — Ultra-Lightweight `< 1 MB` Stack & Cloud Run Architecture

## 1. Architecture Decision
| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Frontend + Build** | **React 18 + Vite + TypeScript + Tailwind CSS** | Clean, fast build with `React.lazy` + `Suspense` view code-splitting; tiny source footprint (`< 1 MB` repo). |
| **Backend API** | **Node.js 22 + Express (`server/app.ts` / `server/index.ts`)** | Serves compiled `dist/` static app + `/api/*` auth & Gemini routes from one Cloud Run container on `0.0.0.0:$PORT` (`8080`), `trust proxy = 1`, `x-powered-by` disabled. |
| **Auth & Security** | **Built-in `node:crypto` (`server/auth.ts`)** | `scryptSync` + 16-byte random salt + `timingSafeEqual`; stateless HMAC-SHA256 `HttpOnly` / `SameSite=Lax` / prod `Secure` cookies (`jti` revocation list); CSRF Origin/Referer checks; strict allowlisted CORS; CSP + HSTS; SSRF-validated external `https://` Redis URLs (`server/urlValidation.ts`). Zero hardcoded secrets. |
| **AI SDK & Model** | **`@google/genai` + `gemini-3.8-flash`** | Real server-side structured JSON reasoning with prompt token-budget trimming (`server/prompts.ts`) and **no cross-request `/api/analyze` cache** (prevents CWE-524 leakage). |
| **Efficiency** | **Node `node:zlib` (`server/compression.ts`) + BM25 index cache** | Zero-dep gzip compression (`>= 1 KB`), `immutable` Cache-Control for hashed assets, `no-store` for `/api/*`, `useMemo`-cached BM25 inverted index (`src/lib/retrieval.ts`), lazy-loaded `pdfjs-dist` worker, `AbortController` + in-flight locks. |
| **Validation** | **`zod`** | Strict validation on auth, endpoint-specific JSON payload limits, API requests, and Gemini JSON responses. |
| **File Parsing** | **`papaparse` + lazy `pdfjs-dist` + native `.ics`/`.txt`/`.md`/`.json`** | Coordinate-aware multi-column PDF layout reconstruction + real calendar/journal/expense logs. |
| **Charts & Visuals** | **`recharts` + SVG Dot-Calendar + CSS-3D SVG Mitra Mascot + `lucide-react`** | Zero heavy image/GLB assets; 100% vector and WCAG AA accessible. |
| **Client Storage** | **IndexedDB (`idb`) keyed by `workspace:<userId>`** | Strict per-user isolation on account switch / logout, plus Delete All Data control. |
| **Testing** | **`vitest`** | Unit + in-memory Express integration tests (`parsers`, `analytics`, `evidence`, `privacy`, `retrieval`, `rateLimiter`, `api`, `auth`). |
| **Deployment** | **Google Cloud Run** (`asia-south1`, multi-stage `Dockerfile`) | Single command deploy; `--max-instances=1` for bounded in-memory stores or Upstash HTTPS env vars for horizontal scaling. |

## 2. Clean Folder Structure
```text
darpan-ai/
├── server/
│   ├── app.ts                  # Express createApp() factory (CSP/HSTS, gzip, CORS/CSRF, auth & AI routes)
│   ├── index.ts                # Port-binding entrypoint (0.0.0.0:$PORT) + optional env demo seeding
│   ├── auth.ts                 # scrypt hashing, HMAC cookies, revocation list, UserStore, requireAuth
│   ├── urlValidation.ts        # Strict external https:// URL validator (SSRF mitigation)
│   ├── compression.ts          # Zero-dep Node zlib gzip middleware
│   ├── rateLimiter.ts          # RateLimitStore (BoundedMemory LRU + validated Upstash REST)
│   ├── gemini.ts               # @google/genai client wrapper (structured JSON)
│   ├── prompts.ts              # Anti-hallucination, prompt-injection escaping & token budgets
│   ├── schemas.ts              # Zod auth, request & Gemini response schemas
│   └── validateEvidence.ts     # Strips/flags fabricated record IDs & thin evidence
├── src/
│   ├── main.tsx
│   ├── App.tsx                 # AuthGate, per-user workspace lifecycle, lazy views, Mitra state
│   ├── index.css               # Tailwind + print stylesheet + Mitra 3D keyframes
│   ├── types/records.ts        # YearRecord, Insight, ChallengeResult, GoalItem
│   ├── lib/
│   │   ├── api.ts              # Auth + AI fetch helpers with AbortSignal & credentials
│   │   ├── parsers/            # csvParser, icsParser, txtParser, lazy coordinate-aware pdfParser, normalize
│   │   ├── analytics/          # stats.ts (deterministic monthly counts, sums, coverage gaps)
│   │   ├── retrieval.ts        # Reusable Okapi BM25 index + stemming + date/quarter extraction
│   │   ├── privacy.ts          # Strips excluded/private records before API & Story export
│   │   ├── storage.ts          # Per-user IndexedDB workspace save/load/clear
│   │   └── sampleData.ts       # Clearly labeled sample CSV/TXT strings (real pipeline!)
│   ├── components/
│   │   ├── auth/AuthGate.tsx   # Accessible Sign In / Create Account gate with Mitra
│   │   ├── mascot/MitraMascot.tsx
│   │   ├── calendar/MonthDotGrid.tsx
│   │   ├── charts/MonthDonut.tsx
│   │   ├── insights/           # InsightCard, EvidenceDrawer
│   │   ├── layout/NavHeader.tsx # Navigation, privacy counter, Sign Out
│   │   └── views/              # DataStudio + lazy ReviewDashboard, AskYear, NextYearPlanner, StoryBuilder
├── tests/
│   ├── auth.test.ts            # scrypt, HMAC tokens, SSRF, CSRF/CORS, 401/409/429, gzip, isolation
│   ├── api.test.ts             # In-memory createApp() AI routes, escaping, budgets, no cross-req cache
│   ├── rateLimiter.test.ts     # Sliding window, LRU maxEntries, SSRF rejection & Upstash fetch
│   ├── retrieval.test.ts       # BM25 ranking, stemming & date-range filtering
│   ├── parsers.test.ts         # CSV, ICS, TXT, bad-date & multi-column PDF layout handling
│   ├── analytics.test.ts       # Deterministic counts & coverage gaps
│   ├── evidence.test.ts        # Fabricated ID stripping & thin-evidence downgrade
│   └── privacy.test.ts         # Private record exclusion before API & story output
├── Dockerfile                  # Minimal multi-stage node:22-alpine build
├── .gitignore
├── .env.example
└── README.md
```

## 3. Cloud Run Scalability: Single-Instance vs Distributed Stores
| Strategy | When to Use | Pros | Trade-Offs |
| :--- | :--- | :--- | :--- |
| **`BoundedMemoryUserStore` + `BoundedMemoryRateLimitStore`** (default) | Single-instance Cloud Run (`--max-instances=1`) & local dev | Zero network latency, zero external secrets, capped `maxEntries` LRU eviction + `.unref()` TTL cleanup prevents leaks | Per-container state only; resets on cold starts/deploys; under horizontal scaling effective limits multiply by instance count |
| **`UpstashRestUserStore` + `UpstashRestRateLimitStore`** (env-gated) | Multi-instance production Cloud Run | Shared cross-instance auth users, revocation checks & rate limits via SSRF-validated `https://` REST pipelines (`AbortSignal.timeout(2000)`, zero Redis SDK bloat) | Adds small HTTPS round-trip per request; requires provisioning & rotating `RATE_LIMIT_REDIS_URL` + `RATE_LIMIT_REDIS_TOKEN` |

Production requires `SESSION_SECRET` (`>= 32` random characters). Optional evaluator accounts are seeded exclusively from `DEMO_USER_EMAIL` + `DEMO_USER_PASSWORD` environment variables with zero hardcoded passwords anywhere in source code.
