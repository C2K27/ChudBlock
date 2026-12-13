import React, { useEffect, useMemo, useState } from 'react';
import { Settings, Undo2, X } from 'lucide-react';
import { BlockedMediaEntry, BlockedMediaPanel } from './components/BlockedMediaPanel';
import { BlocklistStudio } from './components/BlocklistStudio';
import { ExtensionPopup } from './components/ExtensionPopup';
import { FeedSimulator } from './components/FeedSimulator';
import {
  FilteredBreakdownChart,
  LiveCategoryCounts,
} from './components/FilteredBreakdownChart';
import {
  BANNER_PATH,
  COMMUNITY_SUBSCRIPTIONS,
  DASHBOARD_FEED_ITEMS,
  DEFAULT_CONFIG,
  STARTER_CREATORS,
  STARTER_KEYWORDS,
} from './data/starterData';
import { downloadExtensionZip } from './engine/extensionGenerator';
import {
  evaluateContent,
  isFarLeftCategory,
  normalizeHandle,
} from './engine/matcher';
import {
  AppView,
  BlockedCreator,
  ChudBlockConfig,
  CommunitySubscription,
  KeywordRule,
  Platform,
  UndoToast,
} from './types/chudblock';

const STORAGE_KEY = 'chudblock_workbench_v1';

