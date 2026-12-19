import type { RecordCategory, YearRecord } from '../types/records';
import {
  detectPrivacyFlag,
  extractTags,
  normalizeDrafts,
  parseFlexibleDate,
  parseNumber,
  sanitizeText,
} from './parsers/normalize';

export const DAILY_SOURCE_FILE = 'daily-log.local';

export interface DailyEntryInput {
  date: string;
  category: RecordCategory;
  title: string;
  content: string;
  amount: string;
  durationHours: string;
  tags: string;
  excluded: boolean;
}

/**
 * Returns today's local calendar date as YYYY-MM-DD (avoiding UTC day-shift).
 */
export function getTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftIsoDay(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return [
    dt.getUTCFullYear(),
    String(dt.getUTCMonth() + 1).padStart(2, '0'),
    String(dt.getUTCDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Creates a normalized YearRecord from the Daily Log form while honoring the
 * user's explicitly selected category.
 */
export function buildDailyRecord(
  input: DailyEntryInput,
  existingRecords: YearRecord[]
): YearRecord {
  const { records } = normalizeDrafts(
    [
      {
        date: input.date,
        category: input.category,
        title: input.title,
        content: input.content || input.title,
        amount: input.amount,
        durationHours: input.durationHours,
        tags: input.tags,
        excluded: input.excluded,
        rawSnippet: `[${input.date}] ${input.category} | ${input.title}${input.content ? ` — ${input.content}` : ''}`,
      },
    ],
    DAILY_SOURCE_FILE,
    'daily',
    existingRecords
  );

  const created = records[0];
  if (!created) {
    throw new Error('Workspace record limit reached (5,000 records). Delete old entries to continue.');
  }

  // Respect the category the user explicitly clicked in the Daily Log form
  return {
    ...created,
    category: input.category,
    excluded:
      input.excluded ||
      detectPrivacyFlag(`${created.title} ${created.content}`, created.tags, false),
  };
}

/**
 * Updates an existing record in place, preserving its exact `id` so existing
 * AI citations and revision history remain intact.
 */
export function updateDailyRecord(
  existing: YearRecord,
  input: DailyEntryInput
): YearRecord {
  const title = sanitizeText(input.title, 120) || 'Untitled entry';
  const content = sanitizeText(input.content, 600) || title;
  const { iso, year, month } = parseFlexibleDate(input.date);
  const tags = extractTags(input.tags, `${title} ${content}`);
  const excluded =
    input.excluded || detectPrivacyFlag(`${title} ${content}`, tags, false);

  return {
    ...existing,
    date: iso,
    year,
    month,
    category: input.category,
    title,
    content,
    amount: parseNumber(input.amount),
    durationHours: parseNumber(input.durationHours),
    tags,
    excluded,
    missingDate: !iso,
    rawSnippet: sanitizeText(
      `[${iso ?? 'undated'}] ${input.category} | ${title}${content !== title ? ` — ${content}` : ''}`,
      420
    ),
  };
}

/**
 * Computes the current consecutive-day logging streak ending today (or
 * yesterday if the user hasn't logged yet today).
 */
export function computeDailyStreak(
  records: YearRecord[],
  todayIso = getTodayIso()
): number {
  const loggedDays = new Set<string>();
  for (const r of records) {
    if (r.date && !r.isDuplicate) {
      loggedDays.add(r.date);
    }
  }
  if (loggedDays.size === 0) return 0;

  let cursor = loggedDays.has(todayIso) ? todayIso : shiftIsoDay(todayIso, -1);
  if (!loggedDays.has(cursor)) return 0;

  let streak = 0;
  while (loggedDays.has(cursor)) {
    streak += 1;
    cursor = shiftIsoDay(cursor, -1);
  }
  return streak;
}

/**
 * Escapes a CSV cell per RFC-4180 and prefixes spreadsheet formula characters
 * (`=`, `+`, `-`, `@`, tab, CR) with `'` to prevent CSV formula injection.
 */
export function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Exports records as a clean CSV round-trip compatible with `csvParser.ts`.
 */
export function exportDailyLogCsv(records: YearRecord[]): string {
  const header = ['date', 'title', 'content', 'category', 'amount', 'hours', 'tags', 'private'];
  const rows = records.map((r) => [
    csvCell(r.date ?? ''),
    csvCell(r.title),
    csvCell(r.content),
    csvCell(r.category),
    csvCell(r.amount ?? ''),
    csvCell(r.durationHours ?? ''),
    csvCell(r.tags.join(';')),
    csvCell(r.excluded ? 'true' : 'false'),
  ]);
  return [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
}
