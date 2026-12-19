import { describe, expect, it } from 'vitest';
import { verifyEvidenceItem, verifyRecordIdList } from '../server/validateEvidence';

describe('validateEvidence', () => {
  const validIds = new Set(['rec_001', 'rec_002', 'rec_003']);

  it('strips fabricated record IDs and keeps valid unique IDs', () => {
    const result = verifyEvidenceItem(
      {
        evidenceIds: ['rec_001', 'rec_999', 'rec_001', 'fake_id', 'rec_002'],
        confidence: 'high',
        limitation: 'Initial caveat.',
      },
      validIds,
      2
    );

    expect(result.strippedCount).toBe(2);
    expect(result.item.evidenceIds).toEqual(['rec_001', 'rec_002']);
    expect(result.item.invalidIdsStripped).toEqual(['rec_999', 'fake_id']);
    expect(result.item.confidence).toBe('high');
    expect(result.item.limitation).toContain('Removed 2 unverified citation ID');
  });

  it('downgrades confidence to low when only 1 valid citation remains', () => {
    const result = verifyEvidenceItem(
      {
        evidenceIds: ['rec_001', 'rec_777'],
        confidence: 'high',
        limitation: '',
      },
      validIds,
      2
    );

    expect(result.item.evidenceIds).toEqual(['rec_001']);
    expect(result.item.confidence).toBe('low');
    expect(result.item.limitation).toContain('downgraded to low');
  });

  it('downgrades confidence to insufficient when zero valid citations remain', () => {
    const result = verifyEvidenceItem(
      {
        evidenceIds: ['ghost_1', 'ghost_2'],
        confidence: 'medium',
        limitation: '',
      },
      validIds,
      2
    );

    expect(result.item.evidenceIds).toEqual([]);
    expect(result.item.confidence).toBe('insufficient');
    expect(result.item.limitation).toContain('no matching non-private record IDs');
  });

  it('validates planner record ID lists cleanly', () => {
    const checked = verifyRecordIdList(['rec_003', 'bad_id'], validIds);
    expect(checked.valid).toEqual(['rec_003']);
    expect(checked.stripped).toEqual(['bad_id']);
  });
});