interface PersistedState {
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  subscriptions: CommunitySubscription[];
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed.config && Array.isArray(parsed.creators) && Array.isArray(parsed.keywords)) {
        const cleanedCreators = parsed.creators.filter((c) => {
          const h = normalizeHandle(c.handle);
          return !h.includes('sigmatruthbomb') && !h.includes('asmongoldclipsdaily');
        });
        const existingHandles = new Set(
          cleanedCreators.map((c) => normalizeHandle(c.handle))
        );
        const missingStarters = STARTER_CREATORS.filter(
          (starter) => !existingHandles.has(normalizeHandle(starter.handle))
        );
        const existingPhrases = new Set(
          parsed.keywords.map((k) => k.phrase.trim().toLowerCase())
        );
        const missingKeywords = STARTER_KEYWORDS.filter(
          (kw) => !existingPhrases.has(kw.phrase.trim().toLowerCase())
        );
        return {
          config: { ...DEFAULT_CONFIG, ...parsed.config },
          creators: [...missingStarters, ...cleanedCreators],
          keywords: [...missingKeywords, ...parsed.keywords],
          subscriptions: Array.isArray(parsed.subscriptions)
            ? parsed.subscriptions
            : COMMUNITY_SUBSCRIPTIONS,
        };
      }
    }
  } catch {
    // Ignore invalid storage payload
  }
  return {
    config: DEFAULT_CONFIG,
    creators: STARTER_CREATORS,
    keywords: STARTER_KEYWORDS,
    subscriptions: COMMUNITY_SUBSCRIPTIONS,
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [activePlatform, setActivePlatform] = useState<Platform>('youtube');
  const [config, setConfig] = useState<ChudBlockConfig>(initial.config);
  const [baseCreators, setBaseCreators] = useState<BlockedCreator[]>(initial.creators);
  const [baseKeywords, setBaseKeywords] = useState<KeywordRule[]>(initial.keywords);
  const [subscriptions, setSubscriptions] = useState<CommunitySubscription[]>(
    initial.subscriptions
  );
  const [toast, setToast] = useState<UndoToast | null>(null);
  const [zipBusy, setZipBusy] = useState(false);

  // Persist extension settings and lists locally
  useEffect(() => {
    try {
      const payload: PersistedState = {
        config,
        creators: baseCreators,
        keywords: baseKeywords,
        subscriptions,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors in private mode
    }
  }, [config, baseCreators, baseKeywords, subscriptions]);

  // Merge starter + user rules with enabled community subscriptions
  const activeCreators = useMemo<BlockedCreator[]>(() => {
    const subEntries: BlockedCreator[] = [];
    for (const sub of subscriptions) {
      if (!sub.enabled) continue;
      sub.creators.forEach((c, index) => {
        subEntries.push({
          ...c,
          id: `${sub.id}-c-${index}`,
          source: 'subscription',
          subscriptionId: sub.id,
          addedAt: sub.lastUpdated,
        });
      });
    }
    return [...baseCreators, ...subEntries];
  }, [baseCreators, subscriptions]);

  const activeKeywords = useMemo<KeywordRule[]>(() => {
    const subEntries: KeywordRule[] = [];
    for (const sub of subscriptions) {
      if (!sub.enabled) continue;
      sub.keywords.forEach((k, index) => {
        subEntries.push({
          ...k,
          id: `${sub.id}-k-${index}`,
          source: 'subscription',
          subscriptionId: sub.id,
        });
      });
    }
    return [...baseKeywords, ...subEntries];
  }, [baseKeywords, subscriptions]);

  // Calculate live stats for the currently viewed platform
  const platformStats = useMemo(() => {
    const items = DASHBOARD_FEED_ITEMS.filter((i) => i.platform === activePlatform);
    let blocked = 0;
    let spared = 0;

    for (const item of items) {
      const res = evaluateContent(
        {
          platform: item.platform,
          authorHandle: item.authorHandle,
          authorName: item.authorName,
          text: `${item.title} ${item.body || ''} ${item.thumbnailCaption || ''}`,
          isJournalism: item.isJournalism,
        },
        config,
        activeCreators,
        activeKeywords
      );
      if (res.blocked) blocked += 1;
      if (res.sparedByContext) spared += 1;

      if (config.filterComments) {
        for (const comment of item.comments) {
          const cRes = evaluateContent(
            {
              platform: item.platform,
              authorHandle: comment.authorHandle,
              authorName: comment.authorName,
              text: comment.body,
            },
            config,
            activeCreators,
            activeKeywords
          );
          if (cRes.blocked) blocked += 1;
        }
      }
    }

    return { blocked, spared };
  }, [activePlatform, config, activeCreators, activeKeywords]);

  // Compute live filtered counts grouped by category and collect blocked media thumbnails
  const { liveTodayCounts, blockedMediaEntries } = useMemo<{
    liveTodayCounts: LiveCategoryCounts;
    blockedMediaEntries: BlockedMediaEntry[];
  }>(() => {
    const counts: LiveCategoryCounts = {
      commentary: 0,
      rageBait: 0,
      farRight: 0,
      farLeft: 0,
      manosphere: 0,
    };
    const blockedMedia: BlockedMediaEntry[] = [];

    const tallyCategory = (categoryText: string) => {
      const cat = categoryText.toLowerCase();
      if (isFarLeftCategory(cat)) {
        counts.farLeft += 1;
      } else if (cat.includes('extremist') || cat.includes('far-right') || cat.includes('hate')) {
        counts.farRight += 1;
      } else if (cat.includes('manosphere') || cat.includes('hustle') || cat.includes('streamer')) {
        counts.manosphere += 1;
      } else if (cat.includes('rage-bait') || cat.includes('gaming') || cat.includes('outrage') || cat.includes('anti-woke')) {
        counts.rageBait += 1;
      } else {
        counts.commentary += 1;
      }
    };

    const resolveHitCategory = (matchedCreator?: string, matchedKeywords?: string[]) => {
      if (matchedCreator) {
        const hit = activeCreators.find(
          (c) => normalizeHandle(c.handle) === normalizeHandle(matchedCreator)
        );
        if (hit) {
          tallyCategory(hit.category);
          return;
        }
      }
      if (matchedKeywords && matchedKeywords.length > 0) {
        const kHit = activeKeywords.find(
          (k) => k.phrase.toLowerCase() === matchedKeywords[0].toLowerCase()
        );
        if (kHit) {
          tallyCategory(kHit.category);
          return;
        }
      }
      counts.rageBait += 1;
    };

    for (const item of DASHBOARD_FEED_ITEMS) {
      const res = evaluateContent(
        {
          platform: item.platform,
          authorHandle: item.authorHandle,
          authorName: item.authorName,
          text: `${item.title} ${item.body || ''} ${item.thumbnailCaption || ''}`,
          isJournalism: item.isJournalism,
        },
        config,
        activeCreators,
        activeKeywords
      );
      if (res.blocked) {
        resolveHitCategory(res.matchedCreator, res.matchedKeywords);
        blockedMedia.push({ item, evaluation: res });
      }

      if (config.filterComments) {
        for (const comment of item.comments) {
          const cRes = evaluateContent(
            {
              platform: item.platform,
              authorHandle: comment.authorHandle,
              authorName: comment.authorName,
              text: comment.body,
            },
            config,
            activeCreators,
            activeKeywords
          );
          if (cRes.blocked) {
            resolveHitCategory(cRes.matchedCreator, cRes.matchedKeywords);
          }
        }
      }
    }

    return { liveTodayCounts: counts, blockedMediaEntries: blockedMedia };
  }, [config, activeCreators, activeKeywords]);

  const showToast = (message: string, onUndo?: () => void) => {
    const id = String(Date.now());
    setToast({ id, message, undoLabel: onUndo ? 'Undo' : undefined, onUndo });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleUpdateConfig = (patch: Partial<ChudBlockConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleTogglePlatform = (platform: Platform) => {
    setConfig((prev) => ({
      ...prev,
      platforms: { ...prev.platforms, [platform]: !prev.platforms[platform] },
    }));
  };

  const handleBlockCreator = (
    handle: string,
    displayName: string,
    platform: Platform
  ) => {
    const norm = normalizeHandle(handle);
    if (activeCreators.some((c) => normalizeHandle(c.handle) === norm)) {
      showToast(`${handle} is already blocked.`);
      return;
    }

    const newEntry: BlockedCreator = {
      id: `user-c-${Date.now()}`,
      handle,
      displayName,
      platforms: [platform],
      category: 'User Blocked',
      source: 'user',
      addedAt: new Date().toISOString().split('T')[0],
    };

    setBaseCreators((prev) => [newEntry, ...prev]);
    showToast(`Blocked ${handle} locally`, () => {
      setBaseCreators((prev) => prev.filter((c) => c.id !== newEntry.id));
    });
  };

  const handleUnblockCreator = (handle: string) => {
    const norm = normalizeHandle(handle);
    const removed = baseCreators.find((c) => normalizeHandle(c.handle) === norm);
    if (removed) {
      setBaseCreators((prev) => prev.filter((c) => c.id !== removed.id));
      showToast(`Unblocked ${handle}`, () => {
        setBaseCreators((prev) => [removed, ...prev]);
      });
      return;
    }

    // If it came from a community subscription, disable that subscription or notify
    const fromSub = subscriptions.find(
      (s) => s.enabled && s.creators.some((c) => normalizeHandle(c.handle) === norm)
    );
    if (fromSub) {
      setSubscriptions((prev) =>
        prev.map((s) => (s.id === fromSub.id ? { ...s, enabled: false } : s))
      );
      showToast(`Disabled "${fromSub.name}" to unblock ${handle}`, () => {
        setSubscriptions((prev) =>
          prev.map((s) => (s.id === fromSub.id ? { ...s, enabled: true } : s))
        );
      });
    }
  };

  const handleAddKeyword = (
    phrase: string,
    weight = 2,
    category = 'User Added'
  ) => {
    const clean = phrase.trim();
    if (!clean) return;
    if (activeKeywords.some((k) => k.phrase.toLowerCase() === clean.toLowerCase())) {
      showToast(`"${clean}" is already in your keyword list.`);
      return;
    }
    const entry: KeywordRule = {
      id: `user-k-${Date.now()}`,
      phrase: clean,
      weight,
      category,
      source: 'user',
    };
    setBaseKeywords((prev) => [entry, ...prev]);
    showToast(`Added keyword "${clean}"`, () => {
      setBaseKeywords((prev) => prev.filter((k) => k.id !== entry.id));
    });
  };

  const handleQuickAdd = (value: string, platform: Platform) => {
    const clean = value.trim();
    if (!clean) return;
    if (clean.startsWith('@') || clean.startsWith('u/')) {
      handleBlockCreator(clean, clean.replace(/^(@|u\/)/, ''), platform);
    } else {
      handleAddKeyword(clean, 2, 'Quick Block');
    }
  };

  const handleRemoveCreatorById = (id: string) => {
    const inBase = baseCreators.find((c) => c.id === id);
    if (inBase) {
      setBaseCreators((prev) => prev.filter((c) => c.id !== id));
      showToast(`Removed ${inBase.handle}`, () => {
        setBaseCreators((prev) => [inBase, ...prev]);
      });
    } else {
      showToast('Disable its community subscription under Subscriptions to remove this rule.');
    }
  };

  const handleRemoveKeywordById = (id: string) => {
    const inBase = baseKeywords.find((k) => k.id === id);
    if (inBase) {
      setBaseKeywords((prev) => prev.filter((k) => k.id !== id));
      showToast(`Removed keyword "${inBase.phrase}"`, () => {
        setBaseKeywords((prev) => [inBase, ...prev]);
      });
    } else {
      showToast('Disable its community subscription under Subscriptions to remove this rule.');
    }
  };

  const handleToggleSubscription = (id: string) => {
    setSubscriptions((prev) =>
      prev.map((sub) => (sub.id === id ? { ...sub, enabled: !sub.enabled } : sub))
    );
  };

  const handleAddCustomSubscription = (
    name: string,
    url: string,
    parsedCreators: Omit<BlockedCreator, 'id' | 'source' | 'subscriptionId' | 'addedAt'>[],
    parsedKeywords: Omit<KeywordRule, 'id' | 'source' | 'subscriptionId'>[]
  ) => {
    const next: CommunitySubscription = {
      id: `sub-custom-${Date.now()}`,
      name,
      description: `Imported locally (${parsedCreators.length} creators, ${parsedKeywords.length} keywords).`,
      url,
      enabled: true,
      lastUpdated: new Date().toISOString().split('T')[0],
      format: 'chudblock-json',
      creators: parsedCreators,
      keywords: parsedKeywords,
    };
    setSubscriptions((prev) => [next, ...prev]);
    showToast(`Subscribed to "${name}"`);
  };

  const handleRefreshSubscriptions = () => {
    const today = new Date().toISOString().split('T')[0];
    setSubscriptions((prev) => prev.map((s) => ({ ...s, lastUpdated: today })));
    showToast('Checked community subscriptions locally');
  };

  const handleResetDefaults = () => {
    setConfig(DEFAULT_CONFIG);
    setBaseCreators(STARTER_CREATORS);
    setBaseKeywords(STARTER_KEYWORDS);
    setSubscriptions(COMMUNITY_SUBSCRIPTIONS);
    showToast('Restored default ChudBlock starter settings');
  };

  const handleHeaderDownload = async () => {
    setZipBusy(true);
    try {
      await downloadExtensionZip(config, activeCreators, activeKeywords, subscriptions);
      showToast('Downloaded chudblock-mv3-extension.zip');
    } finally {
      setZipBusy(false);
    }
  };

  const navItems: { id: AppView; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
  ];

  const mobileNavItems: { id: AppView; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="min-h-screen bg-[#0C0E0D] text-[#E6EAE4] flex flex-col">
      {/* Top Bar Contract: Exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-[#242A25] bg-[#0C0E0D] overflow-hidden">
        {/* Full-width background banner image + dark readability overlay */}
        <img
          src={BANNER_PATH}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[center_35%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0C0E0D]/72 via-[#0C0E0D]/62 to-[#0C0E0D]/88"
        />

        <div className="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 h-[112px] sm:h-[120px] flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('dashboard')}
            className="text-left whitespace-nowrap shrink-0"
          >
            <span className="font-display text-2xl font-bold tracking-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              ChudBlock
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                    active
                      ? 'text-white border-[#95B55E]'
                      : 'text-[#DCE3DA] border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Settings Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 border ${
                activeView === 'settings'
                  ? 'bg-[#7E9A4E] text-[#0C0E0D] border-[#95B55E]'
                  : 'bg-[#141715]/90 text-white border-[#343E35] hover:border-[#7E9A4E]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* Mobile Navigation Strip (visible only below md) */}
        <div className="relative z-10 md:hidden border-t border-white/10 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
          {mobileNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 ${
                activeView === item.id ? 'text-[#B9DC7D]' : 'text-[#D0D8CE]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeView === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-[#222823]">
              <h1 className="text-xl font-bold text-[#F3F6F1] tracking-tight">
                ChudBlock Dashboard
              </h1>
              <p className="text-xs text-[#8D988C] tabular-nums">
                Manifest V3 browser extension · {activeCreators.length} default creators · {activeKeywords.length} keywords
              </p>
            </div>

            {/* Primary Split: Live Feed + Extension Popup */}
            <div className="flex flex-col lg:flex-row gap-6 items-start">
              <FeedSimulator
                activePlatform={activePlatform}
                onSelectPlatform={setActivePlatform}
                feedItems={DASHBOARD_FEED_ITEMS}
                config={config}
                creators={activeCreators}
                keywords={activeKeywords}
                onBlockCreator={handleBlockCreator}
                onUnblockCreator={handleUnblockCreator}
                onAddKeyword={(phrase) => handleAddKeyword(phrase, 2, 'Context Menu')}
                onResetDefaults={handleResetDefaults}
                onNotify={(msg) => showToast(msg)}
              />

              <ExtensionPopup
                config={config}
                activePlatform={activePlatform}
                blockedOnPlatform={platformStats.blocked}
                sparedOnPlatform={platformStats.spared}
                totalRulesCount={activeCreators.length + activeKeywords.length}
                onUpdateConfig={handleUpdateConfig}
                onTogglePlatform={handleTogglePlatform}
                onQuickAdd={handleQuickAdd}
                onOpenBlocklists={() => setActiveView('settings')}
              />
            </div>

            {/* Blocked Videos, Images & Clips Thumbnail Gallery */}
            <BlockedMediaPanel
              blockedEntries={blockedMediaEntries}
              activePlatform={activePlatform}
              onSelectPlatform={setActivePlatform}
              onUnblockCreator={handleUnblockCreator}
            />

            {/* Local Extension Activity Breakdown Chart */}
            <FilteredBreakdownChart
              liveTodayCounts={liveTodayCounts}
              extensionEnabled={config.enabled}
              farLeftEnabled={config.blockFarLeftExtremists}
            />
          </div>
        )}

        {activeView === 'settings' && (
          <BlocklistStudio
            config={config}
            creators={activeCreators}
            keywords={activeKeywords}
            subscriptions={subscriptions}
            onAddCreator={handleBlockCreator}
            onRemoveCreator={handleRemoveCreatorById}
            onAddKeyword={handleAddKeyword}
            onRemoveKeyword={handleRemoveKeywordById}
            onToggleSubscription={handleToggleSubscription}
            onAddCustomSubscription={handleAddCustomSubscription}
            onRefreshSubscriptions={handleRefreshSubscriptions}
            onToggleFarLeft={() =>
              handleUpdateConfig({
                blockFarLeftExtremists: !config.blockFarLeftExtremists,
              })
            }
            onDownloadExtensionZip={handleHeaderDownload}
            zipBusy={zipBusy}
            onNotify={(msg) => showToast(msg)}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#1E241F] mt-12">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#798478]">
          <div>ChudBlock · Manifest V3 · Privacy-first local processing</div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className="hover:text-[#D5DDD3] transition-colors"
            >
              Settings
            </button>
            <a
              href="https://buymeacoffee.com/zhmurki"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#282F29] bg-[#141715] text-[#C5CEC3] hover:border-[#D99B26] hover:text-[#EAB348] transition-colors whitespace-nowrap"
            >
              Buy me a coffee
            </a>
          </div>
        </div>
      </footer>

      {/* Undo Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 px-4 py-2.5 rounded-lg border border-[#343E35] bg-[#161B17] text-xs text-[#EEF2EC] shadow-xl max-w-sm"
        >
          <span className="flex-1">{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                setToast(null);
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#95B55E] hover:text-[#B9DC7D] shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{toast.undoLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-[#859084] hover:text-white shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
