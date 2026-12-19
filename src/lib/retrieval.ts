import { MONTH_LABELS, MONTH_SHORT, type YearRecord } from '../types/records';
import { filterPublicRecords } from './privacy';

/**
 * Pure, zero-dependency Okapi BM25 evidence retriever with:
 *  - lightweight deterministic stemming
 *  - field-weighted term frequencies with saturation (k1 = 1.5)
 *  - smoothed Robertson-Spärck Jones IDF
 *  - document length normalization (b = 0.75)
 *  - automatic month / quarter / half-year / ISO date-range extraction
 */

export const BM25_K1 = 1.5;
export const BM25_B = 0.75;

const FIELD_WEIGHTS = {
  title: 2.5,
  tags: 1.8,
  category: 1.4,
  content: 1.0,
  sourceFile: 0.6,
} as const;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where',
  'which', 'while', 'about', 'were', 'was', 'have', 'has', 'had', 'did', 'does',
  'most', 'more', 'less', 'why', 'how', 'who', 'into', 'over', 'year',
  'my', 'me', 'our', 'we', 'all', 'any', 'can', 'are', 'you', 'your',
  'in', 'on', 'of', 'to', 'a', 'an', 'is', 'be', 'by', 'at', 'as', 'it', 'or',
  'between', 'through', 'thru', 'during', 'since', 'until', 'before', 'after',
  'quarter', 'first', 'second', 'third', 'fourth', 'half',
]);

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const MONTH_PATTERN =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const QUARTER_MONTHS: Record<number, number[]> = {
  1: [1, 2, 3],
  2: [4, 5, 6],
  3: [7, 8, 9],
  4: [10, 11, 12],
};

export interface DateFilter {
  months: Set<number>;
  quarters: number[];
  startDate: string | null;
  endDate: string | null;
  hasConstraint: boolean;
  label: string;
}

export interface ScoredRecord {
  rec: YearRecord;
  bm25: number;
  intentBoost: number;
  score: number;
}

export interface RetrievalResult {
  records: YearRecord[];
  sliceSummary: string;
  dateFilter?: DateFilter;
}

/**
 * Lightweight deterministic suffix stemmer (zero dependencies).
 * Maps common English inflections (e.g. launched/launching/launches -> launch,
 * drained/draining/drains -> drain, expenses/expense -> expens) without
 * mangling short domain acronyms or quarter labels (q1, q2, ops, gym).
 */
export function stemToken(raw: string): string {
  let word = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (word.length <= 3) return word;

  if (word.length > 4 && word.endsWith('ies')) {
    return `${word.slice(0, -3)}y`;
  }
  if (word.length > 4 && word.endsWith('ied')) {
    return `${word.slice(0, -3)}y`;
  }

  // Plural & 3rd-person singular normalization
  if (word.length > 4 && word.endsWith('sses')) {
    word = word.slice(0, -2);
  } else if (word.length > 4 && /(?:ch|sh|x|z|s|o)es$/.test(word)) {
    word = word.slice(0, -2);
  } else if (word.length > 3 && word.endsWith('s') && !/(?:ss|us|is)$/.test(word)) {
    word = word.slice(0, -1);
  }

  // Common derivational suffixes when root remains substantive
  if (word.length > 7 && word.endsWith('ments')) {
    word = word.slice(0, -5);
  } else if (word.length > 6 && word.endsWith('ment')) {
    word = word.slice(0, -4);
  }

  // Progressive & past participles
  if (word.length > 5 && word.endsWith('ing')) {
    word = word.slice(0, -3);
  } else if (word.length > 4 && word.endsWith('ed')) {
    word = word.slice(0, -2);
  }

  // Collapse doubled trailing consonants left by -ing/-ed (runn -> run, plann -> plan)
  if (word.length >= 4 && /([^aeioulsz])\1$/.test(word)) {
    word = word.slice(0, -1);
  }

  // Drop trailing silent 'e' after a consonant so spike/spiked/expense/expenses align
  if (word.length >= 4 && /[^aeiou]e$/.test(word)) {
    word = word.slice(0, -1);
  }

  return word;
}

/**
 * Tokenizes free text into normalized, stopword-filtered stems.
 * Skips bare 4-digit calendar years (20xx) because date constraints handle them.
 */
export function tokenize(text: string): string[] {
  const parts = text.toLowerCase().split(/[^a-z0-9]+/);
  const tokens: string[] = [];
  for (const part of parts) {
    if (part.length < 2) continue;
    if (STOP_WORDS.has(part)) continue;
    if (/^20\d{2}$/.test(part)) continue;
    const stem = stemToken(part);
    if (stem.length >= 2) tokens.push(stem);
  }
  return tokens;
}

