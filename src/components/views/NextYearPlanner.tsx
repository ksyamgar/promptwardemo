import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Edit3,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { isAbortError, runPlanApi } from '../../lib/api';
import type {
  AnalysisResponse,
  AppMode,
  GoalItem,
  YearRecord,
} from '../../types/records';

interface NextYearPlannerProps {
  mode: AppMode;
  year: number;
  records: YearRecord[];
  analysis: AnalysisResponse | null;
  goals: GoalItem[];
  onSetGoals: (goals: GoalItem[]) => void;
  onInspectRecord: (recordId: string) => void;
  onGoToReview: () => void;
  onThinkingChange: (thinking: boolean) => void;
}

const QUARTERS: Array<GoalItem['quarter']> = ['Q1', 'Q2', 'Q3', 'Q4'];

export const NextYearPlanner: React.FC<NextYearPlannerProps> = ({
  mode,
  year,
  records,
  analysis,
  goals,
  onSetGoals,
  onInspectRecord,
  onGoToReview,
  onThinkingChange,
}) => {
  const [capacity, setCapacity] = useState('Sustainable pace (protect sleep & 1 keystone focus)');
  const [priorities, setPriorities] = useState('');
  const [planningNote, setPlanningNote] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftGoal, setDraftGoal] = useState<GoalItem | null>(null);
  const [addingQuarter, setAddingQuarter] = useState<GoalItem['quarter'] | null>(null);
  const [newObjective, setNewObjective] = useState('');
  const [newMetric, setNewMetric] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newFirstAction, setNewFirstAction] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inFlightRef.current = false;
    };
  }, []);

  const handleGenerate = async () => {
    if (!analysis || analysis.insights.length === 0 || inFlightRef.current) return;
    inFlightRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setGenerating(true);
    setError(null);
    onThinkingChange(true);
    try {
      const res = await runPlanApi({
        mode,
        year,
        capacity,
        priorities,
        insights: analysis.insights,
        allRecords: records,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      onSetGoals(res.goals);
      setPlanningNote(res.planningNote);
    } catch (err) {
      if (isAbortError(err)) return;
      setError(err instanceof Error ? err.message : 'Failed to generate Q1–Q4 plan.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        inFlightRef.current = false;
        setGenerating(false);
        onThinkingChange(false);
      }
    }
  };

  const toggleStatus = (goalId: string) => {
    onSetGoals(
      goals.map((g) => {
        if (g.id !== goalId) return g;
        const next: GoalItem['status'] =
          g.status === 'planned' ? 'in_progress' : g.status === 'in_progress' ? 'done' : 'planned';
        return { ...g, status: next };
      })
    );
  };

  const deleteGoal = (goalId: string) => {
    onSetGoals(goals.filter((g) => g.id !== goalId));
  };

  const saveEdit = () => {
    if (!draftGoal) return;
    onSetGoals(goals.map((g) => (g.id === draftGoal.id ? draftGoal : g)));
    setEditingId(null);
    setDraftGoal(null);
  };

  const handleAddManualGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingQuarter || !newObjective.trim()) return;
    onSetGoals([
      ...goals,
      {
        id: `goal_manual_${Date.now()}`,
        quarter: addingQuarter,
        objective: newObjective.trim(),
        why: 'User-added quarterly priority',
        metric: newMetric.trim() || 'Completion milestone',
        target: newTarget.trim() || 'Done by quarter end',
        firstAction: newFirstAction.trim() || 'Block first weekly review slot',
        linkedEvidenceIds: [],
        status: 'planned',
      },
    ]);
    setAddingQuarter(null);
    setNewObjective('');
    setNewMetric('');
    setNewTarget('');
    setNewFirstAction('');
  };

  return (
    <section aria-labelledby="plan-heading" className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 id="plan-heading" className="text-2xl sm:text-[28px] font-bold tracking-tight text-gray-100">
            {year + 1} Next-Year Planner
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Converts validated {year} insights and blind spots into editable Q1–Q4 goals linked back to proof.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={generating || !analysis || analysis.insights.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 disabled:opacity-40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
        >
          {generating ? (
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          {generating ? 'Drafting Plan with Gemini…' : `Generate ${year + 1} Plan`}
        </button>
      </div>

      {/* Controls Card */}
      <div className="darpan-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label htmlFor="plan-capacity" className="text-xs font-medium text-gray-300">
            Capacity &amp; Guardrail
          </label>
          <input
            id="plan-capacity"
            type="text"
            maxLength={400}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            className="w-full rounded-xl bg-[#0B0D12] border border-white/10 px-3.5 py-2 text-xs text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="plan-priorities" className="text-xs font-medium text-gray-300">
            Optional Top Priorities
          </label>
          <input
            id="plan-priorities"
            type="text"
            maxLength={600}
            value={priorities}
            onChange={(e) => setPriorities(e.target.value)}
            placeholder="e.g. Protect sleep, ship 1 open-source tool, tighten cloud budget"
            className="w-full rounded-xl bg-[#0B0D12] border border-white/10 px-3.5 py-2 text-xs text-gray-100 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>
      </div>

      {!analysis && (
        <div className="rounded-xl px-4 py-3 bg-amber-500/10 border border-amber-400/25 text-xs text-amber-200 flex items-center justify-between gap-3">
          <span>Run the Review analysis first so Gemini can ground Q1–Q4 goals in real evidence — or add manual goals below.</span>
          <button
            type="button"
            onClick={onGoToReview}
            className="px-3 py-1 rounded-lg bg-amber-400/20 border border-amber-300/35 text-amber-100 font-semibold shrink-0"
          >
            Go to Review
          </button>
        </div>
      )}

      <div aria-live="polite">
        {error && (
          <div role="alert" className="rounded-xl px-4 py-3 bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => void handleGenerate()}
              className="px-3 py-1 rounded-lg bg-rose-400/20 border border-rose-300/40 font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {planningNote && (
        <div className="rounded-xl px-4 py-3 bg-sky-500/10 border border-sky-400/25 text-xs text-sky-200">
          <span className="font-semibold">Pacing note:</span> {planningNote}
        </div>
      )}

      {/* Q1-Q4 Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {QUARTERS.map((q) => {
          const qGoals = goals.filter((g) => g.quarter === q);
          return (
            <div key={q} className="darpan-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                    {q} {year + 1}
                  </span>
                  <span className="text-[11px] text-gray-400 tabular-nums">
                    {qGoals.length} goal{qGoals.length === 1 ? '' : 's'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingQuarter(addingQuarter === q ? null : q)}
                  className="inline-flex items-center gap-1 text-xs text-gray-300 hover:text-emerald-300 px-2 py-1 rounded-lg border border-white/10 hover:border-emerald-400/30 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add
                </button>
              </div>

              {addingQuarter === q && (
                <form onSubmit={handleAddManualGoal} className="p-3 rounded-xl bg-[#0B0D12] border border-emerald-400/30 space-y-2">
                  <input
                    required
                    type="text"
                    value={newObjective}
                    onChange={(e) => setNewObjective(e.target.value)}
                    placeholder="Goal objective…"
                    className="w-full rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newMetric}
                      onChange={(e) => setNewMetric(e.target.value)}
                      placeholder="Metric"
                      className="rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                    <input
                      type="text"
                      value={newTarget}
                      onChange={(e) => setNewTarget(e.target.value)}
                      placeholder="Target"
                      className="rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                  <input
                    type="text"
                    value={newFirstAction}
                    onChange={(e) => setNewFirstAction(e.target.value)}
                    placeholder="Smallest Week-1 action"
                    className="w-full rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingQuarter(null)}
                      className="text-xs text-gray-400 hover:text-gray-200 px-2 py-1"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="text-xs font-semibold px-3 py-1 rounded-lg bg-emerald-400 text-[#0B0D12]"
                    >
                      Save Goal
                    </button>
                  </div>
                </form>
              )}

              {qGoals.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-white/10 text-center text-xs text-gray-500">
                  <CalendarRange className="w-4 h-4 mx-auto mb-1 opacity-60" aria-hidden="true" />
                  No goals in {q} yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {qGoals.map((g) =>
                    editingId === g.id && draftGoal ? (
                      <div key={g.id} className="p-3 rounded-xl bg-[#0B0D12] border border-sky-400/35 space-y-2">
                        <input
                          type="text"
                          value={draftGoal.objective}
                          onChange={(e) => setDraftGoal({ ...draftGoal, objective: e.target.value })}
                          className="w-full rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={draftGoal.metric}
                            onChange={(e) => setDraftGoal({ ...draftGoal, metric: e.target.value })}
                            className="rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100"
                          />
                          <input
                            type="text"
                            value={draftGoal.target}
                            onChange={(e) => setDraftGoal({ ...draftGoal, target: e.target.value })}
                            className="rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100"
                          />
                        </div>
                        <input
                          type="text"
                          value={draftGoal.firstAction}
                          onChange={(e) => setDraftGoal({ ...draftGoal, firstAction: e.target.value })}
                          className="w-full rounded-lg bg-[#161B26] border border-white/10 px-2.5 py-1.5 text-xs text-gray-100"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setDraftGoal(null);
                            }}
                            className="text-xs text-gray-400"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={saveEdit}
                            className="text-xs font-semibold px-3 py-1 rounded-lg bg-sky-400 text-[#0B0D12]"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <article
                        key={g.id}
                        className={`p-3.5 rounded-xl border space-y-2 transition ${
                          g.status === 'done'
                            ? 'bg-emerald-500/[0.08] border-emerald-400/35'
                            : 'bg-white/[0.025] border-white/[0.08]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className={`text-sm font-semibold leading-snug ${g.status === 'done' ? 'text-emerald-200 line-through' : 'text-gray-100'}`}>
                            {g.objective}
                          </h3>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => toggleStatus(g.id)}
                              title="Cycle status"
                              aria-label={`Mark "${g.objective}" status (current: ${g.status})`}
                              className={`p-1 rounded-lg border transition ${
                                g.status === 'done'
                                  ? 'border-emerald-400/40 text-emerald-300 bg-emerald-500/15'
                                  : 'border-white/10 text-gray-400 hover:text-emerald-300'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(g.id);
                                setDraftGoal(g);
                              }}
                              aria-label={`Edit "${g.objective}"`}
                              className="p-1 rounded-lg border border-white/10 text-gray-400 hover:text-sky-300"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteGoal(g.id)}
                              aria-label={`Delete "${g.objective}"`}
                              className="p-1 rounded-lg border border-white/10 text-gray-400 hover:text-rose-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <p className="text-xs text-gray-400 leading-relaxed">{g.why}</p>

                        <dl className="grid grid-cols-2 gap-2 text-[11px] bg-[#0B0D12]/60 rounded-lg p-2 border border-white/[0.06]">
                          <div>
                            <dt className="text-gray-500">Metric</dt>
                            <dd className="text-gray-200 font-medium">{g.metric}</dd>
                          </div>
                          <div>
                            <dt className="text-gray-500">Target</dt>
                            <dd className="text-emerald-300 font-medium">{g.target}</dd>
                          </div>
                        </dl>

                        <p className="text-[11px] text-sky-200/90">
                          <span className="font-semibold">First action:</span> {g.firstAction}
                        </p>

                        {g.linkedEvidenceIds.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {g.linkedEvidenceIds.map((rid) => (
                              <button
                                key={rid}
                                type="button"
                                onClick={() => onInspectRecord(rid)}
                                className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25"
                              >
                                {rid}
                              </button>
                            ))}
                          </div>
                        )}
                      </article>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
