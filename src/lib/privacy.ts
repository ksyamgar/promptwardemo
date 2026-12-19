import type { PrivacyAuditResult, YearRecord } from '../types/records';

/**
 * Strips all private/excluded records before sending anything to Gemini
 * or rendering/exporting the Shareable Story.
 */
export function filterPublicRecords(records: YearRecord[]): YearRecord[] {
  return records.filter((r) => !r.excluded);
}

export function filterExcludedRecords(records: YearRecord[]): YearRecord[] {
  return records.filter((r) => r.excluded);
}

/**
 * Audits exported text or citation IDs to guarantee zero private records leaked.
 */
export function auditPrivacy(
  allRecords: YearRecord[],
  includedRecords: YearRecord[],
  serializedOutput = ''
): PrivacyAuditResult {
  const excluded = allRecords.filter((r) => r.excluded);
  const excludedIdSet = new Set(excluded.map((r) => r.id));
  const excludedFiles = Array.from(new Set(excluded.map((r) => r.sourceFile)));

  const leakedIds = new Set<string>();

  for (const rec of includedRecords) {
    if (excludedIdSet.has(rec.id)) {
      leakedIds.add(rec.id);
    }
  }

  if (serializedOutput) {
    for (const ex of excluded) {
      const idRe = new RegExp(`\\b${escapeRegex(ex.id)}\\b`);
      if (idRe.test(serializedOutput)) {
        leakedIds.add(ex.id);
      }
      if (ex.title.length >= 10 && serializedOutput.includes(ex.title)) {
        leakedIds.add(ex.id);
      }
    }
  }

  return {
    totalRecords: allRecords.length,
    includedCount: includedRecords.length,
    excludedCount: excluded.length,
    excludedIds: excluded.map((r) => r.id),
    excludedFiles,
    leakedIds: Array.from(leakedIds),
    isClean: leakedIds.size === 0,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