function expandMonthRange(startMonth: number, endMonth: number): number[] {
  const result: number[] = [];
  if (startMonth <= endMonth) {
    for (let m = startMonth; m <= endMonth; m++) result.push(m);
  } else {
    // Wrap-around range (e.g., "Nov to Jan")
    for (let m = startMonth; m <= 12; m++) result.push(m);
    for (let m = 1; m <= endMonth; m++) result.push(m);
  }
  return result;
}

function isValidIsoDate(iso: string): boolean {
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Extracts explicit ISO date ranges, quarters, half-years, month ranges,
 * and month names from a natural-language query.
 * Disambiguates English modal "may" from the month "May".
 */
export function extractDateFilter(question: string): DateFilter {
  const months = new Set<number>();
  const quarterSet = new Set<number>();
  let startDate: string | null = null;
  let endDate: string | null = null;

  // 1. Explicit ISO date range (e.g., "2026-03-01 to 2026-04-15")
  const isoRangeRe = new RegExp(
    '(?:\\b(?:between|from)\\s+)?(\\d{4}-\\d{2}-\\d{2})\\s*(?:to|through|thru|until|and|[-–—])\\s*(\\d{4}-\\d{2}-\\d{2})\\b',
    'i'
  );
  const isoRangeMatch = question.match(isoRangeRe);
  if (isoRangeMatch && isValidIsoDate(isoRangeMatch[1]) && isValidIsoDate(isoRangeMatch[2])) {
    const [a, b] =
      isoRangeMatch[1] <= isoRangeMatch[2]
        ? [isoRangeMatch[1], isoRangeMatch[2]]
        : [isoRangeMatch[2], isoRangeMatch[1]];
    startDate = a;
    endDate = b;
  } else {
    const singleIso = question.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (singleIso && isValidIsoDate(singleIso[1])) {
      startDate = singleIso[1];
      endDate = singleIso[1];
    }
  }

  // 2. Quarters ("Q1".."Q4", "first quarter".."fourth quarter")
  const qRe = /\bq([1-4])\b/gi;
  let qMatch: RegExpExecArray | null;
  while ((qMatch = qRe.exec(question)) !== null) {
    const q = Number(qMatch[1]);
    quarterSet.add(q);
    for (const m of QUARTER_MONTHS[q]) months.add(m);
  }

  const wordQuarterRules: Array<[RegExp, number]> = [
    [/\b(?:first|1st)\s+quarter\b/i, 1],
    [/\b(?:second|2nd)\s+quarter\b/i, 2],
    [/\b(?:third|3rd)\s+quarter\b/i, 3],
    [/\b(?:fourth|4th)\s+quarter\b/i, 4],
  ];
  for (const [re, q] of wordQuarterRules) {
    if (re.test(question)) {
      quarterSet.add(q);
      for (const m of QUARTER_MONTHS[q]) months.add(m);
    }
  }

  // 3. Half-years ("H1", "H2", "first half", "second half")
  if (/\bh1\b|\b(?:first|1st)\s+half\b/i.test(question)) {
    for (let m = 1; m <= 6; m++) months.add(m);
  }
  if (/\bh2\b|\b(?:second|2nd)\s+half\b/i.test(question)) {
    for (let m = 7; m <= 12; m++) months.add(m);
  }

  // 4. Month ranges ("March to May", "Jan-Mar", "between June and August")
  const monthRangeRe = new RegExp(
    `\\b(${MONTH_PATTERN})\\s*(?:to|through|thru|until|and|[-–—])\\s*(${MONTH_PATTERN})\\b`,
    'gi'
  );
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = monthRangeRe.exec(question)) !== null) {
    const m1 = MONTH_NAME_MAP[rangeMatch[1].toLowerCase()];
    const m2 = MONTH_NAME_MAP[rangeMatch[2].toLowerCase()];
    if (m1 && m2) {
      for (const m of expandMonthRange(m1, m2)) months.add(m);
    }
  }

  // 5. Individual month mentions (skip bare lowercase modal "may")
  const singleMonthRe = new RegExp(`\\b(${MONTH_PATTERN})\\b`, 'gi');
  let mMatch: RegExpExecArray | null;
  while ((mMatch = singleMonthRe.exec(question)) !== null) {
    const raw = mMatch[1];
    const lower = raw.toLowerCase();
    const monthNum = MONTH_NAME_MAP[lower];
    if (!monthNum) continue;

    if (lower === 'may') {
      const before = question.slice(Math.max(0, mMatch.index - 24), mMatch.index);
      const after = question.slice(mMatch.index + raw.length, mMatch.index + raw.length + 12);
      const isCapitalized = raw[0] === 'M';
      const hasDateCueBefore = /\b(?:in|during|of|from|to|through|thru|for|since|until|before|after|by)\s+$/i.test(before);
      const hasDateCueAfter = /^\s+(?:20\d{2}|\d{1,2}\b)/.test(after);
      if (!isCapitalized && !hasDateCueBefore && !hasDateCueAfter) continue;
    }

    months.add(monthNum);
  }

  const quarters = Array.from(quarterSet).sort((a, b) => a - b);
  const hasConstraint = Boolean(startDate && endDate) || months.size > 0;

  const labelParts: string[] = [];
  if (startDate && endDate) {
    labelParts.push(startDate === endDate ? startDate : `${startDate} to ${endDate}`);
  }
  if (quarters.length > 0) {
    labelParts.push(quarters.map((q) => `Q${q}`).join(', '));
  } else if (months.size > 0 && !startDate) {
    const sorted = Array.from(months).sort((a, b) => a - b);
    labelParts.push(sorted.map((m) => MONTH_SHORT[m - 1]).join(', '));
  }

  return {
    months,
    quarters,
    startDate,
    endDate,
    hasConstraint,
    label: labelParts.join(' · '),
  };
}

