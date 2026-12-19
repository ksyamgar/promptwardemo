import type { SourceFileMeta, YearRecord } from '../../types/records';
import { parsePlainOrMarkdownText } from './txtParser';

export interface PdfTextRun {
  str: string;
  transform: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

interface PositionedRun {
  str: string;
  x: number;
  xEnd: number;
  y: number;
  width: number;
  height: number;
}

interface TextRow {
  y: number;
  top: number;
  bottom: number;
  minX: number;
  maxX: number;
  height: number;
  runs: PositionedRun[];
}

function median(values: number[]): number {
  if (values.length === 0) return 10;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function normalizeRuns(items: PdfTextRun[]): PositionedRun[] {
  const out: PositionedRun[] = [];
  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    if (!Array.isArray(item.transform) || item.transform.length < 6) continue;

    const tx = item.transform[4];
    const ty = item.transform[5];
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;

    const scaleHeight =
      Math.hypot(item.transform[2], item.transform[3]) || Math.abs(item.transform[0]) || 10;
    const height =
      typeof item.height === 'number' && item.height > 0 ? item.height : Math.max(scaleHeight, 1);
    const width =
      typeof item.width === 'number' && item.width > 0
        ? item.width
        : Math.max(item.str.length * height * 0.5, 1);

    out.push({
      str: item.str,
      x: tx,
      xEnd: tx + width,
      y: ty,
      width,
      height,
    });
  }
  return out;
}

/**
 * Groups positioned runs into visual horizontal lines using baseline Y tolerance,
 * sorted top-to-bottom (descending PDF Y) and left-to-right (ascending X).
 */
function clusterRows(runs: PositionedRun[], medianHeight: number): TextRow[] {
  if (runs.length === 0) return [];
  const yTolerance = Math.max(2, medianHeight * 0.45);
  const sorted = [...runs].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: TextRow[] = [];

  for (const run of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(run.y - last.y) <= yTolerance) {
      last.runs.push(run);
      // Keep running baseline average to stay resilient against slight drift
      last.y = (last.y * (last.runs.length - 1) + run.y) / last.runs.length;
      last.minX = Math.min(last.minX, run.x);
      last.maxX = Math.max(last.maxX, run.xEnd);
      last.height = Math.max(last.height, run.height);
      last.top = Math.max(last.top, run.y + run.height);
      last.bottom = Math.min(last.bottom, run.y);
    } else {
      rows.push({
        y: run.y,
        top: run.y + run.height,
        bottom: run.y,
        minX: run.x,
        maxX: run.xEnd,
        height: run.height,
        runs: [run],
      });
    }
  }

  for (const row of rows) {
    row.runs.sort((a, b) => a.x - b.x);
  }
  return rows;
}

/**
 * Joins adjacent runs on the same baseline, inserting a single space only when
 * the horizontal coordinate gap indicates a word boundary (preserving kerned runs).
 */
function joinRowText(runs: PositionedRun[]): string {
  if (runs.length === 0) return '';
  let text = runs[0].str.replace(/\s+/g, ' ').trimStart();

  for (let i = 1; i < runs.length; i++) {
    const prev = runs[i - 1];
    const next = runs[i];
    const nextStr = next.str.replace(/\s+/g, ' ');
    const gap = next.x - prev.xEnd;
    const minHeight = Math.min(prev.height, next.height);
    const spaceThreshold = Math.max(1.5, minHeight * 0.2);

    const needsSpace =
      gap > spaceThreshold &&
      !/\s$/.test(text) &&
      !/^[\s,.;:!?)\]}]/.test(nextStr) &&
      !/[([{]$/.test(text);

    text += needsSpace ? ` ${nextStr.trimStart()}` : nextStr;
  }

  return text.replace(/[ \t]+/g, ' ').trim();
}

/**
 * Emits lines from a single-column run set while preserving blank lines for
 * paragraph-sized vertical gaps.
 */
function emitSingleColumnLines(runs: PositionedRun[], medianHeight: number): string[] {
  const rows = clusterRows(runs, medianHeight);
  if (rows.length === 0) return [];
  const paragraphGap = Math.max(medianHeight * 2.15, 22);
  const lines: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (i > 0) {
      const verticalGap = rows[i - 1].y - row.y;
      if (verticalGap > paragraphGap && lines[lines.length - 1] !== '') {
        lines.push('');
      }
    }
    const line = joinRowText(row.runs);
    if (line) lines.push(line);
  }
  return lines;
}

