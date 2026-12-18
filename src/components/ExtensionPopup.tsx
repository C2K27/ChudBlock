import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BANNER_PATH, FILTER_CATEGORY_META } from '../data/starterData';
import {
  ChudBlockConfig,
  DisplayMode,
  FilterCategoryKey,
  Platform,
} from '../types/chudblock';
import { playTactileToggleSound } from '../utils/tactileSound';
import {
  SegmentedControl,
  TACTICAL_EASE,
  TACTICAL_SPRING,
  TactileSwitch,
} from './MotionControls';

interface ExtensionPopupProps {
  config: ChudBlockConfig;
  activePlatform: Platform;
  blockedOnPlatform: number;
  totalRulesCount: number;
  allowlistCount: number;
  onUpdateConfig: (patch: Partial<ChudBlockConfig>) => void;
  onTogglePlatform: (platform: Platform) => void;
  onToggleCategory: (category: FilterCategoryKey) => void;
  onApplyCategoryPreset: (preset: 'all' | 'extremists') => void;
  onQuickAdd: (value: string, platform: Platform) => void;
  onOpenBlocklists: () => void;
}

const PLATFORM_LABELS: { id: Platform; label: string; short: string }[] = [
  { id: 'youtube', label: 'YouTube', short: 'YT' },
  { id: 'x', label: 'X', short: 'X' },
  { id: 'reddit', label: 'Reddit', short: 'Reddit' },
  { id: 'tiktok', label: 'TikTok', short: 'TikTok' },
];

const DISPLAY_MODES: { id: DisplayMode; label: string }[] = [
  { id: 'collapsed', label: 'Collapsed' },
  { id: 'remove', label: 'Remove' },
  { id: 'blur', label: 'Blur' },
];

