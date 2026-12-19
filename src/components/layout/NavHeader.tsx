import React from 'react';
import {
  BookOpen,
  CalendarRange,
  Compass,
  Lock,
  LogOut,
  MessageSquareText,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import type { AuthUser } from '../../lib/api';
import type { AppMode, AppTab } from '../../types/records';

interface NavHeaderProps {
  mode: AppMode;
  activeTab: AppTab;
  year: number;
  privateCount: number;
  mitraHidden: boolean;
  user: AuthUser;
  onModeChange: (mode: AppMode) => void;
  onTabChange: (tab: AppTab) => void;
  onToggleMitra: () => void;
  onSignOut: () => void;
}

const TABS: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'upload', label: 'Studio', icon: UploadCloud },
  { id: 'dashboard', label: 'Review', icon: Compass },
  { id: 'ask', label: 'Ask', icon: MessageSquareText },
  { id: 'plan', label: 'Plan', icon: CalendarRange },
  { id: 'story', label: 'Story', icon: BookOpen },
];

export const NavHeader: React.FC<NavHeaderProps> = ({
  mode,
  activeTab,
  year,
  privateCount,
  mitraHidden,
  user,
  onModeChange,
  onTabChange,
  onToggleMitra,
  onSignOut,
}) => {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0D12]/85 backdrop-blur-xl">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-5 h-16 flex items-center justify-between gap-3">
        {/* Left: Brand + Mode switch */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onTabChange('dashboard')}
            className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-xl pr-1"
          >
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400/25 via-sky-400/20 to-violet-400/20 border border-emerald-400/35 flex items-center justify-center shadow-inner">
              <span className="text-emerald-300 font-bold text-sm" aria-hidden="true">द</span>
            </div>
            <div className="text-left leading-tight hidden sm:block">
              <div className="text-sm font-bold tracking-tight text-gray-100">
                Darpan <span className="text-emerald-400">AI</span>
              </div>
              <div className="text-[10px] text-gray-400 tracking-wide">Evidence Mirror</div>
            </div>
          </button>

          <div
            role="group"
            aria-label="Workspace mode"
            className="flex items-center p-0.5 rounded-full bg-[#12161F] border border-white/10"
          >
            {(['personal', 'team'] as AppMode[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => onModeChange(m)}
                className={`px-3 py-1 rounded-full text-xs font-medium capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  mode === m
                    ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30'
                    : 'text-gray-400 hover:text-gray-200 border border-transparent'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Center: Primary navigation tabs */}
        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center p-1 rounded-full bg-[#12161F] border border-white/[0.08] gap-0.5"
        >
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  active
                    ? 'bg-white/10 text-white shadow-sm'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-white/[0.04]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-400' : ''}`} aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Right: Privacy counter, year chip, Mitra toggle */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onTabChange('upload')}
            title="Manage private/excluded records in Data Studio"
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${
              privateCount > 0
                ? 'bg-violet-500/15 text-violet-200 border-violet-400/35'
                : 'bg-white/[0.04] text-gray-400 border-white/10 hover:text-gray-200'
            }`}
          >
            <Lock className="w-3 h-3" aria-hidden="true" />
            <span>{privateCount} hidden</span>
          </button>

          <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-mono font-medium bg-white/[0.04] text-gray-300 border border-white/10 tabular-nums">
            {year}
          </span>

          <button
            type="button"
            onClick={onToggleMitra}
            aria-pressed={!mitraHidden}
            title={mitraHidden ? 'Show Mitra mascot' : 'Hide Mitra mascot'}
            className={`p-1.5 rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              mitraHidden
                ? 'border-white/10 text-gray-500 hover:text-gray-300'
                : 'border-sky-400/30 bg-sky-500/10 text-sky-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="sr-only">Toggle Mitra mascot</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            title={`Sign out (${user.email})`}
            aria-label={`Sign out ${user.email}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium text-gray-300 hover:text-rose-200 bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 hover:border-rose-400/35 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
          >
            <LogOut className="w-3 h-3" aria-hidden="true" />
            <span className="hidden lg:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Mobile bottom tab row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden flex items-center justify-around border-t border-white/[0.06] px-2 py-1.5 bg-[#0B0D12]"
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                active ? 'text-emerald-300 bg-emerald-500/10' : 'text-gray-400'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
