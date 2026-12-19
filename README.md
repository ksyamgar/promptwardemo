# Darpan AI (दर्पण) — Honest Year-in-Review Analyst

An evidence-grounded GenAI reflection assistant built solo at **Build with AI: PromptWars (Raipur)**.
Upload real journal notes (`.txt`/`.md`), Google Calendar exports (`.ics`), CSV logs, JSON, or text-based PDFs → get honest patterns, turning points, blind spots, clickable evidence citations, interactive Q&A, challengeable AI conclusions, an editable Q1–Q4 plan, and a privacy-filtered shareable story.

## Key Engineering Highlights
- **Two-Engine Architecture:** Deterministic stats engine (`src/lib/analytics/`) + real server-side **Google Gemini (`@google/genai`, `gemini-3.8-flash`)** structured JSON reasoning. Zero fake/canned AI fallbacks.
- **Anti-Hallucination Evidence Verifier:** Every insight and Q&A citation is verified server-side against real uploaded `recordId`s (`server/validateEvidence.ts`); fabricated IDs are stripped and thin evidence is honestly downgraded.
- **Prompt-Injection Defense:** Uploaded user records are wrapped inside `<untrusted_user_records>` tags (with tag neutralization) and treated strictly as inert data.
- **Challenge & Reshape Workflow:** Push back on any AI conclusion (`POST /api/challenge`) and let Gemini re-evaluate honestly against your records (`revised`, `nuanced`, or `maintained` with version history).
- **Privacy-First by Design:** Records marked private are excluded **before** Gemini API calls (client + server defense-in-depth) and audited out of the shareable story export (`0 private leaks detected`).
- **Lightweight Companion (`Mitra`):** `< 8 KB` CSS-3D layered SVG mascot reflecting 6 real insight moods with Hide & Reduce Motion accessibility toggles.

## Stack
React 18 + Vite + TypeScript + Tailwind CSS · Express (`0.0.0.0:$PORT`) · `@google/genai` · Zod · Recharts · IndexedDB (`idb`) · PapaParse · `pdfjs-dist` · Vitest · Google Cloud Run (`node:22-alpine`)

## Local Setup & Verification
1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (optional: `GEMINI_MODEL=gemini-3.8-flash`).
2. Run:
   ```bash
   npm install
   npm test
   npm run typecheck
   npm run build
   npm start
   ```
3. Open `http://localhost:8080`.

## Google Cloud Run Deploy
```bash
gcloud run deploy darpan-ai \
  --project promptwars-518007 \
  --region asia-south1 \
  --source . \
  --allow-unauthenticated \
  --set-env-vars GEMINI_MODEL=gemini-3.8-flash,GEMINI_API_KEY=YOUR_KEY
```

## Live Demo
- Project ID: `promptwars-518007` (`asia-south1`)
- Deployed URL: https://darpan-ai-483241206990.asia-south1.run.app