export const ExtensionPopup: React.FC<ExtensionPopupProps> = ({
  config,
  activePlatform,
  blockedOnPlatform,
  totalRulesCount,
  allowlistCount,
  onUpdateConfig,
  onTogglePlatform,
  onToggleCategory,
  onApplyCategoryPreset,
  onQuickAdd,
  onOpenBlocklists,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [popupTab, setPopupTab] = useState<'controls' | 'categories'>('controls');
  const [quickInput, setQuickInput] = useState('');
  const [switchPressed, setSwitchPressed] = useState(false);
  const [incrementBurst, setIncrementBurst] = useState<{ id: number; delta: number } | null>(
    null
  );

  const prevPlatformRef = useRef<Platform>(activePlatform);
  const prevBlockedRef = useRef<number>(blockedOnPlatform);

  useEffect(() => {
    const sameTab = prevPlatformRef.current === activePlatform;
    const delta = blockedOnPlatform - prevBlockedRef.current;

    prevPlatformRef.current = activePlatform;
    prevBlockedRef.current = blockedOnPlatform;

    if (sameTab && delta > 0) {
      const burstId = Date.now();
      setIncrementBurst({ id: burstId, delta });
      const burstTimer = setTimeout(() => {
        setIncrementBurst((curr) => (curr && curr.id === burstId ? null : curr));
      }, 900);
      return () => clearTimeout(burstTimer);
    }
  }, [activePlatform, blockedOnPlatform]);

  const handleTogglePower = () => {
    const nextEnabled = !config.enabled;
    if (config.soundEnabled) {
      playTactileToggleSound(nextEnabled);
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(nextEnabled ? 12 : 8);
      } catch {
        // Ignore vibration restrictions
      }
    }
    onUpdateConfig({ enabled: nextEnabled });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickInput.trim();
    if (!cleaned) return;
    onQuickAdd(cleaned, activePlatform);
    setQuickInput('');
  };

  const siteActive = config.enabled && config.platforms[activePlatform];
  const enabledCategoryCount = Object.values(config.categoryToggles).filter(Boolean).length;
  const rollTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.17, ease: TACTICAL_EASE };
  const tabPanelTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.15, ease: TACTICAL_EASE };

  return (
    <aside
      aria-label="ChudBlock extension popup"
      className="w-full lg:w-[360px] max-w-full min-w-0 shrink-0 lg:sticky lg:top-[84px] self-start rounded-xl border border-white/[0.08] bg-[#111113] overflow-hidden shadow-2xl shadow-black/40"
    >
      {/* Subtle Wide-Banner Header Fading Into Carbon Surface */}
      <div className="relative overflow-hidden border-b border-white/[0.08]">
        <img
          src={BANNER_PATH}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[center_35%] opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#09090B]/70 via-[#09090B]/65 to-[#111113]"
        />
        <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-4">
          <div className="min-w-0">
            <div className="font-display text-sm font-semibold text-white leading-tight truncate">
              ChudBlock
            </div>
            <div className="text-[11px] text-zinc-300 leading-tight mt-0.5 truncate">
              {siteActive
                ? PLATFORM_LABELS.find((p) => p.id === activePlatform)?.label
                : 'Paused'}
            </div>
          </div>

          <motion.button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            aria-label={config.enabled ? 'Pause ChudBlock' : 'Enable ChudBlock'}
            onClick={handleTogglePower}
            onPointerDown={() => setSwitchPressed(true)}
            onPointerUp={() => setSwitchPressed(false)}
            onPointerLeave={() => setSwitchPressed(false)}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            transition={{ duration: 0.09 }}
            className={`relative inline-flex items-center w-[66px] h-7 p-0.5 rounded-full border transition-colors duration-150 select-none shrink-0 ${
              config.enabled
                ? 'bg-emerald-500/20 border-emerald-500/45'
                : 'bg-zinc-950/80 border-white/[0.12]'
            }`}
          >
            <span
              className={`absolute left-2.5 font-mono text-[9px] font-semibold transition-opacity duration-150 ${
                config.enabled ? 'text-emerald-300 opacity-100' : 'opacity-0'
              }`}
            >
              ON
            </span>
            <span
              className={`absolute right-2 font-mono text-[9px] font-semibold transition-opacity duration-150 ${
                !config.enabled ? 'text-zinc-500 opacity-100' : 'opacity-0'
              }`}
            >
              OFF
            </span>

            <motion.span
              animate={{
                x: config.enabled ? 36 : 0,
                scaleX: switchPressed && !prefersReducedMotion ? 1.08 : 1,
              }}
              transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
              className={`relative z-10 w-5 h-5 rounded-full shadow-sm transition-colors duration-150 ${
                config.enabled ? 'bg-emerald-400' : 'bg-zinc-500'
              }`}
            />
          </motion.button>
        </div>
      </div>

      {/* Minimal 2-Metric Hairline Strip */}
      <div className="grid grid-cols-2 divide-x divide-white/[0.06] border-b border-white/[0.08] bg-[#0D0D0F]">
        <div className="relative px-4 py-2.5 flex items-baseline justify-between gap-2">
          <span className="text-[11px] text-zinc-500">Hidden</span>
          <div className="relative flex items-baseline gap-1.5">
            <AnimatePresence>
              {incrementBurst && !prefersReducedMotion && (
                <motion.span
                  key={incrementBurst.id}
                  initial={{ y: 4, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: -6, opacity: 0 }}
                  transition={{ duration: 0.32, ease: TACTICAL_EASE }}
                  className="font-mono text-[11px] font-semibold text-emerald-400"
                >
                  +{incrementBurst.delta}
                </motion.span>
              )}
            </AnimatePresence>
            <div className="relative h-5 overflow-hidden font-mono tabular-nums text-sm font-semibold text-zinc-100 leading-5">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`stat-${activePlatform}-${blockedOnPlatform}`}
                  initial={prefersReducedMotion ? { opacity: 1 } : { y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: -10, opacity: 0 }}
                  transition={rollTransition}
                  className="inline-block"
                >
                  {blockedOnPlatform}
                </motion.span>
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 flex items-baseline justify-between gap-2">
          <span className="text-[11px] text-zinc-500">Rules</span>
          <div className="relative h-5 overflow-hidden font-mono tabular-nums text-sm font-semibold text-zinc-100 leading-5">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`rules-${totalRulesCount}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { y: -10, opacity: 0 }}
                transition={rollTransition}
                className="inline-block"
              >
                {totalRulesCount}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Gliding Popup Tabs: Controls | Categories */}
      <div
        role="tablist"
        aria-label="Popup views"
        className="grid grid-cols-2 border-b border-white/[0.08]"
      >
        {(
          [
            { id: 'controls', label: 'Controls' },
            { id: 'categories', label: `Categories ${enabledCategoryCount}/5` },
          ] as const
        ).map((tab) => {
          const active = popupTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPopupTab(tab.id)}
              className={`relative py-2.5 text-xs font-medium transition-colors whitespace-nowrap tabular-nums ${
                active ? 'text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              {tab.label}
              {active && (
                <motion.span
                  layoutId="popup-tab-indicator"
                  transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
                  className="absolute bottom-0 inset-x-0 h-[1.5px] bg-white"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="p-4 space-y-4">
        <AnimatePresence mode="wait" initial={false}>
          {popupTab === 'controls' ? (
            <motion.div
              key="popup-controls"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -5 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -5 }}
              transition={tabPanelTransition}
              className="space-y-4"
            >
              {/* Feed Replacement */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-400">Replacement</div>
                <SegmentedControl
                  layoutId="popup-display-mode"
                  ariaLabel="Feed replacement mode"
                  options={DISPLAY_MODES}
                  value={config.displayMode}
                  onChange={(mode) => onUpdateConfig({ displayMode: mode })}
                  fullWidth
                />
              </div>

              {/* Single-Row Site Switches */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-zinc-400">Sites</div>
                <div className="grid grid-cols-4 gap-1.5">
                  {PLATFORM_LABELS.map((plat) => {
                    const isEnabled = config.platforms[plat.id];
                    const isCurrent = plat.id === activePlatform;
                    return (
                      <motion.button
                        key={plat.id}
                        type="button"
                        whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                        transition={{ duration: 0.08 }}
                        onClick={() => onTogglePlatform(plat.id)}
                        title={`${plat.label} (${isEnabled ? 'On' : 'Off'})`}
                        className={`flex flex-col items-center justify-center py-2 px-1 rounded-md border text-xs transition-colors ${
                          isEnabled
                            ? isCurrent
                              ? 'bg-[#1A1A1E] border-white/[0.2] text-white'
                              : 'bg-[#141417] border-white/[0.08] text-zinc-200 hover:border-white/[0.16]'
                            : 'bg-[#0C0C0E] border-white/[0.05] text-zinc-500 hover:border-white/[0.12]'
                        }`}
                      >
                        <span className="font-medium leading-tight">{plat.short}</span>
                        <span
                          className={`font-mono text-[10px] mt-0.5 ${
                            isEnabled ? 'text-emerald-400' : 'text-zinc-600'
                          }`}
                        >
                          {isEnabled ? 'On' : 'Off'}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Block Input */}
              <form onSubmit={handleSubmit} className="space-y-1.5">
                <label
                  htmlFor="popup-quick-add"
                  className="block text-[11px] font-medium text-zinc-400"
                >
                  Quick block
                </label>
                <div className="flex gap-1.5 min-w-0">
                  <input
                    id="popup-quick-add"
                    type="text"
                    value={quickInput}
                    onChange={(e) => setQuickInput(e.target.value)}
                    placeholder="@handle, u/user, or phrase"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md bg-[#09090B] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/30 focus:outline-none transition-colors"
                  />
                  <motion.button
                    type="submit"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    transition={{ duration: 0.08 }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-100 text-zinc-950 hover:bg-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </motion.button>
                </div>
              </form>
            </motion.div>
          ) : (
            <motion.div
              key="popup-categories"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 5 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 5 }}
              transition={tabPanelTransition}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span>Starter categories</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onApplyCategoryPreset('all')}
                    className="text-zinc-200 hover:text-white font-medium transition-colors"
                  >
                    All on
                  </button>
                  <span className="text-zinc-700" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onApplyCategoryPreset('extremists')}
                    className="text-zinc-400 hover:text-white font-medium transition-colors"
                  >
                    Extremists only
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {FILTER_CATEGORY_META.map((cat) => {
                  const isOn = config.categoryToggles[cat.key] !== false;
                  return (
                    <div
                      key={cat.key}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-[2px] shrink-0 transition-opacity"
                          style={{
                            backgroundColor: cat.color,
                            opacity: isOn ? 1 : 0.3,
                          }}
                        />
                        <span
                          className={`text-xs font-medium truncate transition-colors ${
                            isOn ? 'text-zinc-100' : 'text-zinc-500'
                          }`}
                        >
                          {cat.label}
                        </span>
                      </div>
                      <TactileSwitch
                        checked={isOn}
                        onChange={() => onToggleCategory(cat.key)}
                        ariaLabel={`Toggle ${cat.label}`}
                      />
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Minimal Footer */}
        <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
          <span className="text-zinc-500 truncate tabular-nums">
            Local only{allowlistCount > 0 ? ` · ${allowlistCount} allowed` : ''}
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="https://buymeacoffee.com/zhmurki"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 hover:text-amber-400 transition-colors whitespace-nowrap"
              title="Support ChudBlock on Buy Me a Coffee"
            >
              Donate
            </a>
            <span className="text-zinc-700" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenBlocklists}
              className="font-medium text-zinc-200 hover:text-white transition-colors whitespace-nowrap"
            >
              Settings
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
