import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Plus,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ICON_PATH } from '../data/starterData';
import { ChudBlockConfig, DisplayMode, Platform } from '../types/chudblock';
import { playTactileToggleSound } from '../utils/tactileSound';

interface ExtensionPopupProps {
  config: ChudBlockConfig;
  activePlatform: Platform;
  blockedOnPlatform: number;
  sparedOnPlatform: number;
  totalRulesCount: number;
  onUpdateConfig: (patch: Partial<ChudBlockConfig>) => void;
  onTogglePlatform: (platform: Platform) => void;
  onQuickAdd: (value: string, platform: Platform) => void;
  onOpenBlocklists: () => void;
}

const PLATFORM_LABELS: { id: Platform; label: string }[] = [
  { id: 'youtube', label: 'YouTube' },
  { id: 'x', label: 'X' },
  { id: 'reddit', label: 'Reddit' },
  { id: 'tiktok', label: 'TikTok' },
];

const DISPLAY_MODES: { id: DisplayMode; label: string }[] = [
  { id: 'collapsed', label: 'Collapsed' },
  { id: 'remove', label: 'Remove' },
  { id: 'blur', label: 'Blur' },
];

const ROLL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const ExtensionPopup: React.FC<ExtensionPopupProps> = ({
  config,
  activePlatform,
  blockedOnPlatform,
  sparedOnPlatform,
  totalRulesCount,
  onUpdateConfig,
  onTogglePlatform,
  onQuickAdd,
  onOpenBlocklists,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [quickInput, setQuickInput] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [switchPressed, setSwitchPressed] = useState(false);
  const [incrementBurst, setIncrementBurst] = useState<{ id: number; delta: number } | null>(
    null
  );
  const [isHeaderHighlighted, setIsHeaderHighlighted] = useState(false);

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
      setIsHeaderHighlighted(true);

      const highlightTimer = setTimeout(() => {
        setIsHeaderHighlighted(false);
      }, 450);
      const burstTimer = setTimeout(() => {
        setIncrementBurst((curr) => (curr && curr.id === burstId ? null : curr));
      }, 950);

      return () => {
        clearTimeout(highlightTimer);
        clearTimeout(burstTimer);
      };
    }
  }, [activePlatform, blockedOnPlatform]);

  const handleTogglePower = () => {
    const nextEnabled = !config.enabled;
    if (soundEnabled) {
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
  const rollTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.18, ease: ROLL_EASE };

  return (
    <aside
      aria-label="ChudBlock extension popup"
      className="w-full lg:w-[360px] shrink-0 lg:sticky lg:top-20 self-start rounded-lg border border-[#2A312B] bg-[#121513] overflow-hidden"
    >
      {/* Popup Top Chrome with Full-Width Background Header, Service Worker Counter & Tactile Master Switch */}
      <div className="relative overflow-hidden bg-[#171B18] border-b border-[#262C27]">
        <img
          src={ICON_PATH}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0C0E0D]/80 via-[#0C0E0D]/74 to-[#0C0E0D]/88"
        />
        <div className="relative z-10 flex items-center justify-between gap-2.5 px-4 py-3.5">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white leading-tight truncate">
              ChudBlock
            </div>
            <div className="text-[11px] text-[#C2CBC0] leading-tight mt-0.5 truncate">
              {siteActive
                ? `Filtering ${PLATFORM_LABELS.find((p) => p.id === activePlatform)?.label}`
                : 'Filtering paused'}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
          {/* Header Block Counter synchronized with background service worker */}
          <div
            aria-live="polite"
            title="Blocked on active tab (background service worker counter)"
            className={`relative inline-flex items-center gap-1.5 px-2 py-1 rounded border font-mono text-xs tabular-nums transition-colors duration-200 ${
              isHeaderHighlighted
                ? 'bg-[#1D2618] border-[#7E9A4E] text-[#E8F1E1]'
                : 'bg-[#101311] border-[#282F29] text-[#CFD8CE]'
            }`}
          >
            <span className="text-[10px] text-[#848F83] uppercase tracking-wider">
              Blk
            </span>
            <span className="relative inline-flex h-4 min-w-[1.25rem] justify-end overflow-hidden leading-4">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={`${activePlatform}-${blockedOnPlatform}`}
                  initial={prefersReducedMotion ? { opacity: 1 } : { y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: -10, opacity: 0 }}
                  transition={rollTransition}
                  className="font-semibold"
                >
                  {blockedOnPlatform}
                </motion.span>
              </AnimatePresence>
            </span>

            {/* Floating +N Increment Delta */}
            <AnimatePresence>
              {incrementBurst && !prefersReducedMotion && (
                <motion.span
                  key={incrementBurst.id}
                  initial={{ y: 4, opacity: 0 }}
                  animate={{ y: -13, opacity: 1 }}
                  exit={{ y: -19, opacity: 0 }}
                  transition={{ duration: 0.45, ease: ROLL_EASE }}
                  className="pointer-events-none absolute -top-1 right-1 font-mono text-[11px] font-semibold text-[#95B55E]"
                >
                  +{incrementBurst.delta}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* Tactile Mechanical Master Power Switch */}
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
            transition={{ duration: 0.1 }}
            className={`relative inline-flex items-center w-[74px] h-8 p-1 rounded-md border transition-colors duration-150 select-none shrink-0 ${
              config.enabled
                ? 'bg-[#212B19] border-[#667F3C]'
                : 'bg-[#101311] border-[#2E352F]'
            }`}
          >
            {/* Track Labels */}
            <span
              className={`absolute left-2 font-mono text-[10px] font-semibold transition-opacity duration-150 ${
                config.enabled ? 'text-[#B9DC7D] opacity-100' : 'opacity-0'
              }`}
            >
              ON
            </span>
            <span
              className={`absolute right-2 font-mono text-[10px] font-semibold transition-opacity duration-150 ${
                !config.enabled ? 'text-[#8C968B] opacity-100' : 'opacity-0'
              }`}
            >
              OFF
            </span>

            {/* Sliding Tactile Thumb with Grip Lines */}
            <motion.span
              animate={{
                x: config.enabled ? 36 : 0,
                scaleX: switchPressed && !prefersReducedMotion ? 1.08 : 1,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0.01 }
                  : { type: 'spring', stiffness: 580, damping: 34, mass: 0.7 }
              }
              className={`relative z-10 flex items-center justify-center gap-[2px] w-7 h-6 rounded-[4px] border shadow-sm transition-colors duration-150 ${
                config.enabled
                  ? 'bg-[#86A453] border-[#A7C76F]'
                  : 'bg-[#2A302B] border-[#3F4840]'
              }`}
            >
              <span
                className={`w-[1.5px] h-2.5 rounded-full ${
                  config.enabled ? 'bg-[#1D2715]/60' : 'bg-[#0C0E0D]/70'
                }`}
              />
              <span
                className={`w-[1.5px] h-2.5 rounded-full ${
                  config.enabled ? 'bg-[#1D2715]/60' : 'bg-[#0C0E0D]/70'
                }`}
              />
            </motion.span>
          </motion.button>
          </div>
        </div>
      </div>

      {/* Live Tab Counters */}
      <div className="grid grid-cols-3 divide-x divide-[#242A25] border-b border-[#262C27] bg-[#101311]">
        <div className="px-3.5 py-3">
          <div className="relative h-6 overflow-hidden font-mono tabular-nums text-lg font-semibold text-[#EEF2EC] leading-6">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`stat-${activePlatform}-${blockedOnPlatform}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { y: 12, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { y: -12, opacity: 0 }}
                transition={rollTransition}
                className="inline-block"
              >
                {blockedOnPlatform}
              </motion.span>
            </AnimatePresence>
          </div>
          <div className="text-[11px] text-[#8E998D] mt-0.5">Hidden here</div>
        </div>
        <div className="px-3.5 py-3">
          <div className="font-mono tabular-nums text-lg font-semibold text-[#EEF2EC]">
            {sparedOnPlatform}
          </div>
          <div className="text-[11px] text-[#8E998D] mt-0.5">Context spared</div>
        </div>
        <div className="px-3.5 py-3">
          <div className="font-mono tabular-nums text-lg font-semibold text-[#EEF2EC]">
            {totalRulesCount}
          </div>
          <div className="text-[11px] text-[#8E998D] mt-0.5">Active rules</div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Replacement Mode */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[#C5CEC3]">Feed replacement</span>
            <span className="text-[11px] text-[#859084]">
              {config.displayMode === 'collapsed'
                ? 'Bar + Peek'
                : config.displayMode === 'remove'
                  ? 'Seamless hide'
                  : 'Blur + Reveal'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#0C0E0D] border border-[#242A25]">
            {DISPLAY_MODES.map((mode) => {
              const active = config.displayMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateConfig({ displayMode: mode.id })}
                  className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#232A24] text-[#F1F5EF] border border-[#3A453B]'
                      : 'text-[#8E998D] hover:text-[#D5DDD3] border border-transparent'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Platform Switches */}
        <div>
          <div className="text-xs font-medium text-[#C5CEC3] mb-2">Enabled platforms</div>
          <div className="grid grid-cols-2 gap-1.5">
            {PLATFORM_LABELS.map((plat) => {
              const isEnabled = config.platforms[plat.id];
              const isCurrent = plat.id === activePlatform;
              return (
                <button
                  key={plat.id}
                  type="button"
                  onClick={() => onTogglePlatform(plat.id)}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-md border text-xs transition-colors ${
                    isEnabled
                      ? 'bg-[#181D19] border-[#313B32] text-[#E6EAE4]'
                      : 'bg-[#0F1210] border-[#212622] text-[#6F796E]'
                  }`}
                >
                  <span className="truncate font-medium">
                    {plat.label}
                    {isCurrent ? ' (Tab)' : ''}
                  </span>
                  <span
                    className={`font-mono text-[11px] ml-2 shrink-0 ${
                      isEnabled ? 'text-[#95B55E]' : 'text-[#6A7369]'
                    }`}
                  >
                    {isEnabled ? 'On' : 'Off'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Protection Toggles */}
        <div className="space-y-2 pt-1 border-t border-[#222823]">
          <button
            type="button"
            onClick={() =>
              onUpdateConfig({ contextShieldEnabled: !config.contextShieldEnabled })
            }
            className="w-full flex items-center justify-between py-1.5 text-left group"
          >
            <div className="flex items-start gap-2.5 pr-3">
              <Shield className="w-4 h-4 text-[#95B55E] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-medium text-[#E4E9E2] group-hover:text-white">
                  Context Shield
                </div>
                <div className="text-[11px] text-[#889387]">
                  Spare news, research, and critique
                </div>
              </div>
            </div>
            <span
              className={`font-mono text-xs shrink-0 ${
                config.contextShieldEnabled ? 'text-[#95B55E]' : 'text-[#737D72]'
              }`}
            >
              {config.contextShieldEnabled ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateConfig({ blockFarLeftExtremists: !config.blockFarLeftExtremists })
            }
            className="w-full flex items-center justify-between py-1.5 text-left group"
          >
            <div className="flex items-start gap-2.5 pr-3">
              <ShieldAlert
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  config.blockFarLeftExtremists ? 'text-[#C2859C]' : 'text-[#6F796E]'
                }`}
              />
              <div>
                <div className="text-xs font-medium text-[#E4E9E2] group-hover:text-white">
                  Far-Left Extremists
                </div>
                <div className="text-[11px] text-[#889387]">
                  Block tankie clips & violent rhetoric
                </div>
              </div>
            </div>
            <span
              className={`font-mono text-xs shrink-0 ${
                config.blockFarLeftExtremists ? 'text-[#95B55E]' : 'text-[#737D72]'
              }`}
            >
              {config.blockFarLeftExtremists ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateConfig({ showInlineButtons: !config.showInlineButtons })}
            className="w-full flex items-center justify-between py-1.5 text-left group"
          >
            <div className="flex items-start gap-2.5 pr-3">
              {config.showInlineButtons ? (
                <Eye className="w-4 h-4 text-[#D99B26] mt-0.5 shrink-0" />
              ) : (
                <EyeOff className="w-4 h-4 text-[#6F796E] mt-0.5 shrink-0" />
              )}
              <div>
                <div className="text-xs font-medium text-[#E4E9E2] group-hover:text-white">
                  Inline Block Buttons
                </div>
                <div className="text-[11px] text-[#889387]">
                  Show quick button on cards and replies
                </div>
              </div>
            </div>
            <span
              className={`font-mono text-xs shrink-0 ${
                config.showInlineButtons ? 'text-[#95B55E]' : 'text-[#737D72]'
              }`}
            >
              {config.showInlineButtons ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateConfig({ filterComments: !config.filterComments })}
            className="w-full flex items-center justify-between py-1.5 text-left group"
          >
            <div className="flex items-start gap-2.5 pr-3">
              <SlidersHorizontal className="w-4 h-4 text-[#9BA69A] mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-medium text-[#E4E9E2] group-hover:text-white">
                  Filter Comment Threads
                </div>
                <div className="text-[11px] text-[#889387]">
                  Collapse toxic replies inside posts
                </div>
              </div>
            </div>
            <span
              className={`font-mono text-xs shrink-0 ${
                config.filterComments ? 'text-[#95B55E]' : 'text-[#737D72]'
              }`}
            >
              {config.filterComments ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className="w-full flex items-center justify-between py-1.5 text-left group"
          >
            <div className="flex items-start gap-2.5 pr-3">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#9BA69A] mt-0.5 shrink-0" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#6F796E] mt-0.5 shrink-0" />
              )}
              <div>
                <div className="text-xs font-medium text-[#E4E9E2] group-hover:text-white">
                  Switch Click Sound
                </div>
                <div className="text-[11px] text-[#889387]">
                  Tactile audio click on power toggle
                </div>
              </div>
            </div>
            <span
              className={`font-mono text-xs shrink-0 ${
                soundEnabled ? 'text-[#95B55E]' : 'text-[#737D72]'
              }`}
            >
              {soundEnabled ? 'On' : 'Off'}
            </span>
          </button>
        </div>

        {/* Quick Block Input */}
        <form onSubmit={handleSubmit} className="pt-2 border-t border-[#222823] space-y-2">
          <label htmlFor="popup-quick-add" className="block text-xs font-medium text-[#C5CEC3]">
            Quick block creator or keyword
          </label>
          <div className="flex gap-1.5">
            <input
              id="popup-quick-add"
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="@handle, u/user, or phrase"
              className="flex-1 min-w-0 px-2.5 py-2 text-xs rounded-md bg-[#0C0E0D] border border-[#2B322C] text-[#EEF2EC] placeholder:text-[#687267] focus:border-[#7E9A4E] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-md bg-[#D99B26] text-[#0C0E0D] hover:bg-[#EAB348] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </form>

        {/* Manage Lists & Quiet Support Action */}
        <div className="pt-2 border-t border-[#222823] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-[#879286]">
            <Lock className="w-3.5 h-3.5 text-[#7E9A4E] shrink-0" />
            <span>100% local</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <a
              href="https://buymeacoffee.com/zhmurki"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#8E998D] hover:text-[#EAB348] transition-colors whitespace-nowrap"
              title="Support ChudBlock on Buy Me a Coffee"
            >
              Donate
            </a>
            <span className="text-[#363E37]" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onOpenBlocklists}
              className="font-medium text-[#95B55E] hover:text-[#B5D67C] transition-colors whitespace-nowrap"
            >
              Settings
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
