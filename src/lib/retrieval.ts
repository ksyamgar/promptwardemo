import { MONTH_LABELS, MONTH_SHORT, type YearRecord } from '../types/records';
import { filterPublicRecords } from './privacy';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where',
  'which', 'while', 'about', 'were', 'was', 'have', 'has', 'had', 'did', 'does',
  'most', 'more', 'less', 'why', 'how', 'who', 'into', 'over', 'year', '2026',
  'my', 'me', 'our', 'we', 'all', 'any', 'can', 'are', 'you', 'your', 'in', 'on', 'of', 'to', 'a', 'is',
]);

export interface RetrievalResult {
  records: YearRecord[];
  sliceSummary: string;
}

/**
 * Keyword-ranked evidence retriever capped at `maxRecords` (default 40)
 * strictly over NON-PRIVATE records.
 */
export function retrieveRelevantRecords(
  question: string,
  allRecords: YearRecord[],
  maxRecords = 40
): RetrievalResult {
  const publicRecords = filterPublicRecords(allRecords);
  if (publicRecords.length === 0) {
    return { records: [], sliceSummary: '0 non-private records available.' };
  }

  const qLower = question.toLowerCase();
  const tokens = qLower
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  // Detect mentioned months (e.g., "march", "nov")
  const targetMonths = new Set<number>();
  for (let i = 0; i < 12; i++) {
    if (
      qLower.includes(MONTH_LABELS[i].toLowerCase()) ||
      new RegExp(`\\b${MONTH_SHORT[i].toLowerCase()}\\b`).test(qLower)
    ) {
      targetMonths.add(i + 1);
    }
  }

  // Detect intent boosts
  const wantsDrain = /(drain|burnout|stress|tired|exhaust|blocker|incident|friction|bad|hard|low|worst|overload)/.test(qLower);
  const wantsWin = /(win|best|proud|achiev|highlight|peak|ship|launch|milestone|success|good|strong)/.test(qLower);
  const wantsMoney = /(spend|spent|expense|cost|budget|money|finance|₹|\$|inr|usd)/.test(qLower);
  const wantsHealth = /(health|energy|gym|sleep|workout|run|rest|wellbeing|habit)/.test(qLower);

  const scored = publicRecords.map((rec) => {
    const haystack = `${rec.title} ${rec.content} ${rec.category} ${rec.tags.join(' ')} ${rec.sourceFile}`.toLowerCase();
    let score = 0;

    for (const t of tokens) {
      if (rec.title.toLowerCase().includes(t)) score += 4;
      if (haystack.includes(t)) score += 2;
    }

    if (rec.month && targetMonths.has(rec.month)) score += 8;
    if (wantsDrain && rec.category === 'Friction/Drains') score += 5;
    if (wantsWin && rec.category === 'Goals/Milestones') score += 5;
    if (wantsMoney && (rec.category === 'Finance/Expense' || rec.amount !== null)) score += 5;
    if (wantsHealth && rec.category === 'Health/Energy') score += 5;

    // Slight recency/richness tie-breaker
    if (rec.date) score += 0.3;
    if (rec.content.length > 40) score += 0.2;

    return { rec, score };
  });

  scored.sort((a, b) => b.score - a.score || (b.rec.date ?? '').localeCompare(a.rec.date ?? ''));

  const selected = scored.slice(0, Math.min(maxRecords, scored.length)).map((s) => s.rec);

  const catCounts: Record<string, number> = {};
  const monthSet = new Set<string>();
  let totalHrs = 0;
  let totalAmt = 0;

  for (const r of selected) {
    catCounts[r.category] = (catCounts[r.category] ?? 0) + 1;
    if (r.month) monthSet.add(MONTH_SHORT[r.month - 1]);
    if (typeof r.durationHours === 'number') totalHrs += r.durationHours;
    if (typeof r.amount === 'number') totalAmt += r.amount;
  }

  const catSummary = Object.entries(catCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');

  const sliceSummary = [
    `Retrieved ${selected.length} of ${publicRecords.length} non-private records`,
    monthSet.size ? `Months: ${Array.from(monthSet).join(', ')}` : 'Months: undated',
    catSummary ? `Mix: ${catSummary}` : '',
    totalHrs > 0 ? `Hours in slice: ${Math.round(totalHrs * 10) / 10}h` : '',
    totalAmt > 0 ? `Spend in slice: ${Math.round(totalAmt * 100) / 100}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return { records: selected, sliceSummary };
}
