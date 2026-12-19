import React from 'react';
import { EyeOff, Sparkles, Wind } from 'lucide-react';
import type { MitraMood } from '../../types/records';

interface MitraMascotProps {
  mood: MitraMood;
  callout: string;
  hidden: boolean;
  reduceMotion: boolean;
  onToggleHidden: () => void;
  onToggleReduceMotion: () => void;
  compact?: boolean;
}

const T: Record<MitraMood, [string, string, string, string, string]> = {
  // [label, ringHex, glowRgba, bodyTop, bodyBottom]
  curious: ['Ready', '#38BDF8', 'rgba(56,189,248,0.28)', '#334155', '#131A26'],
  thinking: ['Analyzing', '#38BDF8', 'rgba(56,189,248,0.36)', '#1E3A5F', '#0F172A'],
  celebrating: ['Momentum', '#34D399', 'rgba(52,211,153,0.32)', '#1B4338', '#0F1C1C'],
  honest_alert: ['Honest Check', '#FBBF24', 'rgba(251,191,36,0.28)', '#423315', '#1A1612'],
  planning: ['Planning', '#60A5FA', 'rgba(96,165,250,0.28)', '#1E355A', '#111827'],
  privacy_shield: ['Privacy Shield', '#A78BFA', 'rgba(167,139,250,0.32)', '#36275A', '#141122'],
};

