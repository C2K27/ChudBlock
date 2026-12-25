import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { FILTER_CATEGORY_META } from '../data/starterData';
import {
  classifyCategory,
  exportProfileBackup,
  exportToChudBlockJson,
  exportToPlainText,
  exportToUBlockOrigin,
  parseImportedList,
} from '../engine/matcher';
import {
  AllowlistedChannel,
  BlockedCreator,
  ChudBlockConfig,
  CommunitySubscription,
  DisplayMode,
  FilterCategoryKey,
  KeywordRule,
  LiveUpdateIntervalMinutes,
  Platform,
} from '../types/chudblock';
import {
  SegmentedControl,
  TACTICAL_EASE,
  TactileSwitch,
} from './MotionControls';
import { formatRelativeTime } from './NotificationCenter';

type SettingsTab = 'categories' | 'rules' | 'subscriptions' | 'backup';

interface BlocklistStudioProps {
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  allowlist: AllowlistedChannel[];
  subscriptions: CommunitySubscription[];
  checkingUpdates: boolean;
  lastCheckedAt: string | null;
  lastUpdateSummary: string;
  onCheckLiveUpdates: () => void;
  onUpdateConfig: (patch: Partial<ChudBlockConfig>) => void;
  onAddCreator: (handle: string, displayName: string, platform: Platform) => void;
  onRemoveCreator: (id: string) => void;
  onToggleMuteCreator: (id: string) => void;
  onBulkMuteCreators: (ids: string[], muted: boolean) => void;
  onAddKeyword: (phrase: string, weight: number, category: string) => void;
  onRemoveKeyword: (id: string) => void;
  onToggleMuteKeyword: (id: string) => void;
  onBulkMuteKeywords: (ids: string[], muted: boolean) => void;
  onUnmuteAll: () => void;
  onAddAllowlist: (
    handle: string,
    displayName: string,
    platform: Platform | 'all'
  ) => void;
  onRemoveAllowlist: (id: string) => void;
  onToggleCategory: (category: FilterCategoryKey) => void;
  onSetAllCategories: (enabled: boolean) => void;
  onToggleSubscription: (id: string) => void;
  onAddCustomSubscription: (
    name: string,
    url: string,
    parsedCreators: Omit<BlockedCreator, 'id' | 'source' | 'subscriptionId' | 'addedAt'>[],
    parsedKeywords: Omit<KeywordRule, 'id' | 'source' | 'subscriptionId'>[]
  ) => void;
  onRestoreBackup: (rawJson: string) => { ok: boolean; error?: string };
  onResetDefaults: () => void;
  onNotify: (msg: string) => void;
}

const DISPLAY_MODE_OPTIONS: { id: DisplayMode; label: string }[] = [
  { id: 'collapsed', label: 'Collapsed' },
  { id: 'remove', label: 'Remove' },
  { id: 'blur', label: 'Blur' },
];

const UPDATE_INTERVAL_OPTIONS: { id: string; label: string }[] = [
  { id: '0', label: 'Off' },
  { id: '15', label: '15m' },
  { id: '60', label: '1h' },
  { id: '360', label: '6h' },
  { id: '1440', label: '24h' },
];

