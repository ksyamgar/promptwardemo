import React, { useEffect, useId, useRef, useState } from 'react';
import { EyeOff, Sparkles, Wind } from 'lucide-react';
import type { MitraMood } from '../../types/records';
import {
  MITRA_INTERACTION_PRESETS,
  computeMitraTilt,
  getNextReactionIndex,
} from './mitraPhysics';

interface MitraMascotProps {
  mood: MitraMood;
  callout: string;
  hidden: boolean;
  reduceMotion: boolean;
  onToggleHidden: () => void;
  onToggleReduceMotion: () => void;
  compact?: boolean;
  interactive?: boolean;
  variant?: 'banner' | 'stage';
  reactionKey?: number;
  onInteract?: () => void;
}

const T: Record<MitraMood, [string, string, string, string, string]> = {
  // [label, ringHex, glowRgba, bodyTop, bodyBottom]
  curious: ['Ready', '#38BDF8', 'rgba(56,189,248,0.32)', '#334155', '#131A26'],
  thinking: ['Analyzing', '#38BDF8', 'rgba(56,189,248,0.40)', '#1E3A5F', '#0F172A'],
  celebrating: ['Momentum', '#34D399', 'rgba(52,211,153,0.36)', '#1B4338', '#0F1C1C'],
  honest_alert: ['Honest Check', '#FBBF24', 'rgba(251,191,36,0.32)', '#423315', '#1A1612'],
  planning: ['Planning', '#60A5FA', 'rgba(96,165,250,0.32)', '#1E355A', '#111827'],
  privacy_shield: ['Privacy Shield', '#A78BFA', 'rgba(167,139,250,0.36)', '#36275A', '#141122'],
};

