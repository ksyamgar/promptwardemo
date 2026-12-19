import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  History,
  MessageSquareWarning,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type { ConfidenceLevel, InsightItem, InsightKind } from '../../types/records';

interface InsightCardProps {
  insight: InsightItem;
  onInspectRecord: (recordId: string) => void;
  onChallenge: (insight: InsightItem, userText: string) => Promise<void>;
}

const KIND_META: Record<
  InsightKind,
  { label: string; badgeClass: string; borderClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  highlight: {
    label: 'Highlight',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    borderClass: 'hover:border-emerald-400/40',
    icon: CheckCircle2,
  },
  pattern: {
    label: 'Pattern',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
    borderClass: 'hover:border-sky-400/40',
    icon: Sparkles,
  },
  turning_point: {
    label: 'Turning Point',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-400/30',
    borderClass: 'hover:border-blue-400/40',
    icon: TrendingUp,
  },
  blind_spot: {
    label: 'Blind Spot',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
    borderClass: 'hover:border-rose-400/40',
    icon: AlertTriangle,
  },
  limitation: {
    label: 'Data Limitation',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
    borderClass: 'hover:border-amber-400/40',
    icon: ShieldAlert,
  },
};

const CONFIDENCE_STYLE: Record<ConfidenceLevel, string> = {
  high: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
  medium: 'text-sky-300 border-sky-400/30 bg-sky-500/10',
  low: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
  insufficient: 'text-rose-300 border-rose-400/30 bg-rose-500/10',
};

export const InsightCard: React.FC<InsightCardProps> = ({
  insight,
  onInspectRecord,
  onChallenge,
}) => {
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [challengeText, setChallengeText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const submittingRef = useRef(false);

  const meta = KIND_META[insight.kind];
  const Icon = meta.icon;
  const lastRevision = insight.revisions[insight.revisions.length - 1];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (challengeText.trim().length < 4) {
      setError('Add a short sentence explaining your perspective.');
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      await onChallenge(insight, challengeText.trim());
      setChallengeText('');
      setChallengeOpen(false);
      setShowHistory(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Challenge failed. Please retry.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <article
      className={`darpan-card rounded-2xl p-5 flex flex-col gap-3.5 transition ${meta.borderClass}`}
    >
      {/* Header Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}>
            <Icon className="w-3 h-3" aria-hidden="true" />
            {meta.label}
          </span>
          <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${CONFIDENCE_STYLE[insight.confidence]}`}>
            {insight.confidence} confidence
          </span>
          {insight.version > 1 && lastRevision && (
            <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-200 border border-violet-400/30">
              <GitBranch className="w-3 h-3" aria-hidden="true" />
              v{insight.version} · {lastRevision.verdict}
            </span>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-1.5">
        <h3 className="text-base font-semibold text-gray-100 leading-snug">
          {insight.title}
        </h3>
        <p className="text-sm text-gray-300 leading-relaxed">{insight.summary}</p>
        <p className="text-xs text-gray-400 leading-relaxed">
          <span className="text-gray-300 font-medium">Why it matters:</span> {insight.whyItMatters}
        </p>
      </div>

      {/* Limitation note */}
      {insight.limitation && (
        <div className="rounded-xl px-3 py-2 bg-amber-500/[0.06] border border-amber-400/20 text-xs text-amber-200/90 leading-relaxed">
          <span className="font-semibold">Honest caveat:</span> {insight.limitation}
        </div>
      )}

      {/* Evidence Citation Pills */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="text-[11px] text-gray-400 mr-1">Evidence:</span>
        {insight.evidenceIds.length === 0 ? (
          <span className="text-[11px] text-rose-300 font-medium">
            No verified record IDs
          </span>
        ) : (
          insight.evidenceIds.map((rid) => (
            <button
              key={rid}
              type="button"
              onClick={() => onInspectRecord(rid)}
              className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25 hover:border-sky-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {rid}
            </button>
          ))
        )}
      </div>

      {/* Actions Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
        <button
          type="button"
          onClick={() => {
            setChallengeOpen((v) => !v);
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-200 hover:text-emerald-300 px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-400/30 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <MessageSquareWarning className="w-3.5 h-3.5" aria-hidden="true" />
          Challenge Conclusion
        </button>

        {insight.revisions.length > 0 && (
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] text-violet-300 hover:text-violet-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 rounded px-1.5 py-1"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            {showHistory ? 'Hide' : 'View'} revision history ({insight.revisions.length})
          </button>
        )}
      </div>

      {/* Inline Challenge Form */}
      {challengeOpen && (
        <form onSubmit={handleSubmit} className="rounded-xl p-3.5 bg-[#0E121A] border border-sky-400/25 space-y-2.5">
          <label htmlFor={`challenge-${insight.id}`} className="block text-xs font-medium text-sky-200">
            Push back or add context Gemini should re-evaluate against your records:
          </label>
          <textarea
            id={`challenge-${insight.id}`}
            rows={2}
            maxLength={1000}
            value={challengeText}
            onChange={(e) => setChallengeText(e.target.value)}
            placeholder='e.g. "March felt intense, not draining — I loved that creative sprint."'
            className="w-full rounded-lg bg-[#161B26] border border-white/10 px-3 py-2 text-xs text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
          {error && (
            <p role="alert" className="text-xs text-rose-300">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setChallengeOpen(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-gray-400 hover:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 disabled:opacity-50 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              {submitting ? 'Re-evaluating with Gemini…' : 'Submit Challenge'}
            </button>
          </div>
        </form>
      )}

      {/* Revision History Log */}
      {showHistory && insight.revisions.length > 0 && (
        <div className="rounded-xl p-3 bg-violet-500/[0.06] border border-violet-400/20 space-y-2">
          {insight.revisions.map((rev) => (
            <div key={rev.version} className="text-xs space-y-1 border-b border-white/10 last:border-b-0 pb-2 last:pb-0">
              <div className="flex items-center justify-between text-violet-200 font-medium">
                <span>v{rev.version} · {rev.verdict.toUpperCase()}</span>
                <span className="font-mono text-[10px] text-gray-400">
                  {new Date(rev.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="text-gray-300">
                <span className="text-gray-400">Your challenge:</span> “{rev.userChallenge}”
              </p>
              <p className="text-gray-300">
                <span className="text-gray-400">Gemini reasoning:</span> {rev.reasoning}
              </p>
            </div>
          ))}
        </div>
      )}
    </article>
  );
};
