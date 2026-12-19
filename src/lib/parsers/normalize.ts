import type { RecordCategory, SourceFormat, YearRecord } from '../../types/records';

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_RECORDS_TOTAL = 5000;

export function parseFlexibleDate(input: unknown): {
  iso: string | null;
  year: number | null;
  month: number | null;
} {
  if (input === null || input === undefined) {
    return { iso: null, year: null, month: null };
  }
  const raw = String(input).trim();
  if (!raw) return { iso: null, year: null, month: null };

  // ISO YYYY-MM-DD or YYYY/MM/DD or YYYY-MM-DDTHH...
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYmd(y, m, d)) {
      return {
        iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        year: y,
        month: m,
      };
    }
  }

  // ICS compact date YYYYMMDD or YYYYMMDDTHHMMSSZ
  const icsMatch = raw.match(/^(\d{4})(\d{2})(\d{2})(?:T\d{4,6}Z?)?$/);
  if (icsMatch) {
    const y = Number(icsMatch[1]);
    const m = Number(icsMatch[2]);
    const d = Number(icsMatch[3]);
    if (isValidYmd(y, m, d)) {
      return {
        iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        year: y,
        month: m,
      };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const a = Number(dmyMatch[1]);
    const b = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    // Prefer DD/MM if a > 12, otherwise standard JS or DMY
    if (a > 12 && isValidYmd(y, b, a)) {
      return {
        iso: `${y}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`,
        year: y,
        month: b,
      };
    }
    if (isValidYmd(y, a, b)) {
      return {
        iso: `${y}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`,
        year: y,
        month: a,
      };
    }
  }

  // Natural language date fallback (e.g., "March 14, 2026" or "14 Mar 2026")
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getUTCFullYear();
    const m = parsed.getUTCMonth() + 1;
    const d = parsed.getUTCDate();
    if (y >= 1990 && y <= 2100 && isValidYmd(y, m, d)) {
      return {
        iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        year: y,
        month: m,
      };
    }
  }

  return { iso: null, year: null, month: null };
}

function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() + 1 === m &&
    dt.getUTCDate() === d
  );
}

export function inferCategory(
  rawCategory: string | null | undefined,
  text: string,
  amount?: number | null
): RecordCategory {
  const combined = `${rawCategory ?? ''} ${text}`.toLowerCase();

  if (/(drain|burnout|exhaust|stress|blocked|blocker|incident|outage|delay|overdue|cancel|conflict|fatigue|sick|migraine|missed|friction|bug|regression|late night|overwhelmed)/.test(combined)) {
    return 'Friction/Drains';
  }
  if (/(expense|spent|spend|budget|invoice|cost|bill|renewal|domain|hosting|salary|rent|food|travel|₹|\$|inr|usd|finance|purchase|subscription|cloud cost|payment)/.test(combined)) {
    return 'Finance/Expense';
  }
  if (/(health|gym|run|walk|yoga|sleep|meditat|workout|energy|rest|doctor|hydration|cycling|wellness|mood: great|recharged)/.test(combined)) {
    return 'Health/Energy';
  }
  if (/(goal|milestone|launch|shipped|completed|award|promot|target|okr|won|certified|release v|finished|achieved|demo day|keynote)/.test(combined)) {
    return 'Goals/Milestones';
  }
  if (/(journal|reflect|diary|grateful|lesson|thought|feeling|felt|learned|retro|retrospective|note:|mindset|family|personal)/.test(combined)) {
    return 'Journal/Reflection';
  }
  if (typeof amount === 'number' && amount > 0) {
    return 'Finance/Expense';
  }
  return 'Projects/Work';
}

