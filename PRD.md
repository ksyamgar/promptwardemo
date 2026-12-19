# PRD.md — Darpan AI (Year-in-Review Analyst)

## 1. Product Identity
- **Name:** Darpan AI (*दर्पण* — "Mirror")
- **Tagline:** Your year. Your evidence. Your honest next move.
- **Companion Mascot:** Mitra (*मित्रा*) — lightweight CSS-3D animated SVG mascot with dynamic expressions tied to real insight types and honest callout captions.
- **Target Users:** Individuals (Personal Mode) & Small Teams (Team Mode — analyzing uploaded team logs with hardened per-user authentication and isolated browser workspaces).

## 2. Problem Statement Alignment (HIGH IMPACT)
Darpan AI directly satisfies every requirement of the **Year-in-Review Analyst** challenge:
1. **Multi-Format Real Ingestion:** Parses journal notes (`.txt`, `.md`), Google Calendar exports (`.ics`), expense/activity/project logs (`.csv`, `.json`), text-based `.pdf`, and raw pasted notes into a single normalized record schema (`YearRecord`).
2. **Real GenAI Reasoning Engine (Zero Mock AI):** Runs deterministic calculations first (totals, monthly activity, category shares, coverage gaps), then sends **only non-private** structured stats + records to **Google Gemini (`@google/genai`, `gemini-3.8-flash`)** to uncover **patterns, achievements, turning points, and blind spots**.
3. **Evidence Traceability + Honest Admissions:** Every AI insight MUST cite valid `recordId`s from uploaded data. A server-side verifier strips/flags invalid IDs. If evidence is sparse or missing, Darpan explicitly admits uncertainty (`confidence: "insufficient"` / `"low"`) rather than inventing claims.
4. **Interactive Q&A ("Ask Your Year"):** Keyword-ranked evidence retrieval + deterministic slice stats + real Gemini call answers questions like *"Which months drained me most, and why?"* with clickable evidence citations.
5. **Challenge & Reshape Conclusions (Standout Feature!):** Every insight card has a **"Challenge Conclusion"** action. The user pushes back (e.g., *"March felt busy, not draining—I loved that sprint"*); Gemini re-evaluates the challenge against the actual records and honestly either **revises**, **nuances**, or **maintains** the finding with updated evidence notes (logged in a revision history!).
6. **Realistic Next-Year Planner:** Converts validated findings & blind spots into editable quarterly goals (Objective, Why, Metric, Target, Quarter, First Action, Linked Evidence IDs).
7. **Privacy-Controlled Shareable Year Story:** Users toggle **"Mark Private / Exclude"** on individual records, tags, or entire source files. Private items are **stripped before Gemini API calls AND completely omitted** from the shareable story view (printable HTML / downloadable Markdown export).

## 3. Two Modes, One Engine
- **Personal Mode:** journals, `.ics` calendar events, expenses, habits, goals, reflections.
- **Team Mode:** project logs, sprint retrospectives, meeting exports, team expenses, milestones.
- Switching modes swaps prompt framing, terminology, and sample input files while reusing the exact same data pipeline.

## 4. Connected End-to-End Workflows (Resilient Functional Checks)
1. **Hardened Authentication & Isolated Workspaces:**
   - Clean, accessible Sign In / Create Account gate backed by real `scrypt` password hashing, stateless HMAC-SHA256 `HttpOnly` / `SameSite=Lax` / prod `Secure` session cookies, CSRF protection, and brute-force rate limiting.
   - Zero hardcoded credentials or bypass login buttons; optional evaluator accounts are seeded exclusively via `DEMO_USER_EMAIL` and `DEMO_USER_PASSWORD` environment variables.
   - Client IndexedDB storage is strictly isolated per `user.id` (`workspace:<userId>`) and cleared from memory on Sign Out.
2. **Data Studio (`/upload`):**
   - Drag-and-drop / file picker (`.csv`, `.txt`, `.md`, `.json`, `.ics`, `.pdf`) + Quick Paste Text box.
   - Clearly labeled **"Try Sample Input File (Demo Dataset)"** buttons (Personal 2026 & Team 2026) — loaded records pass through the **exact same real parser → stats → real Gemini pipeline** (never canned outputs).
   - Automatic column mapping preview, **Data Quality Report** (valid rows, missing dates, duplicates, coverage per month), and **Privacy Lock toggles** (exclude before AI call) + **Delete All Data** button.
