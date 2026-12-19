import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { EvidenceDrawer } from './components/insights/EvidenceDrawer';
import { NavHeader } from './components/layout/NavHeader';
import { MitraMascot } from './components/mascot/MitraMascot';
import { DataStudio } from './components/views/DataStudio';
import { LandingPage } from './components/views/LandingPage';
import {
  ApiError,
  getSessionMe,
  isAbortError,
  logoutApi,
  runAnalyzeApi,
  runChallengeApi,
  type AuthUser,
} from './lib/api';
import { buildMonthSummaryLines, computeDataQuality, computeYearStats } from './lib/analytics/stats';
import {
  DAILY_SOURCE_FILE,
  buildDailyRecord,
  updateDailyRecord,
  type DailyEntryInput,
} from './lib/dailyLog';
import { loadPersonalSampleDataset, loadTeamSampleDataset } from './lib/sampleData';
import { clearWorkspace, loadWorkspace, saveWorkspace } from './lib/storage';
import type {
  AnalysisResponse,
  AppMode,
  AppTab,
  AskMessage,
  GoalItem,
  InsightItem,
  MitraMood,
  SourceFileMeta,
  YearRecord,
} from './types/records';

// Code-split auth gate and heavy workspace views so LandingPage renders instantaneously
const AuthGate = lazy(() =>
  import('./components/auth/AuthGate').then((m) => ({ default: m.AuthGate }))
);
const DailyLog = lazy(() =>
  import('./components/views/DailyLog').then((m) => ({ default: m.DailyLog }))
);
const ReviewDashboard = lazy(() =>
  import('./components/views/ReviewDashboard').then((m) => ({ default: m.ReviewDashboard }))
);
const AskYear = lazy(() =>
  import('./components/views/AskYear').then((m) => ({ default: m.AskYear }))
);
const NextYearPlanner = lazy(() =>
  import('./components/views/NextYearPlanner').then((m) => ({ default: m.NextYearPlanner }))
);
const StoryBuilder = lazy(() =>
  import('./components/views/StoryBuilder').then((m) => ({ default: m.StoryBuilder }))
);

const TAB_TO_PATH: Record<AppTab, string> = {
  upload: '/upload',
  log: '/log',
  dashboard: '/dashboard',
  ask: '/ask',
  plan: '/plan',
  story: '/story',
};

function pathToTab(pathname: string): AppTab {
  if (pathname.startsWith('/log')) return 'log';
  if (pathname.startsWith('/dashboard')) return 'dashboard';
  if (pathname.startsWith('/ask')) return 'ask';
  if (pathname.startsWith('/plan')) return 'plan';
  if (pathname.startsWith('/story')) return 'story';
  return 'upload';
}

const ViewLoadingFallback: React.FC = () => (
  <div
    role="status"
    aria-live="polite"
    className="darpan-card rounded-2xl p-10 text-center text-sm text-gray-400"
  >
    Loading view…
  </div>
);

