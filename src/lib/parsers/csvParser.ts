import Papa from 'papaparse';
import type { SourceFileMeta, YearRecord } from '../../types/records';
import { normalizeDrafts, type RawRecordDraft } from './normalize';

const COLUMN_ALIASES: Record<string, string[]> = {
  date: ['date', 'day', 'timestamp', 'created_at', 'event_date', 'when', 'month', 'dt'],
  title: ['title', 'name', 'summary', 'subject', 'event', 'task', 'item', 'activity', 'headline'],
  content: ['content', 'description', 'notes', 'note', 'details', 'body', 'reflection', 'comment', 'memo', 'reason'],
  category: ['category', 'type', 'group', 'kind', 'area', 'domain', 'pillar', 'status'],
  amount: ['amount', 'cost', 'spend', 'expense', 'price', 'value', 'inr', 'usd', 'budget', 'total'],
  durationHours: ['hours', 'duration', 'duration_hours', 'time_hours', 'hrs', 'effort'],
  tags: ['tags', 'labels', 'label', 'tag'],
  excluded: ['private', 'excluded', 'confidential', 'is_private', 'hidden'],
};

export function detectColumnMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const lowerHeaders = headers.map((h) => ({ raw: h, norm: h.trim().toLowerCase().replace(/\s+/g, '_') }));

  for (const [field, aliases] of Object.entries(COLUMN_ALIASES)) {
    const match = lowerHeaders.find((h) => aliases.includes(h.norm));
    if (match) {
      mapping[field] = match.raw;
    } else {
      const partial = lowerHeaders.find((h) => aliases.some((a) => h.norm.includes(a)));
      if (partial && !Object.values(mapping).includes(partial.raw)) {
        mapping[field] = partial.raw;
      }
    }
  }
  return mapping;
}

export function parseCsvText(
  text: string,
  fileName: string,
  existingRecords: YearRecord[] = [],
  sizeBytes = text.length,
  isSample = false
): { records: YearRecord[]; meta: SourceFileMeta } {
  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });

  const headers = parsed.meta.fields ?? [];
  const mapping = detectColumnMapping(headers);
  const rows = parsed.data ?? [];

  const drafts: RawRecordDraft[] = rows.map((row) => {
    const titleVal = mapping.title ? row[mapping.title] : undefined;
    const contentVal = mapping.content ? row[mapping.content] : undefined;
    const rawSnippet = headers
      .map((h) => (row[h] !== undefined && row[h] !== '' ? `${h}: ${String(row[h])}` : ''))
      .filter(Boolean)
      .join(' | ');

    return {
      date: mapping.date ? row[mapping.date] : undefined,
      title: titleVal ?? contentVal ?? Object.values(row)[0],
      content: contentVal ?? titleVal ?? rawSnippet,
      category: mapping.category ? row[mapping.category] : undefined,
      amount: mapping.amount ? row[mapping.amount] : undefined,
      durationHours: mapping.durationHours ? row[mapping.durationHours] : undefined,
      tags: mapping.tags ? row[mapping.tags] : undefined,
      excluded: mapping.excluded ? row[mapping.excluded] : undefined,
      rawSnippet,
    };
  });

  const result = normalizeDrafts(drafts, fileName, 'csv', existingRecords);

  return {
    records: result.records,
    meta: {
      name: fileName,
      format: 'csv',
      sizeBytes,
      rowCount: result.records.length,
      validDateCount: result.validDateCount,
      missingDateCount: result.missingDateCount,
      duplicateCount: result.duplicateCount,
      excluded: false,
      uploadedAt: new Date().toISOString(),
      detectedColumns: headers,
      columnMapping: mapping,
      isSample,
    },
  };
}
