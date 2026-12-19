import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CATEGORY_COLORS, CATEGORY_LIST, type MonthStats } from '../../types/records';

interface MonthDonutProps {
  monthStats: MonthStats;
}

export const MonthDonut: React.FC<MonthDonutProps> = ({ monthStats }) => {
  const data = CATEGORY_LIST.filter((c) => monthStats.byCategory[c] > 0).map((cat) => ({
    name: cat,
    value: monthStats.byCategory[cat],
    color: CATEGORY_COLORS[cat],
  }));

  const isEmpty = data.length === 0;
  const chartData = isEmpty ? [{ name: 'No data', value: 1, color: '#262C3B' }] : data;

  return (
    <div
      className="darpan-card rounded-2xl p-4 flex items-center gap-4"
      aria-label={`${monthStats.label} category breakdown: ${monthStats.total} records`}
    >
      <div className="relative w-24 h-24 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              innerRadius={30}
              outerRadius={42}
              paddingAngle={isEmpty ? 0 : 2}
              stroke="none"
              isAnimationActive={false}
            >
              {chartData.map((entry, idx) => (
                <Cell key={idx} fill={entry.color} />
              ))}
            </Pie>
            {!isEmpty && (
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1A202C',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: '#F3F4F6',
                }}
              />
            )}
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-lg font-bold text-gray-100 tabular-nums leading-none">
            {monthStats.total}
          </span>
          <span className="text-[10px] text-gray-400 mt-0.5">{monthStats.shortLabel}</span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="text-xs font-semibold text-gray-200">{monthStats.label} Mix</div>
        {isEmpty ? (
          <p className="text-[11px] text-amber-300/90">
            No logged entries — Darpan flags this as a coverage gap.
          </p>
        ) : (
          <ul className="space-y-1">
            {data.slice(0, 4).map((d) => (
              <li key={d.name} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 text-gray-300 truncate">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: d.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{d.name.split('/')[0]}</span>
                </span>
                <span className="font-mono text-gray-400 tabular-nums">{d.value}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
