import type { SourceFileMeta, YearRecord } from '../../types/records';
import { normalizeDrafts, type RawRecordDraft } from './normalize';

function unfoldIcsLines(icsText: string): string[] {
  const normalized = icsText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const unfolded: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && unfolded.length > 0) {
      unfolded[unfolded.length - 1] += line.slice(1);
    } else {
      unfolded.push(line);
    }
  }
  return unfolded;
}

function unescapeIcsValue(value: string): string {
  return value
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateToMs(raw: string | undefined): number | null {
  if (!raw) return null;
  const dtMatch = raw.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?/);
  if (!dtMatch) return null;
  const y = Number(dtMatch[1]);
  const m = Number(dtMatch[2]) - 1;
  const d = Number(dtMatch[3]);
  const hh = Number(dtMatch[4] ?? 0);
  const mm = Number(dtMatch[5] ?? 0);
  const ss = Number(dtMatch[6] ?? 0);
  return Date.UTC(y, m, d, hh, mm, ss);
}

export function parseIcsText(
  icsText: string,
  fileName: string,
  existingRecords: YearRecord[] = [],
  sizeBytes = icsText.length,
  isSample = false
): { records: YearRecord[]; meta: SourceFileMeta } {
  const lines = unfoldIcsLines(icsText);
  const drafts: RawRecordDraft[] = [];

  let inEvent = false;
  let current: Record<string, string> = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (trimmed === 'END:VEVENT') {
      inEvent = false;
      const summary = unescapeIcsValue(current.SUMMARY ?? 'Calendar Event');
      const desc = unescapeIcsValue(current.DESCRIPTION ?? '');
      const loc = unescapeIcsValue(current.LOCATION ?? '');
      const cat = unescapeIcsValue(current.CATEGORIES ?? '');
      const startMs = parseIcsDateToMs(current.DTSTART);
      const endMs = parseIcsDateToMs(current.DTEND);
      let durationHours: number | null = null;
      if (startMs !== null && endMs !== null && endMs > startMs) {
        const hrs = (endMs - startMs) / (1000 * 60 * 60);
        if (hrs <= 24) durationHours = Math.round(hrs * 100) / 100;
      }

      const contentParts = [summary, desc, loc ? `Location: ${loc}` : ''].filter(Boolean);
      const classPrivacy = (current.CLASS ?? '').toUpperCase() === 'PRIVATE';

      drafts.push({
        date: current.DTSTART,
        title: summary,
        content: contentParts.join(' — '),
        category: cat || undefined,
        durationHours,
        tags: cat ? cat.split(',') : ['calendar'],
        excluded: classPrivacy,
        rawSnippet: `${current.DTSTART ?? 'no-date'} | ${summary}${desc ? ` | ${desc}` : ''}`,
      });
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const rawKey = trimmed.slice(0, colonIdx);
    const val = trimmed.slice(colonIdx + 1);
    const baseKey = rawKey.split(';')[0].toUpperCase();
    current[baseKey] = val;
  }

  const result = normalizeDrafts(drafts, fileName, 'ics', existingRecords);

  return {
    records: result.records,
    meta: {
      name: fileName,
      format: 'ics',
      sizeBytes,
      rowCount: result.records.length,
      validDateCount: result.validDateCount,
      missingDateCount: result.missingDateCount,
      duplicateCount: result.duplicateCount,
      excluded: false,
      uploadedAt: new Date().toISOString(),
      isSample,
    },
  };
}
