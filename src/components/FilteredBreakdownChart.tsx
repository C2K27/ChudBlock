import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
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
import { FilterCategoryKey, Platform } from '../types/chudblock';
import { SegmentedControl, TACTICAL_EASE } from './MotionControls';

export interface LiveCategoryCounts {
  commentary: number;
  rageBait: number;
  farRight: number;
  farLeft: number;
  manosphere: number;
}

export interface PlatformActivitySummary {
  platform: Platform;
  label: string;
  domain: string;
  enabled: boolean;
  blocked: number;
  spared: number;
}

interface FilteredBreakdownChartProps {
  liveTodayCounts: LiveCategoryCounts;
  extensionEnabled: boolean;
  categoryToggles: Record<FilterCategoryKey, boolean>;
  platformSummary: PlatformActivitySummary[];
  onOpenPlatform: (platform: Platform) => void;
}

type TimeRange = '7d' | '30d';
type ChartStyle = 'bar' | 'area';
type CategoryKey = FilterCategoryKey;

interface CategorySeriesMeta {
  key: CategoryKey;
  label: string;
  color: string;
}

const CATEGORIES: CategorySeriesMeta[] = [
  { key: 'commentary', label: 'Right-Wing Commentary', color: '#60A5FA' },
  { key: 'rageBait', label: 'Anti-Woke Rage-Bait', color: '#F59E0B' },
  { key: 'farRight', label: 'Far-Right', color: '#EF4444' },
  { key: 'farLeft', label: 'Far-Left', color: '#C084FC' },
  { key: 'manosphere', label: 'Manosphere', color: '#94A3B8' },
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

function formatRelativeDate(daysAgo: number): string {
  if (daysAgo === 0) return 'Today';
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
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
    <div className="rounded-lg border border-white/[0.1] bg-[#141417] px-3 py-2 text-xs min-w-[180px] shadow-xl">
      <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-white/[0.08]">
        <span className="font-semibold text-white">{label}</span>
        <span className="font-mono tabular-nums text-zinc-300">{total}</span>
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={entry.dataKey}
            className="flex items-center justify-between gap-4 text-[11px]"
          >
            <span className="flex items-center gap-2 text-zinc-400">
              <span
                className="w-2 h-2 rounded-[2px] shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums text-zinc-100">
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
  categoryToggles,
  platformSummary,
  onOpenPlatform,
}) => {
  const prefersReducedMotion = useReducedMotion();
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
        date: formatRelativeDate(daysAgo),
        ...row,
        total:
          row.commentary + row.rageBait + row.farRight + row.farLeft + row.manosphere,
      };
    });

    const todayCommentary =
      extensionEnabled && categoryToggles.commentary !== false
        ? 14 + liveTodayCounts.commentary
        : 0;
    const todayRageBait =
      extensionEnabled && categoryToggles.rageBait !== false
        ? 11 + liveTodayCounts.rageBait
        : 0;
    const todayFarRight =
      extensionEnabled && categoryToggles.farRight !== false
        ? 5 + liveTodayCounts.farRight
        : 0;
    const todayFarLeft =
      extensionEnabled && categoryToggles.farLeft !== false
        ? 4 + liveTodayCounts.farLeft
        : 0;
    const todayManosphere =
      extensionEnabled && categoryToggles.manosphere !== false
        ? 6 + liveTodayCounts.manosphere
        : 0;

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
  }, [liveTodayCounts, extensionEnabled, categoryToggles]);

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
      (best, cat) =>
        totals[cat.key] > best.count ? { label: cat.label, count: totals[cat.key] } : best,
      { label: 'None', count: 0 }
    );

    return { grandTotal, avgPerDay, todayVisibleTotal, topEntry, totals };
  }, [displayedData, visibleCategories]);

  const toggleCategory = (key: CategoryKey) => {
    setVisibleCategories((prev) => {
      const enabledCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && enabledCount === 1) {
        return prev;
      }
      return { ...prev, [key]: !prev[key] };
    });
  };

  const activeSeries = CATEGORIES.filter((c) => visibleCategories[c.key]);

  return (
    <div className="space-y-8 w-full max-w-full min-w-0">
      {/* Header & Controls */}
      <div className="pb-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-white tracking-tight">
            Activity
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            Local filtering counts · updates live
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <SegmentedControl
            layoutId="activity-range-switch"
            ariaLabel="Activity date range"
            options={[
              { id: '7d', label: '7d' },
              { id: '30d', label: '30d' },
            ]}
            value={range}
            onChange={setRange}
          />

          <SegmentedControl
            layoutId="activity-style-switch"
            ariaLabel="Activity chart style"
            options={[
              { id: 'bar', label: 'Bar' },
              { id: 'area', label: 'Area' },
            ]}
            value={chartStyle}
            onChange={setChartStyle}
          />
        </div>
      </div>

      {/* Hairline Per-Platform Strip */}
      <section
        aria-label="Live platform filtering summary"
        className="grid grid-cols-2 lg:grid-cols-4 border-b border-white/[0.08] pb-6 gap-x-6 gap-y-4"
      >
        {platformSummary.map((plat, index) => (
          <motion.button
            key={plat.platform}
            type="button"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
            transition={{
              duration: prefersReducedMotion ? 0.01 : 0.16,
              delay: prefersReducedMotion ? 0 : index * 0.02,
              ease: TACTICAL_EASE,
            }}
            onClick={() => onOpenPlatform(plat.platform)}
            className="text-left group py-1 transition-colors min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-zinc-200 group-hover:text-white transition-colors">
                {plat.label}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono">
                <span className={plat.enabled && extensionEnabled ? 'text-emerald-400' : 'text-zinc-600'}>
                  {plat.enabled && extensionEnabled ? 'On' : 'Off'}
                </span>
                <ArrowUpRight className="w-3 h-3 text-zinc-600 group-hover:text-zinc-200 transition-colors" />
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-3 text-xs text-zinc-500 tabular-nums">
              <span>
                <strong className="font-mono text-zinc-200">{plat.blocked}</strong> blocked
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-mono text-emerald-400">{plat.spared}</strong> spared
              </span>
            </div>
          </motion.button>
        ))}
      </section>

      {/* Open Tabular Summary + Chart */}
      <section aria-label="Filtered items over time" className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="text-[11px] text-zinc-500">Filtered ({range})</div>
            <div className="font-mono tabular-nums text-xl font-semibold text-white mt-0.5">
              {summary.grandTotal.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Daily average</div>
            <div className="font-mono tabular-nums text-xl font-semibold text-white mt-0.5">
              {summary.avgPerDay.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Today</div>
            <div className="font-mono tabular-nums text-xl font-semibold text-white mt-0.5">
              {summary.todayVisibleTotal.toLocaleString()}
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-[11px] text-zinc-500">Top category</div>
            <div className="text-sm font-semibold text-zinc-100 mt-1.5 truncate">
              {summary.topEntry.label}
            </div>
          </div>
        </div>

        {/* Category Legend Filters */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          {CATEGORIES.map((cat) => {
            const isOn = visibleCategories[cat.key];
            const filterActive = categoryToggles[cat.key] !== false;
            return (
              <motion.button
                key={cat.key}
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                transition={{ duration: 0.08 }}
                onClick={() => toggleCategory(cat.key)}
                aria-pressed={isOn}
                className={`inline-flex items-center gap-2 transition-opacity ${
                  isOn ? 'opacity-100 text-zinc-200' : 'opacity-35 text-zinc-500'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: cat.color }}
                />
                <span>
                  {cat.label}
                  {!filterActive ? ' (off)' : ''}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-zinc-500">
                  {summary.totals[cat.key]}
                </span>
              </motion.button>
            );
          })}
        </div>

        {/* Recharts Canvas */}
        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartStyle === 'bar' ? (
              <BarChart
                data={displayedData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                barCategoryGap={range === '7d' ? '28%' : '20%'}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  stroke="#52525B"
                  tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  minTickGap={range === '30d' ? 18 : 4}
                />
                <YAxis
                  stroke="#52525B"
                  tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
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
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={220}
                    animationEasing="ease-out"
                  />
                ))}
              </BarChart>
            ) : (
              <AreaChart
                data={displayedData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  stroke="#52525B"
                  tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  tickLine={false}
                  axisLine={{ stroke: 'rgba(255,255,255,0.08)' }}
                  minTickGap={range === '30d' ? 18 : 4}
                />
                <YAxis
                  stroke="#52525B"
                  tick={{ fill: '#71717A', fontSize: 11, fontFamily: 'JetBrains Mono' }}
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
                    fillOpacity={0.2}
                    isAnimationActive={!prefersReducedMotion}
                    animationDuration={220}
                    animationEasing="ease-out"
                  />
                ))}
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
};