export function matchesDateFilter(record: YearRecord, filter: DateFilter): boolean {
  if (!filter.hasConstraint) return true;
  if (filter.startDate && filter.endDate) {
    if (!record.date) return false;
    return record.date >= filter.startDate && record.date <= filter.endDate;
  }
  if (filter.months.size > 0) {
    return record.month !== null && filter.months.has(record.month);
  }
  return true;
}

interface IndexedDoc {
  rec: YearRecord;
  tf: Map<string, number>;
  dl: number;
}

export interface Bm25Index {
  docs: IndexedDoc[];
  df: Map<string, number>;
  avgdl: number;
  totalPublic: number;
}

function addWeightedTokens(target: Map<string, number>, text: string, weight: number): number {
  const tokens = tokenize(text);
  for (const token of tokens) {
    target.set(token, (target.get(token) ?? 0) + weight);
  }
  return tokens.length * weight;
}

/**
 * Compiles a reusable inverted BM25 index over non-private records.
 * Cache this in `useMemo` per dataset version so Q&A queries avoid rebuilding it.
 */
export function buildBm25Index(allRecords: YearRecord[]): Bm25Index {
  const publicRecords = filterPublicRecords(allRecords);
  const docs: IndexedDoc[] = [];
  const df = new Map<string, number>();
  let totalLength = 0;

  for (const rec of publicRecords) {
    const tf = new Map<string, number>();
    let dl = 0;
    dl += addWeightedTokens(tf, rec.title, FIELD_WEIGHTS.title);
    dl += addWeightedTokens(tf, rec.tags.join(' '), FIELD_WEIGHTS.tags);
    dl += addWeightedTokens(tf, rec.category, FIELD_WEIGHTS.category);
    dl += addWeightedTokens(tf, rec.content, FIELD_WEIGHTS.content);
    dl += addWeightedTokens(tf, rec.sourceFile, FIELD_WEIGHTS.sourceFile);
    totalLength += dl;

    for (const term of tf.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
    docs.push({ rec, tf, dl });
  }

  const avgdl = docs.length > 0 && totalLength > 0 ? totalLength / docs.length : 1;
  return { docs, df, avgdl, totalPublic: docs.length };
}

function scoreIndexedDocs(
  query: string,
  docs: IndexedDoc[],
  dfOverride: Map<string, number> | null,
  avgdlOverride: number | null,
  options: { k1?: number; b?: number } = {}
): ScoredRecord[] {
  const k1 = options.k1 ?? BM25_K1;
  const b = options.b ?? BM25_B;
  const N = docs.length;
  if (N === 0) return [];

  const qLower = query.toLowerCase();
  const queryTerms = Array.from(new Set(tokenize(query)));

  const wantsDrain = /(drain|burnout|stress|tired|exhaust|blocker|incident|friction|bad|hard|low|worst|overload)/.test(qLower);
  const wantsWin = /(win|best|proud|achiev|highlight|peak|ship|launch|milestone|success|good|strong)/.test(qLower);
  const wantsMoney = /(spend|spent|expense|cost|budget|money|finance|₹|\$|inr|usd)/.test(qLower);
  const wantsHealth = /(health|energy|gym|sleep|workout|run|rest|wellbeing|habit)/.test(qLower);

  let df = dfOverride;
  let avgdl = avgdlOverride ?? 1;

  if (!df || avgdlOverride === null) {
    df = new Map<string, number>();
    let totalLength = 0;
    for (const doc of docs) {
      totalLength += doc.dl;
      for (const term of queryTerms) {
        if (doc.tf.has(term)) df.set(term, (df.get(term) ?? 0) + 1);
      }
    }
    avgdl = totalLength > 0 ? totalLength / N : 1;
  }

  // Precompute smoothed RSJ IDF for each unique query term
  const idfMap = new Map<string, number>();
  for (const term of queryTerms) {
    const docFreq = df.get(term) ?? 0;
    idfMap.set(term, Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5)));
  }

  const scored: ScoredRecord[] = docs.map(({ rec, tf, dl }) => {
    let bm25 = 0;
    for (const term of queryTerms) {
      const freq = tf.get(term) ?? 0;
      if (freq <= 0) continue;
      const idf = idfMap.get(term) ?? 0;
      const denom = freq + k1 * (1 - b + b * (dl / avgdl));
      bm25 += idf * ((freq * (k1 + 1)) / denom);
    }

    let intentBoost = 0;
    if (wantsDrain && rec.category === 'Friction/Drains') intentBoost += 0.8;
    if (wantsWin && rec.category === 'Goals/Milestones') intentBoost += 0.8;
    if (wantsMoney && (rec.category === 'Finance/Expense' || rec.amount !== null)) intentBoost += 0.8;
    if (wantsHealth && rec.category === 'Health/Energy') intentBoost += 0.8;

    // Gentle recency/richness tie-breaker (kept tiny so BM25 dominates ranking)
    const tieBreaker = (rec.date ? 0.05 : 0) + (rec.content.length > 40 ? 0.02 : 0);

    return {
      rec,
      bm25,
      intentBoost,
      score: bm25 + intentBoost + tieBreaker,
    };
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.bm25 - a.bm25 ||
      (b.rec.date ?? '').localeCompare(a.rec.date ?? '')
  );

  return scored;
}

