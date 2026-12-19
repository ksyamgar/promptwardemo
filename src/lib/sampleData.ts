import type { SourceFileMeta, YearRecord } from '../types/records';
import { parseCsvText } from './parsers/csvParser';
import { parseIcsText } from './parsers/icsParser';
import { parsePlainOrMarkdownText } from './parsers/txtParser';

const PERSONAL_CSV = `date,title,category,hours,amount,tags,notes,private
2026-01-08,Started 5am morning run routine,Health/Energy,1.0,0,fitness;habit,Ran 4km along Marine Drive; energy stayed high all morning.,false
2026-01-14,Built first GenAI study assistant prototype,Projects/Work,5.5,0,ai;learning,Shipped CLI flashcards using Gemini API in one weekend.,false
2026-01-22,Annual cloud & tool subscriptions renewal,Finance/Expense,0,4800,budget;tools,Renewed domain, IDE plugin, and cloud credits for 2026 projects.,false
2026-01-29,January reflection: calm pace and clear focus,Journal/Reflection,0.5,0,journal;focus,Keeping fewer simultaneous commitments made deep work easier.,false
2026-02-05,Completed SQL & TypeScript refactoring module,Goals/Milestones,4.0,0,milestone;skills,Cut personal expense tracker load time by 60%.,false
2026-02-11,Late-night freelance crunch week,Friction/Drains,11.0,0,burnout;client,Three urgent revisions collided with college lab submissions.,false
2026-02-19,Doctor checkup and vitamin lab tests,Health/Energy,1.5,2400,private;medical,[PRIVATE] Routine annual checkup and follow-up blood panel.,true
2026-02-26,Strength training streak reached 4 weeks,Health/Energy,1.2,0,fitness;energy,Sleep quality jumped to 7.5 hrs/night on workout days.,false
2026-03-04,Hackathon sprint kick-off (60h build week),Projects/Work,10.5,1200,hackathon;sprint,High adrenaline sprint building civic transit tracker; loved the team energy.,false
2026-03-09,Skipped sleep for bug hunt before demo,Friction/Drains,12.0,0,drain;late-night,Fixed auth race condition at 3am; exhausted for two days afterward.,false
2026-03-14,Won Best UX Finalist at Spring Hackathon,Goals/Milestones,2.0,0,milestone;award,Judges praised the live accessibility audit and crisp charts.,false
2026-03-21,Over budget on food delivery during crunch,Finance/Expense,0,6900,spend;food,Late nights drove 3x normal takeout spend in March.,false
2026-03-28,March journal: intense sprint felt meaningful,Journal/Reflection,1.0,0,journal;reflection,Tired physically, yet March was the most energized I felt creatively.,false
2026-04-06,Started weekly Sunday planning ritual,Goals/Milestones,1.0,0,planning;habit,Replaced chaotic daily lists with 3 concrete weekly outcomes.,false
2026-04-15,Missed gym for 10 consecutive days,Friction/Drains,0,0,health;drain,Post-hackathon recovery dragged into lingering fatigue and poor posture.,false
2026-04-22,Family savings transfer & emergency fund boost,Finance/Expense,0,15000,private;savings,[PRIVATE] Transferred bonus share into family emergency reserve.,true
2026-04-29,Open-source contribution merged in Vite plugin,Projects/Work,4.5,0,oss;typescript,Maintainer merged my PR fixing Windows path normalization.,false
2026-05-07,Exam season overload and constant context switching,Friction/Drains,9.5,0,stress;exams,Switching between theory prep and internship interviews hurt retention.,false
2026-05-16,Evening cycling group ride in Raipur,Health/Energy,2.0,0,fitness;social,Reconnected with college friends; stress dropped immediately.,false
2026-05-24,Personal journal: saying no protects deep craft,Journal/Reflection,0.5,0,journal;boundaries,Turned down a low-leverage committee role and felt instant relief.,false
2026-06-03,Summer internship offer accepted,Goals/Milestones,1.5,0,milestone;career,Secured frontend & AI engineering internship starting June 15.,false
2026-06-18,First production PR shipped with zero regressions,Projects/Work,7.0,0,work;milestone,Implemented accessible data table with keyboard navigation.,false
2026-06-27,Bought ergonomic chair for home desk,Finance/Expense,0,11500,budget;health,Back pain disappeared within two weeks of switching chairs.,false
2026-07-05,Led internal workshop on structured JSON prompting,Goals/Milestones,3.5,0,speaking;ai,18 engineers attended; shared Zod validation templates.,false
2026-07-14,July journal: momentum feels sustainable now,Journal/Reflection,0.8,0,journal;balance,Pairing morning walks with focused 90-minute coding blocks worked wonders.,false
2026-07-23,Cloud billing spike from unoptimized loop,Finance/Expense,0,3400,cost;incident,Caught runaway API test loop after 2 hours and added rate limits.,false
2026-09-03,Returned to campus and launched design club cohort,Projects/Work,4.0,0,community;design,25 students enrolled for weekly critique sessions.,false
2026-09-19,Back-to-back midterms drained evening focus,Friction/Drains,8.5,0,exams;drain,No rest buffers scheduled between project reviews and lab vivas.,false
2026-10-08,Shipped open-source calendar parser utility,Projects/Work,6.0,0,oss;calendar,Adopted by 40+ devs; zero external runtime dependencies.,false
2026-10-16,Diwali trip with family and full digital detox,Health/Energy,0,8200,rest;family,Zero laptop hours for 5 straight days; returned genuinely refreshed.,false
2026-10-28,October journal: rest fuels sharper output,Journal/Reflection,1.0,0,journal;insight,Solved a nagging architecture bug in 20 minutes right after returning.,false
2026-11-05,Mentored 6 juniors for PromptWars prep,Goals/Milestones,3.0,0,community;mentoring,Helped two teams switch from mock outputs to real Gemini validation.,false
2026-11-12,Double-booked demo prep and final assignments,Friction/Drains,10.0,0,drain;deadline,Week 46 had 5 overlapping deadlines; sleep dropped under 5.5 hours.,false
2026-11-21,Finished portfolio case study redesign,Projects/Work,5.0,0,design;portfolio,Added evidence-backed metrics and WCAG AA contrast checks.,false
2026-11-29,Personal bank loan inquiry note,Finance/Expense,0,0,private;finance,[PRIVATE] Private family loan terms comparison note — exclude from AI.,true
2026-12-06,Built Darpan AI v1 prototype in one sprint,Goals/Milestones,8.0,0,ai;promptwars,Real multi-format parser, Gemini reasoning, and privacy-filtered exports.,false
2026-12-14,Year-end reflection: consistency beat intensity,Journal/Reflection,1.2,0,journal;year-end,My best months combined 1 keystone ship + protected sleep + weekly walks.,false`;

