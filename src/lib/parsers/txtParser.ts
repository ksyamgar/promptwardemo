import type { SourceFileMeta, SourceFormat, YearRecord } from '../../types/records';
import { normalizeDrafts, type RawRecordDraft } from './normalize';

const INLINE_DATE_RE =
  /^(?:\[|\*\*)?(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4})(?:\]|\*\*)?\s*[:\-–—]?\s*/i;

export function parsePlainOrMarkdownText(
  text: string,
  fileName: string,
  format: SourceFormat = 'txt',
  existingRecords: YearRecord[] = [],
  sizeBytes = text.length,
  isSample = false
): { records: YearRecord[]; meta: SourceFileMeta } {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const drafts: RawRecordDraft[] = [];

  let activeDate: string | undefined;
  let activeHeading = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === '---' || line === '```') continue;

    // Heading lines like "## 2026-03-14 — Sprint Retrospective"
    if (/^#{1,3}\s+/.test(line)) {
      const heading = line.replace(/^#{1,3}\s+/, '').trim();
      const dm = heading.match(INLINE_DATE_RE);
      if (dm) {
        activeDate = dm[1];
        activeHeading = heading.slice(dm[0].length).trim();
      } else {
        activeHeading = heading;
      }
      continue;
    }

    const cleanedBullet = line.replace(/^[-*•]\s+/, '').trim();
    const dateMatch = cleanedBullet.match(INLINE_DATE_RE);
    let lineDate = activeDate;
    let body = cleanedBullet;

    if (dateMatch) {
      lineDate = dateMatch[1];
      body = cleanedBullet.slice(dateMatch[0].length).trim();
    }

    if (!body || body.length < 3) continue;

    // Extract optional amount hint like "₹2400" or "$120"
    const amountMatch = body.match(/(?:₹|INR\s*|USD\s*|\$)(\d[\d,]*(?:\.\d{1,2})?)/i);
    const titleCandidate = body.includes(':') && body.indexOf(':') < 48
      ? body.slice(0, body.indexOf(':')).trim()
      : activeHeading && !dateMatch
        ? `${activeHeading}: ${body.slice(0, 52)}`
        : body.slice(0, 68);

    drafts.push({
      date: lineDate,
      title: titleCandidate,
      content: body,
      amount: amountMatch ? amountMatch[1] : undefined,
      rawSnippet: lineDate ? `[${lineDate}] ${body}` : body,
    });
  }

  const result = normalizeDrafts(drafts, fileName, format, existingRecords);

  return {
    records: result.records,
    meta: {
      name: fileName,
      format,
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

export function parseJsonText(
  text: string,
  fileName: string,
  existingRecords: YearRecord[] = [],
  sizeBytes = text.length,
  isSample = false
): { records: YearRecord[]; meta: SourceFileMeta } {
  const parsed = JSON.parse(text) as unknown;
  let items: unknown[] = [];

  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const candidateKey = ['records', 'events', 'entries', 'items', 'data', 'logs'].find((k) =>
      Array.isArray(obj[k])
    );
    items = candidateKey ? (obj[candidateKey] as unknown[]) : [parsed];
  }

  const drafts: RawRecordDraft[] = items
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
    .map((obj) => ({
      date: obj.date ?? obj.timestamp ?? obj.createdAt ?? obj.when ?? obj.day,
      title: obj.title ?? obj.name ?? obj.summary ?? obj.event ?? obj.task,
      content: obj.content ?? obj.description ?? obj.note ?? obj.notes ?? obj.body ?? obj.title,
      category: obj.category ?? obj.type ?? obj.kind ?? obj.group,
      amount: obj.amount ?? obj.cost ?? obj.expense ?? obj.spend ?? obj.value,
      durationHours: obj.durationHours ?? obj.hours ?? obj.duration,
      tags: obj.tags ?? obj.labels,
      excluded: obj.excluded ?? obj.private ?? obj.confidential,
      rawSnippet: JSON.stringify(obj).slice(0, 380),
    }));

  const result = normalizeDrafts(drafts, fileName, 'json', existingRecords);

  return {
    records: result.records,
    meta: {
      name: fileName,
      format: 'json',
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