export const MitraMascot: React.FC<MitraMascotProps> = ({
  mood,
  callout,
  hidden,
  reduceMotion,
  onToggleHidden,
  onToggleReduceMotion,
  compact = false,
}) => {
  const [label, ring, glow, top, bot] = T[mood];

  if (hidden) {
    return (
      <div className="darpan-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-gray-300 min-w-0">
          <Sparkles className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{callout}</span>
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

  const floatCls = reduceMotion ? '' : mood === 'honest_alert' || mood === 'curious' ? 'mitra-tilt' : 'mitra-float';

  return (
    <aside
      aria-label={`Mitra companion (${label})`}
      className={`darpan-card rounded-2xl ${compact ? 'p-3.5' : 'p-4'} flex items-center gap-4 relative overflow-hidden ${reduceMotion ? 'reduce-motion' : ''}`}
    >
      <div aria-hidden="true" className="absolute -left-6 top-1/2 -translate-y-1/2 w-36 h-36 rounded-full blur-2xl pointer-events-none" style={{ background: glow }} />
      <div className={`relative shrink-0 ${compact ? 'w-16 h-16' : 'w-20 h-20'}`}>
        <svg viewBox="0 0 120 120" className={`w-full h-full drop-shadow-xl ${floatCls}`} role="img" aria-label={`Mitra looking ${mood.replace('_', ' ')}`}>
          <defs>
            <radialGradient id={`mb-${mood}`} cx="36%" cy="28%" r="72%"><stop offset="0%" stopColor={top} /><stop offset="100%" stopColor={bot} /></radialGradient>
            <radialGradient id="mv" cx="40%" cy="30%" r="70%"><stop offset="0%" stopColor="#1E293B" /><stop offset="100%" stopColor="#070B14" /></radialGradient>
            <linearGradient id="ms" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#FFF" stopOpacity="0.48" /><stop offset="100%" stopColor="#FFF" stopOpacity="0" /></linearGradient>
          </defs>
          <circle cx="60" cy="60" r="52" fill="none" stroke={ring} strokeWidth="1.5" strokeOpacity="0.32" className={reduceMotion ? '' : 'mitra-pulse'} />
          <g className={mood === 'thinking' && !reduceMotion ? 'mitra-orbit' : ''}>
            <circle cx="60" cy="60" r="46" fill="none" stroke={ring} strokeWidth="1.5" strokeDasharray="10 18 4 14" strokeLinecap="round" strokeOpacity="0.65" />
            {mood === 'thinking' && <circle cx="60" cy="14" r="3.5" fill={ring} />}
          </g>
          <ellipse cx="60" cy="100" rx="22" ry="5" fill="#000" opacity="0.4" />
          <rect x="20" y="50" width="9" height="22" rx="4.5" fill={ring} opacity="0.85" />
          <rect x="91" y="50" width="9" height="22" rx="4.5" fill={ring} opacity="0.85" />
          <circle cx="60" cy="60" r="35" fill={`url(#mb-${mood})`} stroke={ring} strokeWidth="2" strokeOpacity="0.7" />
          <ellipse cx="48" cy="40" rx="17" ry="10" fill="url(#ms)" transform="rotate(-18 48 40)" />
          <rect x="33" y="47" width="54" height="30" rx="14" fill="url(#mv)" stroke="rgba(255,255,255,0.16)" />
          <g className={reduceMotion ? '' : 'mitra-blink'}>
            {mood === 'celebrating' ? (
              <><path d="M44 62Q48.5 55 53 62" fill="none" stroke={ring} strokeWidth="3" strokeLinecap="round" /><path d="M67 62Q71.5 55 76 62" fill="none" stroke={ring} strokeWidth="3" strokeLinecap="round" /></>
            ) : mood === 'thinking' ? (
              <><rect x="43" y="59" width="11" height="4.5" rx="2.2" fill={ring} /><rect x="66" y="59" width="11" height="4.5" rx="2.2" fill={ring} /></>
            ) : mood === 'planning' ? (
              <><circle cx="48" cy="60" r="4.5" fill={ring} /><path d="M67 60Q71.5 56 76 60" fill="none" stroke={ring} strokeWidth="2.8" strokeLinecap="round" /></>
            ) : (
              <><circle cx="48" cy="60" r="4.6" fill={ring} /><circle cx="72" cy="60" r="4.6" fill={ring} /><circle cx="49.4" cy="58.5" r="1.5" fill="#FFF" /><circle cx="73.4" cy="58.5" r="1.5" fill="#FFF" /></>
            )}
          </g>
          <path d={mood === 'celebrating' ? 'M54 68Q60 73 66 68' : mood === 'honest_alert' ? 'M55 70L65 69' : 'M55 68.5Q60 71 65 68.5'} fill="none" stroke={ring} strokeWidth="2" strokeLinecap="round" />
          {mood === 'privacy_shield' && (
            <g transform="translate(81 78)"><path d="M11 0L21 4V11C21 17 16.5 21.5 11 23C5.5 21.5 1 17 1 11V4Z" fill="#A78BFA" stroke="#0B0D12" strokeWidth="2" /><path d="M7.5 11.5L10 14L14.5 9" fill="none" stroke="#0B0D12" strokeWidth="2" strokeLinecap="round" /></g>
          )}
          {mood === 'celebrating' && (<><circle cx="24" cy="26" r="2.6" fill="#34D399" /><circle cx="95" cy="28" r="2.2" fill="#38BDF8" /></>)}
        </svg>
      </div>
      <div className="relative z-10 min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-200">Mitra</span>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full border" style={{ color: ring, borderColor: `${ring}55`, backgroundColor: `${ring}1A` }}>{label}</span>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={onToggleReduceMotion} aria-pressed={reduceMotion} title={reduceMotion ? 'Enable animations' : 'Reduce motion'} className={`p-1.5 rounded-lg border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${reduceMotion ? 'border-emerald-400/40 text-emerald-300 bg-emerald-500/10' : 'border-white/10 text-gray-400 hover:text-gray-200'}`}>
              <Wind className="w-3.5 h-3.5" aria-hidden="true" /><span className="sr-only">Toggle reduced motion</span>
            </button>
            <button type="button" onClick={onToggleHidden} title="Hide Mitra" className="p-1.5 rounded-lg border border-white/10 text-gray-400 hover:text-gray-200 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400">
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" /><span className="sr-only">Hide Mitra mascot</span>
            </button>
          </div>
        </div>
        <p className={`${compact ? 'text-xs' : 'text-sm'} text-gray-200 leading-relaxed`}>{callout}</p>
      </div>
    </aside>
  );
};