const PERSONAL_ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Darpan Sample Calendar//EN
BEGIN:VEVENT
DTSTART:20260118T090000Z
DTEND:20260118T110000Z
SUMMARY:Deep Work: TypeScript & Data Structures
DESCRIPTION:Focused morning block with notifications off.
CATEGORIES:Projects/Work
END:VEVENT
BEGIN:VEVENT
DTSTART:20260307T080000Z
DTEND:20260307T140000Z
SUMMARY:Spring Hackathon Final Demo Prep
DESCRIPTION:Rehearsed live Q&A and polished accessibility labels.
CATEGORIES:Goals/Milestones
END:VEVENT
BEGIN:VEVENT
DTSTART:20260619T140000Z
DTEND:20260619T153000Z
SUMMARY:Internship Design Review & Architecture Sync
DESCRIPTION:Reviewed API schema validation and latency budget.
CATEGORIES:Projects/Work
END:VEVENT
BEGIN:VEVENT
DTSTART:20260914T110000Z
DTEND:20260914T130000Z
SUMMARY:Midterm Lab Viva + Project Deadline Conflict
DESCRIPTION:Overlapping schedules caused heavy stress.
CATEGORIES:Friction/Drains
END:VEVENT
BEGIN:VEVENT
DTSTART:20261110T090000Z
DTEND:20261110T100000Z
SUMMARY:Private Therapy Session
CLASS:PRIVATE
DESCRIPTION:Confidential personal wellness appointment.
CATEGORIES:Health/Energy
END:VEVENT
END:VCALENDAR`;

const PERSONAL_NOTES = `## 2026-03-29 — Personal Note on Sprint Energy
- Loved the creative rush of March even though food expenses spiked and sleep dipped.
- Note to self: prepare meals and protect 7 hours of sleep BEFORE the next big build week.

## 2026-08-12 — Brief August Check-in
- Light journaling month while traveling; intentionally left most August logs sparse.

