import { describe, expect, it } from 'vitest';
import { parseCsvText } from '../src/lib/parsers/csvParser';
import { parseIcsText } from '../src/lib/parsers/icsParser';
import { parseFlexibleDate } from '../src/lib/parsers/normalize';
import { parseJsonText, parsePlainOrMarkdownText } from '../src/lib/parsers/txtParser';
import { extractPageTextWithLayout, type PdfTextRun } from '../src/lib/parsers/pdfParser';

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

  it('reconstructs PDF reading order, line breaks, and kerned words from transform coordinates', () => {
    const items: PdfTextRun[] = [
      // Deliberately shuffled order to verify Y descending / X ascending sort
      { str: 'Line', transform: [1, 0, 0, 1, 50, 680], width: 22, height: 10 },
      { str: 'two', transform: [1, 0, 0, 1, 78, 680], width: 18, height: 10 },
      { str: 'Hel', transform: [1, 0, 0, 1, 50, 700], width: 15, height: 10 },
      { str: 'lo', transform: [1, 0, 0, 1, 65.5, 700], width: 9, height: 10 },
      { str: 'world', transform: [1, 0, 0, 1, 80, 700], width: 26, height: 10 },
      // Blank-line paragraph break below
      { str: 'Next paragraph', transform: [1, 0, 0, 1, 50, 645], width: 70, height: 10 },
    ];

    const out = extractPageTextWithLayout(items);
    expect(out).toBe('Hello world\nLine two\n\nNext paragraph');
  });

  it('reconstructs multi-column PDF layouts without interleaving columns and preserves header/footer', () => {
    const items: PdfTextRun[] = [
      // Full-width heading
      { str: '2026 Annual Reflection Summary', transform: [1, 0, 0, 1, 60, 760], width: 320, height: 14 },
      // Left column (x = 60..235)
      { str: 'Left col line one about sprints', transform: [1, 0, 0, 1, 60, 710], width: 175, height: 10 },
      { str: 'Left col line two about energy', transform: [1, 0, 0, 1, 60, 696], width: 170, height: 10 },
      { str: 'Left col line three about wins', transform: [1, 0, 0, 1, 60, 682], width: 168, height: 10 },
      // Right column (x = 300..475)
      { str: 'Right col line one about cloud cost', transform: [1, 0, 0, 1, 300, 710], width: 175, height: 10 },
      { str: 'Right col line two about alerts', transform: [1, 0, 0, 1, 300, 696], width: 165, height: 10 },
      { str: 'Right col line three about fixes', transform: [1, 0, 0, 1, 300, 682], width: 162, height: 10 },
      // Footer centered below columns
      { str: 'Page 1', transform: [1, 0, 0, 1, 240, 40], width: 36, height: 9 },
    ];

    const out = extractPageTextWithLayout(items);
    expect(out.indexOf('2026 Annual Reflection Summary')).toBeLessThan(out.indexOf('Left col line one'));
    expect(out.indexOf('Left col line three')).toBeLessThan(out.indexOf('Right col line one'));
    expect(out.indexOf('Right col line three')).toBeLessThan(out.indexOf('Page 1'));
  });

  it('returns empty string for scanned image-only PDFs with no extractable text runs', () => {
    expect(extractPageTextWithLayout([])).toBe('');
    expect(
      extractPageTextWithLayout([{ str: '   ', transform: [1, 0, 0, 1, 50, 700], width: 10, height: 10 }])
    ).toBe('');
  });
});
