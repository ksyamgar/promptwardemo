import { describe, expect, it } from 'vitest';
import { parseCsvText } from '../src/lib/parsers/csvParser';
import { parseIcsText } from '../src/lib/parsers/icsParser';
import { parseFlexibleDate } from '../src/lib/parsers/normalize';
import { parseJsonText, parsePlainOrMarkdownText } from '../src/lib/parsers/txtParser';

describe('parsers', () => {
  it('parses flexible dates including ISO, ICS, and rejects invalid dates', () => {
    expect(parseFlexibleDate('2026-03-14').iso).toBe('2026-03-14');
    expect(parseFlexibleDate('20260314T093000Z').iso).toBe('2026-03-14');
    expect(parseFlexibleDate('29/02/2026').iso).toBeNull();
    expect(parseFlexibleDate('not-a-date').iso).toBeNull();
  });

  it('parses CSV rows with column auto-mapping, duplicate detection, and privacy tags', () => {
    const csv = [
      'date,summary,notes,cost,private',
      '2026-01-10,Cloud renewal,Annual domain renewal,2400,false',
      '2026-01-10,Cloud renewal,Annual domain renewal,2400,false',
      '2026-02-15,Medical lab check,[PRIVATE] annual blood work,1800,true',
      'invalid-date,Undated note,Forgot to log date,0,false',
    ].join('\n');

    const { records, meta } = parseCsvText(csv, 'expenses.csv');
    expect(records).toHaveLength(4);
    expect(meta.duplicateCount).toBe(1);
    expect(meta.missingDateCount).toBe(1);
    expect(meta.validDateCount).toBe(3);
    expect(records[2].excluded).toBe(true);
    expect(records[0].category).toBe('Finance/Expense');
    expect(records[0].amount).toBe(2400);
  });

  it('parses Google Calendar .ics VEVENT entries and respects CLASS:PRIVATE', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'DTSTART:20260307T080000Z',
      'DTEND:20260307T110000Z',
      'SUMMARY:Hackathon Demo Prep',
      'DESCRIPTION:Polished live accessibility audit',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART:20260402T100000Z',
      'DTEND:20260402T110000Z',
      'SUMMARY:Confidential Check-in',
      'CLASS:PRIVATE',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const { records } = parseIcsText(ics, 'cal.ics');
    expect(records).toHaveLength(2);
    expect(records[0].date).toBe('2026-03-07');
    expect(records[0].durationHours).toBe(3);
    expect(records[0].excluded).toBe(false);
    expect(records[1].excluded).toBe(true);
  });

  it('parses Markdown/TXT journal notes with heading dates and #private hashtags', () => {
    const md = [
      '## 2026-05-12 — Sprint Reflection',
      '- Shipped accessible chart ring with zero regressions',
      '- 2026-05-14: Personal therapy check-in #private',
    ].join('\n');

    const { records } = parsePlainOrMarkdownText(md, 'notes.md', 'md');
    expect(records).toHaveLength(2);
    expect(records[0].date).toBe('2026-05-12');
    expect(records[1].date).toBe('2026-05-14');
    expect(records[1].excluded).toBe(true);
  });

  it('parses JSON array payloads', () => {
    const json = JSON.stringify([
      { date: '2026-06-01', title: 'Won Award', notes: 'Best UX finalist', category: 'Goals/Milestones' },
    ]);
    const { records } = parseJsonText(json, 'logs.json');
    expect(records).toHaveLength(1);
    expect(records[0].month).toBe(6);
    expect(records[0].category).toBe('Goals/Milestones');
  });
});
