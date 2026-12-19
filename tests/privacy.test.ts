import { describe, expect, it } from 'vitest';
import { auditPrivacy, filterPublicRecords } from '../src/lib/privacy';
import { retrieveRelevantRecords } from '../src/lib/retrieval';
import type { YearRecord } from '../src/types/records';

const SAMPLE: YearRecord[] = [
  {
    id: 'rec_001',
    date: '2026-03-04',
    month: 3,
    year: 2026,
    category: 'Projects/Work',
    title: 'Hackathon sprint launch',
    content: 'Shipped prototype and won UX finalist award.',
    amount: null,
    durationHours: 10,
    tags: ['sprint'],
    sourceFile: 'work.csv',
    sourceFormat: 'csv',
    excluded: false,
    rawSnippet: 'work snippet',
  },
  {
    id: 'rec_002',
    date: '2026-03-09',
    month: 3,
    year: 2026,
    category: 'Friction/Drains',
    title: 'Private medical appointment notes',
    content: 'Confidential doctor visit details.',
    amount: 2500,
    durationHours: 1.5,
    tags: ['private', 'medical'],
    sourceFile: 'private.csv',
    sourceFormat: 'csv',
    excluded: true,
    rawSnippet: 'private snippet',
  },
];

describe('privacy & retrieval', () => {
  it('strips excluded records before Gemini calls and Q&A retrieval', () => {
    const pub = filterPublicRecords(SAMPLE);
    expect(pub.map((r) => r.id)).toEqual(['rec_001']);

    const retrieval = retrieveRelevantRecords('medical doctor march sprint', SAMPLE, 40);
    expect(retrieval.records.map((r) => r.id)).toEqual(['rec_001']);
    expect(retrieval.records.some((r) => r.excluded)).toBe(false);
  });

  it('audits clean exports and catches leaked private record IDs or titles', () => {
    const pub = filterPublicRecords(SAMPLE);
    const cleanAudit = auditPrivacy(SAMPLE, pub, '# Safe Story\nHackathon sprint launch (rec_001)');
    expect(cleanAudit.isClean).toBe(true);
    expect(cleanAudit.excludedCount).toBe(1);
    expect(cleanAudit.leakedIds).toEqual([]);

    const leakAudit = auditPrivacy(SAMPLE, pub, 'Oops leaked rec_002 here');
    expect(leakAudit.isClean).toBe(false);
    expect(leakAudit.leakedIds).toEqual(['rec_002']);
  });
});