export const App: React.FC = () => {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [guestView, setGuestView] = useState<'landing' | 'login' | 'register'>('landing');

  const [mode, setMode] = useState<AppMode>('personal');
  const [activeTab, setActiveTab] = useState<AppTab>(() => pathToTab(window.location.pathname));
  const [records, setRecords] = useState<YearRecord[]>([]);
  const [files, setFiles] = useState<SourceFileMeta[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null);
  const [askHistory, setAskHistory] = useState<AskMessage[]>([]);
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [hydratedForUserId, setHydratedForUserId] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [inspectedRecordId, setInspectedRecordId] = useState<string | null>(null);

  const [mitraHidden, setMitraHidden] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [recentPrivacyAction, setRecentPrivacyAction] = useState(false);

  // Synchronous in-flight guards + AbortControllers to avoid duplicate Gemini calls
  const analyzeAbortRef = useRef<AbortController | null>(null);
  const analyzeInFlightRef = useRef(false);
  const challengeAbortRef = useRef<AbortController | null>(null);
  const challengeInFlightRef = useRef(false);

  const abortActiveRequests = () => {
    analyzeAbortRef.current?.abort();
    analyzeAbortRef.current = null;
    analyzeInFlightRef.current = false;
    challengeAbortRef.current?.abort();
    challengeAbortRef.current = null;
    challengeInFlightRef.current = false;
  };

  const resetMemoryState = () => {
    abortActiveRequests();
    setAnalyzing(false);
    setAiThinking(false);
    setMode('personal');
    setRecords([]);
    setFiles([]);
    setAnalysis(null);
    setAskHistory([]);
    setGoals([]);
    setAiError(null);
    setInspectedRecordId(null);
    setHydratedForUserId(null);
  };

  useEffect(() => {
    return () => {
      abortActiveRequests();
    };
  }, []);

  // Verify active server session cookie on initial load (with StrictMode abort cleanup)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void getSessionMe(controller.signal)
      .then((user) => {
        if (!active) return;
        setAuthUser(user);
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setAuthUser(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPop = () => setActiveTab(pathToTab(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigateTab = (tab: AppTab) => {
    setActiveTab(tab);
    const targetPath = TAB_TO_PATH[tab];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };

  // Load persisted per-user IndexedDB workspace whenever authenticated user changes
  useEffect(() => {
    if (!authUser) {
      setHydratedForUserId(null);
      return;
    }
    const uid = authUser.id;
    let active = true;
    void loadWorkspace(uid).then((snap) => {
      if (!active) return;
      if (snap) {
        setMode(snap.mode);
        setRecords(snap.records);
        setFiles(snap.files);
        setAnalysis(snap.analysis);
        setAskHistory(snap.askHistory);
        setGoals(snap.goals);
      } else {
        setMode('personal');
        setRecords([]);
        setFiles([]);
        setAnalysis(null);
        setAskHistory([]);
        setGoals([]);
      }
      setHydratedForUserId(uid);
    });
    return () => {
      active = false;
    };
  }, [authUser]);

  // Persist workspace to the active user's isolated IndexedDB key
  useEffect(() => {
    if (!authUser || hydratedForUserId !== authUser.id) return;
    void saveWorkspace(authUser.id, {
      mode,
      records,
      files,
      analysis,
      askHistory,
      goals,
      updatedAt: new Date().toISOString(),
    });
  }, [authUser, hydratedForUserId, mode, records, files, analysis, askHistory, goals]);

  const quality = useMemo(() => computeDataQuality(records), [records]);
  const stats = useMemo(() => computeYearStats(records), [records]);

  const inspectedRecord = useMemo(
    () => (inspectedRecordId ? records.find((r) => r.id === inspectedRecordId) ?? null : null),
    [inspectedRecordId, records]
  );

  // Dynamic Mitra mood & callout derived from REAL state
  const mitraState = useMemo((): { mood: MitraMood; callout: string } => {
    if (analyzing || aiThinking) {
      return {
        mood: 'thinking',
        callout: `Cross-checking ${stats.nonPrivateCount} non-private records for grounded patterns (${stats.privateCount} private kept out)…`,
      };
    }
    if (recentPrivacyAction) {
      return {
        mood: 'privacy_shield',
        callout: `Masked! ${stats.privateCount} private record${stats.privateCount === 1 ? '' : 's'} stay strictly out of Gemini API calls and your Shareable Story.`,
      };
    }
    if (records.length === 0) {
      return {
        mood: 'curious',
        callout: `Drop your ${stats.year} CSV, ICS calendar, journal notes, or PDF — I'll mirror the truth with clickable proof.`,
      };
    }
    if (activeTab === 'log') {
      return {
        mood: 'curious',
        callout: `Daily Log active: ${stats.nonPrivateCount} AI-eligible record${stats.nonPrivateCount === 1 ? '' : 's'} saved in your private workspace (${stats.privateCount} locked). Hit Analyze whenever you're ready.`,
      };
    }
    if (activeTab === 'plan') {
      return {
        mood: 'planning',
        callout: `Turning ${analysis?.insights.length ?? 0} verified insights into realistic Q1–Q4 actions for ${stats.year + 1}.`,
      };
    }
    if (activeTab === 'story') {
      return {
        mood: 'privacy_shield',
        callout: `Privacy check active: ${stats.privateCount} excluded item${stats.privateCount === 1 ? '' : 's'} stripped from your printable wrap.`,
      };
    }
    if (stats.coverageGaps.length > 0 && (activeTab === 'dashboard' || activeTab === 'ask')) {
      if (aiError) {
        return {
          mood: 'honest_alert',
          callout: `Gemini hit a snag, so I won't fake insights. Your ${stats.nonPrivateCount} parsed stats remain accurate.`,
        };
      }
      if (analysis && analysis.insights.some((i) => i.confidence === 'low' || i.confidence === 'insufficient')) {
        return {
          mood: 'honest_alert',
          callout: `Thin evidence flagged in ${stats.coverageGaps.length} month${stats.coverageGaps.length === 1 ? '' : 's'} — I won't guess beyond your records.`,
        };
      }
    }
    if (analysis && analysis.insights.length > 0) {
      return {
        mood: 'celebrating',
        callout: `Peak momentum spotted in ${stats.peakMonth?.label ?? 'your logs'}! Click any citation pill to inspect proof or challenge a conclusion.`,
      };
    }
    return {
      mood: 'curious',
      callout: `${stats.nonPrivateCount} AI-eligible records ready (${stats.privateCount} private locked). Hit Analyze to run Gemini reasoning.`,
    };
  }, [activeTab, aiError, aiThinking, analysis, analyzing, recentPrivacyAction, records.length, stats]);

  const flashPrivacyShield = () => {
    setRecentPrivacyAction(true);
    window.setTimeout(() => setRecentPrivacyAction(false), 3800);
  };

  const handleAuthExpired = (err: unknown): boolean => {
    if (err instanceof ApiError && err.status === 401) {
      resetMemoryState();
      setAuthUser(null);
      setGuestView('login');
      return true;
    }
    return false;
  };

  const handleSignOut = async () => {
    try {
      await logoutApi();
    } catch {
      // Clear local session state even if network request fails
    }
    resetMemoryState();
    setAuthUser(null);
    setGuestView('landing');
  };

  const handleAuthenticated = (user: AuthUser) => {
    resetMemoryState();
    setAuthUser(user);
  };

  const handleAddParsedBatch = (newRecords: YearRecord[], meta: SourceFileMeta) => {
    setRecords((prev) => [...prev, ...newRecords]);
    setFiles((prev) => [...prev, meta]);
    setAiError(null);
  };

  const syncDailyFileMeta = (nextRecords: YearRecord[]) => {
    const dailyRows = nextRecords.filter(
      (r) => r.sourceFormat === 'daily' || r.sourceFile === DAILY_SOURCE_FILE
    );
    setFiles((prev) => {
      const others = prev.filter((f) => f.name !== DAILY_SOURCE_FILE);
      if (dailyRows.length === 0) return others;
      const meta: SourceFileMeta = {
        name: DAILY_SOURCE_FILE,
        format: 'daily',
        sizeBytes: dailyRows.reduce((sum, r) => sum + r.rawSnippet.length, 0),
        rowCount: dailyRows.length,
        validDateCount: dailyRows.filter((r) => Boolean(r.date)).length,
        missingDateCount: dailyRows.filter((r) => !r.date).length,
        duplicateCount: dailyRows.filter((r) => r.isDuplicate).length,
        excluded: dailyRows.every((r) => r.excluded),
        uploadedAt: new Date().toISOString(),
      };
      return [...others, meta];
    });
  };

  const handleAddDailyRecord = (input: DailyEntryInput): YearRecord => {
    const created = buildDailyRecord(input, records);
    const nextRecords = [...records, created];
    setRecords(nextRecords);
    syncDailyFileMeta(nextRecords);
    setAiError(null);
    if (created.excluded) flashPrivacyShield();
    return created;
  };

  const handleUpdateDailyRecord = (recordId: string, input: DailyEntryInput) => {
    const nextRecords = records.map((r) =>
      r.id === recordId ? updateDailyRecord(r, input) : r
    );
    setRecords(nextRecords);
    syncDailyFileMeta(nextRecords);
    setAiError(null);
  };

  const handleDeleteRecord = (recordId: string) => {
    const target = records.find((r) => r.id === recordId);
    const nextRecords = records.filter((r) => r.id !== recordId);
    setRecords(nextRecords);
    if (target?.sourceFile === DAILY_SOURCE_FILE || target?.sourceFormat === 'daily') {
      syncDailyFileMeta(nextRecords);
    } else if (target) {
      setFiles((prev) =>
        prev
          .map((f) =>
            f.name === target.sourceFile
              ? { ...f, rowCount: Math.max(0, f.rowCount - 1) }
              : f
          )
          .filter((f) => f.rowCount > 0)
      );
    }
    if (inspectedRecordId === recordId) setInspectedRecordId(null);
  };

  const handleLoadSample = (sampleMode: AppMode) => {
    abortActiveRequests();
    setAnalyzing(false);
    setAiThinking(false);
    const dataset = sampleMode === 'team' ? loadTeamSampleDataset() : loadPersonalSampleDataset();
    setMode(sampleMode);
    setRecords(dataset.records);
    setFiles(dataset.files);
    setAnalysis(null);
    setAskHistory([]);
    setGoals([]);
    setAiError(null);
    flashPrivacyShield();
  };

  const handleToggleRecordExclude = (recordId: string) => {
    setRecords((prev) =>
      prev.map((r) => (r.id === recordId ? { ...r, excluded: !r.excluded } : r))
    );
    flashPrivacyShield();
  };

  const handleToggleFileExclude = (fileName: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.name === fileName);
      if (!target) return prev;
      const nextExcluded = !target.excluded;
      setRecords((recs) =>
        recs.map((r) => (r.sourceFile === fileName ? { ...r, excluded: nextExcluded } : r))
      );
      return prev.map((f) => (f.name === fileName ? { ...f, excluded: nextExcluded } : f));
    });
    flashPrivacyShield();
  };

  const handleDeleteAll = () => {
    abortActiveRequests();
    setAnalyzing(false);
    setAiThinking(false);
    setRecords([]);
    setFiles([]);
    setAnalysis(null);
    setAskHistory([]);
    setGoals([]);
    setAiError(null);
    if (authUser) {
      void clearWorkspace(authUser.id);
    }
  };

  const handleRunAnalysis = async () => {
    if (stats.nonPrivateCount === 0 || analyzeInFlightRef.current) return;
    analyzeInFlightRef.current = true;
    const controller = new AbortController();
    analyzeAbortRef.current = controller;
    setAnalyzing(true);
    setAiError(null);
    navigateTab('dashboard');

    try {
      const statsSummary = [
        `Year: ${stats.year} | Mode: ${mode}`,
        `Total records: ${stats.totalRecords} | Non-private sent: ${stats.nonPrivateCount} | Private excluded: ${stats.privateCount}`,
        `Active days: ${stats.activeDays} | Total hours: ${stats.totalHours} | Total amount: ${stats.totalAmount}`,
        `Peak month: ${stats.peakMonth ? `${stats.peakMonth.label} (${stats.peakMonth.total})` : 'none'}`,
        `Heaviest friction month: ${stats.heaviestFrictionMonth ? `${stats.heaviestFrictionMonth.label} (${stats.heaviestFrictionMonth.frictionCount})` : 'none'}`,
        `Turning points: ${stats.turningPoints.map((tp) => tp.note).join(' ') || 'none'}`,
        'Monthly breakdown:',
        buildMonthSummaryLines(stats),
      ].join('\n');

      const res = await runAnalyzeApi({
        mode,
        year: stats.year,
        statsSummary,
        coverageGaps: stats.coverageGaps,
        excludedCount: stats.privateCount,
        allRecords: records,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      setAnalysis(res);
    } catch (err) {
      if (isAbortError(err) || handleAuthExpired(err)) return;
      setAiError(err instanceof Error ? err.message : 'Unable to reach Gemini API.');
    } finally {
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
        analyzeInFlightRef.current = false;
        setAnalyzing(false);
      }
    }
  };

  const handleChallengeInsight = async (insight: InsightItem, userChallenge: string) => {
    if (challengeInFlightRef.current) return;
    challengeInFlightRef.current = true;
    const controller = new AbortController();
    challengeAbortRef.current = controller;
    setAiThinking(true);
    try {
      const res = await runChallengeApi({
        mode,
        year: stats.year,
        insight,
        userChallenge,
        allRecords: records,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;
      setAnalysis((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          insights: prev.insights.map((item) => {
            if (item.id !== insight.id) return item;
            const nextVersion = item.version + 1;
            return {
              ...item,
              title: res.updatedTitle,
              summary: res.updatedSummary,
              evidenceIds: res.evidenceIds,
              invalidIdsStripped: res.invalidIdsStripped,
              confidence: res.confidence,
              limitation: res.limitation,
              version: nextVersion,
              revisions: [
                ...item.revisions,
                {
                  version: nextVersion,
                  userChallenge,
                  verdict: res.verdict,
                  previousTitle: item.title,
                  previousSummary: item.summary,
                  reasoning: res.reasoning,
                  updatedAt: new Date().toISOString(),
                  evidenceIds: res.evidenceIds,
                },
              ],
            };
          }),
        };
      });
    } catch (err) {
      if (isAbortError(err) || handleAuthExpired(err)) return;
      throw err;
    } finally {
      if (challengeAbortRef.current === controller) {
        challengeAbortRef.current = null;
        challengeInFlightRef.current = false;
        setAiThinking(false);
      }
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div
          role="status"
          aria-live="polite"
          className="darpan-card rounded-2xl px-6 py-5 text-sm text-gray-300"
        >
          Verifying session…
        </div>
      </div>
    );
  }

  if (!authUser) {
    if (guestView === 'landing') {
      return (
        <LandingPage
          reduceMotion={reduceMotion}
          onToggleReduceMotion={() => setReduceMotion((v) => !v)}
          onOpenAuth={(mode) => setGuestView(mode)}
        />
      );
    }

    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <AuthGate
          key={guestView}
          initialMode={guestView}
          onAuthenticated={handleAuthenticated}
          onBack={() => setGuestView('landing')}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-emerald-400 focus:text-[#0B0D12] focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>

      <NavHeader
        mode={mode}
        activeTab={activeTab}
        year={stats.year}
        privateCount={stats.privateCount}
        mitraHidden={mitraHidden}
        user={authUser}
        onModeChange={setMode}
        onTabChange={navigateTab}
        onToggleMitra={() => setMitraHidden((v) => !v)}
        onSignOut={() => void handleSignOut()}
      />

      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-5 py-5 space-y-5 focus:outline-none">
        {/* Companion Mascot (hidden on print) */}
        <div className="no-print">
          <MitraMascot
            mood={mitraState.mood}
            callout={mitraState.callout}
            hidden={mitraHidden}
            reduceMotion={reduceMotion}
            onToggleHidden={() => setMitraHidden((v) => !v)}
            onToggleReduceMotion={() => setReduceMotion((v) => !v)}
            compact={activeTab !== 'upload'}
            interactive
          />
        </div>

        {/* Active View */}
        {activeTab === 'upload' && (
          <DataStudio
            mode={mode}
            records={records}
            files={files}
            quality={quality}
            analyzing={analyzing}
            onAddParsedBatch={handleAddParsedBatch}
            onLoadSample={handleLoadSample}
            onToggleRecordExclude={handleToggleRecordExclude}
            onToggleFileExclude={handleToggleFileExclude}
            onDeleteAll={handleDeleteAll}
            onRunAnalysis={() => void handleRunAnalysis()}
            onInspectRecord={setInspectedRecordId}
          />
        )}

        <Suspense fallback={<ViewLoadingFallback />}>
          {activeTab === 'log' && (
            <DailyLog
              mode={mode}
              records={records}
              analyzing={analyzing}
              onAddDailyRecord={handleAddDailyRecord}
              onUpdateDailyRecord={handleUpdateDailyRecord}
              onDeleteRecord={handleDeleteRecord}
              onToggleRecordExclude={handleToggleRecordExclude}
              onInspectRecord={setInspectedRecordId}
              onRunAnalysis={() => void handleRunAnalysis()}
            />
          )}

          {activeTab === 'dashboard' && (
            <ReviewDashboard
              stats={stats}
              analysis={analysis}
              analyzing={analyzing}
              aiError={aiError}
              onRunAnalysis={() => void handleRunAnalysis()}
              onGoToStudio={() => navigateTab('upload')}
              onInspectRecord={setInspectedRecordId}
              onChallenge={handleChallengeInsight}
            />
          )}

          {activeTab === 'ask' && (
            <AskYear
              mode={mode}
              year={stats.year}
              records={records}
              history={askHistory}
              onAddMessage={(msg) => setAskHistory((prev) => [msg, ...prev])}
              onInspectRecord={setInspectedRecordId}
              onGoToStudio={() => navigateTab('upload')}
              onThinkingChange={setAiThinking}
            />
          )}

          {activeTab === 'plan' && (
            <NextYearPlanner
              mode={mode}
              year={stats.year}
              records={records}
              analysis={analysis}
              goals={goals}
              onSetGoals={setGoals}
              onInspectRecord={setInspectedRecordId}
              onGoToReview={() => navigateTab('dashboard')}
              onThinkingChange={setAiThinking}
            />
          )}

          {activeTab === 'story' && (
            <StoryBuilder
              mode={mode}
              records={records}
              stats={stats}
              analysis={analysis}
              goals={goals}
              onInspectRecord={setInspectedRecordId}
            />
          )}
        </Suspense>
      </main>

      <footer className="no-print border-t border-white/[0.06] py-4 px-5 text-center text-[11px] text-gray-500">
        Darpan AI (दर्पण) — Local parsing · Server-side Google Gemini reasoning · Zero private data leaks ·{' '}
        <span className="font-mono">Your year. Your evidence.</span>
      </footer>

      <EvidenceDrawer
        record={inspectedRecord}
        onClose={() => setInspectedRecordId(null)}
        onToggleExclude={handleToggleRecordExclude}
      />
    </div>
  );
};