export function parseNumber(input: unknown): number | null {
  if (input === null || input === undefined || input === '') return null;
  const cleaned = String(input).replace(/[₹$,€£,\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function extractTags(input: unknown, fallbackText = ''): string[] {
  const set = new Set<string>();
  if (Array.isArray(input)) {
    for (const item of input) {
      const t = String(item).trim().toLowerCase().replace(/^#/, '');
      if (t) set.add(t);
    }
  } else if (typeof input === 'string' && input.trim()) {
    for (const part of input.split(/[,;|]/)) {
      const t = part.trim().toLowerCase().replace(/^#/, '');
      if (t) set.add(t);
    }
  }
  const hashMatches = fallbackText.match(/#([a-zA-Z0-9_-]{2,24})/g);
  if (hashMatches) {
    for (const h of hashMatches) {
      set.add(h.slice(1).toLowerCase());
    }
  }
  return Array.from(set).slice(0, 8);
}

export function detectPrivacyFlag(text: string, tags: string[], explicit?: unknown): boolean {
  if (explicit === true || explicit === 'true' || explicit === '1' || explicit === 'yes') {
    return true;
  }
  const tagSet = new Set(tags.map((t) => t.toLowerCase()));
  if (tagSet.has('private') || tagSet.has('confidential') || tagSet.has('secret') || tagSet.has('medical')) {
    return true;
  }
  if (/\[private\]|\[confidential\]/i.test(text)) {
    return true;
  }
  return false;
}

export function sanitizeText(input: unknown, maxLen = 600): string {
  return String(input ?? '')
    .replace(/\u0000/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export interface RawRecordDraft {
  date?: unknown;
  category?: unknown;
  title?: unknown;
  content?: unknown;
  amount?: unknown;
  durationHours?: unknown;
  tags?: unknown;
  excluded?: unknown;
  rawSnippet?: string;
}

export function normalizeDrafts(
  drafts: RawRecordDraft[],
  sourceFile: string,
  sourceFormat: SourceFormat,
  existingRecords: YearRecord[] = []
): {
  records: YearRecord[];
  validDateCount: number;
  missingDateCount: number;
  duplicateCount: number;
} {
  const seenKeys = new Set<string>();
  for (const r of existingRecords) {
    seenKeys.add(fingerprint(r.date, r.title, r.content));
  }

  let nextNum = getNextRecordIndex(existingRecords);
  const remainingBudget = Math.max(0, MAX_RECORDS_TOTAL - existingRecords.length);
  const capped = drafts.slice(0, remainingBudget);

  const records: YearRecord[] = [];
  let validDateCount = 0;
  let missingDateCount = 0;
  let duplicateCount = 0;

  for (const d of capped) {
    const title = sanitizeText(d.title, 120) || sanitizeText(d.content, 72) || 'Untitled entry';
    const content = sanitizeText(d.content, 600) || title;
    const rawSnippet = sanitizeText(d.rawSnippet ?? `${title} — ${content}`, 420);
    const { iso, year, month } = parseFlexibleDate(d.date);

    if (iso) validDateCount += 1;
    else missingDateCount += 1;

    const tags = extractTags(d.tags, `${title} ${content}`);
    const amount = parseNumber(d.amount);
    const category = inferCategory(
      d.category ? String(d.category) : null,
      `${title} ${content} ${tags.join(' ')}`,
      amount
    );
    const excluded = detectPrivacyFlag(`${title} ${content}`, tags, d.excluded);
    const fp = fingerprint(iso, title, content);
    const isDuplicate = seenKeys.has(fp);
    if (isDuplicate) duplicateCount += 1;
    seenKeys.add(fp);

    records.push({
      id: `rec_${String(nextNum++).padStart(3, '0')}`,
      date: iso,
      month,
      year,
      category,
      title,
      content,
      amount,
      durationHours: parseNumber(d.durationHours),
      tags,
      sourceFile,
      sourceFormat,
      excluded,
      rawSnippet,
      isDuplicate,
      missingDate: !iso,
    });
  }

  return { records, validDateCount, missingDateCount, duplicateCount };
}

function fingerprint(date: string | null, title: string, content: string): string {
  return `${date ?? 'nodate'}|${title.toLowerCase().trim()}|${content.toLowerCase().slice(0, 80).trim()}`;
}

function getNextRecordIndex(existing: YearRecord[]): number {
  let max = 0;
  for (const r of existing) {
    const m = r.id.match(/^rec_(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > max) max = n;
    }
  }
  return max + 1;
}