interface XInterval {
  start: number;
  end: number;
}

function findColumnSplitX(runs: PositionedRun[], medianHeight: number): number | null {
  if (runs.length < 4) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  for (const r of runs) {
    if (r.x < minX) minX = r.x;
    if (r.xEnd > maxX) maxX = r.xEnd;
  }
  const span = maxX - minX;
  if (span < medianHeight * 12) return null;

  // Merge overlapping X intervals to expose clean vertical gutters
  const intervals: XInterval[] = runs
    .map((r) => ({ start: r.x, end: r.xEnd }))
    .sort((a, b) => a.start - b.start);

  const merged: XInterval[] = [intervals[0]];
  for (let i = 1; i < intervals.length; i++) {
    const last = merged[merged.length - 1];
    if (intervals[i].start <= last.end + 1) {
      last.end = Math.max(last.end, intervals[i].end);
    } else {
      merged.push(intervals[i]);
    }
  }

  const minGutterWidth = Math.max(medianHeight * 1.4, span * 0.035);
  const marginMin = minX + span * 0.18;
  const marginMax = maxX - span * 0.18;

  let bestGapWidth = 0;
  let bestSplitX: number | null = null;

  for (let i = 0; i < merged.length - 1; i++) {
    const gapStart = merged[i].end;
    const gapEnd = merged[i + 1].start;
    const gapWidth = gapEnd - gapStart;
    const midpoint = (gapStart + gapEnd) / 2;

    if (gapWidth < minGutterWidth) continue;
    if (midpoint < marginMin || midpoint > marginMax) continue;

    if (gapWidth > bestGapWidth) {
      bestGapWidth = gapWidth;
      bestSplitX = midpoint;
    }
  }

  if (bestSplitX === null) return null;

  const leftRuns = runs.filter((r) => r.xEnd <= bestSplitX);
  const rightRuns = runs.filter((r) => r.x >= bestSplitX);
  const leftRows = clusterRows(leftRuns, medianHeight);
  const rightRows = clusterRows(rightRuns, medianHeight);

  // Require multiple side-by-side rows on both sides so short 2-cell key/value rows stay intact
  if (leftRows.length < 2 || rightRows.length < 2) return null;

  const leftChars = leftRuns.reduce((sum, r) => sum + r.str.trim().length, 0);
  const rightChars = rightRuns.reduce((sum, r) => sum + r.str.trim().length, 0);
  if (leftChars < 20 || rightChars < 20) return null;

  const leftMaxY = Math.max(...leftRows.map((r) => r.top));
  const leftMinY = Math.min(...leftRows.map((r) => r.bottom));
  const rightMaxY = Math.max(...rightRows.map((r) => r.top));
  const rightMinY = Math.min(...rightRows.map((r) => r.bottom));
  const yOverlap = Math.min(leftMaxY, rightMaxY) - Math.max(leftMinY, rightMinY);
  if (yOverlap < medianHeight) return null;

  return bestSplitX;
}

/**
 * Recursively partitions a vertical block left-to-right when clean multi-column
 * X gutters exist (handles 2-column and 3+ column layouts).
 */
function extractBlockText(runs: PositionedRun[], medianHeight: number, depth = 0): string[] {
  if (runs.length === 0) return [];
  if (depth >= 4) return emitSingleColumnLines(runs, medianHeight);

  const splitX = findColumnSplitX(runs, medianHeight);
  if (splitX === null) {
    return emitSingleColumnLines(runs, medianHeight);
  }

  const leftRuns = runs.filter((r) => r.xEnd <= splitX);
  const rightRuns = runs.filter((r) => r.x >= splitX);
  const leftLines = extractBlockText(leftRuns, medianHeight, depth + 1);
  const rightLines = extractBlockText(rightRuns, medianHeight, depth + 1);

  if (leftLines.length === 0) return rightLines;
  if (rightLines.length === 0) return leftLines;
  return [...leftLines, '', ...rightLines];
}