## 2026-12-15 — Lessons Entering 2027
- Keep Sunday planning non-negotiable; it eliminated double-booked weeks in April and June.
- Track actual cloud spend weekly so runaway loops never hit ₹3k+ again.`;

const TEAM_CSV = `date,title,category,hours,amount,tags,notes,private
2026-01-12,Q1 Architecture Kickoff & SLO Alignment,Projects/Work,6.0,0,q1;planning,Team agreed on 99.9% API uptime and <400ms p95 latency target.,false
2026-01-23,Staging infrastructure renewal,Finance/Expense,0,18500,cloud;budget,Monthly staging cluster + CI runners bill came in 12% under budget.,false
2026-02-06,Shipped v2.0 Onboarding Flow,Goals/Milestones,14.0,0,launch;ux,Day-1 activation rose from 41% to 63% across 1,200 new signups.,false
2026-02-19,Auth token race incident (90 min outage),Friction/Drains,8.5,0,incident;backend,Root cause: missing idempotency key on refresh endpoint.,false
2026-02-27,Blameless post-mortem & automated retry tests,Journal/Reflection,3.0,0,retro;quality,Added contract tests and clearer on-call runbook escalation.,false
2026-03-09,Enterprise pilot demo prep marathon,Projects/Work,16.0,0,sales;sprint,Three engineers worked late to prepare live CSV import demo.,false
2026-03-18,Closed 2 mid-market pilot contracts,Goals/Milestones,4.0,45000,milestone;revenue,Pilot feedback praised zero-login sandbox mode and export audit.,false
2026-03-26,Team burnout pulse score dipped to 5.4/10,Friction/Drains,2.0,0,morale;drain,Retro flagged unplanned Slack pings and Friday deploys as top drains.,false
2026-04-08,Adopted No-Meeting Wednesdays policy,Health/Energy,0,0,culture;focus,Deep coding blocks per engineer rose from 11h/wk to 18h/wk.,false
2026-04-17,Vendor contract legal review note,Finance/Expense,0,0,private;legal,[PRIVATE] Confidential vendor pricing negotiation memo — exclude from AI.,true
2026-04-28,Reduced Docker image size by 58%,Projects/Work,9.0,0,devops;efficiency,Multi-stage alpine build cut cold starts on Cloud Run to 1.4s.,false
2026-05-11,Overdue Q2 mobile table accessibility PR,Friction/Drains,7.5,0,a11y;delay,PR waited 11 days in review queue due to missing reviewer ownership.,false
2026-05-22,Migrated analytics charts to accessible SVG rings,Goals/Milestones,10.0,0,a11y;milestone,Passed internal WCAG AA audit with screen-reader table fallbacks.,false
2026-06-05,Cloud inference bill spike during load test,Finance/Expense,0,29400,cost;ai,Unthrottled retry loop tripled token spend before circuit breaker tripped.,false
2026-06-19,June retro: velocity stabilized after WIP limit,Journal/Reflection,2.5,0,retro;process,Limiting in-progress epics to 2 cut cycle time from 14 days to 6 days.,false
2026-07-08,Team offsite recharge day in Naya Raipur,Health/Energy,6.0,12000,offsite;morale,Pulse score bounced back to 8.3/10 after collaborative roadmap session.,false
2026-07-24,Automated Zod schema checks across all endpoints,Projects/Work,8.0,0,security;zod,Zero malformed-payload incidents since shipping strict validation.,false
2026-09-09,Customer churn interview: missing ICS import,Friction/Drains,5.0,0,feedback;product,Two prospects asked for direct Google Calendar .ics ingestion.,false
2026-09-24,Shipped native .ics & PDF ingestion pipeline,Goals/Milestones,12.0,0,launch;product,Closed top feature request in 15 days with 18 unit tests passing.,false
2026-10-14,Executive compensation review doc,Finance/Expense,0,0,private;hr,[PRIVATE] Internal leadership compensation adjustment notes.,true
2026-10-22,Q4 security tabletop drill & prompt-injection test,Projects/Work,6.5,0,security;ai,Validated untrusted input delimiters and pre-API privacy stripping.,false
2026-11-04,Double sprint scope caused 4 spillover tickets,Friction/Drains,11.0,0,drain;planning,Accepted late stakeholder add-ons without deferring lower-impact work.,false
2026-11-20,Won internal Engineering Craft Award,Goals/Milestones,2.0,0,award;culture,Recognized for zero-regression Q3 releases and crisp documentation.,false
2026-12-09,Year-end team retro: focus beats heroics,Journal/Reflection,3.0,0,retro;year-end,Best delivery months had WIP limits + No-Meeting Wednesdays + clear owners.,false`;

const TEAM_NOTES = `## 2026-03-27 — Team Retro Snapshot
- Q1 demo sprint unlocked revenue, yet morale dipped when unplanned scope piled up.
- Action agreed: enforce explicit trade-offs whenever urgent requests arrive mid-sprint.

## 2026-08-05 — Sparse August Note
- Half the team rotated on annual leave; August activity records intentionally light.

## 2026-12-10 — Team Priorities for 2027
- Keep PR review SLA under 24 hours so accessibility PRs never stall again.
- Automate weekly cloud token budget alerts with hard caps.`;

export function loadPersonalSampleDataset(): {
  records: YearRecord[];
  files: SourceFileMeta[];
} {
  const csv = parseCsvText(PERSONAL_CSV, 'sample_personal_2026.csv', [], PERSONAL_CSV.length, true);
  const ics = parseIcsText(PERSONAL_ICS, 'sample_calendar_2026.ics', csv.records, PERSONAL_ICS.length, true);
  const md = parsePlainOrMarkdownText(
    PERSONAL_NOTES,
    'sample_reflections_2026.md',
    'md',
    [...csv.records, ...ics.records],
    PERSONAL_NOTES.length,
    true
  );

  return {
    records: [...csv.records, ...ics.records, ...md.records],
    files: [csv.meta, ics.meta, md.meta],
  };
}

export function loadTeamSampleDataset(): {
  records: YearRecord[];
  files: SourceFileMeta[];
} {
  const csv = parseCsvText(TEAM_CSV, 'sample_team_logs_2026.csv', [], TEAM_CSV.length, true);
  const md = parsePlainOrMarkdownText(
    TEAM_NOTES,
    'sample_team_retros_2026.md',
    'md',
    csv.records,
    TEAM_NOTES.length,
    true
  );

  return {
    records: [...csv.records, ...md.records],
    files: [csv.meta, md.meta],
  };
}
