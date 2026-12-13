import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface LiveCategoryCounts {
  commentary: number;
  rageBait: number;
  farRight: number;
  farLeft: number;
  manosphere: number;
}

interface FilteredBreakdownChartProps {
  liveTodayCounts: LiveCategoryCounts;
  extensionEnabled: boolean;
  farLeftEnabled: boolean;
}

type TimeRange = '7d' | '30d';
type ChartStyle = 'bar' | 'area';
type CategoryKey = 'commentary' | 'rageBait' | 'farRight' | 'farLeft' | 'manosphere';

interface CategorySeriesMeta {
  key: CategoryKey;
  label: string;
  color: string;
}

const CATEGORIES: CategorySeriesMeta[] = [
  { key: 'commentary', label: 'Right-Wing Commentary', color: '#7E9A4E' },
  { key: 'rageBait', label: 'Anti-Woke Rage-Bait', color: '#D99B26' },
  { key: 'farRight', label: 'Far-Right / Extremist', color: '#C95252' },
  { key: 'farLeft', label: 'Far-Left / Extremist', color: '#A3677E' },
  { key: 'manosphere', label: 'Manosphere / Grift', color: '#6E8594' },
];

interface DailyRecord {
  date: string;
  commentary: number;
  rageBait: number;
  farRight: number;
  farLeft: number;
  manosphere: number;
  total: number;
}

// Deterministic local history representing browser storage.local daily counters
const BASE_30D_SERIES: Omit<DailyRecord, 'date' | 'total'>[] = [
  { commentary: 18, rageBait: 14, farRight: 6, farLeft: 5, manosphere: 9 },
  { commentary: 22, rageBait: 19, farRight: 8, farLeft: 7, manosphere: 7 },
  { commentary: 15, rageBait: 12, farRight: 5, farLeft: 6, manosphere: 10 },
  { commentary: 27, rageBait: 21, farRight: 11, farLeft: 8, manosphere: 8 },
  { commentary: 31, rageBait: 24, farRight: 9, farLeft: 9, manosphere: 13 },
  { commentary: 24, rageBait: 18, farRight: 7, farLeft: 6, manosphere: 11 },
  { commentary: 19, rageBait: 15, farRight: 6, farLeft: 5, manosphere: 8 },
  { commentary: 25, rageBait: 22, farRight: 10, farLeft: 8, manosphere: 12 },
  { commentary: 29, rageBait: 26, farRight: 12, farLeft: 9, manosphere: 9 },
  { commentary: 21, rageBait: 17, farRight: 8, farLeft: 7, manosphere: 11 },
  { commentary: 16, rageBait: 13, farRight: 5, farLeft: 5, manosphere: 7 },
  { commentary: 28, rageBait: 23, farRight: 9, farLeft: 8, manosphere: 14 },
  { commentary: 34, rageBait: 27, farRight: 13, farLeft: 10, manosphere: 12 },
  { commentary: 26, rageBait: 20, farRight: 9, farLeft: 7, manosphere: 10 },
  { commentary: 20, rageBait: 16, farRight: 7, farLeft: 6, manosphere: 9 },
  { commentary: 23, rageBait: 19, farRight: 8, farLeft: 7, manosphere: 11 },
  { commentary: 32, rageBait: 25, farRight: 11, farLeft: 9, manosphere: 13 },
  { commentary: 30, rageBait: 22, farRight: 10, farLeft: 8, manosphere: 12 },
  { commentary: 24, rageBait: 18, farRight: 7, farLeft: 6, manosphere: 9 },
  { commentary: 19, rageBait: 15, farRight: 6, farLeft: 5, manosphere: 8 },
  { commentary: 27, rageBait: 21, farRight: 9, farLeft: 8, manosphere: 11 },
  { commentary: 33, rageBait: 28, farRight: 14, farLeft: 11, manosphere: 10 },
  { commentary: 29, rageBait: 24, farRight: 11, farLeft: 9, manosphere: 12 },
  { commentary: 22, rageBait: 17, farRight: 8, farLeft: 7, manosphere: 9 },
  { commentary: 26, rageBait: 20, farRight: 9, farLeft: 8, manosphere: 11 },
  { commentary: 35, rageBait: 29, farRight: 12, farLeft: 10, manosphere: 14 },
  { commentary: 31, rageBait: 24, farRight: 10, farLeft: 9, manosphere: 12 },
  { commentary: 25, rageBait: 21, farRight: 8, farLeft: 7, manosphere: 10 },
  { commentary: 28, rageBait: 23, farRight: 11, farLeft: 9, manosphere: 13 },
];

function formatShortDate(daysAgo: number): string {
  if (daysAgo === 0) return 'Today';
  const d = new Date(2026, 11, 13 - daysAgo);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey: CategoryKey;
    name: string;
    value: number;
    color: string;
  }>;
  label?: string;
}

const CustomChartTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((sum, entry) => sum + (Number(entry.value) || 0), 0);

  return (
    <div className="rounded border border-[#323B33] bg-[#121513] px-3 py-2.5 text-xs min-w-[200px]">
      <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-[#242A25]">
        <span className="font-semibold text-[#F1F5EF]">{label}</span>
        <span className="font-mono tabular-nums text-[#E6EAE4]">{total} total</span>
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey}
            className="flex items-center justify-between gap-4 text-[11px]"
          >
            <span className="flex items-center gap-2 text-[#B8C2B6]">
              <span
                className="w-2 h-2 rounded-[2px] shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums text-[#EEF2EC]">
              {entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const FilteredBreakdownChart: React.FC<FilteredBreakdownChartProps> = ({
  liveTodayCounts,
  extensionEnabled,
  farLeftEnabled,
}) => {
  const [range, setRange] = useState<TimeRange>('7d');
  const [chartStyle, setChartStyle] = useState<ChartStyle>('bar');
  const [visibleCategories, setVisibleCategories] = useState<Record<CategoryKey, boolean>>({
    commentary: true,
    rageBait: true,
    farRight: true,
    farLeft: true,
    manosphere: true,
  });

  const fullData = useMemo<DailyRecord[]>(() => {
    const past = BASE_30D_SERIES.map((row, idx) => {
      const daysAgo = BASE_30D_SERIES.length - idx;
      return {
        date: formatShortDate(daysAgo),
        ...row,
        total:
          row.commentary + row.rageBait + row.farRight + row.farLeft + row.manosphere,
      };
    });

    // Today's bucket combines baseline local browser activity + live dashboard counts
    const todayCommentary = extensionEnabled ? 14 + liveTodayCounts.commentary : 0;
    const todayRageBait = extensionEnabled ? 11 + liveTodayCounts.rageBait : 0;
    const todayFarRight = extensionEnabled ? 5 + liveTodayCounts.farRight : 0;
    const todayFarLeft =
      extensionEnabled && farLeftEnabled ? 4 + liveTodayCounts.farLeft : 0;
    const todayManosphere = extensionEnabled ? 6 + liveTodayCounts.manosphere : 0;

    return [
      ...past,
      {
        date: 'Today',
        commentary: todayCommentary,
        rageBait: todayRageBait,
        farRight: todayFarRight,
        farLeft: todayFarLeft,
        manosphere: todayManosphere,
        total:
          todayCommentary +
          todayRageBait +
          todayFarRight +
          todayFarLeft +
          todayManosphere,
      },
    ];
  }, [liveTodayCounts, extensionEnabled, farLeftEnabled]);

  const displayedData = useMemo(
    () => (range === '7d' ? fullData.slice(-7) : fullData),
    [fullData, range]
  );

  const summary = useMemo(() => {
    const totals: Record<CategoryKey, number> = {
      commentary: 0,
      rageBait: 0,
      farRight: 0,
      farLeft: 0,
      manosphere: 0,
    };

    for (const day of displayedData) {
      if (visibleCategories.commentary) totals.commentary += day.commentary;
      if (visibleCategories.rageBait) totals.rageBait += day.rageBait;
      if (visibleCategories.farRight) totals.farRight += day.farRight;
      if (visibleCategories.farLeft) totals.farLeft += day.farLeft;
      if (visibleCategories.manosphere) totals.manosphere += day.manosphere;
    }

    const grandTotal =
      totals.commentary +
      totals.rageBait +
      totals.farRight +
      totals.farLeft +
      totals.manosphere;
    const avgPerDay = displayedData.length > 0 ? Math.round(grandTotal / displayedData.length) : 0;
    const todayRow = displayedData[displayedData.length - 1];
    const todayVisibleTotal =
      (visibleCategories.commentary ? todayRow?.commentary || 0 : 0) +
      (visibleCategories.rageBait ? todayRow?.rageBait || 0 : 0) +
      (visibleCategories.farRight ? todayRow?.farRight || 0 : 0) +
      (visibleCategories.farLeft ? todayRow?.farLeft || 0 : 0) +
      (visibleCategories.manosphere ? todayRow?.manosphere || 0 : 0);

    const topEntry = CATEGORIES.reduce<{ label: string; count: number }>(
      (best, cat) => (totals[cat.key] > best.count ? { label: cat.label, count: totals[cat.key] } : best),
      { label: 'None', count: 0 }
    );

    return { grandTotal, avgPerDay, todayVisibleTotal, topEntry, totals };
  }, [displayedData, visibleCategories]);

  const toggleCategory = (key: CategoryKey) => {
    setVisibleCategories((prev) => {
      const enabledCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && enabledCount === 1) {
        return prev; // Keep at least one category visible
      }
      return { ...prev, [key]: !prev[key] };
    });
  };

  const activeSeries = CATEGORIES.filter((c) => visibleCategories[c.key]);

  return (
    <section
      aria-label="Local filtered items breakdown over time"
      className="rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden"
    >
      {/* Header Row */}
      <div className="px-5 py-4 border-b border-[#242A25] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#F1F5EF]">
            Filtered Items Over Time by Category
          </h2>
          <p className="text-xs text-[#8D988C] mt-0.5">
            Stored strictly in local browser extension storage · Today updates live as you block or toggle filters
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {/* Range Switch */}
          <div className="inline-flex items-center p-0.5 rounded bg-[#0C0E0D] border border-[#242A25]">
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  range === opt.id
                    ? 'bg-[#232A24] text-[#F1F5EF]'
                    : 'text-[#8E998D] hover:text-[#DDE3DB]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Chart Type Switch */}
          <div className="inline-flex items-center p-0.5 rounded bg-[#0C0E0D] border border-[#242A25]">
            {(
              [
                { id: 'bar', label: 'Stacked Bar' },
                { id: 'area', label: 'Stacked Area' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChartStyle(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartStyle === opt.id
                    ? 'bg-[#232A24] text-[#F1F5EF]'
                    : 'text-[#8E998D] hover:text-[#DDE3DB]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Monochrome Tabular Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#222823] border-b border-[#242A25] bg-[#101311]">
        <div className="px-5 py-3">
          <div className="text-[11px] text-[#8E998D]">
            Total filtered ({range === '7d' ? '7d' : '30d'})
          </div>
          <div className="font-mono tabular-nums text-lg font-semibold text-[#EEF2EC] mt-0.5">
            {summary.grandTotal.toLocaleString()}
          </div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] text-[#8E998D]">Daily average</div>
          <div className="font-mono tabular-nums text-lg font-semibold text-[#EEF2EC] mt-0.5">
            {summary.avgPerDay.toLocaleString()}
          </div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] text-[#8E998D]">Filtered today (live)</div>
          <div className="font-mono tabular-nums text-lg font-semibold text-[#EEF2EC] mt-0.5">
            {summary.todayVisibleTotal.toLocaleString()}
          </div>
        </div>
        <div className="px-5 py-3">
          <div className="text-[11px] text-[#8E998D]">Largest category</div>
          <div className="text-sm font-semibold text-[#EEF2EC] mt-1 truncate">
            {summary.topEntry.label}
          </div>
        </div>
      </div>

      {/* Interactive Category Legend Filters */}
      <div className="px-5 pt-4 flex flex-wrap items-center gap-4 text-xs">
        {CATEGORIES.map((cat) => {
          const isOn = visibleCategories[cat.key];
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => toggleCategory(cat.key)}
              aria-pressed={isOn}
              className={`inline-flex items-center gap-2 transition-opacity ${
                isOn ? 'opacity-100 text-[#D8E0D7]' : 'opacity-40 text-[#8E998D]'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                style={{ backgroundColor: cat.color }}
              />
              <span>{cat.label}</span>
              <span className="font-mono tabular-nums text-[11px] text-[#8E998D]">
                {summary.totals[cat.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Recharts Canvas */}
      <div className="px-3 sm:px-5 pt-4 pb-5 h-[290px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          {chartStyle === 'bar' ? (
            <BarChart
              data={displayedData}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              barCategoryGap={range === '7d' ? '26%' : '18%'}
            >
              <CartesianGrid
                stroke="#202621"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                stroke="#6E786D"
                tick={{ fill: '#8E998D', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={{ stroke: '#262C27' }}
                minTickGap={range === '30d' ? 18 : 4}
              />
              <YAxis
                stroke="#6E786D"
                tick={{ fill: '#8E998D', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(126, 154, 78, 0.08)' }}
                content={<CustomChartTooltip />}
              />
              {activeSeries.map((series, idx) => (
                <Bar
                  key={series.key}
                  dataKey={series.key}
                  name={series.label}
                  stackId="filtered"
                  fill={series.color}
                  radius={
                    idx === activeSeries.length - 1 ? [3, 3, 0, 0] : [0, 0, 0, 0]
                  }
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          ) : (
            <AreaChart
              data={displayedData}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                stroke="#202621"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="date"
                stroke="#6E786D"
                tick={{ fill: '#8E998D', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={{ stroke: '#262C27' }}
                minTickGap={range === '30d' ? 18 : 4}
              />
              <YAxis
                stroke="#6E786D"
                tick={{ fill: '#8E998D', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<CustomChartTooltip />} />
              {activeSeries.map((series) => (
                <Area
                  key={series.key}
                  type="monotone"
                  dataKey={series.key}
                  name={series.label}
                  stackId="filtered"
                  stroke={series.color}
                  strokeWidth={1.5}
                  fill={series.color}
                  fillOpacity={0.28}
                  isAnimationActive={false}
                />
              ))}
            </AreaChart>
          )}
        </ResponsiveContainer>
      </div>
    </section>
  );
};
