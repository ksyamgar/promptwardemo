import React, { useEffect } from 'react';
import { Calendar, FileText, Lock, Tag, Unlock, X } from 'lucide-react';
import { CATEGORY_COLORS, type YearRecord } from '../../types/records';

interface EvidenceDrawerProps {
  record: YearRecord | null;
  onClose: () => void;
  onToggleExclude: (recordId: string) => void;
}

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  record,
  onClose,
  onToggleExclude,
}) => {
  useEffect(() => {
    if (!record) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  if (!record) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Evidence record ${record.id}`}
    >
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-md bg-[#12161F] border-l border-white/10 h-full shadow-2xl p-6 flex flex-col gap-5 overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30">
                {record.id}
              </span>
              {record.excluded && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-200 border border-violet-400/30">
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Private
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-gray-100 leading-snug">
              Evidence Explorer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence drawer"
            className="p-2 rounded-xl border border-white/10 text-gray-400 hover:text-gray-100 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 flex-1">
          <div className="p-4 rounded-2xl bg-[#0B0D12] border border-white/10 space-y-2">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: CATEGORY_COLORS[record.category] }}
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-gray-300">{record.category}</span>
            </div>
            <h3 className="text-base font-semibold text-gray-100">{record.title}</h3>
            <p className="text-sm text-gray-300 leading-relaxed">{record.content}</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08]">
              <dt className="text-gray-400 flex items-center gap-1 mb-1">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Date
              </dt>
              <dd className="font-mono text-gray-100 tabular-nums">
                {record.date ?? 'Missing date'}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08]">
              <dt className="text-gray-400 flex items-center gap-1 mb-1">
                <FileText className="w-3.5 h-3.5" aria-hidden="true" /> Source
              </dt>
              <dd className="font-mono text-gray-100 truncate" title={record.sourceFile}>
                {record.sourceFile}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08]">
              <dt className="text-gray-400 mb-1">Duration</dt>
              <dd className="font-mono text-gray-100 tabular-nums">
                {record.durationHours !== null ? `${record.durationHours} hrs` : '—'}
              </dd>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08]">
              <dt className="text-gray-400 mb-1">Amount</dt>
              <dd className="font-mono text-gray-100 tabular-nums">
                {record.amount !== null ? record.amount.toLocaleString() : '—'}
              </dd>
            </div>
          </dl>

          {record.tags.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs text-gray-400 flex items-center gap-1">
                <Tag className="w-3.5 h-3.5" aria-hidden="true" /> Tags
              </div>
              <div className="flex flex-wrap gap-1.5">
                {record.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-white/[0.05] text-gray-300 border border-white/10"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-gray-400">Raw Source Snippet</div>
            <pre className="p-3 rounded-xl bg-[#0B0D12] border border-white/[0.08] text-xs font-mono text-gray-300 whitespace-pre-wrap break-words leading-relaxed">
              {record.rawSnippet}
            </pre>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => onToggleExclude(record.id)}
            className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
              record.excluded
                ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30 hover:bg-emerald-500/25'
                : 'bg-violet-500/15 text-violet-200 border-violet-400/30 hover:bg-violet-500/25'
            }`}
          >
            {record.excluded ? (
              <>
                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                Unmark Private (Include in AI & Story)
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Mark Private (Exclude from AI & Story)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
