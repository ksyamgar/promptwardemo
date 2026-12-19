import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Database,
  FileSpreadsheet,
  Lock,
  Sparkles,
  Trash2,
  Unlock,
  UploadCloud,
} from 'lucide-react';
import { parseUploadedFile } from '../../lib/parsers';
import { parsePlainOrMarkdownText } from '../../lib/parsers/txtParser';
import {
  MONTH_SHORT,
  type AppMode,
  type DataQualityReport,
  type SourceFileMeta,
  type YearRecord,
} from '../../types/records';

interface DataStudioProps {
  mode: AppMode;
  records: YearRecord[];
  files: SourceFileMeta[];
  quality: DataQualityReport;
  analyzing: boolean;
  onAddParsedBatch: (newRecords: YearRecord[], meta: SourceFileMeta) => void;
  onLoadSample: (sampleMode: AppMode) => void;
  onToggleRecordExclude: (recordId: string) => void;
  onToggleFileExclude: (fileName: string) => void;
  onDeleteAll: () => void;
  onRunAnalysis: () => void;
  onInspectRecord: (recordId: string) => void;
}

export const DataStudio: React.FC<DataStudioProps> = ({
  mode,
  records,
  files,
  quality,
  analyzing,
  onAddParsedBatch,
  onLoadSample,
  onToggleRecordExclude,
  onToggleFileExclude,
  onDeleteAll,
  onRunAnalysis,
  onInspectRecord,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [uploadStatus, setUploadStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [parsing, setParsing] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [onlyPrivate, setOnlyPrivate] = useState(false);

  const handleFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setParsing(true);
    setUploadStatus(null);
    let currentRecords = records;
    let addedTotal = 0;

    try {
      for (const file of Array.from(list)) {
        const res = await parseUploadedFile(file, currentRecords);
        onAddParsedBatch(res.records, res.meta);
        currentRecords = [...currentRecords, ...res.records];
        addedTotal += res.records.length;
      }
      setUploadStatus({
        type: 'ok',
        text: `Parsed ${addedTotal} record${addedTotal === 1 ? '' : 's'} locally. Private items are automatically locked if tagged #private or [PRIVATE].`,
      });
    } catch (err) {
      setUploadStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse file.',
      });
    } finally {
      setParsing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePasteImport = () => {
    if (!pasteText.trim()) return;
    const res = parsePlainOrMarkdownText(
      pasteText,
      `pasted_notes_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.txt`,
      'paste',
      records,
      pasteText.length,
      false
    );
    if (res.records.length === 0) {
      setUploadStatus({ type: 'err', text: 'Could not find any usable lines in pasted text.' });
      return;
    }
    onAddParsedBatch(res.records, res.meta);
    setPasteText('');
    setUploadStatus({
      type: 'ok',
      text: `Imported ${res.records.length} record${res.records.length === 1 ? '' : 's'} from pasted notes.`,
    });
  };

  const filteredRecords = records.filter((r) => {
    if (onlyPrivate && !r.excluded) return false;
    if (!filterQuery.trim()) return true;
    const q = filterQuery.toLowerCase();
    return (
      r.id.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      r.sourceFile.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q)
    );
  });

  return (
    <section aria-labelledby="studio-heading" className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 id="studio-heading" className="text-2xl sm:text-[28px] font-bold tracking-tight text-gray-100">
            Data Studio
          </h1>
          <p className="text-sm text-gray-400 mt-1 max-w-2xl">
            Upload real <code className="font-mono text-gray-300">.csv</code>,{' '}
            <code className="font-mono text-gray-300">.ics</code>,{' '}
            <code className="font-mono text-gray-300">.txt</code>,{' '}
            <code className="font-mono text-gray-300">.md</code>,{' '}
            <code className="font-mono text-gray-300">.json</code>, or text-based{' '}
            <code className="font-mono text-gray-300">.pdf</code> logs. Only non-private records are sent to Google Gemini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRunAnalysis}
            disabled={quality.nonPrivateRecords === 0 || analyzing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {analyzing ? 'Analyzing with Gemini…' : 'Analyze with Gemini'}
          </button>

          {records.length > 0 && (
            <button
              type="button"
              onClick={onDeleteAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-300 bg-rose-500/10 border border-rose-400/25 hover:bg-rose-500/20 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Delete All Data
            </button>
          )}
        </div>
      </div>

      {/* Upload + Sample Datasets + Paste Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Dropzone */}
        <div className="lg:col-span-7 darpan-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition ${
              dragging
                ? 'border-emerald-400 bg-emerald-500/10'
                : 'border-white/15 bg-white/[0.02] hover:border-sky-400/40'
            }`}
          >
            <UploadCloud className="w-9 h-9 mx-auto text-sky-400 mb-3" aria-hidden="true" />
            <h2 className="text-base font-semibold text-gray-100">
              Drop your {mode === 'team' ? 'team logs, sprint retros, or calendars' : 'journals, .ics calendars, or expense CSVs'}
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              Parsed in your browser (max 5 MB per file · 5,000 rows total)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".csv,.ics,.txt,.md,.json,.pdf"
              className="hidden"
              onChange={(e) => void handleFiles(e.target.files)}
            />
            <button
              type="button"
              disabled={parsing}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 text-gray-100 border border-white/15 hover:bg-white/15 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              {parsing ? 'Parsing files…' : 'Browse Files'}
            </button>
          </div>

          {/* Clearly Labeled Sample Input File Buttons */}
          <div className="pt-2 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-gray-400">
              <span className="font-semibold text-gray-200">Quick demo inputs:</span>{' '}
              Load Sample Input File (Demo Dataset) — runs through the real parser &amp; real Gemini API.
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onLoadSample('personal')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500/15 text-sky-200 border border-sky-400/30 hover:bg-sky-500/25 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                Load Personal 2026 Sample
              </button>
              <button
                type="button"
                onClick={() => onLoadSample('team')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 hover:bg-emerald-500/25 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                Load Team 2026 Sample
              </button>
            </div>
          </div>
        </div>

        {/* Raw Paste Box */}
        <div className="lg:col-span-5 darpan-card rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ClipboardPaste className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-gray-100">Quick Paste Notes</h2>
          </div>
          <label htmlFor="quick-paste" className="text-xs text-gray-400">
            Include ISO dates (e.g. <span className="font-mono text-gray-300">2026-03-14:</span>) for automatic timeline mapping. Add <span className="font-mono text-violet-300">#private</span> to lock a line.
          </label>
          <textarea
            id="quick-paste"
            rows={5}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={`2026-03-14: Shipped v1 prototype after late-night sprint\n2026-04-02: Personal therapy check-in #private\n2026-06-20: Team retro — cutting meetings boosted velocity`}
            className="w-full flex-1 rounded-xl bg-[#0B0D12] border border-white/10 p-3 text-xs font-mono text-gray-200 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
          <button
            type="button"
            onClick={handlePasteImport}
            disabled={!pasteText.trim()}
            className="self-end px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 text-gray-100 border border-white/15 hover:bg-white/15 disabled:opacity-40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            Add Pasted Notes
          </button>
        </div>
      </div>

      {/* Status Alert */}
      {uploadStatus && (
        <div
          role={uploadStatus.type === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-xs flex items-center gap-2 border ${
            uploadStatus.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
              : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
          }`}
        >
          {uploadStatus.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{uploadStatus.text}</span>
        </div>
      )}

      {/* Data Quality Report */}
      {records.length > 0 && (
        <div className="darpan-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-gray-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-sky-400" aria-hidden="true" />
              Automatic Data Quality Report
            </h2>
            <span className="text-[11px] text-gray-400">
              Non-private summaries are sent to Google Gemini only when you click Analyze, Ask, Challenge, or Plan.
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <StatTile label="Total Records" value={quality.totalRecords} />
            <StatTile label="AI-Eligible" value={quality.nonPrivateRecords} accent="text-emerald-300" />
            <StatTile label="Private (Locked)" value={quality.privateRecords} accent="text-violet-300" />
            <StatTile label="Missing Dates" value={quality.missingDates} accent={quality.missingDates > 0 ? 'text-amber-300' : 'text-gray-200'} />
            <StatTile label="Duplicates" value={quality.duplicates} accent={quality.duplicates > 0 ? 'text-amber-300' : 'text-gray-200'} />
          </div>

          {quality.coverageGaps.length > 0 && (
            <p className="text-xs text-amber-200/90 bg-amber-500/[0.08] border border-amber-400/20 rounded-xl px-3 py-2">
              <span className="font-semibold">Coverage gaps detected:</span>{' '}
              No records logged for {quality.coverageGaps.map((m) => MONTH_SHORT[m - 1]).join(', ')}. Darpan will explicitly mention these blind spots instead of guessing.
            </p>
          )}
        </div>
      )}

      {/* Loaded Files & Column Mapping Preview */}
      {files.length > 0 && (
        <div className="darpan-card rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-gray-100 flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            Source Files &amp; File-Level Privacy Locks ({files.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {files.map((f) => (
              <div
                key={f.name}
                className={`p-3.5 rounded-xl border flex flex-col gap-2 transition ${
                  f.excluded
                    ? 'bg-violet-500/[0.08] border-violet-400/35'
                    : 'bg-white/[0.02] border-white/[0.08]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-gray-100 truncate">
                        {f.name}
                      </span>
                      {f.isSample && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-200 border border-sky-400/30">
                          Sample Input
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-400 tabular-nums mt-0.5">
                      {f.format.toUpperCase()} · {f.rowCount} rows · {f.validDateCount} dated · {f.missingDateCount} undated
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleFileExclude(f.name)}
                    aria-pressed={f.excluded}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border shrink-0 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                      f.excluded
                        ? 'bg-violet-500/25 text-violet-100 border-violet-400/40'
                        : 'bg-white/[0.04] text-gray-300 border-white/10 hover:text-violet-200'
                    }`}
                  >
                    {f.excluded ? (
                      <>
                        <Lock className="w-3 h-3" aria-hidden="true" /> Excluded
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" aria-hidden="true" /> Included
                      </>
                    )}
                  </button>
                </div>
                {f.columnMapping && Object.keys(f.columnMapping).length > 0 && (
                  <div className="text-[10px] text-gray-400 font-mono truncate">
                    Mapped: {Object.entries(f.columnMapping).map(([k, v]) => `${k}←${v}`).join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Records Table with Per-Record Privacy Toggles */}
      {records.length > 0 && (
        <div className="darpan-card rounded-2xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-gray-100">
              Parsed Records Preview ({filteredRecords.length} of {records.length})
            </h2>
            <div className="flex items-center gap-2">
              <input
                type="search"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter by ID, title, category…"
                aria-label="Filter parsed records"
                className="px-3 py-1.5 rounded-lg bg-[#0B0D12] border border-white/10 text-xs text-gray-200 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <button
                type="button"
                aria-pressed={onlyPrivate}
                onClick={() => setOnlyPrivate((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                  onlyPrivate
                    ? 'bg-violet-500/20 border-violet-400/40 text-violet-200'
                    : 'bg-white/[0.04] border-white/10 text-gray-400 hover:text-gray-200'
                }`}
              >
                <Lock className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                Private only
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-xl border border-white/[0.08]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#1A202C] text-gray-300 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">ID</th>
                  <th className="py-2.5 px-3 font-semibold">Date</th>
                  <th className="py-2.5 px-3 font-semibold">Title</th>
                  <th className="py-2.5 px-3 font-semibold">Category</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Privacy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredRecords.slice(0, 150).map((r) => (
                  <tr
                    key={r.id}
                    className={`transition ${r.excluded ? 'bg-violet-500/[0.07] text-gray-400' : 'hover:bg-white/[0.03]'}`}
                  >
                    <td className="py-2 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectRecord(r.id)}
                        className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                      >
                        {r.id}
                      </button>
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap text-gray-300">
                      {r.date ?? <span className="text-amber-300">missing</span>}
                    </td>
                    <td className="py-2 px-3 max-w-[320px] truncate text-gray-200">
                      {r.title}
                      {r.isDuplicate && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300">
                          dup
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-gray-400">{r.category}</td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleRecordExclude(r.id)}
                        aria-pressed={r.excluded}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
                          r.excluded
                            ? 'bg-violet-500/20 text-violet-200 border-violet-400/35'
                            : 'bg-white/[0.04] text-gray-400 border-white/10 hover:text-gray-200'
                        }`}
                      >
                        {r.excluded ? (
                          <>
                            <Lock className="w-3 h-3" aria-hidden="true" /> Private
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3" aria-hidden="true" /> Shared
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};

const StatTile: React.FC<{ label: string; value: number; accent?: string }> = ({
  label,
  value,
  accent = 'text-gray-100',
}) => (
  <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08]">
    <div className="text-[11px] text-gray-400">{label}</div>
    <div className={`text-xl font-bold tabular-nums mt-0.5 ${accent}`}>{value}</div>
  </div>
);
