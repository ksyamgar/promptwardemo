import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  Edit3,
  Flame,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  CATEGORY_COLORS,
  CATEGORY_LIST,
  type AppMode,
  type RecordCategory,
  type YearRecord,
} from '../../types/records';
import {
  DAILY_SOURCE_FILE,
  computeDailyStreak,
  exportDailyLogCsv,
  getTodayIso,
  type DailyEntryInput,
} from '../../lib/dailyLog';

interface DailyLogProps {
  mode: AppMode;
  records: YearRecord[];
  analyzing: boolean;
  onAddDailyRecord: (input: DailyEntryInput) => YearRecord;
  onUpdateDailyRecord: (recordId: string, input: DailyEntryInput) => void;
  onDeleteRecord: (recordId: string) => void;
  onToggleRecordExclude: (recordId: string) => void;
  onInspectRecord: (recordId: string) => void;
  onRunAnalysis: () => void;
}

const EMPTY_FORM = (defaultCategory: RecordCategory): DailyEntryInput => ({
  date: getTodayIso(),
  category: defaultCategory,
  title: '',
  content: '',
  amount: '',
  durationHours: '',
  tags: '',
  excluded: false,
});

export const DailyLog: React.FC<DailyLogProps> = ({
  mode,
  records,
  analyzing,
  onAddDailyRecord,
  onUpdateDailyRecord,
  onDeleteRecord,
  onToggleRecordExclude,
  onInspectRecord,
  onRunAnalysis,
}) => {
  const todayIso = useMemo(() => getTodayIso(), []);
  const defaultCategory: RecordCategory = mode === 'team' ? 'Projects/Work' : 'Journal/Reflection';

  const [form, setForm] = useState<DailyEntryInput>(() => EMPTY_FORM(defaultCategory));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [scope, setScope] = useState<'daily' | 'all'>('daily');
  const [searchQuery, setSearchQuery] = useState('');

  const dailyRecords = useMemo(
    () => records.filter((r) => r.sourceFormat === 'daily' || r.sourceFile === DAILY_SOURCE_FILE),
    [records]
  );

  const streak = useMemo(() => computeDailyStreak(records, todayIso), [records, todayIso]);
  const todayCount = useMemo(
    () => records.filter((r) => r.date === todayIso).length,
    [records, todayIso]
  );
  const nonPrivateCount = useMemo(
    () => records.filter((r) => !r.excluded).length,
    [records]
  );
  const privateCount = records.length - nonPrivateCount;

  const visibleEntries = useMemo(() => {
    const base = scope === 'daily' ? dailyRecords : records;
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? base.filter(
          (r) =>
            r.title.toLowerCase().includes(q) ||
            r.content.toLowerCase().includes(q) ||
            r.category.toLowerCase().includes(q) ||
            r.tags.some((t) => t.toLowerCase().includes(q)) ||
            r.id.toLowerCase().includes(q)
        )
      : base;

    return [...filtered].sort(
      (a, b) =>
        (b.date ?? '').localeCompare(a.date ?? '') ||
        b.id.localeCompare(a.id)
    );
  }, [dailyRecords, records, scope, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setFeedback({ type: 'err', text: 'Please add a short title for your daily entry.' });
      return;
    }

    try {
      if (editingId) {
        onUpdateDailyRecord(editingId, form);
        setFeedback({
          type: 'ok',
          text: `Updated ${editingId}. Your stats and evidence links are immediately in sync.`,
        });
        setEditingId(null);
      } else {
        const created = onAddDailyRecord(form);
        setFeedback({
          type: 'ok',
          text: created.excluded
            ? `Saved private entry (${created.id}). Excluded from Gemini calls & Shareable Story.`
            : `Saved daily entry (${created.id}). Ready for analysis whenever you are.`,
        });
      }
      setForm(EMPTY_FORM(form.category));
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save entry.',
      });
    }
  };

  const handleStartEdit = (rec: YearRecord) => {
    setEditingId(rec.id);
    setFeedback(null);
    setForm({
      date: rec.date ?? todayIso,
      category: rec.category,
      title: rec.title,
      content: rec.content === rec.title ? '' : rec.content,
      amount: rec.amount !== null ? String(rec.amount) : '',
      durationHours: rec.durationHours !== null ? String(rec.durationHours) : '',
      tags: rec.tags.join(', '),
      excluded: rec.excluded,
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY_FORM(defaultCategory));
    setFeedback(null);
  };

  const handleExportCsv = () => {
    const source = scope === 'daily' ? dailyRecords : records;
    if (source.length === 0) return;
    const csv = exportDailyLogCsv(source);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `darpan-${scope === 'daily' ? 'daily-log' : 'all-records'}-${todayIso}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="daily-log-heading" className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1
            id="daily-log-heading"
            className="text-2xl sm:text-[28px] font-bold tracking-tight text-gray-100"
          >
            Daily Log
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Capture quick daily moments, spend, energy, or blockers in your private workspace — run real Gemini analysis whenever you&apos;re ready.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={analyzing || nonPrivateCount === 0}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 disabled:opacity-40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          {analyzing ? (
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          {analyzing ? 'Analyzing with Gemini…' : `Analyze My Year (${nonPrivateCount})`}
        </button>
      </div>

      {/* Deterministic Mini-Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="darpan-card rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <Flame className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-gray-400">Active Streak</div>
            <div className="text-xl font-bold text-gray-100 tabular-nums">
              {streak} day{streak === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="darpan-card rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-300">
            <CalendarDays className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-gray-400">Logged Today</div>
            <div className="text-xl font-bold text-gray-100 tabular-nums">
              {todayCount} entr{todayCount === 1 ? 'y' : 'ies'}
            </div>
          </div>
        </div>

        <div className="darpan-card rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider text-gray-400">AI-Eligible Pool</div>
            <div className="text-xl font-bold text-gray-100 tabular-nums">
              {nonPrivateCount}{' '}
              <span className="text-xs font-normal text-gray-400">
                ({privateCount} private locked)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout: Composer + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Composer Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 darpan-card rounded-2xl p-5 space-y-4 border border-white/[0.09]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-gray-100">
              {editingId ? `Edit Entry (${editingId})` : 'Add Daily Entry'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="text-xs text-gray-400 hover:text-gray-200 px-2 py-1 rounded-lg border border-white/10"
              >
                Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="daily-date" className="block text-xs font-medium text-gray-300">
                Date
              </label>
              <input
                id="daily-date"
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3 py-2 text-xs text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="daily-tags" className="block text-xs font-medium text-gray-300">
                Tags (optional)
              </label>
              <input
                id="daily-tags"
                type="text"
                maxLength={120}
                value={form.tags}
                onChange={(e) => setForm((prev) => ({ ...prev, tags: e.target.value }))}
                placeholder="sprint, sleep, focus"
                className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3 py-2 text-xs text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          </div>

          {/* Category Pills */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-gray-300">Category</span>
            <div role="group" aria-label="Entry category" className="flex flex-wrap gap-1.5">
              {CATEGORY_LIST.map((cat) => {
                const selected = form.category === cat;
                const color = CATEGORY_COLORS[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setForm((prev) => ({ ...prev, category: cat }))}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      selected
                        ? 'text-white bg-white/[0.09]'
                        : 'text-gray-400 hover:text-gray-200 bg-white/[0.02] border-white/10'
                    }`}
                    style={selected ? { borderColor: color } : undefined}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="daily-title" className="block text-xs font-medium text-gray-300">
              Headline
            </label>
            <input
              id="daily-title"
              type="text"
              required
              maxLength={120}
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder={
                mode === 'team'
                  ? 'e.g. Unblocked checkout retry bug'
                  : 'e.g. Morning 5km run & deep work block'
              }
              className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3.5 py-2.5 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="daily-content" className="block text-xs font-medium text-gray-300">
              Notes / Reflection (optional)
            </label>
            <textarea
              id="daily-content"
              rows={3}
              maxLength={600}
              value={form.content}
              onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
              placeholder="What happened, how did your energy feel, or what caused friction?"
              className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3.5 py-2.5 text-xs text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="daily-hours" className="block text-xs font-medium text-gray-300">
                Hours (optional)
              </label>
              <input
                id="daily-hours"
                type="number"
                step="0.25"
                min="0"
                max="24"
                value={form.durationHours}
                onChange={(e) => setForm((prev) => ({ ...prev, durationHours: e.target.value }))}
                placeholder="e.g. 2.5"
                className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3 py-2 text-xs text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="daily-amount" className="block text-xs font-medium text-gray-300">
                Spend / Amount (optional)
              </label>
              <input
                id="daily-amount"
                type="number"
                step="0.01"
                min="0"
                value={form.amount}
                onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
                placeholder="e.g. 450"
                className="w-full rounded-xl bg-[#0B0D12] border border-white/12 px-3 py-2 text-xs text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          </div>

          {/* Privacy Lock Toggle */}
          <button
            type="button"
            aria-pressed={form.excluded}
            onClick={() => setForm((prev) => ({ ...prev, excluded: !prev.excluded }))}
            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
              form.excluded
                ? 'bg-violet-500/15 border-violet-400/45 text-violet-200'
                : 'bg-white/[0.02] border-white/10 text-gray-300 hover:border-white/20'
            }`}
          >
            <span className="flex items-center gap-2 font-medium">
              {form.excluded ? (
                <Lock className="w-4 h-4 text-violet-300" aria-hidden="true" />
              ) : (
                <Unlock className="w-4 h-4 text-gray-400" aria-hidden="true" />
              )}
              {form.excluded
                ? 'Private — excluded from Gemini & Story'
                : 'Include in AI analysis (click to lock private)'}
            </span>
          </button>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {editingId ? 'Update Daily Entry' : 'Save Daily Entry'}
          </button>

          <div aria-live="polite" className="min-h-[18px]">
            {feedback && (
              <p
                role={feedback.type === 'err' ? 'alert' : 'status'}
                className={`rounded-xl px-3 py-2 text-xs border ${
                  feedback.type === 'err'
                    ? 'bg-rose-500/10 border-rose-400/35 text-rose-200'
                    : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                }`}
              >
                {feedback.text}
              </p>
            )}
          </div>
        </form>

        {/* Entries Timeline */}
        <div className="lg:col-span-7 darpan-card rounded-2xl p-5 space-y-4 border border-white/[0.09]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center p-0.5 rounded-full bg-[#0B0D12] border border-white/10">
              <button
                type="button"
                aria-pressed={scope === 'daily'}
                onClick={() => setScope('daily')}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                  scope === 'daily'
                    ? 'bg-emerald-400/20 text-emerald-200'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                Daily ({dailyRecords.length})
              </button>
              <button
                type="button"
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                  scope === 'all'
                    ? 'bg-emerald-400/20 text-emerald-200'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                All ({records.length})
              </button>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              <div className="relative flex-1 sm:w-48">
                <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <label htmlFor="daily-search" className="sr-only">
                  Filter logged entries
                </label>
                <input
                  id="daily-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter entries…"
                  className="w-full rounded-lg bg-[#0B0D12] border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <button
                type="button"
                disabled={(scope === 'daily' ? dailyRecords : records).length === 0}
                onClick={handleExportCsv}
                title="Export visible log scope as CSV"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-300 hover:text-emerald-300 border border-white/10 hover:border-emerald-400/35 disabled:opacity-40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">CSV</span>
              </button>
            </div>
          </div>

          {visibleEntries.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center space-y-2">
              <CalendarDays className="w-7 h-7 text-gray-500 mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-gray-300">
                {scope === 'daily' ? 'No daily entries yet.' : 'No matching records found.'}
              </p>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Log your first entry on the left — it saves automatically to your private browser workspace and feeds right into Review, Ask, Plan, and Story.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {visibleEntries.map((rec) => {
                const color = CATEGORY_COLORS[rec.category];
                return (
                  <article
                    key={rec.id}
                    className={`rounded-xl p-3.5 border transition space-y-2 ${
                      rec.excluded
                        ? 'bg-violet-500/[0.06] border-violet-400/30'
                        : 'bg-white/[0.025] border-white/[0.08] hover:border-white/15'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => onInspectRecord(rec.id)}
                            className="font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25"
                          >
                            {rec.id}
                          </button>
                          <span className="font-mono text-gray-400">
                            {rec.date ?? 'undated'}
                          </span>
                          <span
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-white/10 text-gray-300"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: color }}
                              aria-hidden="true"
                            />
                            {rec.category}
                          </span>
                          {rec.excluded && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-violet-500/20 text-violet-200 border border-violet-400/35 text-[10px]">
                              <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                              Private
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-semibold text-gray-100 leading-snug">
                          {rec.title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleRecordExclude(rec.id)}
                          aria-label={rec.excluded ? `Unmask ${rec.id}` : `Mark ${rec.id} private`}
                          title={rec.excluded ? 'Include in AI' : 'Mark private'}
                          className={`p-1.5 rounded-lg border transition ${
                            rec.excluded
                              ? 'border-violet-400/40 text-violet-200 bg-violet-500/15'
                              : 'border-white/10 text-gray-400 hover:text-violet-300'
                          }`}
                        >
                          {rec.excluded ? (
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(rec)}
                          aria-label={`Edit ${rec.id}`}
                          title="Edit entry"
                          className="p-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-sky-300 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRecord(rec.id)}
                          aria-label={`Delete ${rec.id}`}
                          title="Delete entry"
                          className="p-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-rose-300 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {rec.content && rec.content !== rec.title && (
                      <p className="text-xs text-gray-300 leading-relaxed">{rec.content}</p>
                    )}

                    {(rec.durationHours !== null || rec.amount !== null || rec.tags.length > 0) && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-400">
                        {rec.durationHours !== null && (
                          <span className="font-mono tabular-nums">{rec.durationHours}h</span>
                        )}
                        {rec.amount !== null && (
                          <span className="font-mono tabular-nums">Amt: {rec.amount}</span>
                        )}
                        {rec.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/10 text-gray-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