/**
 * Reconstructs reading order, line breaks, and multi-column layouts from raw
 * `pdfjs-dist` text items using affine `transform` `(x, y)` coordinates.
 *
 * Strategy:
 *  1. Group items into baseline rows using Y tolerance.
 *  2. Split the page into vertical bands around full-width spanning elements
 *     (headers/titles/footers) and large vertical breaks so headers/footers do
 *     not obstruct column gutters.
 *  3. Recursively detect vertical column X gaps inside each band and emit
 *     columns left-to-right, top-to-bottom.
 */
export function extractPageTextWithLayout(items: PdfTextRun[]): string {
  const runs = normalizeRuns(items);
  if (runs.length === 0) return '';

  const medianHeight = median(runs.map((r) => r.height));
  const rows = clusterRows(runs, medianHeight);
  if (rows.length === 0) return '';

  const pageMinX = Math.min(...rows.map((r) => r.minX));
  const pageMaxX = Math.max(...rows.map((r) => r.maxX));
  const pageSpan = Math.max(pageMaxX - pageMinX, 1);

  // Split rows into vertical segments around spanning runs or big vertical gaps
  const bandGapThreshold = Math.max(medianHeight * 2.5, 24);
  const segments: TextRow[][] = [];
  let current: TextRow[] = [];

  const pageMidX = (pageMinX + pageMaxX) / 2;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const hasWideRun = row.runs.some((r) => r.width >= pageSpan * 0.55);
    const isCenteredHeading =
      row.runs.length === 1 &&
      row.height > medianHeight * 1.15 &&
      row.minX < pageMidX &&
      row.maxX > pageMidX;
    const prevRow = i > 0 ? rows[i - 1] : null;
    const verticalGap = prevRow ? prevRow.y - row.y : 0;

    if (hasWideRun || isCenteredHeading) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
      segments.push([row]);
      continue;
    }

    if (current.length > 0 && verticalGap > bandGapThreshold) {
      segments.push(current);
      current = [];
    }
    current.push(row);
  }
  if (current.length > 0) segments.push(current);

  const outputLines: string[] = [];
  for (let s = 0; s < segments.length; s++) {
    const segRuns = segments[s].flatMap((r) => r.runs);
    const blockLines = extractBlockText(segRuns, medianHeight);
    if (blockLines.length === 0) continue;
    if (outputLines.length > 0 && outputLines[outputLines.length - 1] !== '') {
      outputLines.push('');
    }
    outputLines.push(...blockLines);
  }

  return outputLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isPdfTextRun(item: unknown): item is PdfTextRun {
  if (typeof item !== 'object' || item === null) return false;
  if (!('str' in item) || !('transform' in item)) return false;
  return typeof item.str === 'string' && Array.isArray(item.transform);
}

export async function parsePdfFile(
  file: File,
  existingRecords: YearRecord[] = []
): Promise<{ records: YearRecord[]; meta: SourceFileMeta }> {
  const pdfjs = await import('pdfjs-dist');
  // Vite-bundled worker URL (loaded from node_modules, never committed to git)
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buffer }).promise;
  if (doc.numPages === 0) {
    throw new Error(
      'This PDF contains no pages or extractable text (it may be empty or a scanned image). Please upload a text-based PDF or paste the notes.'
    );
  }

  const pageLimit = Math.min(doc.numPages, 40);
  const chunks: string[] = [];

  for (let i = 1; i <= pageLimit; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const runs: PdfTextRun[] = [];
    for (const item of content.items) {
      if (isPdfTextRun(item)) runs.push(item);
    }
    const pageText = extractPageTextWithLayout(runs);
    if (pageText) chunks.push(pageText);
  }

  const combinedText = chunks.join('\n\n').trim();
  if (!combinedText) {
    throw new Error(
      'This PDF has no extractable text (it may be a scanned image). Please upload a text-based PDF or paste the notes.'
    );
  }

  return parsePlainOrMarkdownText(combinedText, file.name, 'pdf', existingRecords, file.size, false);
}
