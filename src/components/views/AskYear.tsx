import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, MessageSquareText, RefreshCw, Send, Sparkles } from 'lucide-react';
import { isAbortError, runAskApi } from '../../lib/api';
import { buildBm25Index, queryBm25Index } from '../../lib/retrieval';
import type { AppMode, AskMessage, YearRecord } from '../../types/records';

interface AskYearProps {
  mode: AppMode;
  year: number;
  records: YearRecord[];
  history: AskMessage[];
  onAddMessage: (msg: AskMessage) => void;
  onInspectRecord: (recordId: string) => void;
  onGoToStudio: () => void;
  onThinkingChange: (thinking: boolean) => void;
}

const PERSONAL_PROMPTS = [
  'Which months drained me most, and why?',
  'What habits or routines showed up during my best wins?',
  'Where did my biggest expenses spike?',
  'Which months have the thinnest evidence?',
];

const TEAM_PROMPTS = [
  'Which sprints caused the heaviest friction or burnout?',
  'What process changes visibly improved team delivery?',
  'Where did unexpected cloud or infrastructure costs happen?',
  'What are the biggest blind spots in our 2026 logs?',
];

export const AskYear: React.FC<AskYearProps> = ({
  mode,
  year,
  records,
  history,
  onAddMessage,
  onInspectRecord,
  onGoToStudio,
  onThinkingChange,
}) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightRef.current = false;
    };
  }, []);

  // Cache compiled BM25 inverted index per dataset version
  const bm25Index = useMemo(() => buildBm25Index(records), [records]);
  const nonPrivateCount = bm25Index.totalPublic;
  const starterChips = mode === 'team' ? TEAM_PROMPTS : PERSONAL_PROMPTS;

  const submitQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (q.length < 3 || nonPrivateCount === 0 || inFlightRef.current) return;

    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    onThinkingChange(true);

    try {
      const retrieval = queryBm25Index(bm25Index, q, 40);
      const res = await runAskApi({
        mode,
        year,
        question: q,
        sliceSummary: retrieval.sliceSummary,
        retrievedRecords: retrieval.records,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      onAddMessage({
        id: `ask_${Date.now()}`,
        question: q,
        answer: res.answer,
        evidenceIds: res.evidenceIds,
        invalidIdsStripped: res.invalidIdsStripped,
        confidence: res.confidence,
        limitation: res.limitation,
        retrievedCount: res.retrievedCount,
        sliceSummary: retrieval.sliceSummary,
        createdAt: res.createdAt,
        model: res.model,
      });
      setQuestion('');
    } catch (err) {
      if (isAbortError(err)) return;
      setError(err instanceof Error ? err.message : 'Failed to query Gemini. Please retry.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        inFlightRef.current = false;
        setLoading(false);
        onThinkingChange(false);
      }
    }
  };

  if (nonPrivateCount === 0) {
    return (
      <section className="darpan-card rounded-2xl p-10 text-center space-y-4">
        <MessageSquareText className="w-10 h-10 text-sky-400 mx-auto" aria-hidden="true" />
        <h1 className="text-xl font-bold text-gray-100">Upload records to Ask Your Year</h1>
        <p className="text-sm text-gray-400 max-w-md mx-auto">
          Darpan retrieves the top 40 relevant non-private records before calling Gemini — load data in Studio first.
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

  return (
    <section aria-labelledby="ask-heading" className="space-y-5">
      <div>
        <h1 id="ask-heading" className="text-2xl sm:text-[28px] font-bold tracking-tight text-gray-100">
          Ask Your Year
        </h1>
        <p className="text-sm text-gray-400 mt-1">
          BM25-ranked retrieval with date-range detection selects up to 40 non-private records and slice stats, then real Gemini answers with verified citation pills.
        </p>
      </div>

      {/* Query Composer */}
      <div className="darpan-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {starterChips.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => {
                setQuestion(chip);
                void submitQuestion(chip);
              }}
              className="text-xs px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-sky-500/15 text-gray-300 hover:text-sky-200 border border-white/10 hover:border-sky-400/35 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <label htmlFor="ask-input" className="sr-only">
            Ask a question about your {year} records
          </label>
          <input
            id="ask-input"
            type="text"
            maxLength={1000}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={`Ask about ${year} patterns, expenses, energy, or blind spots…`}
            className="flex-1 rounded-xl bg-[#0B0D12] border border-white/12 px-4 py-3 text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 3}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 disabled:opacity-40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {loading ? (
              <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4" aria-hidden="true" />
            )}
            {loading ? 'Thinking…' : 'Ask Gemini'}
          </button>
        </form>

        <div className="flex justify-between text-[11px] text-gray-500">
          <span>Private records are automatically stripped before retrieval.</span>
          <span className="font-mono tabular-nums">{question.length}/1000</span>
        </div>

        <div aria-live="polite">
          {error && (
            <div role="alert" className="rounded-xl px-4 py-3 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                {error}
              </span>
              <button
                type="button"
                onClick={() => void submitQuestion(question)}
                className="px-2.5 py-1 rounded-lg bg-rose-400/20 border border-rose-300/40 text-rose-100 text-xs font-semibold shrink-0"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Q&A History */}
      <div className="space-y-4">
        {history.length === 0 ? (
          <div className="darpan-card rounded-2xl p-8 text-center text-sm text-gray-400">
            <Sparkles className="w-6 h-6 text-sky-400/70 mx-auto mb-2" aria-hidden="true" />
            Pick a starter question above or ask anything specific about your year.
          </div>
        ) : (
          history.map((msg) => (
            <article key={msg.id} className="darpan-card rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-sm font-semibold text-emerald-300">“{msg.question}”</h2>
                <span className="font-mono text-[10px] text-gray-400">
                  {msg.confidence} confidence · {msg.retrievedCount} retrieved
                </span>
              </div>
              <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-line">
                {msg.answer}
              </p>
              <div className="text-[11px] text-gray-400 bg-white/[0.03] border border-white/[0.07] rounded-xl px-3 py-2">
                <span className="font-semibold text-gray-300">Retrieval slice:</span> {msg.sliceSummary}
              </div>
              {msg.limitation && (
                <p className="text-xs text-amber-200/90 bg-amber-500/[0.07] border border-amber-400/20 rounded-xl px-3 py-2">
                  <span className="font-semibold">Honest caveat:</span> {msg.limitation}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-gray-400 mr-1">Verified Citations:</span>
                {msg.evidenceIds.length === 0 ? (
                  <span className="text-[11px] text-rose-300">No verified record IDs</span>
                ) : (
                  msg.evidenceIds.map((rid) => (
                    <button
                      key={rid}
                      type="button"
                      onClick={() => onInspectRecord(rid)}
                      className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      {rid}
                    </button>
                  ))
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
};
