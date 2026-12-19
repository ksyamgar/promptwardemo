# Darpan AI (दर्पण) — Honest Year-in-Review Analyst

An evidence-grounded GenAI reflection assistant built solo at **Build with AI: PromptWars (Raipur)**.
Upload real journal notes (`.txt`/`.md`), Google Calendar exports (`.ics`), CSV logs, JSON, or text-based PDFs → get honest patterns, turning points, blind spots, clickable evidence citations, interactive Q&A, challengeable AI conclusions, an editable Q1–Q4 plan, and a privacy-filtered shareable story.

## Key Engineering Highlights
- **Two-Engine Architecture:** Deterministic stats engine (`src/lib/analytics/`) + real server-side **Google Gemini (`@google/genai`, `gemini-3.8-flash`)** structured JSON reasoning. Zero fake/canned AI fallbacks.
- **Hardened Authentication & Session Security (`server/auth.ts`):** `crypto.scryptSync` password hashing (unique 16-byte random salt per user + `timingSafeEqual`), stateless HMAC-SHA256 signed `HttpOnly` / `SameSite=Lax` / prod `Secure` session cookies with bounded logout `jti` revocation, brute-force rate limiting on login, CSRF `Origin`/`Referer`/`Sec-Fetch-Site` enforcement, strict allowlisted CORS, CSP + HSTS headers, and per-user IndexedDB workspace isolation (`workspace:<userId>`).
- **Zero Hardcoded Credentials:** Users can register via **Create Account** on the login screen. Optionally seed an evaluator account at startup solely via `DEMO_USER_EMAIL` + `DEMO_USER_PASSWORD` environment variables (never hardcoded in source or docs).
- **Anti-Hallucination & Prompt-Injection Defense:** Every AI citation is verified server-side against real uploaded `recordId`s (`server/validateEvidence.ts`); fabricated IDs are stripped, thin evidence is downgraded, and uploaded text is wrapped inside `<untrusted_user_records>` delimiters with tag neutralization and token-budget trimming (`server/prompts.ts`).
- **BM25 Retrieval & Layout-Aware PDF Parsing:** Zero-dependency Okapi BM25 ranking with stemming, automatic month/quarter/date-range extraction, and `useMemo`-cached inverted index (`src/lib/retrieval.ts`), plus coordinate-based multi-column PDF reading-order reconstruction (`src/lib/parsers/pdfParser.ts`, lazy-loaded on PDF upload).
- **Privacy & No Cross-Request Caching:** Records marked private are excluded **before** Gemini API calls (client + server defense-in-depth) and audited out of the shareable story export (`0 private leaks detected`). `/api/analyze` emits `Cache-Control: no-store` with **no cross-request shared server cache** (preventing CWE-524 cross-user leakage).
- **Efficiency & Performance:** Zero-dep Node `zlib` gzip compression (`server/compression.ts`), `Cache-Control: public, max-age=31536000, immutable` on hashed static assets, `React.lazy` + `Suspense` view code splitting, `AbortController` + in-flight locks on every AI trigger, and `< 8 KB` CSS-3D `Mitra` mascot with Hide & Reduce Motion toggles.

## Stack
React 18 + Vite + TypeScript + Tailwind CSS · Express (`0.0.0.0:$PORT`, `trust proxy = 1`) · `@google/genai` · Node `node:crypto` & `node:zlib` · Zod · Recharts · IndexedDB (`idb`) · PapaParse · `pdfjs-dist` · Vitest · Google Cloud Run (`node:22-alpine`)

## Local Setup & Verification
1. Copy `.env.example` to `.env` and configure `GEMINI_API_KEY` (optional: `GEMINI_MODEL=gemini-3.8-flash`, `SESSION_SECRET=<32+ random chars>`, `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`).
2. Run:
   ```bash
   npm install
   npm test
   npm run typecheck
   npm run build
   npm start
   ```
3. Open `http://localhost:8080`, create an account (or sign in with your env-configured evaluator credentials).

## Cloud Run Deployment & Scaling Trade-Offs
- **Single-instance (`--max-instances=1`, default stores):** Uses `BoundedMemoryUserStore` + `BoundedMemoryRateLimitStore` (`maxEntries` LRU eviction + `.unref()` TTL cleanup). Zero network latency or extra Redis infra, ideal for demos; counters and in-memory accounts reset on container restarts.
- **Horizontal scaling (multi-instance):** Set **both** `RATE_LIMIT_REDIS_URL` (strictly external `https://`, SSRF-validated against loopback/private/IP-literal hosts) and `RATE_LIMIT_REDIS_TOKEN` to switch both rate limiting and user/revocation storage to Upstash Redis REST (`fetch` + `AbortSignal.timeout(2000)` with safe degraded fallback).
- Always provide a strong `SESSION_SECRET` (`>= 32` random chars) in production; the server fails fast on startup if missing or too short when `NODE_ENV=production`.

```bash
gcloud run deploy darpan-ai \
  --project promptwars-518007 \
  --region asia-south1 \
  --source . \
  --allow-unauthenticated \
  --max-instances=1 \
  --set-env-vars GEMINI_MODEL=gemini-3.8-flash,GEMINI_API_KEY=YOUR_KEY,SESSION_SECRET=YOUR_32_PLUS_CHAR_SECRET
```

## Live Demo
- Project ID: `promptwars-518007` (`asia-south1`)
- Deployed URL: https://darpan-ai-483241206990.asia-south1.run.app
