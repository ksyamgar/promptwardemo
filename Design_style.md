# Design_style.md — Darpan AI Visual & UX System

## 1. Visual Direction (Fused Reference DNA)
Combining your selected inspirations into one cohesive, premium design language (**adapted honestly to a temporal reflection tool — no fake geographic map**):
- **Primary Theme (`#7 Halvo Transit OS` + Venue Slide 4):** Deep obsidian dark command surface (`#0B0D12`) with crisp frosted dark glass cards (`#131720`, `1px solid rgba(255,255,255,0.08)`), restrained high-contrast emerald/cyan status accents, and zero visual clutter.
- **Signature Data Visualization (Venue Slide 4 — Amplenote Style):**
  - **3-Month Activity Dot-Cluster Calendar:** Each date cell renders 1–6 tiny colored dots representing category/activity intensity, with a sleek hover/click popover showing exact metrics & category % bars.
  - **Monthly Donut Rings:** Bold hollow ring charts beneath each month displaying total tagged records centered in crisp tabular numerals.
- **Diagnostic Radial Accent (`#11 BioCybernetic` subtle polish):** Soft concentric radial pulse ring behind **Mitra** mascot & confidence/balance gauge — restrained, classy, never neon sci-fi clutter.
- **HUD Floating Controls & Scrubber (`#4 rovr` DNA):** Floating pill mode switch (`Personal | Team`), bottom **12-Month Timeline Scrubber** (`Jan–Dec`) highlighting peak activity/turning points, horizontal zone/category utilization bars, and frosted quick-action drawer.

## 2. Color Palette & Tokens (WCAG AA Verified)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#0B0D12` | App background |
| `--bg-surface` | `#12161F` | Primary cards / panels |
| `--bg-elevated` | `#1A202C` | Tooltips, modals, active tabs, drawers |
| `--border-subtle` | `rgba(255, 255, 255, 0.09)` | Clean 1px crisp card dividers |
| `--text-primary` | `#F3F4F6` | Headings & primary metrics |
| `--text-secondary` | `#9CA3AF` | Metadata, dates, supporting captions |
| `--accent-primary` | `#34D399` | Achievements, active states, primary CTA (Darpan emerald) |
| `--accent-ai` | `#38BDF8` | Gemini reasoning, Mitra halo, pattern nodes |
| `--accent-warn` | `#FBBF24` | Thin evidence, low confidence, postponed goals |
| `--accent-risk` | `#FB7185` | Draining months, blind spots, critical alerts |
| `--accent-private` | `#A78BFA` | Privacy lock / excluded records shield |

**Category Dot Colors (Calendar + Donuts):**
- Projects/Work: `#38BDF8` | Health/Energy: `#34D399` | Finance/Expense: `#FBBF24` | Journal/Reflection: `#A78BFA` | Goals/Milestones: `#60A5FA` | Friction/Drains: `#FB7185`

## 3. Typography
- **Display / Headings:** `Plus Jakarta Sans` or `Inter` (loaded via Google Fonts CDN — 0 KB in repo!), crisp tight tracking (`-0.02em`).
- **Numbers / Metrics / Dates:** `tabular-nums` + `JetBrains Mono` for record IDs (`rec_014`), confidence ratios, and dates.
- **Scale:** Page Title `28px/700` · KPI Big Stat `36px/700` · Card Title `16px/600` · Body `14px/400` · Evidence Pill `12px/500`.

## 4. Mitra — Cute 3D-Styled Animated Mascot Companion (`< 8 KB`!)
**NO `.glb` or heavy images.** Built strictly as a modular React SVG + CSS-3D component (`src/components/mascot/MitraMascot.tsx`) with soft radial gradients, glossy specular highlight, ambient drop shadow, floating keyframe (`translateY`), blinking eyes, and gentle head tilt.

**6 Real Data-Driven Mood Expressions + Callout Bubbles:**
| Mood State | Trigger Condition | Visual Expression | Sample Callout (Real Data!) |
| :--- | :--- | :--- | :--- |
| `curious` | Empty workspace / Upload screen | Tilted head, wide sparkle eyes | *"Drop your 2026 CSV, ICS, or journal notes — I'll mirror the truth."* |
| `thinking` | Gemini API call active | Soft cyan orbiting ring, squinted focus eyes | *"Cross-checking 142 non-private records for real turning points…"* |
| `celebrating` | Viewing Highlights / Completed Goals | Happy curved eyes, emerald confetti ring | *"Peak momentum spotted! Click any badge to inspect proof."* |
| `honest_alert` | Thin evidence / Blind Spot / Draining Month | Gentle empathetic tilt, amber/rose ring | *"Evidence is thin here — I won't guess beyond your records."* |
| `planning` | Next-Year Planner tab | Determined wink + small checklist sparkle | *"Turning patterns into realistic Q1–Q4 actions."* |
| `privacy_shield` | User toggles private/excluded items | Soft violet halo + lock badge | *"Masked! 6 private records stay out of Gemini & your story."* |

- Must include a **Reduce Motion / Hide Mascot** toggle AND honor `@media (prefers-reduced-motion: reduce)`.

## 5. Core Layout Architecture
- **Top Sticky Header (60px):** Left: Darpan logo + minimal `Personal | Team` pill toggle · Center: Pill tab bar (`Studio | Review | Ask | Plan | Story`) · Right: Privacy counter badge (`🔒 X hidden`) + Year chip + Mitra toggle.
- **Responsive Grid:** Desktop 12-col (`max-w-[1440px] mx-auto`, `gap-4`/`p-5`) collapsing cleanly to single-column stack on tablet/mobile.
- **Print / Export View (`/story`):** Clean light-mode editorial print CSS (`@media print`) so exported annual stories look crisp when saved as PDF.

## 6. Accessibility Checklist
- Focus rings (`focus-visible:ring-2 ring-emerald-400`) on all buttons, calendar days, and citation pills.
- Text contrast >= `4.5:1` on all body text (`#F3F4F6` and `#9CA3AF` on `#12161F`).
- Every chart/calendar cell has `aria-label` (e.g., `"November 5: 9 tasks, 3 categories"`), plus text-summary alternative.
- `aria-live="polite"` on AI loading & error regions.