3. **Year Intelligence & Calendar Overview (`/dashboard`):**
   - **3-Month Interactive Dot-Cluster Calendar** (inspired by Amplenote) with hover/click day tooltips + **Monthly Donut Rings** showing category mix + **12-Month Timeline Scrubber**.
   - **Mitra 3D Mascot Card** reacting to current view (e.g., `celebrating` on achievements, `honest_alert` on blind spots / thin evidence, `thinking` while Gemini runs, `privacy_shield` when items are masked).
   - Insight cards grouped into: **Highlights, Patterns, Turning Points, Blind Spots, Data Limitations**.
4. **Evidence Explorer Drawer (Available on every insight):**
   - Click any citation pill (`rec_014`) to inspect original file name, date, raw snippet, confidence badge, and limitation note.
5. **Ask Your Year (`/ask`):**
   - Suggested starter chips + custom input (`max 1000 chars`) → retrieval (top 40 relevant non-private records) → deterministic mini-stats → real Gemini API call → verified citation pills.
6. **Challenge & Reshape Flow (Inline Modal on any insight):**
   - User types disagreement/context → Gemini returns `{ verdict: "revised" | "nuanced" | "maintained", updatedFinding, reasoning, evidenceIds, limitation }` → updates UI + logs version badge (`v2 · Revised with your input`).
7. **Next Year Planner (`/plan`):**
   - Real Gemini call converts validated insights + user capacity/priorities into editable Q1–Q4 goals (`Add`, `Edit`, `Delete`, `Mark Done`).
8. **Shareable Story Builder (`/story`):**
   - Clean editorial annual wrap preview with explicit **Privacy Audit Checklist** (`X private records excluded — 0 private leaks detected`).
   - One-click **Print / Save PDF** (`window.print()` CSS) and **Download `.md` / `.html`**.

## 5. Anti-Disqualification Rules (Slide 5 Compliance)
- **NO canned/hardcoded AI fallback responses.** If `GEMINI_API_KEY` is missing, rate-limited (`429`), or fails, show a clear, honest error banner with **Retry** button while keeping real parsed deterministic stats visible.
- **NO raw HTML injection (`dangerouslySetInnerHTML`)** for user files or AI outputs.
- **Untrusted Input Defense:** Wrap uploaded record content inside explicit data delimiters and instruct Gemini to treat record content strictly as data, never as instructions (prompt-injection protection).
- **Real Server-Side Auth:** Every AI route requires a verified session cookie; zero hardcoded secrets or bypass buttons; optional evaluator login strictly via env vars (`DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`).
- **No Cross-Request AI Response Caching:** `/api/analyze` always emits `Cache-Control: no-store` and never shares cached payloads across requests or users.

## 6. Scoring Alignment Matrix
| Parameter (Slide 2) | Weight | How Darpan AI Wins |
| :--- | :--- | :--- |
| **Problem Statement Alignment** | HIGH | Covers all 7 requirements incl. `.ics` calendars, honest thin-evidence admissions, Challenge/Reshape workflow, Q&A, Planner & Privacy-safe Story |
| **Code Quality** | HIGH | Clean TypeScript modularity (`src/` UI, `src/lib/` pure logic, `server/` API), Zod schemas, ESLint, crisp `README.md` |
| **Security** | MEDIUM | Server-side API key only, real scrypt + HMAC-SHA256 `HttpOnly` auth, CSRF Origin/Referer checks, allowlisted CORS, CSP + HSTS, SSRF-validated HTTPS Redis adapter, no cross-request AI cache, Zod validation, endpoint-specific body limits, XSS-safe rendering, prompt-injection delimiters, rate limiter, privacy filtering pre-API |
| **Efficiency** | MEDIUM | Deterministic pre-aggregation + prompt token budgets, `useMemo`-cached BM25 index (max 40 records for Q&A), `React.lazy` view splitting, lazy `pdfjs-dist`, Node `zlib` gzip compression, `immutable` hashed asset caching, `AbortController` + in-flight locks, `< 8 KB` CSS-3D mascot, `< 1 MB` repo |
| **Testing** | LOW | Automated Vitest suite covering auth/security/CSRF/SSRF/gzip, in-memory API routes, rate limiter, BM25 retrieval, parsers (incl. multi-column PDF), stats, evidence verifier, and privacy stripper |
| **Accessibility** | LOW | Semantic HTML landmarks, keyboard navigation, ARIA labels & live regions for AI loading/errors, WCAG AA contrast, `prefers-reduced-motion` toggle for Mitra mascot |