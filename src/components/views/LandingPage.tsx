import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileSpreadsheet,
  Lock,
  MessageSquareWarning,
  ShieldCheck,
  Sparkles,
  Wind,
} from 'lucide-react';
import { DarpanLogo } from '../layout/DarpanLogo';
import { MitraMascot } from '../mascot/MitraMascot';
import {
  MITRA_INTERACTION_PRESETS,
  getNextReactionIndex,
} from '../mascot/mitraPhysics';

interface LandingPageProps {
  reduceMotion: boolean;
  onToggleReduceMotion: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

interface WorkflowStep {
  step: string;
  title: string;
  detail: string;
}

const WORKFLOW_STEPS: readonly WorkflowStep[] = [
  {
    step: '01',
    title: 'Import Real Files (.csv, .ics, .txt, .pdf)',
    detail:
      'Drop journals, Google Calendar exports, project logs, or multi-column text PDFs. Everything is parsed locally inside your browser first.',
  },
  {
    step: '02',
    title: 'Deterministic Stats + Privacy Lock',
    detail:
      'Exact monthly counts, sums, and coverage gaps are computed locally. Mark any row or file private to lock it out before any AI call.',
  },
  {
    step: '03',
    title: 'Gemini Reasoning + Citation Check',
    detail:
      'Only non-private records reach server-side Google Gemini. Every cited record ID is verified and thin evidence is honestly downgraded.',
  },
  {
    step: '04',
    title: 'Q&A, Challenge, Plan & Export',
    detail:
      'Ask your year using cached BM25 retrieval, challenge conclusions you disagree with, build Q1–Q4 goals, and print a privacy-audited story.',
  },
];

interface FeatureCard {
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
  glowClass: string;
  title: string;
  description: string;
  tag: string;
}

const FEATURES: readonly FeatureCard[] = [
  {
    icon: FileSpreadsheet,
    accentClass: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    glowClass: 'hover:border-sky-400/40',
    title: 'Multi-Format Ingestion',
    description:
      'Normalizes .csv, .ics calendars, .txt/.md journals, .json logs, pasted notes, and coordinate-aware multi-column PDFs into one clean schema.',
    tag: 'Client-side parsing',
  },
  {
    icon: ShieldCheck,
    accentClass: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    glowClass: 'hover:border-emerald-400/40',
    title: 'Verified Evidence Citations',
    description:
      'Every insight links to real uploaded record IDs. Server-side validation strips unverified IDs and flags missing months transparently.',
    tag: 'Anti-hallucination check',
  },
  {
    icon: MessageSquareWarning,
    accentClass: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
    glowClass: 'hover:border-amber-400/40',
    title: 'Challenge & Reshape Conclusions',
    description:
      'Push back on any conclusion with your own context. Gemini re-evaluates your records and logs revised, nuanced, or maintained verdicts.',
    tag: 'Versioned history',
  },
  {
    icon: BookOpen,
    accentClass: 'text-violet-300 bg-violet-500/15 border-violet-400/30',
    glowClass: 'hover:border-violet-400/40',
    title: 'Privacy-Safe Shareable Story',
    description:
      'Excluded records are stripped before Gemini API calls and audited out of your printable PDF or Markdown annual reflection export.',
    tag: 'Pre-API redaction',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  reduceMotion,
  onToggleReduceMotion,
  onOpenAuth,
}) => {
  const [presetIdx, setPresetIdx] = useState(0);
  const [reactionKey, setReactionKey] = useState(0);
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  const activePreset = MITRA_INTERACTION_PRESETS[presetIdx];
  const activeStep = WORKFLOW_STEPS[activeStepIdx];

  const selectPreset = (index: number) => {
    setPresetIdx(index);
    setReactionKey((k) => k + 1);
  };

  const handleMitraTap = () => {
    setPresetIdx((prev) => getNextReactionIndex(prev, MITRA_INTERACTION_PRESETS.length));
    setReactionKey((k) => k + 1);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-emerald-400 focus:text-[#0B0D12] focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0D12]/85 backdrop-blur-xl">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <DarpanLogo className="w-8 h-8" />
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-tight text-gray-100">
                Darpan <span className="text-emerald-400">AI</span>
              </div>
              <div className="text-[10px] text-gray-400 tracking-wide hidden sm:block">
                Evidence Mirror
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleReduceMotion}
              aria-pressed={reduceMotion}
              title={reduceMotion ? 'Enable animations' : 'Reduce motion'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                reduceMotion
                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-white/10 bg-white/[0.03] text-gray-400 hover:text-gray-200'
              }`}
            >
              <Wind className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{reduceMotion ? 'Motion Off' : 'Reduce Motion'}</span>
              <span className="sr-only sm:hidden">Toggle reduced motion</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-gray-200 hover:text-white bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              Sign In
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Main Landing Content */}
      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-14 focus:outline-none">
        {/* Hero Section */}
        <section
          aria-labelledby="hero-heading"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
        >
          {/* Left Copy & CTAs */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-400/25 text-xs font-medium text-sky-200">
              <Sparkles className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
              Personal &amp; Team Year-in-Review · Product Overview
            </div>

            <h1
              id="hero-heading"
              className="text-3xl sm:text-5xl font-extrabold tracking-tight text-gray-100 leading-[1.1]"
            >
              Your year. Your evidence.{' '}
              <span className="bg-gradient-to-r from-emerald-300 via-sky-300 to-violet-300 bg-clip-text text-transparent">
                Your honest next move.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-gray-300 leading-relaxed max-w-xl">
              Upload your own journals, Google Calendar exports, project logs, CSVs, or text PDFs.
              Darpan computes exact stats first, masks private entries, and calls real server-side{' '}
              <span className="text-gray-100 font-semibold">Google Gemini</span> to uncover
              patterns, turning points, and blind spots — every single claim tied to clickable proof.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-emerald-400 text-[#0B0D12] hover:bg-emerald-300 transition shadow-lg shadow-emerald-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0D12]"
              >
                Start Your Review
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-gray-100 bg-white/[0.04] hover:bg-white/[0.09] border border-white/12 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Lock className="w-4 h-4 text-gray-400" aria-hidden="true" />
                Sign In
              </button>
            </div>

            {/* Compact Trust Strip */}
            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                Real Gemini API
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400" aria-hidden="true" />
                Zero Fake AI
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                Evidence-Cited
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-400" aria-hidden="true" />
                Privacy-First
              </span>
            </div>
          </div>

          {/* Right Interactive 3D Mitra Stage */}
          <div className="lg:col-span-5 space-y-3">
            <MitraMascot
              mood={activePreset.mood}
              callout={activePreset.callout}
              hidden={false}
              reduceMotion={reduceMotion}
              onToggleHidden={() => undefined}
              onToggleReduceMotion={onToggleReduceMotion}
              interactive
              variant="stage"
              reactionKey={reactionKey}
              onInteract={handleMitraTap}
            />

            <div
              role="group"
              aria-label="Interact with Mitra quick prompts"
              className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2"
            >
              {MITRA_INTERACTION_PRESETS.map((preset, idx) => {
                const selected = idx === presetIdx;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => selectPreset(idx)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      selected
                        ? 'bg-emerald-400/15 text-emerald-200 border-emerald-400/40'
                        : 'bg-white/[0.03] text-gray-300 hover:text-white border-white/10 hover:border-white/25'
                    }`}
                  >
                    {preset.id === 'hi' ? (
                      <>
                        Say Hi <span aria-hidden="true">👋</span>
                      </>
                    ) : (
                      preset.chipLabel
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive 4-Step Workflow Strip */}
        <section aria-labelledby="workflow-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 id="workflow-heading" className="text-xl font-bold tracking-tight text-gray-100">
                How Darpan Works
              </h2>
              <p className="text-xs sm:text-sm text-gray-400 mt-0.5">
                Select any stage to inspect the real pipeline (zero mock outputs).
              </p>
            </div>
          </div>

          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 list-none p-0 m-0">
            {WORKFLOW_STEPS.map((item, idx) => {
              const active = idx === activeStepIdx;
              return (
                <li key={item.step}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setActiveStepIdx(idx)}
                    className={`w-full h-full text-left darpan-card rounded-2xl p-4 border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      active
                        ? 'border-emerald-400/45 bg-emerald-500/[0.06]'
                        : 'border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`font-mono text-xs font-bold px-2 py-0.5 rounded-full border ${
                          active
                            ? 'bg-emerald-400/20 text-emerald-300 border-emerald-400/35'
                            : 'bg-white/[0.04] text-gray-400 border-white/10'
                        }`}
                      >
                        {item.step}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-gray-100 leading-snug">
                      {item.title}
                    </h3>
                  </button>
                </li>
              );
            })}
          </ol>

          <div
            aria-live="polite"
            className="darpan-card rounded-2xl px-5 py-3.5 text-xs sm:text-sm text-gray-200 border border-white/[0.08] flex items-start gap-3"
          >
            <span className="font-mono text-xs font-bold text-emerald-300 shrink-0 mt-0.5">
              Step {activeStep.step}
            </span>
            <p className="leading-relaxed">{activeStep.detail}</p>
          </div>
        </section>

        {/* 4-Card Feature Bento Grid */}
        <section aria-labelledby="features-heading" className="space-y-4">
          <h2 id="features-heading" className="text-xl font-bold tracking-tight text-gray-100">
            Built for Honest Reflection
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FEATURES.map(({ icon: Icon, accentClass, glowClass, title, description, tag }) => (
              <article
                key={title}
                className={`darpan-card rounded-2xl p-6 space-y-3 border border-white/[0.08] transition ${glowClass}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${accentClass}`}>
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-gray-400 px-2.5 py-1 rounded-full bg-white/[0.03] border border-white/[0.08]">
                    {tag}
                  </span>
                </div>
                <h3 className="text-base font-bold text-gray-100">{title}</h3>
                <p className="text-sm text-gray-400 leading-relaxed">{description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/[0.07] py-6 px-4 sm:px-6">
        <div className="max-w-[1280px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-400">
          <div className="flex items-center gap-2">
            <DarpanLogo className="w-5 h-5" />
            <span>
              <strong className="text-gray-200">Darpan AI (दर्पण)</strong> — Evidence-grounded
              Year-in-Review Analyst powered by Google Gemini.
            </span>
          </div>
          <p className="text-center sm:text-right text-gray-400">
            Sign in required to run Gemini AI analysis on your private workspace.
          </p>
        </div>
      </footer>
    </div>
  );
};
