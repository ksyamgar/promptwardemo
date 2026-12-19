import { describe, expect, it } from 'vitest';
import {
  DAILY_SOURCE_FILE,
  buildDailyRecord,
  computeDailyStreak,
  csvCell,
  exportDailyLogCsv,
  updateDailyRecord,
} from '../src/lib/dailyLog';
import { parseCsvText } from '../src/lib/parsers/csvParser';
import type { YearRecord } from '../src/types/records';

describe('dailyLog', () => {
  it('builds normalized daily records preserving explicit category and detecting privacy tags', () => {
    const first = buildDailyRecord(
      {
        date: '2026-12-19',
        category: 'Goals/Milestones',
        title: 'Shipped daily check-in',
        content: 'Felt drained earlier but finished cleanly',
        amount: '',
        durationHours: '2.5',
        tags: 'launch, focus',
        excluded: false,
      },
      []
    );

    expect(first.id).toBe('rec_001');
    expect(first.sourceFormat).toBe('daily');
    expect(first.sourceFile).toBe(DAILY_SOURCE_FILE);
    // Explicitly chosen category stays intact even if notes contain "drained"
    expect(first.category).toBe('Goals/Milestones');
    expect(first.durationHours).toBe(2.5);
    expect(first.tags).toEqual(['launch', 'focus']);
    expect(first.excluded).toBe(false);

    const second = buildDailyRecord(
      {
        date: '2026-12-19',
        category: 'Health/Energy',
        title: 'Clinic follow-up #private',
        content: 'Routine check',
        amount: '850',
        durationHours: '1',
        tags: '',
        excluded: false,
      },
      [first]
    );

    expect(second.id).toBe('rec_002');
    expect(second.amount).toBe(850);
    expect(second.excluded).toBe(true);
  });

  it('updates an existing record in place while preserving its exact ID', () => {
    const original = buildDailyRecord(
      {
        date: '2026-12-18',
        category: 'Projects/Work',
        title: 'Initial note',
        content: 'Draft',
        amount: '',
        durationHours: '1',
        tags: 'draft',
        excluded: false,
      },
      []
    );

    const updated = updateDailyRecord(original, {
      date: '2026-12-19',
      category: 'Health/Energy',
      title: 'Updated walk',
      content: 'Evening 5km walk felt great',
      amount: '0',
      durationHours: '0.75',
      tags: 'walk, energy',
      excluded: true,
    });

    expect(updated.id).toBe(original.id);
    expect(updated.date).toBe('2026-12-19');
    expect(updated.month).toBe(12);
    expect(updated.category).toBe('Health/Energy');
    expect(updated.durationHours).toBe(0.75);
    expect(updated.excluded).toBe(true);
  });

  it('computes consecutive daily streaks accurately (today or yesterday active)', () => {
    const make = (id: string, date: string | null): YearRecord => ({
      id,
      date,
      month: date ? Number(date.slice(5, 7)) : null,
      year: date ? Number(date.slice(0, 4)) : null,
      category: 'Journal/Reflection',
      title: id,
      content: id,
      amount: null,
      durationHours: null,
      tags: [],
      sourceFile: DAILY_SOURCE_FILE,
      sourceFormat: 'daily',
      excluded: false,
      rawSnippet: id,
    });

    const records = [
      make('rec_001', '2026-12-19'),
      make('rec_002', '2026-12-18'),
      make('rec_003', '2026-12-17'),
      make('rec_004', '2026-12-15'), // gap on 16th breaks streak
      make('rec_005', null),
    ];

    expect(computeDailyStreak(records, '2026-12-19')).toBe(3);
    // Yesterday still counts as active streak if today isn't logged yet
    expect(computeDailyStreak(records.slice(1), '2026-12-19')).toBe(2);
    // Broken if neither today nor yesterday has logs
    expect(computeDailyStreak(records.slice(3), '2026-12-19')).toBe(0);
  });

  it('neutralizes CSV formula injection and round-trips cleanly through parseCsvText', () => {
    expect(csvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(csvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(csvCell('hello, "world"')).toBe('"hello, ""world"""');

    const rec = buildDailyRecord(
      {
        date: '2026-12-19',
        category: 'Finance/Expense',
        title: 'Coffee, snacks',
        content: 'Quick break during sprint',
        amount: '240',
        durationHours: '0.5',
        tags: 'break,food',
        excluded: false,
      },
      []
    );

    const csv = exportDailyLogCsv([rec]);
    const parsed = parseCsvText(csv, 'daily-export.csv');
    expect(parsed.records).toHaveLength(1);
    expect(parsed.records[0].date).toBe('2026-12-19');
    expect(parsed.records[0].title).toBe('Coffee, snacks');
    expect(parsed.records[0].amount).toBe(240);
    expect(parsed.records[0].durationHours).toBe(0.5);
  });
});