export const MitraMascot: React.FC<MitraMascotProps> = ({
  mood,
  callout,
  hidden,
  reduceMotion,
  onToggleHidden,
  onToggleReduceMotion,
  compact = false,
  interactive = false,
  variant = 'banner',
  reactionKey,
  onInteract,
}) => {
  const uid = useId().replace(/:/g, '');
  const shellRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const reactTimerRef = useRef<number | null>(null);

  const [systemReduced, setSystemReduced] = useState(false);
  const [reacting, setReacting] = useState(false);
  const [localCycleIdx, setLocalCycleIdx] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setSystemReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const motionDisabled = reduceMotion || systemReduced;

  // Reset CSS vars whenever motion becomes disabled or component unmounts
  useEffect(() => {
    const el = shellRef.current;
    if (el && motionDisabled) {
      el.style.setProperty('--tilt-x', '0deg');
      el.style.setProperty('--tilt-y', '0deg');
      el.style.setProperty('--eye-x', '0px');
      el.style.setProperty('--eye-y', '0px');
    }
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
    };
  }, [motionDisabled]);

  const triggerReactionPulse = () => {
    if (motionDisabled) return;
    setReacting(false);
    // Restart animation cleanly on rapid taps
    window.requestAnimationFrame(() => {
      setReacting(true);
      if (reactTimerRef.current !== null) window.clearTimeout(reactTimerRef.current);
      reactTimerRef.current = window.setTimeout(() => setReacting(false), 680);
    });
  };

  useEffect(() => {
    if (reactionKey !== undefined && reactionKey > 0) {
      triggerReactionPulse();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reactionKey]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!interactive || motionDisabled || !shellRef.current) return;
    const rect = shellRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const normX = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2));
    const normY = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2));
    const { tiltX, tiltY, eyeX, eyeY } = computeMitraTilt(normX, normY, false);

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const target = shellRef.current;
      if (!target) return;
      target.style.setProperty('--tilt-x', `${tiltX}deg`);
      target.style.setProperty('--tilt-y', `${tiltY}deg`);
      target.style.setProperty('--eye-x', `${eyeX}px`);
      target.style.setProperty('--eye-y', `${eyeY}px`);
      rafRef.current = null;
    });
  };

  const handlePointerLeave = () => {
    if (!interactive || !shellRef.current) return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const target = shellRef.current;
      if (!target) return;
      target.style.setProperty('--tilt-x', '0deg');
      target.style.setProperty('--tilt-y', '0deg');
      target.style.setProperty('--eye-x', '0px');
      target.style.setProperty('--eye-y', '0px');
      rafRef.current = null;
    });
  };

  const handleActivate = () => {
    triggerReactionPulse();
    if (onInteract) {
      onInteract();
    } else if (interactive) {
      setLocalCycleIdx((prev) =>
        getNextReactionIndex(prev ?? -1, MITRA_INTERACTION_PRESETS.length)
      );
    }
  };

  const activePreset =
    !onInteract && localCycleIdx !== null
      ? MITRA_INTERACTION_PRESETS[localCycleIdx]
      : null;

  const displayMood = activePreset?.mood ?? mood;
  const displayCallout = activePreset?.callout ?? callout;
  const [label, ring, glow, top, bot] = T[displayMood];

  if (hidden) {
    return (
      <div className="darpan-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-gray-300 min-w-0">
          <Sparkles className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{displayCallout}</span>
        </div>
        <button
          type="button"
          onClick={onToggleHidden}
          className="text-xs font-medium text-emerald-300 px-2.5 py-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Show Mitra
        </button>
      </div>
    );
  }

  const floatCls = motionDisabled
    ? ''
    : displayMood === 'honest_alert' || displayMood === 'curious'
      ? 'mitra-tilt'
      : 'mitra-float';

  const bodyGradId = `mb-${uid}`;
  const visorGradId = `mv-${uid}`;
  const sheenGradId = `ms-${uid}`;

  const svgMarkup = (
    <div ref={shellRef} className="mitra-3d-shell w-full h-full">
      <svg
        viewBox="0 0 120 120"
        className={`w-full h-full drop-shadow-2xl ${floatCls} ${reacting && !motionDisabled ? 'mitra-reacting' : ''}`}
        role="img"
        aria-label={`Mitra looking ${displayMood.replace('_', ' ')}`}
      >
        <defs>
          <radialGradient id={bodyGradId} cx="36%" cy="26%" r="74%">
            <stop offset="0%" stopColor={top} />
            <stop offset="100%" stopColor={bot} />
          </radialGradient>
          <radialGradient id={visorGradId} cx="40%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#070B14" />
          </radialGradient>
          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Sparkle reaction pulse ring */}
        {reacting && !motionDisabled && (
          <circle
            cx="60"
            cy="60"
            r="48"
            fill="none"
            stroke="#34D399"
            strokeWidth="2"
            className="mitra-sparkle-ring"
          />
        )}

        {/* Concentric aura rings */}
        <circle
          cx="60"
          cy="60"
          r="53"
          fill="none"
          stroke={ring}
          strokeWidth="1.4"
          strokeOpacity="0.32"
          className={motionDisabled ? '' : 'mitra-pulse'}
        />
        <g className={displayMood === 'thinking' && !motionDisabled ? 'mitra-orbit' : ''}>
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke={ring}
            strokeWidth="1.5"
            strokeDasharray="10 18 4 14"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
          {displayMood === 'thinking' && <circle cx="60" cy="14" r="3.5" fill={ring} />}
        </g>

        {/* Ambient floating floor shadow */}
        <ellipse cx="60" cy="101" rx="23" ry="5" fill="#000" opacity="0.44" />

        {/* Left ear fin */}
        <rect x="20" y="50" width="9" height="22" rx="4.5" fill={ring} opacity="0.88" />

        {/* Right ear fin (waves gently on click/tap reaction) */}
        <g className={reacting && !motionDisabled ? 'mitra-wave' : ''}>
          <rect x="91" y="50" width="9" height="22" rx="4.5" fill={ring} opacity="0.92" />
          {reacting && !motionDisabled && (
            <circle cx="95.5" cy="45" r="2.6" fill="#ECFDF5" />
          )}
        </g>

        {/* Main 3D-shaded spherical chassis */}
        <circle
          cx="60"
          cy="60"
          r="35"
          fill={`url(#${bodyGradId})`}
          stroke={ring}
          strokeWidth="2.1"
          strokeOpacity="0.78"
        />

        {/* Specular glossy highlights */}
        <ellipse
          cx="48"
          cy="39"
          rx="17"
          ry="9.5"
          fill={`url(#${sheenGradId})`}
          transform="rotate(-18 48 39)"
        />
        <ellipse cx="75" cy="83" rx="10" ry="3.2" fill={ring} opacity="0.16" />

        {/* Face visor */}
        <rect
          x="33"
          y="47"
          width="54"
          height="30"
          rx="14"
          fill={`url(#${visorGradId})`}
          stroke="rgba(255,255,255,0.18)"
        />

        {/* Eyes & mouth tracking layer */}
        <g className="mitra-eyes-track">
          <g className={motionDisabled ? '' : 'mitra-blink'}>
            {displayMood === 'celebrating' ? (
              <>
                <path
                  d="M44 62Q48.5 55 53 62"
                  fill="none"
                  stroke={ring}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <path
                  d="M67 62Q71.5 55 76 62"
                  fill="none"
                  stroke={ring}
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </>
            ) : displayMood === 'thinking' ? (
              <>
                <rect x="43" y="59" width="11" height="4.5" rx="2.2" fill={ring} />
                <rect x="66" y="59" width="11" height="4.5" rx="2.2" fill={ring} />
              </>
            ) : displayMood === 'planning' ? (
              <>
                <circle cx="48" cy="60" r="4.5" fill={ring} />
                <path
                  d="M67 60Q71.5 56 76 60"
                  fill="none"
                  stroke={ring}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <circle cx="48" cy="60" r="4.6" fill={ring} />
                <circle cx="72" cy="60" r="4.6" fill={ring} />
                <circle cx="49.4" cy="58.5" r="1.5" fill="#FFF" />
                <circle cx="73.4" cy="58.5" r="1.5" fill="#FFF" />
              </>
            )}
          </g>
          <path
            d={
              displayMood === 'celebrating'
                ? 'M54 68Q60 73.5 66 68'
                : displayMood === 'honest_alert'
                  ? 'M55 70L65 69'
                  : 'M55 68.5Q60 71 65 68.5'
            }
            fill="none"
            stroke={ring}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        {/* Privacy shield badge */}
        {displayMood === 'privacy_shield' && (
          <g transform="translate(81 78)">
            <path
              d="M11 0L21 4V11C21 17 16.5 21.5 11 23C5.5 21.5 1 17 1 11V4Z"
              fill="#A78BFA"
              stroke="#0B0D12"
              strokeWidth="2"
            />
            <path
              d="M7.5 11.5L10 14L14.5 9"
              fill="none"
              stroke="#0B0D12"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Celebration sparkle accents */}
        {(displayMood === 'celebrating' || (reacting && !motionDisabled)) && (
          <>
            <circle cx="24" cy="26" r="2.6" fill="#34D399" />
            <circle cx="95" cy="28" r="2.2" fill="#38BDF8" />
          </>
        )}
      </svg>
    </div>
  );

  // Full hero showcase stage (Landing Page)
  if (variant === 'stage') {
    return (
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={`darpan-card rounded-3xl p-6 sm:p-7 flex flex-col items-center text-center gap-4 relative overflow-hidden border border-white/[0.1] ${motionDisabled ? 'reduce-motion' : ''}`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at 50% 34%, ${glow}, transparent 62%)`,
          }}
        />

        <div className="relative z-10 w-full flex items-center justify-between text-[11px]">
          <span
            className="font-semibold px-2.5 py-0.5 rounded-full border uppercase tracking-wide"
            style={{ color: ring, borderColor: `${ring}55`, backgroundColor: `${ring}1A` }}
          >
            Mitra · {label}
          </span>
          <span className="text-gray-400">Tap Mitra to interact</span>
        </div>

        <button
          type="button"
          onClick={handleActivate}
          aria-label={`Interact with Mitra (${label}). Click or press Enter for a response.`}
          className="relative z-10 w-44 h-44 sm:w-52 sm:h-52 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-4 focus-visible:ring-offset-[#12161F] cursor-pointer"
        >
          {svgMarkup}
        </button>

        <div
          aria-live="polite"
          className="relative z-10 w-full rounded-2xl bg-[#0B0D12]/80 border border-white/[0.09] px-4 py-3 text-xs sm:text-sm text-gray-200 leading-relaxed min-h-[68px] flex items-center justify-center"
        >
          {displayCallout}
        </div>
      </div>
    );
  }

  // Standard banner layout (AuthGate & authenticated workspace)
  return (
    <aside
      aria-label={`Mitra companion (${label})`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`darpan-card rounded-2xl ${compact ? 'p-3.5' : 'p-4'} flex items-center gap-4 relative overflow-hidden ${motionDisabled ? 'reduce-motion' : ''}`}
    >
      <div
        aria-hidden="true"
        className="absolute -left-6 top-1/2 -translate-y-1/2 w-36 h-36 rounded-full blur-2xl pointer-events-none"
        style={{ background: glow }}
      />
      {interactive ? (
        <button
          type="button"
          onClick={handleActivate}
          aria-label={`Interact with Mitra (${label}). Click or press Enter to cycle tips.`}
          className={`relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 cursor-pointer ${compact ? 'w-16 h-16' : 'w-20 h-20'}`}
        >
          {svgMarkup}
        </button>
      ) : (
        <div className={`relative shrink-0 ${compact ? 'w-16 h-16' : 'w-20 h-20'}`}>
          {svgMarkup}
        </div>
      )}
      <div className="relative z-10 min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-200">
              Mitra
            </span>
            <span
              className="text-[11px] font-medium px-2 py-0.5 rounded-full border"
              style={{ color: ring, borderColor: `${ring}55`, backgroundColor: `${ring}1A` }}
            >
              {label}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleReduceMotion}
              aria-pressed={reduceMotion}
              title={reduceMotion ? 'Enable animations' : 'Reduce motion'}
              className={`p-1.5 rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${reduceMotion ? 'border-emerald-400/40 text-emerald-300 bg-emerald-500/10' : 'border-white/10 text-gray-400 hover:text-gray-200'}`}
            >
              <Wind className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sr-only">Toggle reduced motion</span>
            </button>
            <button
              type="button"
              onClick={onToggleHidden}
              title="Hide Mitra"
              className="p-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-gray-200 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sr-only">Hide Mitra mascot</span>
            </button>
          </div>
        </div>
        <p
          aria-live="polite"
          className={`${compact ? 'text-xs' : 'text-sm'} text-gray-200 leading-relaxed`}
        >
          {displayCallout}
        </p>
      </div>
    </aside>
  );
};
