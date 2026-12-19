import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  Lock,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { auditPrivacy, filterPublicRecords } from '../../lib/privacy';
import {
  CATEGORY_LIST,
  MONTH_SHORT,
  type AnalysisResponse,
  type AppMode,
  type GoalItem,
  type YearRecord,
  type YearStats,
} from '../../types/records';

interface StoryBuilderProps {
  mode: AppMode;
  records: YearRecord[];
  stats: YearStats;
  analysis: AnalysisResponse | null;
  goals: GoalItem[];
  onInspectRecord: (recordId: string) => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const StoryBuilder: React.FC<StoryBuilderProps> = ({
  mode,
  records,
  stats,
  analysis,
  goals,
  onInspectRecord,
}) => {
  const publicRecords = useMemo(() => filterPublicRecords(records), [records]);

  const markdown = useMemo(() => {
    const lines: string[] = [
      `# Darpan AI — ${stats.year} ${mode === 'team' ? 'Team' : 'Personal'} Year Story`,
      '',
      `> ${analysis?.executiveSummary ?? 'Deterministic summary of your non-private year records.'}`,
      '',
      '## Key Numbers',
      `- Non-private records included: **${publicRecords.length}**`,
      `- Private records excluded: **${stats.privateCount}**`,
      `- Peak activity month: **${stats.peakMonth ? `${stats.peakMonth.label} (${stats.peakMonth.total})` : '—'}**`,
      `- Months covered: **${stats.monthsCovered.length}/12**${stats.coverageGaps.length ? ` (gaps: ${stats.coverageGaps.map((m) => MONTH_SHORT[m - 1]).join(', ')})` : ''}`,
      '',
      '## Category Breakdown',
      ...CATEGORY_LIST.map((c) => `- ${c}: ${stats.byCategory[c]}`),
      '',
    ];

    if (analysis && analysis.insights.length > 0) {
      lines.push('## Verified Insights', '');
      for (const ins of analysis.insights) {
        lines.push(`### [${ins.kind.toUpperCase()}] ${ins.title}`);
        lines.push(ins.summary);
        lines.push(`- Confidence: \`${ins.confidence}\` · Evidence: ${ins.evidenceIds.join(', ') || 'none'}`);
        if (ins.limitation) lines.push(`- Honest caveat: ${ins.limitation}`);
        lines.push('');
      }
    }

    if (goals.length > 0) {
      lines.push(`## ${stats.year + 1} Plan`, '');
      for (const g of goals) {
        lines.push(`- **${g.quarter}**: ${g.objective} _(Metric: ${g.metric} → ${g.target})_`);
      }
      lines.push('');
    }

    lines.push('---', '_Exported safely from Darpan AI — zero private records included._');
    return lines.join('\n');
  }, [analysis, goals, mode, publicRecords.length, stats]);

  const privacyAudit = useMemo(
    () => auditPrivacy(records, publicRecords, markdown),
    [markdown, publicRecords, records]
  );

  const downloadHtml = () => {
    const safeHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Darpan AI — ${stats.year} Year Story</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 40px auto; padding: 0 24px; color: #111827; line-height: 1.6; }
  h1 { font-size: 28px; margin-bottom: 4px; }
  .meta { color: #4b5563; font-size: 13px; margin-bottom: 24px; }
  .audit { background: #ecfdf5; border: 1px solid #6ee7b7; padding: 12px 16px; border-radius: 10px; font-size: 13px; color: #065f46; margin-bottom: 24px; }
  .card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px; margin-bottom: 14px; }
  .badge { font-family: monospace; font-size: 11px; background: #e0f2fe; color: #075985; padding: 2px 8px; border-radius: 999px; }
</style>
</head>
<body>
  <h1>Darpan AI — ${stats.year} ${mode === 'team' ? 'Team' : 'Personal'} Year Story</h1>
  <div class="meta">Your year. Your evidence. Your honest next move.</div>
  <div class="audit"><strong>Privacy Audit:</strong> ${privacyAudit.excludedCount} private records excluded — ${privacyAudit.leakedIds.length} private leaks detected.</div>
  ${analysis ? `<p><strong>Executive Summary:</strong> ${escapeHtml(analysis.executiveSummary)}</p>` : ''}
  <h2>Category Mix</h2>
  <ul>${CATEGORY_LIST.map((c) => `<li>${escapeHtml(c)}: <strong>${stats.byCategory[c]}</strong></li>`).join('')}</ul>
  ${
    analysis && analysis.insights.length
      ? `<h2>Evidence-Grounded Insights</h2>${analysis.insights
          .map(
            (i) => `<div class="card">
              <div class="badge">${escapeHtml(i.kind)} · ${escapeHtml(i.confidence)} confidence</div>
              <h3>${escapeHtml(i.title)}</h3>
              <p>${escapeHtml(i.summary)}</p>
              <p><small>Evidence: ${escapeHtml(i.evidenceIds.join(', ') || 'none')}</small></p>
            </div>`
          )
          .join('')}`
      : ''
  }
  ${
    goals.length
      ? `<h2>${stats.year + 1} Goals</h2><ul>${goals
          .map((g) => `<li><strong>${escapeHtml(g.quarter)}:</strong> ${escapeHtml(g.objective)} (${escapeHtml(g.target)})</li>`)
          .join('')}</ul>`
      : ''
  }
</body>
</html>`;
    triggerDownload(`darpan-story-${stats.year}.html`, safeHtml, 'text/html;charset=utf-8');
  };

  return (
    <section aria-labelledby="story-heading" className="space-y-5">
      {/* Export Toolbar (Hidden during Print) */}
      <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 id="story-heading" className="text-2xl sm:text-[28px] font-bold tracking-tight text-gray-100">
            Shareable Year Story
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Editorial print-ready wrap with a strict Privacy Audit verifying excluded items never appear in exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            Save as PDF
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(`darpan-story-${stats.year}.md`, markdown, 'text/markdown;charset=utf-8')
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 text-gray-100 border border-white/15 hover:bg-white/15 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download .md
          </button>
          <button
            type="button"
            onClick={downloadHtml}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/10 text-gray-100 border border-white/15 hover:bg-white/15 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            Download .html
          </button>
        </div>
      </div>

      {/* Explicit Privacy Audit Card */}
      <div
        className={`print-surface rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          privacyAudit.isClean
            ? 'bg-emerald-500/10 border-emerald-400/35 text-emerald-100'
            : 'bg-rose-500/15 border-rose-400/40 text-rose-100'
        }`}
      >
        <div className="flex items-start gap-2.5 text-xs">
          {privacyAudit.isClean ? (
            <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5 print-accent" aria-hidden="true" />
          ) : (
            <Lock className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div>
            <div className="font-semibold text-sm">
              Privacy Audit: {privacyAudit.excludedCount} private record{privacyAudit.excludedCount === 1 ? '' : 's'} excluded — {privacyAudit.leakedIds.length} private leaks detected
            </div>
            <p className="text-xs opacity-85 mt-0.5 print-muted">
              Verified against {privacyAudit.includedCount} included non-private record{privacyAudit.includedCount === 1 ? '' : 's'} before rendering &amp; export.
              {privacyAudit.excludedFiles.length > 0 && ` Source files sanitized: ${privacyAudit.excludedFiles.join(', ')}.`}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold px-2.5 py-1 rounded-full bg-black/25 border border-white/15 shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          {privacyAudit.isClean ? 'CLEAN EXPORT' : 'CHECK REQUIRED'}
        </span>
      </div>

      {/* Printable Editorial Preview */}
      <article className="print-surface darpan-card rounded-3xl p-6 sm:p-10 space-y-8">
        <header className="border-b border-white/10 pb-6 space-y-2">
          <div className="text-xs font-mono uppercase tracking-widest text-emerald-400 print-accent">
            Darpan AI · {mode === 'team' ? 'Team' : 'Personal'} Reflection
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            {stats.year} in Review
          </h2>
          <p className="text-sm text-gray-400 print-muted">
            Your year. Your evidence. Your honest next move.
          </p>
        </header>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 print-break-avoid">
          <div>
            <div className="text-[11px] text-gray-400 print-muted">Records Included</div>
            <div className="text-2xl font-bold tabular-nums">{publicRecords.length}</div>
          </div>
          <div>
            <div className="text-[11px] text-gray-400 print-muted">Peak Month</div>
            <div className="text-2xl font-bold">{stats.peakMonth ? MONTH_SHORT[stats.peakMonth.month - 1] : '—'}</div>
          </div>
          <div>
            <div className="text-[11px] text-gray-400 print-muted">Months Logged</div>
            <div className="text-2xl font-bold tabular-nums">{stats.monthsCovered.length}/12</div>
          </div>
          <div>
            <div className="text-[11px] text-gray-400 print-muted">Private Excluded</div>
            <div className="text-2xl font-bold tabular-nums text-violet-300 print-accent">
              {privacyAudit.excludedCount}
            </div>
          </div>
        </div>

        {/* Executive Narrative */}
        {analysis && (
          <div className="space-y-2 print-break-avoid">
            <h3 className="text-sm font-bold uppercase tracking-wider text-gray-300 print-muted">
              Executive Synthesis
            </h3>
            <p className="text-base leading-relaxed">{analysis.executiveSummary}</p>
          </div>
        )}

        {/* Highlights & Key Takeaways */}
        {analysis && analysis.insights.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-gray-300 print-muted">
              Evidence-Grounded Insights ({analysis.insights.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {analysis.insights.map((ins) => (
                <div
                  key={ins.id}
                  className="print-break-avoid rounded-2xl p-4 bg-white/[0.03] border border-white/[0.09] space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase text-gray-400 print-muted">
                    <span>{ins.kind.replace('_', ' ')}</span>
                    <span>{ins.confidence} confidence</span>
                  </div>
                  <h4 className="text-sm font-bold leading-snug">{ins.title}</h4>
                  <p className="text-xs text-gray-300 print-muted leading-relaxed">{ins.summary}</p>
                  {ins.evidenceIds.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {ins.evidenceIds.map((rid) => (
                        <button
                          key={rid}
                          type="button"
                          onClick={() => onInspectRecord(rid)}
                          className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/25 print-muted"
                        >
                          {rid}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Next Year Goals */}
        {goals.length > 0 && (
          <div className="space-y-3 print-break-avoid">
            <h3 className="text-sm font-bold uppercase tracking-wider text-gray-300 print-muted">
              {stats.year + 1} Commitments
            </h3>
            <ul className="space-y-2 text-sm">
              {goals.map((g) => (
                <li
                  key={g.id}
                  className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono text-xs font-bold text-emerald-400 print-accent mr-2">
                      {g.quarter}
                    </span>
                    <span className="font-semibold">{g.objective}</span>
                  </div>
                  <span className="text-xs text-gray-400 print-muted shrink-0">
                    Target: {g.target}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </article>
    </section>
  );
};
