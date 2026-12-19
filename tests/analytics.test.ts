import { describe, expect, it } from 'vitest';
import { computeDataQuality, computeYearStats } from '../src/lib/analytics/stats';
import type { YearRecord } from '../src/types/records';

function makeRec(partial: Partial<YearRecord> & { id: string }): YearRecord {
  return {
    date: '2026-03-10',
    month: 3,
    year: 2026,
    category: 'Projects/Work',
    title: 'Sample entry',
    content: 'Sample details',
    amount: null,
    durationHours: null,
    tags: [],
    sourceFile: 'test.csv',
    sourceFormat: 'csv',
    excluded: false,
    rawSnippet: 'raw',
    ...partial,
  };
}

describe('analytics', () => {
  it('computes monthly counts, coverage gaps, peak month, and excludes private records from stats', () => {
    const recs: YearRecord[] = [
      makeRec({ id: 'rec_001', date: '2026-01-05', month: 1, category: 'Health/Energy', durationHours: 2 }),
      makeRec({ id: 'rec_002', date: '2026-03-01', month: 3, category: 'Projects/Work', durationHours: 5 }),
      makeRec({ id: 'rec_003', date: '2026-03-08', month: 3, category: 'Friction/Drains', durationHours: 10, amount: 500 }),
      makeRec({ id: 'rec_004', date: '2026-03-12', month: 3, category: 'Goals/Milestones', amount: 1500 }),
      makeRec({ id: 'rec_005', date: '2026-08-09', month: 8, category: 'Finance/Expense', amount: 9999, excluded: true }),
    ];

    const stats = computeYearStats(recs, 2026);
    expect(stats.totalRecords).toBe(5);
    expect(stats.nonPrivateCount).toBe(4);
    expect(stats.privateCount).toBe(1);
    expect(stats.peakMonth?.month).toBe(3);
    expect(stats.peakMonth?.total).toBe(3);
    expect(stats.heaviestFrictionMonth?.month).toBe(3);
    expect(stats.totalAmount).toBe(2000); // private 9999 excluded
    expect(stats.totalHours).toBe(17);
    expect(stats.monthsCovered).toEqual([1, 3]);
    expect(stats.coverageGaps).toContain(8);
    expect(stats.coverageGaps.length).toBe(10);
  });

  it('computes data quality report accurately', () => {
    const recs: YearRecord[] = [
      makeRec({ id: 'rec_001', date: '2026-02-01', month: 2, isDuplicate: false }),
      makeRec({ id: 'rec_002', date: '2026-02-01', month: 2, isDuplicate: true }),
      makeRec({ id: 'rec_003', date: null, month: null, missingDate: true, excluded: true }),
    ];

    const q = computeDataQuality(recs);
    expect(q.totalRecords).toBe(3);
    expect(q.nonPrivateRecords).toBe(2);
    expect(q.privateRecords).toBe(1);
    expect(q.validDates).toBe(2);
    expect(q.missingDates).toBe(1);
    expect(q.duplicates).toBe(1);
  });
});
