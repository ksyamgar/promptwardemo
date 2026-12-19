import React, { useState } from 'react';
import {
  CATEGORY_COLORS,
  CATEGORY_LIST,
  MONTH_LABELS,
  type DayBucket,
  type YearStats,
} from '../../types/records';

interface MonthDotGridProps {
  year: number;
  month: number; // 1..12
  stats: YearStats;
  onInspectRecord?: (recordId: string) => void;
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const MonthDotGrid: React.FC<MonthDotGridProps> = ({
  year,
  month,
  stats,
  onInspectRecord,
}) => {
  const [selectedDay, setSelectedDay] = useState<DayBucket | null>(null);
  const monthStats = stats.months[month - 1];

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const offset = (firstDow + 6) % 7; // Mon=0..Sun=6

  const cells: Array<{ dayNum: number; dateIso: string; bucket: DayBucket | undefined } | null> = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const dateIso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ dayNum: d, dateIso, bucket: stats.days[dateIso] });
  }

  return (
    <div className="darpan-card rounded-2xl p-4 flex flex-col gap-3 relative">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-gray-100">
            {MONTH_LABELS[month - 1]}
          </h3>
          <p className="text-[11px] text-gray-400 tabular-nums">
            {monthStats.total === 0
              ? 'Coverage gap (0 records)'
              : `${monthStats.total} record${monthStats.total === 1 ? '' : 's'}${monthStats.hoursSum > 0 ? ` · ${monthStats.hoursSum}h` : ''}`}
          </p>
        </div>
        {monthStats.isCoverageGap && (
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">
            Thin data
          </span>
        )}
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-gray-500">
        {WEEKDAYS.map((wd, i) => (
          <div key={i}>{wd}</div>
        ))}
      </div>

      {/* Dot-Cluster Day Cells */}
      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`${MONTH_LABELS[month - 1]} ${year} activity calendar`}>
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-9" aria-hidden="true" />;
          }

          const { dayNum, dateIso, bucket } = cell;
          const isSelected = selectedDay?.date === dateIso;

          // Build up to 6 category-colored dots representing activity mix
          const dots: string[] = [];
          if (bucket) {
            for (const cat of CATEGORY_LIST) {
              const count = bucket.categories[cat] ?? 0;
              for (let k = 0; k < count && dots.length < 6; k++) {
                dots.push(CATEGORY_COLORS[cat]);
              }
            }
          }

          const ariaLabel = bucket
            ? `${MONTH_LABELS[month - 1]} ${dayNum}: ${bucket.count} record${bucket.count === 1 ? '' : 's'}. Click to inspect.`
            : `${MONTH_LABELS[month - 1]} ${dayNum}: no logged records`;

          return (
            <button
              key={dateIso}
              type="button"
              onClick={() => setSelectedDay(bucket ? (isSelected ? null : bucket) : null)}
              aria-label={ariaLabel}
              className={`h-9 rounded-lg p-1 flex flex-col items-center justify-between border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isSelected
                  ? 'bg-emerald-500/20 border-emerald-400/60'
                  : bucket
                    ? 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.09] hover:border-sky-400/40 cursor-pointer'
                    : 'bg-transparent border-transparent text-gray-600 cursor-default'
              }`}
              title={
                bucket
                  ? `${dateIso}: ${bucket.count} record(s) — ${bucket.topTitles.join(', ')}`
                  : `${dateIso}: No records`
              }
            >
              <span
                className={`text-[10px] leading-none tabular-nums ${
                  bucket ? 'text-gray-200 font-medium' : 'text-gray-600'
                }`}
              >
                {dayNum}
              </span>
              <div className="flex flex-wrap items-center justify-center gap-[2px] max-w-[26px]">
                {dots.map((color, di) => (
                  <span
                    key={di}
                    className="w-[5px] h-[5px] rounded-full"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Click-to-inspect Popover */}
      {selectedDay && (
        <div className="mt-1 p-3 rounded-xl bg-[#1A202C] border border-white/15 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-semibold text-emerald-300 tabular-nums">
              {selectedDay.date}
            </span>
            <button
              type="button"
              onClick={() => setSelectedDay(null)}
              className="text-gray-400 hover:text-gray-200 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
            >
              Close
            </button>
          </div>
          <div className="space-y-1">
            {CATEGORY_LIST.filter((c) => selectedDay.categories[c] > 0).map((cat) => {
              const pct = Math.round((selectedDay.categories[cat] / selectedDay.count) * 100);
              return (
                <div key={cat} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] text-gray-300">
                    <span>{cat}</span>
                    <span className="tabular-nums text-gray-400">
                      {selectedDay.categories[cat]} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: CATEGORY_COLORS[cat] }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <ul className="space-y-1 pt-1 border-t border-white/10">
            {selectedDay.topTitles.map((t, i) => (
              <li key={i} className="text-[11px] text-gray-300 truncate">
                • {t}
              </li>
            ))}
          </ul>
          {onInspectRecord && selectedDay.recordIds.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {selectedDay.recordIds.map((rid) => (
                <button
                  key={rid}
                  type="button"
                  onClick={() => onInspectRecord(rid)}
                  className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  {rid}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
