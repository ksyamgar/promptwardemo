export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'insufficient';

export interface VerifiableItem {
  evidenceIds: string[];
  confidence: ConfidenceLevel;
  limitation: string;
}

export interface VerificationResult<T extends VerifiableItem> {
  item: T & { invalidIdsStripped: string[] };
  strippedCount: number;
}

/**
 * Pure server-side evidence verifier.
 * Strips fabricated/unknown record IDs and honestly downgrades confidence
 * whenever remaining valid citations are thin.
 */
export function verifyEvidenceItem<T extends VerifiableItem>(
  item: T,
  validIdSet: Set<string>,
  minForMedium = 2
): VerificationResult<T> {
  const seen = new Set<string>();
  const validIds: string[] = [];
  const invalidIdsStripped: string[] = [];

  for (const rawId of item.evidenceIds ?? []) {
    const id = String(rawId).trim();
    if (!id) continue;
    if (seen.has(id)) continue;
    seen.add(id);

    if (validIdSet.has(id)) {
      validIds.push(id);
    } else {
      invalidIdsStripped.push(id);
    }
  }

  let confidence: ConfidenceLevel = item.confidence;
  const limitationParts = [item.limitation?.trim() || ''].filter(Boolean);

  if (validIds.length === 0) {
    confidence = 'insufficient';
    limitationParts.push(
      'Evidence check: no matching non-private record IDs remained after verification; treat this strictly as a hypothesis.'
    );
  } else if (validIds.length < minForMedium && (confidence === 'high' || confidence === 'medium')) {
    confidence = 'low';
    limitationParts.push(
      `Evidence check: backed by only ${validIds.length} verified record (${validIds[0]}), so confidence was downgraded to low.`
    );
  }

  if (invalidIdsStripped.length > 0) {
    limitationParts.push(
      `Removed ${invalidIdsStripped.length} unverified citation ID(s) during server-side grounding check.`
    );
  }

  return {
    item: {
      ...item,
      evidenceIds: validIds,
      confidence,
      limitation: limitationParts.join(' '),
      invalidIdsStripped,
    },
    strippedCount: invalidIdsStripped.length,
  };
}

export function verifyRecordIdList(
  ids: string[],
  validIdSet: Set<string>
): { valid: string[]; stripped: string[] } {
  const seen = new Set<string>();
  const valid: string[] = [];
  const stripped: string[] = [];

  for (const raw of ids ?? []) {
    const id = String(raw).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (validIdSet.has(id)) valid.push(id);
    else stripped.push(id);
  }
  return { valid, stripped };
}