/**
 * Computes field-weighted Okapi BM25 scores over the provided candidate records.
 * Exported directly so unit tests can inspect TF saturation, IDF, and length normalization.
 */
export function scoreBm25(
  query: string,
  candidates: YearRecord[],
  options: { k1?: number; b?: number } = {}
): ScoredRecord[] {
  const index = buildBm25Index(candidates);
  return scoreIndexedDocs(query, index.docs, index.df, index.avgdl, options);
}

/**
 * Queries a precompiled `Bm25Index` (cached via `useMemo`) with automatic
 * month/quarter/ISO date-range filtering and slice stats.
 */
export function queryBm25Index(
  index: Bm25Index,
  question: string,
  maxRecords = 40
): RetrievalResult {
  if (index.totalPublic === 0) {
    return { records: [], sliceSummary: '0 non-private records available.' };
  }

  const dateFilter = extractDateFilter(question);
  let candidateDocs = index.docs;
  let useFullStats = true;
  let filterNote = '';

  if (dateFilter.hasConstraint) {
    const inRange = index.docs.filter((doc) => matchesDateFilter(doc.rec, dateFilter));
    if (inRange.length > 0) {
      candidateDocs = inRange;
      useFullStats = false;
      filterNote = `Filter: ${dateFilter.label}`;
    } else {
      filterNote = `Filter: ${dateFilter.label} matched 0 records (showing closest context)`;
    }
  }

  const scored = scoreIndexedDocs(
    question,
    candidateDocs,
    useFullStats ? index.df : null,
    useFullStats ? index.avgdl : null
  );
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

  const monthNames = Array.from(monthSet).sort(
    (a, b) => MONTH_LABELS.findIndex((m) => m.startsWith(a)) - MONTH_LABELS.findIndex((m) => m.startsWith(b))
  );

  const sliceSummary = [
    `BM25 retrieved ${selected.length} of ${index.totalPublic} non-private records`,
    filterNote,
    monthNames.length ? `Months: ${monthNames.join(', ')}` : 'Months: undated',
    catSummary ? `Mix: ${catSummary}` : '',
    totalHrs > 0 ? `Hours in slice: ${Math.round(totalHrs * 10) / 10}h` : '',
    totalAmt > 0 ? `Spend in slice: ${Math.round(totalAmt * 100) / 100}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return { records: selected, sliceSummary, dateFilter };
}

/**
 * BM25-ranked evidence retriever capped at `maxRecords` (default 40),
 * strictly scoped to NON-PRIVATE records with automatic date-range filtering.
 */
export function retrieveRelevantRecords(
  question: string,
  allRecords: YearRecord[],
  maxRecords = 40
): RetrievalResult {
  return queryBm25Index(buildBm25Index(allRecords), question, maxRecords);
}