export const BlocklistStudio: React.FC<BlocklistStudioProps> = ({
  config,
  creators,
  keywords,
  allowlist,
  subscriptions,
  checkingUpdates,
  lastCheckedAt,
  lastUpdateSummary,
  onCheckLiveUpdates,
  onUpdateConfig,
  onAddCreator,
  onRemoveCreator,
  onToggleMuteCreator,
  onBulkMuteCreators,
  onAddKeyword,
  onRemoveKeyword,
  onToggleMuteKeyword,
  onBulkMuteKeywords,
  onUnmuteAll,
  onAddAllowlist,
  onRemoveAllowlist,
  onToggleCategory,
  onSetAllCategories,
  onToggleSubscription,
  onAddCustomSubscription,
  onRestoreBackup,
  onResetDefaults,
  onNotify,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<SettingsTab>('categories');

  const [newHandle, setNewHandle] = useState('');
  const [newPlatform, setNewPlatform] = useState<Platform>('youtube');
  const [newKeyword, setNewKeyword] = useState('');
  const [newWeight, setNewWeight] = useState<number>(2);
  const [newAllowHandle, setNewAllowHandle] = useState('');
  const [newAllowPlatform, setNewAllowPlatform] = useState<Platform | 'all'>('all');
  const [ruleFilter, setRuleFilter] = useState('');
  const [ruleCategoryFilter, setRuleCategoryFilter] = useState<
    'all' | 'muted' | FilterCategoryKey
  >('all');

  const [confirmingReset, setConfirmingReset] = useState(false);

  const [subName, setSubName] = useState('');
  const [subUrl, setSubUrl] = useState('');
  const [subRawText, setSubRawText] = useState('');
  const [subLoading, setSubLoading] = useState(false);

  const [exportFormat, setExportFormat] = useState<'json' | 'ublock' | 'plaintext'>('ublock');
  const [copiedExport, setCopiedExport] = useState(false);
  const [restoreJsonText, setRestoreJsonText] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [liveFeedUrlInput, setLiveFeedUrlInput] = useState(config.liveFeedUrl || '/rules.json');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLiveFeedUrlInput(config.liveFeedUrl || '/rules.json');
  }, [config.liveFeedUrl]);

  useEffect(() => {
    if (!confirmingReset) return;
    const timer = setTimeout(() => setConfirmingReset(false), 4000);
    return () => clearTimeout(timer);
  }, [confirmingReset]);

  const categoryCounts = useMemo(() => {
    const counts: Record<FilterCategoryKey, { creators: number; keywords: number }> = {
      commentary: { creators: 0, keywords: 0 },
      rageBait: { creators: 0, keywords: 0 },
      farRight: { creators: 0, keywords: 0 },
      farLeft: { creators: 0, keywords: 0 },
      manosphere: { creators: 0, keywords: 0 },
    };
    for (const c of creators) {
      if (!c.muted) counts[classifyCategory(c.category)].creators += 1;
    }
    for (const k of keywords) {
      if (!k.muted) counts[classifyCategory(k.category)].keywords += 1;
    }
    return counts;
  }, [creators, keywords]);

  const filteredCreators = useMemo(() => {
    const q = ruleFilter.trim().toLowerCase();
    return creators.filter((c) => {
      if (ruleCategoryFilter === 'muted' && !c.muted) return false;
      if (
        ruleCategoryFilter !== 'all' &&
        ruleCategoryFilter !== 'muted' &&
        classifyCategory(c.category) !== ruleCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.handle.toLowerCase().includes(q) ||
        c.displayName.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [creators, ruleFilter, ruleCategoryFilter]);

  const filteredKeywords = useMemo(() => {
    const q = ruleFilter.trim().toLowerCase();
    return keywords.filter((k) => {
      if (ruleCategoryFilter === 'muted' && !k.muted) return false;
      if (
        ruleCategoryFilter !== 'all' &&
        ruleCategoryFilter !== 'muted' &&
        classifyCategory(k.category) !== ruleCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        k.phrase.toLowerCase().includes(q) || k.category.toLowerCase().includes(q)
      );
    });
  }, [keywords, ruleFilter, ruleCategoryFilter]);

  const mutableMatchingCreatorIds = useMemo(
    () =>
      filteredCreators
        .filter((c) => c.source !== 'subscription')
        .map((c) => c.id),
    [filteredCreators]
  );

  const mutableMatchingKeywordIds = useMemo(
    () =>
      filteredKeywords
        .filter((k) => k.source !== 'subscription')
        .map((k) => k.id),
    [filteredKeywords]
  );

  const mutedCount = useMemo(
    () =>
      creators.filter((c) => c.muted).length + keywords.filter((k) => k.muted).length,
    [creators, keywords]
  );

  const exportOutput = useMemo(() => {
    if (exportFormat === 'json') return exportToChudBlockJson(creators, keywords, allowlist);
    if (exportFormat === 'ublock') return exportToUBlockOrigin(creators, keywords);
    return exportToPlainText(creators, keywords);
  }, [exportFormat, creators, keywords, allowlist]);

  const handleAddCreatorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newHandle.trim();
    if (!trimmed) return;
    const formatted =
      trimmed.startsWith('@') || trimmed.startsWith('u/')
        ? trimmed
        : newPlatform === 'reddit'
          ? `u/${trimmed}`
          : `@${trimmed}`;
    onAddCreator(formatted, formatted.replace(/^(@|u\/)/, ''), newPlatform);
    setNewHandle('');
  };

  const handleAddKeywordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newKeyword.trim();
    if (!trimmed) return;
    onAddKeyword(
      trimmed,
      newWeight,
      newWeight === 3 ? 'Hard Block' : 'Custom Rage-Bait'
    );
    setNewKeyword('');
  };

  const handleAddAllowlistSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newAllowHandle.trim();
    if (!trimmed) return;
    const formatted =
      trimmed.startsWith('@') || trimmed.startsWith('u/')
        ? trimmed
        : newAllowPlatform === 'reddit'
          ? `u/${trimmed}`
          : `@${trimmed}`;
    onAddAllowlist(formatted, formatted.replace(/^(@|u\/)/, ''), newAllowPlatform);
    setNewAllowHandle('');
  };

  const handleImportSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = subUrl.trim();
    const cleanName = subName.trim() || 'Community List';
    let payloadText = subRawText.trim();

    if (!payloadText && cleanUrl) {
      setSubLoading(true);
      try {
        const res = await fetch(cleanUrl);
        if (res.ok) {
          payloadText = await res.text();
        }
      } catch {
      } finally {
        setSubLoading(false);
      }
    }

    if (!payloadText) {
      onNotify('Could not fetch URL. Paste list contents below instead.');
      return;
    }

    const parsed = parseImportedList(payloadText);
    if (parsed.creators.length === 0 && parsed.keywords.length === 0) {
      onNotify('No valid handles or keywords found.');
      return;
    }

    onAddCustomSubscription(
      cleanName,
      cleanUrl || 'local://pasted-blocklist',
      parsed.creators,
      parsed.keywords
    );
    setSubName('');
    setSubUrl('');
    setSubRawText('');
  };

  const handleCopyExport = () => {
    navigator.clipboard?.writeText(exportOutput);
    setCopiedExport(true);
    onNotify('Copied filter rules');
    setTimeout(() => setCopiedExport(false), 1800);
  };

  const handleDownloadExport = () => {
    const ext = exportFormat === 'json' ? 'json' : 'txt';
    const blob = new Blob([exportOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chudblock-${exportFormat}-rules.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownloadProfileBackup = () => {
    const json = exportProfileBackup({
      config,
      creators,
      keywords,
      allowlist,
      subscriptions,
    });
    const today = new Date().toISOString().split('T')[0];
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chudblock-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`Downloaded chudblock-backup-${today}.json`);
  };

  const handleRestoreFromFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = onRestoreBackup(text);
      if (result.ok) {
        setRestoreError(null);
        setRestoreJsonText('');
      } else {
        setRestoreError(result.error || 'Could not restore backup.');
      }
    } catch {
      setRestoreError('Could not read the selected file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRestoreFromText = (e: React.FormEvent) => {
    e.preventDefault();
    const result = onRestoreBackup(restoreJsonText);
    if (result.ok) {
      setRestoreError(null);
      setRestoreJsonText('');
    } else {
      setRestoreError(result.error || 'Could not restore backup.');
    }
  };

  const tabTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.15, ease: TACTICAL_EASE };

  return (
    <div className="space-y-8 w-full max-w-full min-w-0">
      <div className="space-y-4 border-b border-white/[0.08]">
        <h1 className="font-display text-xl font-semibold text-white tracking-tight">
          Settings
        </h1>
        <SegmentedControl
          layoutId="settings-sub-tab"
          ariaLabel="Settings sections"
          variant="underline"
          size="md"
          options={[
            { id: 'categories', label: 'Categories' },
            { id: 'rules', label: 'Rules & Allowlist' },
            { id: 'subscriptions', label: 'Subscriptions' },
            { id: 'backup', label: 'Backup' },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          className="max-w-full"
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'categories' && (
          <motion.div
            key="settings-categories"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={tabTransition}
            className="max-w-3xl space-y-10"
          >
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-zinc-100">Filter Categories</h2>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onSetAllCategories(true)}
                    className="text-zinc-200 hover:text-white font-medium transition-colors"
                  >
                    Enable all
                  </button>
                  <span className="text-zinc-700" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onSetAllCategories(false)}
                    className="text-zinc-500 hover:text-zinc-200 font-medium transition-colors"
                  >
                    Disable all
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
                {FILTER_CATEGORY_META.map((cat) => {
                  const isOn = config.categoryToggles[cat.key] !== false;
                  const counts = categoryCounts[cat.key];
                  return (
                    <div
                      key={cat.key}
                      className={`py-3.5 flex items-center justify-between gap-4 transition-opacity ${
                        isOn ? 'opacity-100' : 'opacity-55'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-[2px] shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="text-sm font-medium text-zinc-100">
                            {cat.label}
                          </span>
                        </div>
                        <div className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                          {cat.description} ·{' '}
                          <span className="font-mono text-[11px]">
                            {counts.creators} creators, {counts.keywords} keywords
                          </span>
                        </div>
                      </div>

                      <TactileSwitch
                        checked={isOn}
                        onChange={() => onToggleCategory(cat.key)}
                        ariaLabel={`Toggle ${cat.label}`}
                        size="md"
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Live Updates & Notifications
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                    Last checked {formatRelativeTime(lastCheckedAt)} · {lastUpdateSummary}
                  </p>
                </div>

                <motion.button
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  onClick={onCheckLiveUpdates}
                  disabled={checkingUpdates}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`}
                  />
                  <span>{checkingUpdates ? 'Checking...' : 'Check now'}</span>
                </motion.button>
              </div>

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-100">
                      Automatic live updates
                    </div>
                    <div className="text-xs text-zinc-500 mt-0.5">
                      Refresh starter blocklists, community subscriptions, and rule changes automatically.
                    </div>
                  </div>
                  <TactileSwitch
                    checked={config.liveUpdatesEnabled}
                    onChange={() =>
                      onUpdateConfig({
                        liveUpdatesEnabled: !config.liveUpdatesEnabled,
                        liveUpdateIntervalMinutes:
                          !config.liveUpdatesEnabled && config.liveUpdateIntervalMinutes === 0
                            ? 60
                            : config.liveUpdateIntervalMinutes,
                      })
                    }
                    ariaLabel="Toggle automatic live updates"
                    size="md"
                  />
                </div>

                <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-100">Check interval</div>
                    <div className="text-xs text-zinc-500 mt-0.5">
                      How often live updates run in the background.
                    </div>
                  </div>
                  <SegmentedControl
                    layoutId="settings-update-interval"
                    ariaLabel="Live update check interval"
                    options={UPDATE_INTERVAL_OPTIONS}
                    value={
                      config.liveUpdatesEnabled
                        ? String(config.liveUpdateIntervalMinutes)
                        : '0'
                    }
                    onChange={(val) => {
                      const minutes = Number(val) as LiveUpdateIntervalMinutes;
                      onUpdateConfig({
                        liveUpdatesEnabled: minutes > 0,
                        liveUpdateIntervalMinutes: minutes,
                      });
                    }}
                    className="self-start sm:self-auto"
                  />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const cleaned = liveFeedUrlInput.trim() || '/rules.json';
                    onUpdateConfig({ liveFeedUrl: cleaned });
                    onNotify('Saved live rules feed URL');
                  }}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-100">Live rules feed URL</div>
                    <div className="text-xs text-zinc-500 mt-0.5">
                      Pull new creators and keywords automatically without redownloading.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[320px]">
                    <input
                      type="text"
                      value={liveFeedUrlInput}
                      onChange={(e) => setLiveFeedUrlInput(e.target.value)}
                      placeholder="/rules.json or https://raw.githubusercontent.com/..."
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-md border border-white/[0.08] bg-[#09090B] text-xs font-mono text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-white/25"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded-md border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-zinc-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </form>

                {[
                  {
                    label: 'Notification bell history',
                    desc: 'Record updates and rule changes in the top bar notification drawer.',
                    checked: config.notificationsEnabled,
                    onChange: () =>
                      onUpdateConfig({
                        notificationsEnabled: !config.notificationsEnabled,
                      }),
                  },
                  {
                    label: 'Rule & blocklist alerts',
                    desc: 'Notify when creators, keywords, or allowlist entries change.',
                    checked: config.notifyOnRuleUpdates,
                    onChange: () =>
                      onUpdateConfig({
                        notifyOnRuleUpdates: !config.notifyOnRuleUpdates,
                      }),
                  },
                  {
                    label: 'Subscription sync alerts',
                    desc: 'Notify when enabled community lists finish refreshing.',
                    checked: config.notifyOnSubscriptionSync,
                    onChange: () =>
                      onUpdateConfig({
                        notifyOnSubscriptionSync: !config.notifyOnSubscriptionSync,
                      }),
                  },
                  {
                    label: 'Floating toast popups',
                    desc: 'Show brief confirmation banners at the bottom corner.',
                    checked: config.showToastNotifications,
                    onChange: () =>
                      onUpdateConfig({
                        showToastNotifications: !config.showToastNotifications,
                      }),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-100">{item.label}</div>
                      <div className="text-xs text-zinc-500 mt-0.5">{item.desc}</div>
                    </div>
                    <TactileSwitch
                      checked={item.checked}
                      onChange={item.onChange}
                      ariaLabel={`Toggle ${item.label}`}
                      size="md"
                    />
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-zinc-100">Behavior</h2>

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
                <div className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-zinc-100">Feed replacement</div>
                    <div className="text-xs text-zinc-500 mt-0.5">
                      How filtered items appear on YouTube, X, Reddit, and TikTok.
                    </div>
                  </div>
                  <SegmentedControl
                    layoutId="settings-display-mode"
                    ariaLabel="Feed replacement display mode"
                    options={DISPLAY_MODE_OPTIONS}
                    value={config.displayMode}
                    onChange={(displayMode) => onUpdateConfig({ displayMode })}
                    className="self-start sm:self-auto"
                  />
                </div>

                {[
                  {
                    label: 'Context Shield',
                    desc: 'Spare journalism, research, documentaries, and critique.',
                    checked: config.contextShieldEnabled,
                    onChange: () =>
                      onUpdateConfig({ contextShieldEnabled: !config.contextShieldEnabled }),
                  },
                  {
                    label: 'Inline block buttons',
                    desc: 'Show quick block buttons on feed items and comments.',
                    checked: config.showInlineButtons,
                    onChange: () =>
                      onUpdateConfig({ showInlineButtons: !config.showInlineButtons }),
                  },
                  {
                    label: 'Filter comment threads',
                    desc: 'Apply rules inside reply sections.',
                    checked: config.filterComments,
                    onChange: () =>
                      onUpdateConfig({ filterComments: !config.filterComments }),
                  },
                  {
                    label: 'Switch click sound',
                    desc: 'Play tactile audio on power switch toggles.',
                    checked: config.soundEnabled,
                    onChange: () => onUpdateConfig({ soundEnabled: !config.soundEnabled }),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-100">{item.label}</div>
                      <div className="text-xs text-zinc-500 mt-0.5">{item.desc}</div>
                    </div>
                    <TactileSwitch
                      checked={item.checked}
                      onChange={item.onChange}
                      ariaLabel={`Toggle ${item.label}`}
                      size="md"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
                <span className="text-xs text-zinc-500">
                  Reset all categories, rules, and preferences to defaults.
                </span>
                <motion.button
                  type="button"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  onClick={() => {
                    if (confirmingReset) {
                      onResetDefaults();
                      setConfirmingReset(false);
                    } else {
                      setConfirmingReset(true);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    confirmingReset
                      ? 'bg-rose-500/15 border-rose-500/60 text-rose-300'
                      : 'border-white/[0.12] text-zinc-300 hover:border-rose-500/50 hover:text-rose-300'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{confirmingReset ? 'Confirm reset' : 'Reset defaults'}</span>
                </motion.button>
              </div>
            </section>
          </motion.div>
        )}

        {activeTab === 'rules' && (
          <motion.div
            key="settings-rules"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={tabTransition}
            className="space-y-8"
          >
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-100">
                  Allowlist{' '}
                  <span className="font-mono text-xs text-zinc-500 ml-1 tabular-nums">
                    {allowlist.length}
                  </span>
                </h2>
              </div>

              <form onSubmit={handleAddAllowlistSubmit} className="flex flex-wrap sm:flex-nowrap gap-2 max-w-2xl">
                <input
                  type="text"
                  value={newAllowHandle}
                  onChange={(e) => setNewAllowHandle(e.target.value)}
                  placeholder="@trustedchannel or u/username"
                  className="flex-1 min-w-[160px] px-3 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none transition-colors"
                />
                <select
                  value={newAllowPlatform}
                  onChange={(e) =>
                    setNewAllowPlatform(e.target.value as Platform | 'all')
                  }
                  aria-label="Allowlist platform scope"
                  className="px-2.5 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-200 focus:border-white/25 focus:outline-none"
                >
                  <option value="all">All platforms</option>
                  <option value="youtube">YouTube</option>
                  <option value="x">X</option>
                  <option value="reddit">Reddit</option>
                  <option value="tiktok">TikTok</option>
                </select>
                <motion.button
                  type="submit"
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-100 text-zinc-950 hover:bg-white transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Allow</span>
                </motion.button>
              </form>

              {allowlist.length === 0 ? (
                <p className="text-xs text-zinc-500 py-2">
                  No allowlisted channels yet.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] border-y border-white/[0.08] max-w-2xl max-h-[180px] overflow-y-auto">
                  <AnimatePresence initial={false}>
                    {allowlist.map((entry) => (
                      <motion.div
                        key={entry.id}
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: prefersReducedMotion ? 0.01 : 0.16, ease: TACTICAL_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="flex items-center justify-between gap-3 py-2.5 px-1 hover:bg-white/[0.02] transition-colors">
                          <div className="min-w-0 text-xs truncate">
                            <span className="font-medium text-zinc-100">{entry.displayName}</span>{' '}
                            <span className="font-mono text-emerald-400 ml-1">{entry.handle}</span>
                            <span className="text-zinc-500 ml-2">
                              {entry.platforms.length === 0
                                ? 'All'
                                : entry.platforms.join(', ')}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveAllowlist(entry.id)}
                            className="p-1 text-zinc-500 hover:text-rose-400 transition-colors shrink-0"
                            aria-label={`Remove ${entry.handle} from allowlist`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </section>

            <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 tabular-nums">
                <span>
                  {filteredCreators.length} creators · {filteredKeywords.length} keywords
                  {mutedCount > 0 ? ` · ${mutedCount} muted` : ''}
                </span>
                {mutedCount > 0 && (
                  <button
                    type="button"
                    onClick={onUnmuteAll}
                    className="text-amber-400 hover:text-amber-300 font-medium transition-colors"
                  >
                    Unmute all
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={ruleCategoryFilter}
                  onChange={(e) =>
                    setRuleCategoryFilter(
                      e.target.value as 'all' | 'muted' | FilterCategoryKey
                    )
                  }
                  aria-label="Filter rules by category"
                  className="px-2.5 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-200 focus:border-white/25 focus:outline-none"
                >
                  <option value="all">All categories</option>
                  <option value="muted">Muted ({mutedCount})</option>
                  {FILTER_CATEGORY_META.map((cat) => (
                    <option key={cat.key} value={cat.key}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={ruleFilter}
                  onChange={(e) => setRuleFilter(e.target.value)}
                  placeholder="Filter rules..."
                  className="sm:w-52 px-3 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
              <section className="space-y-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Creators{' '}
                    <span className="font-mono text-xs text-zinc-500 ml-1 tabular-nums">
                      {filteredCreators.length}
                    </span>
                  </h2>
                  {mutableMatchingCreatorIds.length > 0 && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onBulkMuteCreators(mutableMatchingCreatorIds, true)}
                        className="text-zinc-500 hover:text-amber-400 transition-colors"
                      >
                        Mute shown
                      </button>
                      <span className="text-zinc-700" aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onBulkMuteCreators(mutableMatchingCreatorIds, false)}
                        className="text-zinc-500 hover:text-emerald-400 transition-colors"
                      >
                        Unmute shown
                      </button>
                    </div>
                  )}
                </div>

                <form onSubmit={handleAddCreatorSubmit} className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    type="text"
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                    placeholder="@channel or u/user"
                    className="flex-1 min-w-[130px] px-2.5 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none transition-colors"
                  />
                  <select
                    value={newPlatform}
                    onChange={(e) => setNewPlatform(e.target.value as Platform)}
                    aria-label="Platform"
                    className="px-2.5 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-200 focus:border-white/25 focus:outline-none"
                  >
                    <option value="youtube">YouTube</option>
                    <option value="x">X</option>
                    <option value="reddit">Reddit</option>
                    <option value="tiktok">TikTok</option>
                  </select>
                  <motion.button
                    type="submit"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-100 text-zinc-950 hover:bg-white transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </motion.button>
                </form>

                <div className="divide-y divide-white/[0.06] border-y border-white/[0.08] max-h-[420px] overflow-y-auto">
                  {filteredCreators.map((creator) => (
                    <div
                      key={creator.id}
                      className={`flex items-center justify-between gap-3 py-2.5 px-1 hover:bg-white/[0.02] transition-[background-color,opacity] duration-150 ${
                        creator.muted ? 'opacity-45' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-zinc-100 truncate">
                          <span className={creator.muted ? 'line-through' : ''}>
                            {creator.displayName}
                          </span>{' '}
                          <span className="font-mono text-zinc-400 ml-1">
                            {creator.handle}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                          {creator.platforms.join(', ')} · {creator.category}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {creator.source !== 'subscription' && (
                          <button
                            type="button"
                            onClick={() => onToggleMuteCreator(creator.id)}
                            className={`text-[11px] font-medium transition-colors ${
                              creator.muted
                                ? 'text-amber-400 hover:text-white'
                                : 'text-zinc-500 hover:text-white'
                            }`}
                          >
                            {creator.muted ? 'Muted' : 'Mute'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveCreator(creator.id)}
                          className="p-1 text-zinc-500 hover:text-rose-400 transition-colors"
                          aria-label={`Remove ${creator.handle}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {filteredCreators.length === 0 && (
                    <div className="py-8 text-center text-xs text-zinc-500">
                      No matching creators.
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-3 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-zinc-100">
                    Keywords{' '}
                    <span className="font-mono text-xs text-zinc-500 ml-1 tabular-nums">
                      {filteredKeywords.length}
                    </span>
                  </h2>
                  {mutableMatchingKeywordIds.length > 0 && (
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onBulkMuteKeywords(mutableMatchingKeywordIds, true)}
                        className="text-zinc-500 hover:text-amber-400 transition-colors"
                      >
                        Mute shown
                      </button>
                      <span className="text-zinc-700" aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onBulkMuteKeywords(mutableMatchingKeywordIds, false)}
                        className="text-zinc-500 hover:text-emerald-400 transition-colors"
                      >
                        Unmute shown
                      </button>
                    </div>
                  )}
                </div>

                <form onSubmit={handleAddKeywordSubmit} className="flex flex-wrap sm:flex-nowrap gap-2">
                  <input
                    type="text"
                    value={newKeyword}
                    onChange={(e) => setNewKeyword(e.target.value)}
                    placeholder="Phrase to filter..."
                    className="flex-1 min-w-[130px] px-2.5 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none transition-colors"
                  />
                  <select
                    value={newWeight}
                    onChange={(e) => setNewWeight(Number(e.target.value))}
                    aria-label="Severity weight"
                    className="px-2.5 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-200 focus:border-white/25 focus:outline-none"
                  >
                    <option value={1}>Soft (1)</option>
                    <option value={2}>Standard (2)</option>
                    <option value={3}>Hard (3)</option>
                  </select>
                  <motion.button
                    type="submit"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-zinc-100 text-zinc-950 hover:bg-white transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </motion.button>
                </form>

                <div className="divide-y divide-white/[0.06] border-y border-white/[0.08] max-h-[420px] overflow-y-auto">
                  {filteredKeywords.map((rule) => (
                    <div
                      key={rule.id}
                      className={`flex items-center justify-between gap-3 py-2.5 px-1 hover:bg-white/[0.02] transition-[background-color,opacity] duration-150 ${
                        rule.muted ? 'opacity-45' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-mono text-zinc-100 truncate ${
                            rule.muted ? 'line-through' : ''
                          }`}
                        >
                          "{rule.phrase}"
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                          Weight {rule.weight} · {rule.category}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rule.source !== 'subscription' && (
                          <button
                            type="button"
                            onClick={() => onToggleMuteKeyword(rule.id)}
                            className={`text-[11px] font-medium transition-colors ${
                              rule.muted
                                ? 'text-amber-400 hover:text-white'
                                : 'text-zinc-500 hover:text-white'
                            }`}
                          >
                            {rule.muted ? 'Muted' : 'Mute'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveKeyword(rule.id)}
                          className="p-1 text-zinc-500 hover:text-rose-400 transition-colors"
                          aria-label={`Remove keyword ${rule.phrase}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {filteredKeywords.length === 0 && (
                    <div className="py-8 text-center text-xs text-zinc-500">
                      No matching keywords.
                    </div>
                  )}
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {activeTab === 'subscriptions' && (
          <motion.div
            key="settings-subscriptions"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={tabTransition}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          >
            <div className="lg:col-span-7 space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-100">Community Lists</h2>
                <button
                  type="button"
                  onClick={onCheckLiveUpdates}
                  disabled={checkingUpdates}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition-colors disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${checkingUpdates ? 'animate-spin' : ''}`}
                  />
                  <span>{checkingUpdates ? 'Checking...' : 'Check updates'}</span>
                </button>
              </div>

              <div className="divide-y divide-white/[0.06] border-y border-white/[0.08]">
                {subscriptions.map((sub) => (
                  <div
                    key={sub.id}
                    className="py-4 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm font-medium text-zinc-100">{sub.name}</div>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {sub.description}
                      </p>
                      <div className="text-[11px] font-mono text-zinc-500 truncate tabular-nums">
                        {sub.creators.length} creators · {sub.keywords.length} keywords · {sub.lastUpdated}
                      </div>
                    </div>
                    <TactileSwitch
                      checked={sub.enabled}
                      onChange={() => onToggleSubscription(sub.id)}
                      ariaLabel={`Toggle ${sub.name}`}
                      size="md"
                    />
                  </div>
                ))}
              </div>
            </div>

            <section className="lg:col-span-5 space-y-3 min-w-0">
              <h2 className="text-sm font-semibold text-zinc-100">Import List</h2>
              <form onSubmit={handleImportSubscription} className="space-y-3">
                <input
                  type="text"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="List name"
                  className="w-full px-3 py-2 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none transition-colors"
                />
                <input
                  type="url"
                  value={subUrl}
                  onChange={(e) => setSubUrl(e.target.value)}
                  placeholder="Subscription URL (optional)"
                  className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none transition-colors"
                />
                <textarea
                  rows={5}
                  value={subRawText}
                  onChange={(e) => setSubRawText(e.target.value)}
                  placeholder="Paste JSON, uBlock rules, or @handles..."
                  className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none resize-none transition-colors"
                />
                <motion.button
                  type="submit"
                  disabled={subLoading}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  className="w-full py-2 px-4 text-xs font-semibold rounded-md bg-zinc-100 text-zinc-950 hover:bg-white transition-colors disabled:opacity-60"
                >
                  {subLoading ? 'Fetching...' : 'Subscribe'}
                </motion.button>
              </form>
            </section>
          </motion.div>
        )}

        {activeTab === 'backup' && (
          <motion.div
            key="settings-backup"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={tabTransition}
            className="space-y-10"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <section className="lg:col-span-5 space-y-4 min-w-0">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-100">Profile Backup</h2>
                  <p className="text-xs text-zinc-500 mt-1 tabular-nums">
                    {creators.filter((c) => c.source !== 'subscription').length} creators ·{' '}
                    {keywords.filter((k) => k.source !== 'subscription').length} keywords ·{' '}
                    {allowlist.length} allowed
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                    onClick={handleDownloadProfileBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download JSON</span>
                  </motion.button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleRestoreFromFile}
                    className="hidden"
                  />
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-white/[0.12] text-zinc-200 text-xs font-medium hover:border-white/30 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restore file</span>
                  </motion.button>
                </div>
              </section>

              <section className="lg:col-span-7 space-y-3 min-w-0">
                <h2 className="text-sm font-semibold text-zinc-100">Restore JSON</h2>
                <form onSubmit={handleRestoreFromText} className="space-y-2.5">
                  <textarea
                    rows={4}
                    value={restoreJsonText}
                    onChange={(e) => {
                      setRestoreJsonText(e.target.value);
                      if (restoreError) setRestoreError(null);
                    }}
                    placeholder="Paste chudblock-backup/v1 JSON..."
                    className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none resize-none transition-colors"
                  />

                  {restoreError && (
                    <div className="text-xs text-rose-400">{restoreError}</div>
                  )}

                  <motion.button
                    type="submit"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </motion.button>
                </form>
              </section>
            </div>

            <section className="pt-6 border-t border-white/[0.08] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <SegmentedControl
                  layoutId="export-format-switch"
                  ariaLabel="Rule export format"
                  options={[
                    { id: 'ublock', label: 'uBlock Origin' },
                    { id: 'json', label: 'ChudBlock JSON' },
                    { id: 'plaintext', label: 'Plain Text' },
                  ]}
                  value={exportFormat}
                  onChange={setExportFormat}
                  className="self-start"
                />

                <div className="flex items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={handleCopyExport}
                    className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white transition-colors"
                  >
                    {copiedExport ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedExport ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadExport}
                    className="inline-flex items-center gap-1.5 text-zinc-100 hover:text-white font-medium transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>

              <pre className="p-4 text-xs font-mono text-zinc-300 bg-[#0D0D0F] border border-white/[0.08] rounded-lg overflow-x-auto max-h-[380px] leading-relaxed">
                {exportOutput}
              </pre>
            </section>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
