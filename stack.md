# stack.md — Ultra-Lightweight `< 1 MB` Stack & Cloud Run Architecture

## 1. Architecture Decision (Why This Beats Next.js + Firebase for Today)
| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Frontend + Build** | **React 18 + Vite + TypeScript + Tailwind CSS** | Way cleaner & faster than Next.js for a 1-day Cloud Run sprint; tiny source footprint (`< 250 KB` tracked!). |
| **Backend API** | **Node.js 22 + Express (`server/index.ts`)** | Serves both compiled `dist/` static app AND `/api/*` Gemini routes from **one single Cloud Run container** on `0.0.0.0:$PORT` (`8080`). |
| **AI SDK & Model** | **`@google/genai` (latest) + `gemini-3.8-flash`** | Current active GA model (note: `gemini-2.5-flash` is deprecated Dec 1, 2026!). Set `GEMINI_MODEL=gemini-3.8-flash` (or `gemini-3.5-flash-lite` for ultra-fast responses) via env var. **Do not pass `temperature`/`top_p`/`top_k`** (ignored on `3.8-flash`). |
| **Validation** | **`zod`** | Strict validation on both incoming API requests AND Gemini JSON responses. |
| **File Parsing** | **`papaparse`** (CSV) + **`pdfjs-dist`** (text PDF) + **native `.ics`/`.txt`/`.md`/`.json` parsers** | Handles real Google Calendar `.ics`, journals, expense CSVs, project logs & PDFs. (All loaded via `npm`, never committed!) |
| **Charts & Visuals** | **`recharts`** (donuts, trends) + custom **SVG Dot-Calendar** + **CSS-3D SVG Mitra Mascot** + **`lucide-react`** | Zero heavy image/GLB assets! 100% vector, ultra-fast, repo stays well under 1 MB. |
| **Client Storage** | **IndexedDB (`idb`)** | Zero login barrier, handles thousands of records smoothly, instant delete-all control. |
| **Maps?** | *Not required for Year-in-Review Analyst* | Do NOT force a fake geographic map! Use the 3-month dot calendar + 12-month scrubber + SVG radial balance rings instead. |
| **Testing** | **`vitest`** | Fast pure-unit & API validation tests (zero heavy Playwright binary bloat!). |
| **Deployment** | **Google Cloud Run** (`asia-south1`, multi-stage `Dockerfile`) | Single command deploy: `gcloud run deploy --source . --allow-unauthenticated`. |

> **Honest Note on Firebase Firestore:** Since Slide 2 shows `Google Services` is **not** a scored pillar today (`Code Quality` & `Problem Alignment` are HIGH; `Security` & `Efficiency` are MEDIUM), skip Firebase Firestore in the core MVP so you avoid open-rule Security warnings and setup delays. If you finish early and want optional cloud sync, add Firebase Firestore behind a separate `VITE_ENABLE_FIREBASE=false` flag with authenticated user rules — **never** leave Firestore rules in public test mode!

## 2. Clean Folder Structure (`< 300 KB` in Git!)
```text
darpan-ai/
├── server/
│   ├── app.ts                  # Express createApp() factory (security headers, Cache-Control, routes)
│   ├── index.ts                # Port-binding entrypoint (0.0.0.0:$PORT)
│   ├── rateLimiter.ts          # RateLimitStore (BoundedMemory LRU + optional Upstash REST)
│   ├── cache.ts                # Bounded TTL SHA-256 cache for /api/analyze
│   ├── gemini.ts               # @google/genai client wrapper (structured JSON)
│   ├── prompts.ts              # Strict anti-hallucination & prompt-injection-safe prompts
│   ├── schemas.ts              # Zod request & response schemas
│   └── validateEvidence.ts     # Strips/flags fabricated record IDs & thin evidence
├── src/
│   ├── main.tsx
│   ├── App.tsx                 # Top nav, Personal/Team mode, route/tab shell
│   ├── index.css               # Tailwind + print stylesheet + Mitra 3D keyframes
│   ├── types/records.ts        # YearRecord, Insight, ChallengeResult, GoalItem
│   ├── lib/
│   │   ├── parsers/            # csvParser.ts, icsParser.ts, txtParser.ts, pdfParser.ts, normalize.ts
│   │   ├── analytics/          # stats.ts (deterministic monthly counts, sums, coverage gaps)
│   │   ├── retrieval.ts        # Okapi BM25 + stemming + date/quarter-range retriever (top 40)
│   │   ├── privacy.ts          # Strips excluded/private records before API & Story export
│   │   ├── storage.ts          # IndexedDB workspace save/load/clear
│   │   └── sampleData.ts       # Clearly labeled sample CSV/TXT strings (still run thru real pipeline!)
│   ├── components/
│   │   ├── mascot/MitraMascot.tsx   # <8 KB CSS-3D animated SVG mascot + callout bubble
│   │   ├── calendar/MonthDotGrid.tsx # Amplenote-style 3-month dot calendar + hover tooltip
│   │   ├── charts/MonthDonut.tsx     # Recharts hollow ring w/ center counter
│   │   ├── insights/InsightCard.tsx  # Evidence pills + Challenge Conclusion modal trigger
│   │   ├── layout/NavHeader.tsx
│   │   └── views/              # DataStudio, ReviewDashboard, AskYear, NextYearPlanner, StoryBuilder
├── tests/
│   ├── parsers.test.ts         # CSV, ICS, TXT, bad-date & multi-column PDF layout handling
│   ├── analytics.test.ts       # Deterministic counts & coverage gaps
│   ├── evidence.test.ts        # Fabricated ID stripping & thin-evidence downgrade
│   ├── privacy.test.ts         # Private record exclusion before API & story output
│   ├── retrieval.test.ts       # BM25 ranking, stemming & date-range filtering
│   ├── rateLimiter.test.ts     # TTL reset, LRU maxEntries eviction & Upstash REST store
│   └── api.test.ts             # Express createApp() integration, Zod 400, 429, 503 & escaping
├── Dockerfile                  # Lightweight multi-stage node:22-alpine build
├── .gitignore
├── .env.example
├── package.json
├── vite.config.ts
├── tsconfig.json
└── README.md

## 3. Cloud Run Scalability: Single-Instance vs Distributed Rate Limiting
| Strategy | When to Use | Pros | Trade-Offs |
| :--- | :--- | :--- | :--- |
| **`BoundedMemoryRateLimitStore`** (default) | Single-instance demos (`--max-instances=1`), local dev | Zero latency, zero external secrets, capped `maxEntries` LRU eviction + automatic TTL cleanup prevents leaks | Per-container state only; resets on cold start; under horizontal autoscaling effective limit scales with instance count (*N × limit*) |
| **`UpstashRestRateLimitStore`** (env-gated) | Multi-instance production Cloud Run | Global cross-instance consistency via atomic Redis `INCR`+`PEXPIRE` pipeline over native `fetch` (no Redis SDK bloat); automatic local fallback if Redis blips | Adds ~10–40 ms HTTPS round-trip per API call and requires `RATE_LIMIT_REDIS_URL` + `RATE_LIMIT_REDIS_TOKEN` |

To pair with rate limiting, `/api/analyze` uses a bounded TTL SHA-256 cache (`server/cache.ts`, `X-Darpan-Cache: HIT|MISS`) over sanitized post-exclusion payloads, static hashed assets emit `Cache-Control: public, max-age=31536000, immutable`, `/api/*` emits `Cache-Control: no-store`, and frontend AI triggers enforce `AbortController` + synchronous in-flight guards to prevent duplicate Gemini calls.