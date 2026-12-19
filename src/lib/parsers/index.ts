import type { SourceFileMeta, YearRecord } from '../../types/records';
import { parseCsvText } from './csvParser';
import { parseIcsText } from './icsParser';
import { MAX_FILE_BYTES } from './normalize';
import { parsePdfFile } from './pdfParser';
import { parseJsonText, parsePlainOrMarkdownText } from './txtParser';

export async function parseUploadedFile(
  file: File,
  existingRecords: YearRecord[] = []
): Promise<{ records: YearRecord[]; meta: SourceFileMeta }> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`${file.name} exceeds the 5 MB safety limit.`);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'pdf') {
    return parsePdfFile(file, existingRecords);
  }

  const text = await file.text();
  if (!text.trim()) {
    throw new Error(`${file.name} is empty.`);
  }

  if (ext === 'csv') {
    return parseCsvText(text, file.name, existingRecords, file.size, false);
  }
  if (ext === 'ics') {
    return parseIcsText(text, file.name, existingRecords, file.size, false);
  }
  if (ext === 'json') {
    return parseJsonText(text, file.name, existingRecords, file.size, false);
  }
  if (ext === 'md') {
    return parsePlainOrMarkdownText(text, file.name, 'md', existingRecords, file.size, false);
  }
  if (ext === 'txt') {
    return parsePlainOrMarkdownText(text, file.name, 'txt', existingRecords, file.size, false);
  }

  throw new Error(`Unsupported file type ".${ext}". Supported formats: .csv, .ics, .txt, .md, .json, .pdf.`);
}
