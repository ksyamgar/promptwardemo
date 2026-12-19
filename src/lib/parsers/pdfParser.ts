import type { SourceFileMeta, YearRecord } from '../../types/records';
import { parsePlainOrMarkdownText } from './txtParser';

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
  const pageLimit = Math.min(doc.numPages, 40);
  const chunks: string[] = [];

  for (let i = 1; i <= pageLimit; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    for (const item of content.items) {
      if ('str' in item) {
        currentLine += item.str;
        if (item.hasEOL) {
          lines.push(currentLine.trim());
          currentLine = '';
        } else {
          currentLine += ' ';
        }
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    chunks.push(lines.filter(Boolean).join('\n'));
  }

  const combinedText = chunks.join('\n').trim();
  if (!combinedText) {
    throw new Error('This PDF has no extractable text (it may be a scanned image). Please upload a text-based PDF or paste the notes.');
  }

  return parsePlainOrMarkdownText(combinedText, file.name, 'pdf', existingRecords, file.size, false);
}
