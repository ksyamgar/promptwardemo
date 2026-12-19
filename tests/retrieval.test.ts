import { describe, expect, it } from 'vitest';
import {
  extractDateFilter,
  retrieveRelevantRecords,
  scoreBm25,
  stemToken,
} from '../src/lib/retrieval';
import type { YearRecord } from '../src/types/records';

function makeRec(partial: Partial<YearRecord> & { id: string }): YearRecord {
  return {
    date: '2026-03-10',
    month: 3,
    year: 2026,
    category: 'Projects/Work',
    title: 'General note',
    content: 'Routine weekly update without rare keywords.',
    amount: null,
    durationHours: null,
    tags: [],
    sourceFile: 'log.csv',
    sourceFormat: 'csv',
    excluded: false,
    rawSnippet: 'raw',
    ...partial,
  };
}

describe('BM25 retrieval & date filtering', () => {
  it('stems common English inflections deterministically without mangling short terms', () => {
    expect(stemToken('launched')).toBe(stemToken('launching'));
    expect(stemToken('launches')).toBe(stemToken('launched'));
    expect(stemToken('drained')).toBe(stemToken('draining'));
    expect(stemToken('drains')).toBe(stemToken('drained'));
    expect(stemToken('expenses')).toBe(stemToken('expense'));
    expect(stemToken('spiked')).toBe(stemToken('spikes'));
    expect(stemToken('q1')).toBe('q1');
    expect(stemToken('gym')).toBe('gym');
    expect(stemToken('ops')).toBe('ops');
  });

  it('weights rare high-IDF terms above ubiquitous terms', () => {
    const corpus: YearRecord[] = [
      makeRec({ id: 'r1', title: 'Update log', content: 'project notes from weekly sync' }),
      makeRec({ id: 'r2', title: 'Update log', content: 'project notes from weekly review' }),
      makeRec({ id: 'r3', title: 'Update log', content: 'project notes about design review' }),
      makeRec({ id: 'r4', title: 'Update log', content: 'project notes about kubernetes outage' }),
    ];

    const ranked = scoreBm25('project kubernetes', corpus);
    expect(ranked[0].rec.id).toBe('r4');
    expect(ranked[0].bm25).toBeGreaterThan(ranked[1].bm25 * 2);
  });

  it('applies term frequency saturation (10x repetition yields far less than 10x score)', () => {
    const filler = Array.from({ length: 20 }, (_, i) => `word${i}`).join(' ');
    const corpus: YearRecord[] = [
      makeRec({ id: 'once', title: 'Note', content: `burnout ${filler}` }),
      makeRec({ id: 'ten', title: 'Note', content: `${'burnout '.repeat(10)}${filler.slice(0, 60)}` }),
      makeRec({ id: 'other1', title: 'Note', content: `sprint ${filler}` }),
      makeRec({ id: 'other2', title: 'Note', content: `retro ${filler}` }),
    ];

    const ranked = scoreBm25('burnout', corpus);
    const onceScore = ranked.find((r) => r.rec.id === 'once')?.bm25 ?? 0;
    const tenScore = ranked.find((r) => r.rec.id === 'ten')?.bm25 ?? 0;
    expect(tenScore).toBeGreaterThan(onceScore);
    expect(tenScore / onceScore).toBeLessThan(3);
  });

  it('normalizes document length so concise matches outrank verbose diluted records', () => {
    const noise = Array.from({ length: 120 }, (_, i) => `filler${i}`).join(' ');
    const corpus: YearRecord[] = [
      makeRec({ id: 'short', title: 'Alert setup', content: 'Fixed cloud billing spike quickly.' }),
      makeRec({ id: 'long', title: 'Alert setup', content: `Fixed cloud billing spike quickly. ${noise}` }),
    ];

    const ranked = scoreBm25('billing spike', corpus);
    expect(ranked[0].rec.id).toBe('short');
    expect(ranked[0].bm25).toBeGreaterThan(ranked[1].bm25);
  });

  it('matches inflected queries via stemming (launching -> launched, drained -> drains)', () => {
    const corpus: YearRecord[] = [
      makeRec({ id: 'match', title: 'Beta launched', content: 'Shipped early access build to testers.' }),
      makeRec({ id: 'other', title: 'Routine sync', content: 'Standard Tuesday check-in meeting.' }),
    ];

    const result = retrieveRelevantRecords('What happened when launching beta?', corpus, 10);
    expect(result.records[0].id).toBe('match');
  });

  it('extracts quarters, month ranges, ISO date ranges, and disambiguates modal "may"', () => {
    const q1 = extractDateFilter('What drained me in Q1?');
    expect(q1.hasConstraint).toBe(true);
    expect(q1.quarters).toEqual([1]);
    expect(Array.from(q1.months).sort((a, b) => a - b)).toEqual([1, 2, 3]);

    const range = extractDateFilter('Summarize March to May wins');
    expect(Array.from(range.months).sort((a, b) => a - b)).toEqual([3, 4, 5]);

    const iso = extractDateFilter('Expenses between 2026-04-05 and 2026-04-20');
    expect(iso.startDate).toBe('2026-04-05');
    expect(iso.endDate).toBe('2026-04-20');

    const modal = extractDateFilter('What may have caused my fatigue?');
    expect(modal.hasConstraint).toBe(false);

    const monthMay = extractDateFilter('What happened in may?');
    expect(monthMay.hasConstraint).toBe(true);
    expect(Array.from(monthMay.months)).toEqual([5]);
  });

  it('strictly filters candidates to matching date range and reports honest gap fallback', () => {
    const records: YearRecord[] = [
      makeRec({ id: 'jan', date: '2026-01-12', month: 1, title: 'Q1 kickoff' }),
      makeRec({ id: 'mar', date: '2026-03-19', month: 3, title: 'Q1 demo day' }),
      makeRec({ id: 'apr_in', date: '2026-04-10', month: 4, title: 'Cloud invoice' }),
      makeRec({ id: 'apr_out', date: '2026-04-28', month: 4, title: 'Late April note' }),
      makeRec({ id: 'nov', date: '2026-11-04', month: 11, title: 'Year wrap draft' }),
    ];

    const q1Res = retrieveRelevantRecords('Tell me about Q1 progress', records, 40);
    expect(q1Res.records.map((r) => r.id).sort()).toEqual(['jan', 'mar']);
    expect(q1Res.sliceSummary).toContain('Filter: Q1');

    const isoRes = retrieveRelevantRecords('Show logs 2026-04-01 to 2026-04-15', records, 40);
    expect(isoRes.records.map((r) => r.id)).toEqual(['apr_in']);

    // Coverage-gap month still returns non-empty context with honest explanation
    const gapRes = retrieveRelevantRecords('What happened in August?', records, 40);
    expect(gapRes.records.length).toBeGreaterThan(0);
    expect(gapRes.sliceSummary).toContain('matched 0 records');
  });
});
