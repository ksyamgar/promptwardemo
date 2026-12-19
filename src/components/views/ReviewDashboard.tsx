import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { MonthDotGrid } from '../calendar/MonthDotGrid';
import { MonthDonut } from '../charts/MonthDonut';
import { InsightCard } from '../insights/InsightCard';
import {
  CATEGORY_COLORS,
  CATEGORY_LIST,
  MONTH_SHORT,
  type AnalysisResponse,
  type InsightItem,
  type InsightKind,
  type YearStats,
} from '../../types/records';

interface ReviewDashboardProps {
  stats: YearStats;
  analysis: AnalysisResponse | null;
  analyzing: boolean;
  aiError: string | null;
  onRunAnalysis: () => void;
  onGoToStudio: () => void;
  onInspectRecord: (recordId: string) => void;
  onChallenge: (insight: InsightItem, userText: string) => Promise<void>;
}

const INSIGHT_FILTERS: Array<{ id: InsightKind | 'all'; label: string }> = [
  { id: 'all', label: 'All Insights' },
  { id: 'highlight', label: 'Highlights' },
  { id: 'pattern', label: 'Patterns' },
  { id: 'turning_point', label: 'Turning Points' },
  { id: 'blind_spot', label: 'Blind Spots' },
  { id: 'limitation', label: 'Data Limitations' },
];

