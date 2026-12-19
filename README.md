<div align="center">

<img src="./public/favicon.svg" alt="Darpan AI Logo" width="88" height="88" />

# Darpan AI (दर्पण)

### *Your year. Your evidence. Your honest next move.*

An evidence-grounded, privacy-first **Year-in-Review Analyst** powered by **real Google Gemini reasoning** — built solo at **Build with AI: PromptWars (Raipur)**.

[![Live Demo](https://img.shields.io/badge/Live_Demo-Cloud_Run-34D399?style=for-the-badge&logo=googlecloud&logoColor=0B0D12)](https://darpan-ai-483241206990.asia-south1.run.app)
[![Gemini](https://img.shields.io/badge/AI-Gemini_3.8_Flash-38BDF8?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Tests](https://img.shields.io/badge/Vitest-56%2F56_Passing-10B981?style=for-the-badge&logo=vitest&logoColor=white)](#testing--verification)
[![TypeScript](https://img.shields.io/badge/TypeScript-Zero_any-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](#testing--verification)
[![Security](https://img.shields.io/badge/Auth-scrypt_%2B_HMAC_HttpOnly-A78BFA?style=for-the-badge&logo=letsencrypt&logoColor=white)](#security-architecture)
[![Repo Size](https://img.shields.io/badge/Repo_Size-%3C_1_MB-FBBF24?style=for-the-badge)](#project-structure)

[🚀 Live Demo](https://darpan-ai-483241206990.asia-south1.run.app) · [✨ Features](#-key-features) · [🏗️ Architecture](#️-architecture) · [🔒 Security](#-security-architecture) · [⚙️ Local Setup](#️-local-setup--verification) · [☁️ Cloud Run](#️-cloud-run-deployment--scaling)

</div>

---

## 🎯 Why Darpan AI?

Most year-in-review apps hand you vague, feel-good summaries with zero proof. **Darpan AI ("Mirror")** flips the script:

- **Deterministic math first, GenAI second** — exact monthly counts, totals, streaks, and coverage gaps are computed locally before calling Gemini.
- **Receipts for every claim** — every AI insight and Q&A answer links to clickable uploaded record IDs (`rec_014`). Fabricated IDs are stripped server-side.
- **Honest about gaps** — missing months and sparse evidence explicitly downgrade confidence to `low` / `insufficient`.
- **Push back on the AI** — challenge any conclusion with your own context and watch Gemini re-evaluate your actual records honestly.
- **Zero fake / canned AI** — if `GEMINI_API_KEY` is missing or rate-limited, Darpan shows a clear error banner with **Retry** while keeping real deterministic charts visible.

---

## ✨ Key Features

| Module | What It Does |
| :--- | :--- |
| 🌌 **Interactive Landing Page** | Obsidian-dark frosted showcase with **Mitra**, a `< 10 KB` zero-rerender CSS-3D interactive SVG companion that tracks your cursor, reacts to taps/keyboard (`Enter`/`Space`), and explains the real pipeline before sign-in. Honors **Reduce Motion**. |
| 🔐 **Hardened Auth Gate** | Real **Sign In / Create Account** flow backed by `scrypt` + unique 16-byte salt + `timingSafeEqual`, stateless HMAC-SHA256 `HttpOnly` / `SameSite=Lax` / prod `Secure` session cookies, brute-force rate limiting, and zero hardcoded passwords. |
| 📓 **Daily Log (`/log`)** | Close the daily loop — log wins, energy, spend, hours, or blockers in seconds with an **Active Streak** counter, colored category pills, **Private Lock** toggle, inline edit/delete, **CSV export** (formula-injection safe), and one-click **Analyze My Year**. |
| 📂 **Data Studio (`/upload`)** | Drag-and-drop real `.csv`, `.ics` (Google Calendar), `.txt`/`.md`, `.json`, **multi-column text `.pdf`** (coordinate-aware layout reconstruction, lazy-loaded), or raw pasted notes. Includes **Data Quality Report** and **Delete All Data**. |
| 📊 **Review Dashboard (`/dashboard`)** | 3-month interactive activity dot calendar, monthly donut rings, 12-month scrubber, and real Gemini insights grouped into **Highlights, Patterns, Turning Points, Blind Spots & Data Limitations** with clickable citation pills. |
| 💬 **Ask Your Year (`/ask`)** | Zero-dependency **Okapi BM25** retriever with stemming, `useMemo`-cached inverted index, and automatic month/quarter/half-year/ISO date-range extraction — capped at the top 40 non-private records before calling Gemini. |
| ⚖️ **Challenge & Reshape AI** | Disagree with an insight? Click **Challenge Conclusion** and add context. Gemini re-evaluates your real records and logs a **`revised`**, **`nuanced`**, or **`maintained`** verdict with full version history (`v2`, `v3`…). |
| 🧭 **Next-Year Planner (`/plan`)** | Converts validated insights & blind spots into editable **Q1–Q4** goals (Objective, Why, Metric, Target, Week-1 First Action, Linked Evidence IDs). |
| 🔒 **Privacy-Safe Story (`/story`)** | Printable editorial PDF & downloadable Markdown wrap with an explicit **Privacy Audit Checklist** (`0 private leaks detected`). Excluded rows never reach Gemini or exports. |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    A["🌌 Landing Page\n+ Interactive 3D Mitra"] --> B["🔐 AuthGate\nSign In / Register"]
    B --> C["📓 Daily Log & 📂 Data Studio\nCSV · ICS · TXT · MD · JSON · PDF"]
    C --> D["🧮 Deterministic Engine\nStats · Streaks · Privacy Lock"]
    D -->|"Non-private records only"| E["🛡️ Express API\nAuth · CSRF · Rate Limit · Gzip"]
    E -->|"Token-budgeted & escaped\n<untrusted_user_records>"| F["✨ Google Gemini\ngemini-3.8-flash"]
    F -->|"Strict Zod JSON"| G["✅ Evidence Verifier\nStrip invalid IDs · Honest confidence"]
    G --> H["📊 Review · 💬 BM25 Ask\n⚖️ Challenge · 🧭 Plan · 📖 Story"]
```

---

## 🔒 Security Architecture

- **Password Hashing (`server/auth.ts`):** Built-in `node:crypto` `scryptSync` (`N=16384, r=8, p=1`, unique 16-byte random salt per user) verified with `crypto.timingSafeEqual` (plus dummy hash verification on unknown emails to equalize timing).
- **Session Management:** Stateless HMAC-SHA256 signed cookies (`iat`, `exp`, `jti`) with `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=86400`, and `Secure` in production. Bounded `jti` revocation list invalidates tokens immediately on logout.
- **Zero Hardcoded Secrets:** `SESSION_SECRET` (`>= 32` chars) is required in `NODE_ENV=production` (fails fast if missing). Optional evaluator accounts are seeded solely from `DEMO_USER_EMAIL` + `DEMO_USER_PASSWORD` env vars.
- **Access Control & Per-User Isolation:** All AI endpoints (`/api/analyze`, `/api/ask`, `/api/challenge`, `/api/plan`) enforce `requireAuth` (`401`). Client IndexedDB storage is strictly isolated per `user.id` (`workspace:<userId>`) and cleared from memory on sign-out.
- **CSRF, CORS & Headers:** `Origin`/`Referer`/`Sec-Fetch-Site` checks (`403` cross-site), allowlisted `ALLOWED_ORIGINS` CORS (never `*` with credentials), `Content-Security-Policy`, `Strict-Transport-Security` (prod), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `trust proxy = 1`, and `x-powered-by` disabled.
- **SSRF & CWE-524 Protections:** Optional Upstash Redis URLs strictly require external `https://` hosts (`server/urlValidation.ts`, blocking loopback/private/IP-literal/internal hosts) with `AbortSignal.timeout(2000)`. **`/api/analyze` has zero cross-request shared caching** and emits `Cache-Control: no-store`.
- **Prompt-Injection Defense:** Uploaded user records are wrapped inside `<untrusted_user_records>` delimiters with tag neutralization and deterministic token-budget trimming (`server/prompts.ts`).
- **Endpoint-Specific Limits:** `16kb` auth · `1mb` ask/plan · `2mb` challenge · `5mb` analyze, plus per-IP/per-email brute-force limits on login and per-user rate limiting on AI routes.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18 · Vite 6 · TypeScript 5.7 · Tailwind CSS 3 · Recharts · Lucide Icons |
| **Client Data** | IndexedDB (`idb`) per-user workspaces · PapaParse · lazy `pdfjs-dist` · Okapi BM25 |
| **Backend** | Node.js 22 · Express 4 · built-in `node:crypto` & `node:zlib` · Zod |
| **AI Engine** | `@google/genai` (`gemini-3.8-flash`) structured JSON output |
| **Testing** | Vitest 2 (unit + in-memory Express integration tests, zero port binding) |
| **Hosting** | Google Cloud Run (`node:22-alpine` multi-stage Docker build, `asia-south1`) |

---

## 📥 Sample CSV Format

Darpan auto-maps common column aliases (`date`/`day`/`timestamp`, `title`/`summary`/`task`, `content`/`notes`/`details`, `category`/`type`, `amount`/`cost`/`spend`, `hours`/`duration`, `tags`, `private`). You can also export directly from **Daily Log**, Google Sheets, Excel, Notion, or bank/expense apps:

```csv
date,title,content,category,amount,hours,tags,private
2026-01-12,Shipped portfolio v2,Finished dark mode and deployed live,Goals/Milestones,0,6,launch;web,false
2026-02-08,Cloud bill spike,Forgot idle test instance overnight,Finance/Expense,2400,1,cloud;cost,false
2026-03-14,Heavy sprint week,Felt drained after back-to-back reviews,Friction/Drains,0,10,sprint;energy,false
2026-04-02,Doctor check-in,[PRIVATE] annual blood work results,Health/Energy,1800,1.5,medical,true
```

---

## 📁 Project Structure

```text
darpan-ai/
├── public/
│   └── favicon.svg                # Custom faceted-mirror SVG icon (< 2 KB)
├── server/
│   ├── app.ts                     # Express createApp() factory (CSP/HSTS, gzip, auth & AI routes)
│   ├── index.ts                   # Port-binding entrypoint (0.0.0.0:$PORT) + optional env seeding
│   ├── auth.ts                    # scrypt hashing, HMAC cookies, jti revocation, UserStore, requireAuth
│   ├── urlValidation.ts           # Strict external https:// URL validator (SSRF guard)
│   ├── compression.ts             # Zero-dep Node zlib gzip middleware
│   ├── rateLimiter.ts             # BoundedMemory LRU + optional Upstash REST store
│   ├── gemini.ts                  # @google/genai structured JSON wrapper
│   ├── prompts.ts                 # Anti-hallucination, delimiter escaping & token budgets
│   ├── schemas.ts                 # Zod request, auth & Gemini output schemas
│   └── validateEvidence.ts        # Server-side citation ID verifier & confidence downgrader
├── src/
│   ├── App.tsx                    # Guest Landing -> lazy AuthGate -> isolated workspace router
│   ├── index.css                  # Tailwind, print CSS & CSS-3D Mitra keyframes
│   ├── types/records.ts           # Normalized domain types
│   ├── lib/
│   │   ├── api.ts                 # Auth + AI fetch helpers (credentials + AbortSignal)
│   │   ├── dailyLog.ts            # Daily entry builder, streak calculator & safe CSV exporter
│   │   ├── retrieval.ts           # Okapi BM25 index, stemming & date/quarter extraction
│   │   ├── privacy.ts             # Pre-API exclusion & story leak auditor
│   │   ├── storage.ts             # Per-user IndexedDB persistence (workspace:<userId>)
│   │   ├── analytics/stats.ts     # Deterministic monthly counts, sums & coverage gaps
│   │   └── parsers/               # CSV, ICS, TXT/MD, JSON & lazy coordinate-aware PDF parser
│   └── components/
│       ├── auth/AuthGate.tsx      # Accessible Sign In / Create Account gate
│       ├── layout/                # DarpanLogo.tsx, NavHeader.tsx
│       ├── mascot/                # MitraMascot.tsx, mitraPhysics.ts
│       ├── calendar/ & charts/    # MonthDotGrid.tsx, MonthDonut.tsx
│       ├── insights/              # InsightCard.tsx, EvidenceDrawer.tsx
│       └── views/                 # LandingPage, DataStudio, DailyLog, ReviewDashboard, AskYear, NextYearPlanner, StoryBuilder
└── tests/                         # 10 Vitest suites (56 tests, zero port binding)
```

---

## ⚙️ Local Setup & Verification

1. **Copy env template** and set your real values (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
   Required / common local keys:
   - `GEMINI_API_KEY` — your real Google Gemini API key
   - `GEMINI_MODEL` — `gemini-3.8-flash`
   - `ALLOWED_ORIGINS=http://localhost:5173` — only needed locally when using the Vite dev proxy
   - `SESSION_SECRET` — 32+ random characters (required in production)
   - `DEMO_USER_EMAIL` & `DEMO_USER_PASSWORD` — optional startup-seeded account

2. **Install, verify, build, and run:**
   ```bash
   npm install
   npm test
   npm run typecheck
   npm run build
   npm start
   ```
   Open **`http://localhost:8080`** (production single-server mode).

   > For hot-reload development, run `npm run dev` (`:5173`) and `npm run dev:server` (`:8080`) in two terminals.

---

## 🧪 Testing & Verification

| Check | Result |
| :--- | :--- |
| **Vitest (`npm test`)** | **10 / 10 suites · 56 / 56 tests passing** (`auth`, `api`, `rateLimiter`, `retrieval`, `parsers`, `dailyLog`, `analytics`, `evidence`, `privacy`, `mitra`) |
| **TypeScript (`npm run typecheck`)** | **0 errors** (client + server strict mode, **zero `any` types**) |
| **Production Build (`npm run build`)** | Initial JS **`126.3 kB` (`42.6 kB` gz)** · `AuthGate` `7.5 kB` · `DailyLog` `17.1 kB` · Server `62.8 kB` · `pdfjs-dist` lazy-loaded on PDF upload |
| **Repository Footprint** | **`~725 KB`** tracked (single branch `main`, zero heavy binary assets) |

---

## ☁️ Cloud Run Deployment & Scaling

- **Single-instance (`--max-instances=1`, default):** Uses `BoundedMemoryUserStore` + `BoundedMemoryRateLimitStore` with strict `maxEntries` LRU eviction and `.unref()` TTL cleanup. Zero extra infrastructure or latency; in-memory accounts and counters reset on cold starts/deploys.
- **Horizontal scaling (multi-instance):** Provide both `RATE_LIMIT_REDIS_URL` (strictly external `https://`, SSRF-validated) and `RATE_LIMIT_REDIS_TOKEN` to switch rate limits, users, and session revocations to Upstash Redis REST (`fetch` + `AbortSignal.timeout(2000)` with safe degraded fallback).
- **Production requirement:** Always set `SESSION_SECRET` (`>= 32` random chars) in Cloud Run env vars — the server fails fast without it when `NODE_ENV=production`.

```bash
gcloud run deploy darpan-ai \
  --project promptwars-518007 \
  --region asia-south1 \
  --source . \
  --allow-unauthenticated \
  --max-instances=1 \
  --set-env-vars GEMINI_MODEL=gemini-3.8-flash,GEMINI_API_KEY=YOUR_KEY,SESSION_SECRET=YOUR_32_PLUS_CHAR_SECRET
```

---

## 🌐 Live Demo

- **Cloud Run Service:** `darpan-ai` · Project `promptwars-518007` · Region `asia-south1`
- **URL:** [https://darpan-ai-483241206990.asia-south1.run.app](https://darpan-ai-483241206990.asia-south1.run.app)

<div align="center">
  <sub>Built with ❤️ and strict evidence grounding at <strong>Build with AI: PromptWars (Raipur)</strong>.</sub>
</div>