export const ReviewDashboard: React.FC<ReviewDashboardProps> = ({
  stats,
  analysis,
  analyzing,
  aiError,
  onRunAnalysis,
  onGoToStudio,
  onInspectRecord,
  onChallenge,
}) => {
  // Default 3-month window centered around peak month (or Jan-Mar)
  const initialStart = useMemo(() => {
    const pm = stats.peakMonth?.month ?? 1;
    return Math.min(Math.max(1, pm - 1), 10);
  }, [stats.peakMonth]);

  const [windowStartMonth, setWindowStartMonth] = useState<number>(initialStart);
  const [insightFilter, setInsightFilter] = useState<InsightKind | 'all'>('all');

  const visibleMonths = [windowStartMonth, windowStartMonth + 1, windowStartMonth + 2].filter(
    (m) => m >= 1 && m <= 12
  );

  const filteredInsights = (analysis?.insights ?? []).filter(
    (i) => insightFilter === 'all' || i.kind === insightFilter
  );

  if (stats.totalRecords === 0) {
    return (
      <section className="darpan-card rounded-2xl p-10 text-center space-y-4">
        <CalendarRange className="w-10 h-10 text-sky-400 mx-auto" aria-hidden="true" />
        <h1 className="text-xl font-bold text-gray-100">No year records loaded yet</h1>
        <p className="text-sm text-gray-400 max-w-md mx-auto">
          Head to Data Studio to upload your CSV, ICS calendar, journal notes, or PDF — or try a sample dataset wired straight through the real Gemini engine.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          Open Data Studio
        </button>
      </section>
    );
  }

  const maxMonthTotal = Math.max(1, ...stats.months.map((m) => m.total));
  const turningPointMonthSet = new Set(stats.turningPoints.map((tp) => tp.month));

  return (
    <section aria-labelledby="review-heading" className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 id="review-heading" className="text-2xl sm:text-[28px] font-bold tracking-tight text-gray-100">
            {stats.year} Year Intelligence
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Deterministic stats computed first; Gemini reasoning cites only verified non-private record IDs.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={analyzing || stats.nonPrivateCount === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 disabled:opacity-45 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          {analyzing ? (
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          {analyzing
            ? 'Reasoning with Gemini…'
            : analysis
              ? 'Re-run Gemini Analysis'
              : 'Generate AI Insights'}
        </button>
      </div>

      {/* Live AI Status / Honest Error Banner */}
      <div aria-live="polite" className="space-y-2">
        {analyzing && (
          <div className="rounded-xl px-4 py-3 bg-sky-500/10 border border-sky-400/30 text-xs text-sky-200 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span>
              Sending {stats.nonPrivateCount} non-private records ({stats.privateCount} private excluded) to Google Gemini for structured evidence-grounded synthesis…
            </span>
          </div>
        )}
        {aiError && !analyzing && (
          <div
            role="alert"
            className="rounded-xl px-4 py-3 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
              <div>
                <span className="font-semibold">Gemini analysis unavailable:</span> {aiError}{' '}
                <span className="text-rose-100/80">Your real deterministic charts below remain accurate.</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onRunAnalysis}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-400/20 border border-rose-300/40 text-rose-100 hover:bg-rose-400/30 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Deterministic KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="AI-Eligible Records"
          value={String(stats.nonPrivateCount)}
          sub={`${stats.privateCount} private locked out`}
          accent="text-emerald-300"
        />
        <KpiCard
          label="Peak Activity Month"
          value={stats.peakMonth ? stats.peakMonth.label : '—'}
          sub={stats.peakMonth ? `${stats.peakMonth.total} logged entries` : 'No dated rows'}
          accent="text-sky-300"
        />
        <KpiCard
          label="Heaviest Friction"
          value={stats.heaviestFrictionMonth ? stats.heaviestFrictionMonth.label : 'None'}
          sub={
            stats.heaviestFrictionMonth
              ? `${stats.heaviestFrictionMonth.frictionCount} drain/friction record(s)`
              : '0 friction entries logged'
          }
          accent={stats.heaviestFrictionMonth ? 'text-rose-300' : 'text-gray-200'}
        />
        <KpiCard
          label="Months Covered"
          value={`${stats.monthsCovered.length}/12`}
          sub={
            stats.coverageGaps.length > 0
              ? `Gaps: ${stats.coverageGaps.map((m) => MONTH_SHORT[m - 1]).join(', ')}`
              : 'Full 12-month coverage'
          }
          accent={stats.coverageGaps.length > 0 ? 'text-amber-300' : 'text-emerald-300'}
        />
      </div>

      {/* Category Color Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-gray-300 px-1">
        {CATEGORY_LIST.map((cat) => (
          <span key={cat} className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: CATEGORY_COLORS[cat] }}
              aria-hidden="true"
            />
            <span>{cat}</span>
            <span className="font-mono text-gray-500 tabular-nums">({stats.byCategory[cat]})</span>
          </span>
        ))}
      </div>

      {/* Signature 3-Month Dot-Cluster Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {visibleMonths.map((m) => (
          <MonthDotGrid
            key={m}
            year={stats.year}
            month={m}
            stats={stats}
            onInspectRecord={onInspectRecord}
          />
        ))}
      </div>

      {/* 3 Monthly Donut Rings */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {visibleMonths.map((m) => (
          <MonthDonut key={m} monthStats={stats.months[m - 1]} />
        ))}
      </div>

      {/* 12-Month Timeline Scrubber */}
      <div className="darpan-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-gray-200 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-sky-400" aria-hidden="true" />
            12-Month Timeline Scrubber
            <span className="text-gray-400 font-normal">
              — click a month to shift the 3-month calendar window
            </span>
          </div>
          <span className="font-mono text-[11px] text-emerald-300">
            Showing {MONTH_SHORT[visibleMonths[0] - 1]}–{MONTH_SHORT[visibleMonths[visibleMonths.length - 1] - 1]}
          </span>
        </div>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5 items-end pt-2">
          {stats.months.map((m) => {
            const isInWindow = visibleMonths.includes(m.month);
            const isTP = turningPointMonthSet.has(m.month);
            const barPct = m.total > 0 ? Math.max(18, Math.round((m.total / maxMonthTotal) * 100)) : 6;
            return (
              <button
                key={m.month}
                type="button"
                onClick={() => setWindowStartMonth(Math.min(Math.max(1, m.month - 1), 10))}
                aria-label={`${m.label}: ${m.total} records${isTP ? ', turning point' : ''}`}
                className={`flex flex-col items-center gap-1.5 p-1.5 rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  isInWindow
                    ? 'bg-emerald-500/10 border-emerald-400/40'
                    : 'bg-white/[0.02] border-transparent hover:bg-white/[0.06]'
                }`}
              >
                <div className="h-12 w-full flex items-end justify-center">
                  <div
                    className={`w-full max-w-[20px] rounded-t-md transition-all ${
                      m.total === 0
                        ? 'bg-white/10'
                        : isTP
                          ? 'bg-sky-400'
                          : isInWindow
                            ? 'bg-emerald-400'
                            : 'bg-gray-500/70'
                    }`}
                    style={{ height: `${barPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-medium text-gray-300">{m.shortLabel}</span>
                <span className="text-[10px] font-mono tabular-nums text-gray-500">{m.total}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Executive Summary + Categorized Insights */}
      {analysis && (
        <div className="space-y-4">
          <div className="darpan-card rounded-2xl p-5 border-l-4 border-l-emerald-400 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Grounded Executive Summary
              </div>
              <div className="text-[11px] font-mono text-gray-400 tabular-nums">
                {analysis.model} · {analysis.analyzedRecordCount} cited pool · {analysis.excludedRecordCount} private excluded
                {analysis.strippedTotalCount > 0 && ` · ${analysis.strippedTotalCount} bad IDs stripped`}
              </div>
            </div>
            <p className="text-sm text-gray-100 leading-relaxed">{analysis.executiveSummary}</p>
          </div>

          {/* Insight Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter insights by type">
            {INSIGHT_FILTERS.map((f) => {
              const count =
                f.id === 'all'
                  ? analysis.insights.length
                  : analysis.insights.filter((i) => i.kind === f.id).length;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={insightFilter === f.id}
                  onClick={() => setInsightFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    insightFilter === f.id
                      ? 'bg-white/15 text-white border-white/25'
                      : 'bg-[#12161F] text-gray-400 border-white/[0.08] hover:text-gray-200'
                  }`}
                >
                  {f.label} <span className="font-mono text-[10px] opacity-75">({count})</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredInsights.map((ins) => (
              <InsightCard
                key={ins.id}
                insight={ins}
                onInspectRecord={onInspectRecord}
                onChallenge={onChallenge}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

const KpiCard: React.FC<{ label: string; value: string; sub: string; accent: string }> = ({
  label,
  value,
  sub,
  accent,
}) => (
  <div className="darpan-card rounded-2xl p-4 space-y-1">
    <div className="text-[11px] font-medium text-gray-400">{label}</div>
    <div className={`text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${accent}`}>
      {value}
    </div>
    <div className="text-[11px] text-gray-400 truncate">{sub}</div>
  </div>
);
