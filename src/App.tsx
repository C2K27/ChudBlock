import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Undo2, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react';
import { BlockedMediaEntry, BlockedMediaPanel } from './components/BlockedMediaPanel';
import { BlocklistStudio } from './components/BlocklistStudio';
import { ExtensionPopup } from './components/ExtensionPopup';
import { FeedSimulator } from './components/FeedSimulator';
import {
  FilteredBreakdownChart,
  LiveCategoryCounts,
  PlatformActivitySummary,
} from './components/FilteredBreakdownChart';
import { TACTICAL_EASE, TACTICAL_SPRING, TactileSwitch } from './components/MotionControls';
import { MoneroDonateModal } from './components/MoneroDonateModal';
import { NotificationCenter } from './components/NotificationCenter';
import {
  COMMUNITY_SUBSCRIPTIONS,
  DASHBOARD_FEED_ITEMS,
  DEFAULT_CONFIG,
  STARTER_ALLOWLIST,
  STARTER_CREATORS,
  STARTER_KEYWORDS,
} from './data/starterData';
import {
  classifyCategory,
  evaluateContent,
  normalizeHandle,
  parseImportedList,
  parseProfileBackup,
} from './engine/matcher';
import {
  AllowlistedChannel,
  AppView,
  BlockedCreator,
  ChudBlockConfig,
  CommunitySubscription,
  FeedItem,
  FilterCategoryKey,
  KeywordRule,
  NotificationItem,
  NotificationKind,
  Platform,
  UndoToast,
} from './types/chudblock';
import { playTactileToggleSound } from './utils/tactileSound';

const STORAGE_KEY = 'chudblock_workbench_v1';
const MAX_NOTIFICATIONS = 40;

const PLATFORM_META: { id: Platform; label: string; domain: string }[] = [
  { id: 'youtube', label: 'YouTube', domain: 'youtube.com' },
  { id: 'x', label: 'X', domain: 'x.com' },
  { id: 'reddit', label: 'Reddit', domain: 'reddit.com' },
  { id: 'tiktok', label: 'TikTok', domain: 'tiktok.com' },
];

interface PersistedState {
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  allowlist: AllowlistedChannel[];
  subscriptions: CommunitySubscription[];
  customItems?: FeedItem[];
  notifications?: NotificationItem[];
  lastCheckedAt?: string | null;
  lastUpdateSummary?: string;
}

function createInitialNotification(): NotificationItem {
  return {
    id: 'notif-initial-sync',
    kind: 'update',
    title: 'Blocklists up to date',
    detail: `${STARTER_CREATORS.length} creators and ${STARTER_KEYWORDS.length} keyword rules active locally.`,
    timestamp: new Date().toISOString(),
    read: false,
    targetView: 'settings',
  };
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

        const farLeftLegacy = parsed.config.blockFarLeftExtremists !== false;
        const mergedCategoryToggles: Record<FilterCategoryKey, boolean> = {
          ...DEFAULT_CONFIG.categoryToggles,
          ...(parsed.config.categoryToggles || {}),
          farLeft:
            parsed.config.categoryToggles?.farLeft !== undefined
              ? parsed.config.categoryToggles.farLeft
              : farLeftLegacy,
        };

        const validInterval =
          parsed.config.liveUpdateIntervalMinutes === 0 ||
          parsed.config.liveUpdateIntervalMinutes === 15 ||
          parsed.config.liveUpdateIntervalMinutes === 60 ||
          parsed.config.liveUpdateIntervalMinutes === 360 ||
          parsed.config.liveUpdateIntervalMinutes === 1440
            ? parsed.config.liveUpdateIntervalMinutes
            : DEFAULT_CONFIG.liveUpdateIntervalMinutes;

        return {
          config: {
            ...DEFAULT_CONFIG,
            ...parsed.config,
            soundEnabled:
              typeof parsed.config.soundEnabled === 'boolean'
                ? parsed.config.soundEnabled
                : DEFAULT_CONFIG.soundEnabled,
            liveUpdatesEnabled:
              typeof parsed.config.liveUpdatesEnabled === 'boolean'
                ? parsed.config.liveUpdatesEnabled
                : DEFAULT_CONFIG.liveUpdatesEnabled,
            liveUpdateIntervalMinutes: validInterval,
            liveFeedUrl:
              typeof parsed.config.liveFeedUrl === 'string'
                ? parsed.config.liveFeedUrl.trim()
                : DEFAULT_CONFIG.liveFeedUrl,
            notificationsEnabled:
              typeof parsed.config.notificationsEnabled === 'boolean'
                ? parsed.config.notificationsEnabled
                : DEFAULT_CONFIG.notificationsEnabled,
            notifyOnRuleUpdates:
              typeof parsed.config.notifyOnRuleUpdates === 'boolean'
                ? parsed.config.notifyOnRuleUpdates
                : DEFAULT_CONFIG.notifyOnRuleUpdates,
            notifyOnSubscriptionSync:
              typeof parsed.config.notifyOnSubscriptionSync === 'boolean'
                ? parsed.config.notifyOnSubscriptionSync
                : DEFAULT_CONFIG.notifyOnSubscriptionSync,
            showToastNotifications:
              typeof parsed.config.showToastNotifications === 'boolean'
                ? parsed.config.showToastNotifications
                : DEFAULT_CONFIG.showToastNotifications,
            blockFarLeftExtremists: mergedCategoryToggles.farLeft,
            categoryToggles: mergedCategoryToggles,
          },
          creators: [...missingStarters, ...cleanedCreators],
          keywords: [...missingKeywords, ...parsed.keywords],
          allowlist: Array.isArray(parsed.allowlist)
            ? parsed.allowlist
            : STARTER_ALLOWLIST,
          subscriptions: Array.isArray(parsed.subscriptions)
            ? parsed.subscriptions
            : COMMUNITY_SUBSCRIPTIONS,
          customItems: Array.isArray(parsed.customItems) ? parsed.customItems : [],
          notifications: Array.isArray(parsed.notifications)
            ? parsed.notifications.slice(0, MAX_NOTIFICATIONS)
            : [createInitialNotification()],
          lastCheckedAt:
            typeof parsed.lastCheckedAt === 'string'
              ? parsed.lastCheckedAt
              : new Date().toISOString(),
          lastUpdateSummary:
            typeof parsed.lastUpdateSummary === 'string'
              ? parsed.lastUpdateSummary
              : 'All local blocklists are up to date.',
        };
      }
    }
  } catch {
  }
  return {
    config: DEFAULT_CONFIG,
    creators: STARTER_CREATORS,
    keywords: STARTER_KEYWORDS,
    allowlist: STARTER_ALLOWLIST,
    subscriptions: COMMUNITY_SUBSCRIPTIONS,
    customItems: [],
    notifications: [createInitialNotification()],
    lastCheckedAt: new Date().toISOString(),
    lastUpdateSummary: 'All local blocklists are up to date.',
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const prefersReducedMotion = useReducedMotion();

  const [activeView, setActiveView] = useState<AppView>('feed');
  const [donateOpen, setDonateOpen] = useState(false);
  const [activePlatform, setActivePlatform] = useState<Platform>('youtube');
  const [config, setConfig] = useState<ChudBlockConfig>(initial.config);
  const [baseCreators, setBaseCreators] = useState<BlockedCreator[]>(initial.creators);
  const [baseKeywords, setBaseKeywords] = useState<KeywordRule[]>(initial.keywords);
  const [allowlist, setAllowlist] = useState<AllowlistedChannel[]>(initial.allowlist);
  const [subscriptions, setSubscriptions] = useState<CommunitySubscription[]>(
    initial.subscriptions
  );
  const [customItems, setCustomItems] = useState<FeedItem[]>(initial.customItems || []);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    initial.notifications || []
  );
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(
    initial.lastCheckedAt || null
  );
  const [lastUpdateSummary, setLastUpdateSummary] = useState<string>(
    initial.lastUpdateSummary || 'All local blocklists are up to date.'
  );
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [toast, setToast] = useState<UndoToast | null>(null);

  const checkingRef = useRef(false);
  const subscriptionsRef = useRef(subscriptions);
  const configRef = useRef(config);
  const creatorsRef = useRef(baseCreators);
  const keywordsRef = useRef(baseKeywords);

  useEffect(() => {
    subscriptionsRef.current = subscriptions;
  }, [subscriptions]);
  useEffect(() => {
    configRef.current = config;
  }, [config]);
  useEffect(() => {
    creatorsRef.current = baseCreators;
  }, [baseCreators]);
  useEffect(() => {
    keywordsRef.current = baseKeywords;
  }, [baseKeywords]);

  useEffect(() => {
    try {
      const payload: PersistedState = {
        config,
        creators: baseCreators,
        keywords: baseKeywords,
        allowlist,
        subscriptions,
        customItems,
        notifications: notifications.slice(0, MAX_NOTIFICATIONS),
        lastCheckedAt,
        lastUpdateSummary,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
    }
  }, [
    config,
    baseCreators,
    baseKeywords,
    allowlist,
    subscriptions,
    customItems,
    notifications,
    lastCheckedAt,
    lastUpdateSummary,
  ]);

  const allFeedItems = useMemo<FeedItem[]>(
    () => [...customItems, ...DASHBOARD_FEED_ITEMS],
    [customItems]
  );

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

  const activeNonMutedRuleCount = useMemo(
    () =>
      activeCreators.filter((c) => !c.muted).length +
      activeKeywords.filter((k) => !k.muted).length,
    [activeCreators, activeKeywords]
  );

  const { liveTodayCounts, blockedMediaEntries, platformSummaryMap } = useMemo<{
    liveTodayCounts: LiveCategoryCounts;
    blockedMediaEntries: BlockedMediaEntry[];
    platformSummaryMap: Record<Platform, { blocked: number; spared: number }>;
  }>(() => {
    const counts: LiveCategoryCounts = {
      commentary: 0,
      rageBait: 0,
      farRight: 0,
      farLeft: 0,
      manosphere: 0,
    };
    const perPlatform: Record<Platform, { blocked: number; spared: number }> = {
      youtube: { blocked: 0, spared: 0 },
      x: { blocked: 0, spared: 0 },
      reddit: { blocked: 0, spared: 0 },
      tiktok: { blocked: 0, spared: 0 },
    };
    const blockedMedia: BlockedMediaEntry[] = [];

    const tallyKey = (key?: FilterCategoryKey) => {
      counts[key || 'rageBait'] += 1;
    };

    const resolveHitCategory = (
      matchedCategory?: FilterCategoryKey,
      matchedCreator?: string,
      matchedKeywords?: string[]
    ) => {
      if (matchedCategory) {
        tallyKey(matchedCategory);
        return;
      }
      if (matchedCreator) {
        const hit = activeCreators.find(
          (c) => normalizeHandle(c.handle) === normalizeHandle(matchedCreator)
        );
        if (hit) {
          tallyKey(classifyCategory(hit.category));
          return;
        }
      }
      if (matchedKeywords && matchedKeywords.length > 0) {
        const kHit = activeKeywords.find(
          (k) => k.phrase.toLowerCase() === matchedKeywords[0].toLowerCase()
        );
        if (kHit) {
          tallyKey(classifyCategory(kHit.category));
          return;
        }
      }
      counts.rageBait += 1;
    };

    for (const item of allFeedItems) {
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
        activeKeywords,
        allowlist
      );
      if (res.blocked) {
        perPlatform[item.platform].blocked += 1;
        resolveHitCategory(res.matchedCategory, res.matchedCreator, res.matchedKeywords);
        blockedMedia.push({ item, evaluation: res });
      }
      if (res.sparedByContext || res.sparedByAllowlist) {
        perPlatform[item.platform].spared += 1;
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
            activeKeywords,
            allowlist
          );
          if (cRes.blocked) {
            perPlatform[item.platform].blocked += 1;
            resolveHitCategory(
              cRes.matchedCategory,
              cRes.matchedCreator,
              cRes.matchedKeywords
            );
          }
        }
      }
    }

    return {
      liveTodayCounts: counts,
      blockedMediaEntries: blockedMedia,
      platformSummaryMap: perPlatform,
    };
  }, [allFeedItems, config, activeCreators, activeKeywords, allowlist]);

  const platformStats = platformSummaryMap[activePlatform];

  const platformSummaryList = useMemo<PlatformActivitySummary[]>(
    () =>
      PLATFORM_META.map((p) => ({
        platform: p.id,
        label: p.label,
        domain: p.domain,
        enabled: config.platforms[p.id],
        blocked: platformSummaryMap[p.id].blocked,
        spared: platformSummaryMap[p.id].spared,
      })),
    [config.platforms, platformSummaryMap]
  );

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    const cfg = configRef.current;
    if (!onUndo && !cfg.showToastNotifications) {
      return;
    }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToast({ id, message, undoLabel: onUndo ? 'Undo' : undefined, onUndo });
  }, []);

  const pushNotification = useCallback(
    (entry: {
      kind: NotificationKind;
      title: string;
      detail: string;
      targetView?: AppView;
      bypassMute?: boolean;
    }) => {
      const cfg = configRef.current;
      if (!entry.bypassMute) {
        if (!cfg.notificationsEnabled) return;
        if (entry.kind === 'rule' && !cfg.notifyOnRuleUpdates) return;
        if (entry.kind === 'subscription' && !cfg.notifyOnSubscriptionSync) return;
      }
      const next: NotificationItem = {
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: entry.kind,
        title: entry.title,
        detail: entry.detail,
        timestamp: new Date().toISOString(),
        read: false,
        targetView: entry.targetView,
      };
      setNotifications((prev) => [next, ...prev].slice(0, MAX_NOTIFICATIONS));
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleCheckLiveUpdates = useCallback(
    async (trigger: 'manual' | 'scheduled' = 'manual') => {
      if (checkingRef.current) return;
      checkingRef.current = true;
      setCheckingUpdates(true);

      const startedAt = Date.now();
      const today = new Date().toISOString().split('T')[0];

      try {
        let addedCreatorsFromFeed = 0;
        let addedKeywordsFromFeed = 0;
        let feedVersion = '';
        let feedFetchFailed = false;

        const feedUrl = (configRef.current.liveFeedUrl || '/rules.json').trim();
        if (feedUrl && (feedUrl.startsWith('/') || /^https?:\/\//i.test(feedUrl))) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 5000);
            const res = await fetch(feedUrl, {
              cache: 'no-store',
              signal: controller.signal,
            });
            clearTimeout(timer);
            if (res.ok) {
              const payload = (await res.json()) as {
                version?: string;
                creators?: BlockedCreator[];
                keywords?: KeywordRule[];
              };
              if (typeof payload.version === 'string') {
                feedVersion = payload.version;
              }
              if (Array.isArray(payload.creators)) {
                const existingHandles = new Set(
                  creatorsRef.current.map((c) => normalizeHandle(c.handle))
                );
                const incoming = payload.creators
                  .filter(
                    (c) =>
                      c &&
                      typeof c.handle === 'string' &&
                      !existingHandles.has(normalizeHandle(c.handle))
                  )
                  .map((c, idx) => ({
                    id: c.id || `live-c-${Date.now()}-${idx}`,
                    handle: c.handle,
                    displayName: c.displayName || c.handle.replace(/^(@|u\/)/, ''),
                    platforms:
                      Array.isArray(c.platforms) && c.platforms.length > 0
                        ? c.platforms
                        : (['youtube', 'x', 'reddit', 'tiktok'] as Platform[]),
                    category: c.category || 'Live Feed',
                    source: 'starter' as const,
                    addedAt: c.addedAt || today,
                  }));
                if (incoming.length > 0) {
                  addedCreatorsFromFeed = incoming.length;
                  setBaseCreators((prev) => [...incoming, ...prev]);
                }
              }
              if (Array.isArray(payload.keywords)) {
                const existingPhrases = new Set(
                  keywordsRef.current.map((k) => k.phrase.trim().toLowerCase())
                );
                const incoming = payload.keywords
                  .filter(
                    (k) =>
                      k &&
                      typeof k.phrase === 'string' &&
                      !existingPhrases.has(k.phrase.trim().toLowerCase())
                  )
                  .map((k, idx) => ({
                    id: k.id || `live-k-${Date.now()}-${idx}`,
                    phrase: k.phrase,
                    weight: typeof k.weight === 'number' ? k.weight : 2,
                    category: k.category || 'Live Feed',
                    source: 'starter' as const,
                  }));
                if (incoming.length > 0) {
                  addedKeywordsFromFeed = incoming.length;
                  setBaseKeywords((prev) => [...incoming, ...prev]);
                }
              }
            } else {
              feedFetchFailed = true;
            }
          } catch {
            feedFetchFailed = true;
          }
        }

        const currentSubs = subscriptionsRef.current;
        let syncedRemoteCount = 0;
        let failedRemoteCount = 0;
        let addedFromRemote = 0;

        const updatedSubs = await Promise.all(
          currentSubs.map(async (sub) => {
            if (!sub.enabled) return sub;

            const isFetchableRemote =
              /^https?:\/\//i.test(sub.url) && !sub.url.includes('lists.chudblock.org');

            if (!isFetchableRemote) {
              return { ...sub, lastUpdated: today };
            }

            try {
              const controller = new AbortController();
              const timer = setTimeout(() => controller.abort(), 4500);
              const res = await fetch(sub.url, { cache: 'no-store', signal: controller.signal });
              clearTimeout(timer);
              if (res.ok) {
                const raw = await res.text();
                const parsed = parseImportedList(raw);
                if (parsed.creators.length > 0 || parsed.keywords.length > 0) {
                  syncedRemoteCount += 1;
                  const prevTotal = sub.creators.length + sub.keywords.length;
                  const nextTotal = parsed.creators.length + parsed.keywords.length;
                  addedFromRemote += Math.max(0, nextTotal - prevTotal);
                  return {
                    ...sub,
                    creators: parsed.creators,
                    keywords: parsed.keywords,
                    lastUpdated: today,
                  };
                }
              }
              failedRemoteCount += 1;
            } catch {
              failedRemoteCount += 1;
            }
            return { ...sub, lastUpdated: today };
          })
        );

        const elapsed = Date.now() - startedAt;
        if (trigger === 'manual' && elapsed < 360) {
          await new Promise((resolve) => setTimeout(resolve, 360 - elapsed));
        }

        setSubscriptions(updatedSubs);

        const enabledSubCount = updatedSubs.filter((s) => s.enabled).length;
        const activeBaseCreators =
          creatorsRef.current.filter((c) => !c.muted).length + addedCreatorsFromFeed;
        const activeBaseKeywords =
          keywordsRef.current.filter((k) => !k.muted).length + addedKeywordsFromFeed;
        const feedAddedTotal = addedCreatorsFromFeed + addedKeywordsFromFeed;

        const nowIso = new Date().toISOString();
        setLastCheckedAt(nowIso);

        let title = feedVersion ? `Rules v${feedVersion} up to date` : 'Blocklists verified';
        let detail = `${activeBaseCreators} creators, ${activeBaseKeywords} keywords, and ${enabledSubCount} active ${
          enabledSubCount === 1 ? 'list' : 'lists'
        } synced.`;
        let kind: NotificationKind = 'update';

        if (feedAddedTotal > 0) {
          title = `Applied ${feedAddedTotal} live ${feedAddedTotal === 1 ? 'rule' : 'rules'}`;
          detail = `Added ${addedCreatorsFromFeed} creators and ${addedKeywordsFromFeed} keywords${
            feedVersion ? ` from rules v${feedVersion}` : ''
          }.`;
          kind = 'update';
        } else if (syncedRemoteCount > 0) {
          title =
            addedFromRemote > 0
              ? `Synced ${addedFromRemote} new ${addedFromRemote === 1 ? 'rule' : 'rules'}`
              : 'Community subscriptions synced';
          detail = `Refreshed ${syncedRemoteCount} remote ${
            syncedRemoteCount === 1 ? 'list' : 'lists'
          } and verified local blocklists.`;
          kind = 'subscription';
        } else if (feedFetchFailed || failedRemoteCount > 0) {
          title = 'Local lists active (feed unreachable)';
          detail = 'Could not reach the remote live feed URL. Local rules remain active.';
          kind = 'warning';
        }

        setLastUpdateSummary(detail);

        pushNotification({
          kind,
          title,
          detail,
          targetView: 'settings',
          bypassMute: trigger === 'manual',
        });

        if (trigger === 'manual' || configRef.current.showToastNotifications) {
          showToast(title);
        }
      } finally {
        checkingRef.current = false;
        setCheckingUpdates(false);
      }
    },
    [pushNotification, showToast]
  );

  useEffect(() => {
    if (!config.liveUpdatesEnabled || config.liveUpdateIntervalMinutes <= 0) {
      return;
    }

    const intervalMs = config.liveUpdateIntervalMinutes * 60_000;
    const lastTs = lastCheckedAt ? Date.parse(lastCheckedAt) : 0;
    const now = Date.now();
    const elapsed = Number.isNaN(lastTs) || lastTs <= 0 ? intervalMs : now - lastTs;
    const delayMs = elapsed >= intervalMs ? 1500 : Math.max(1500, intervalMs - elapsed);

    const timer = setTimeout(() => {
      void handleCheckLiveUpdates('scheduled');
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    config.liveUpdatesEnabled,
    config.liveUpdateIntervalMinutes,
    lastCheckedAt,
    handleCheckLiveUpdates,
  ]);

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  const handleClearNotifications = () => {
    setNotifications([]);
  };

  const handleSelectNotification = (item: NotificationItem) => {
    if (item.targetView) {
      setActiveView(item.targetView);
    }
  };

  const handleUpdateConfig = (patch: Partial<ChudBlockConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      if (patch.categoryToggles) {
        next.blockFarLeftExtremists = patch.categoryToggles.farLeft !== false;
      } else if (typeof patch.blockFarLeftExtremists === 'boolean') {
        next.categoryToggles = {
          ...prev.categoryToggles,
          farLeft: patch.blockFarLeftExtremists,
        };
      }
      return next;
    });
  };

  const handleToggleMasterPower = () => {
    const nextEnabled = !config.enabled;
    if (config.soundEnabled) {
      playTactileToggleSound(nextEnabled);
    }
    handleUpdateConfig({ enabled: nextEnabled });
  };

  const handleTogglePlatform = (platform: Platform) => {
    setConfig((prev) => ({
      ...prev,
      platforms: { ...prev.platforms, [platform]: !prev.platforms[platform] },
    }));
  };

  const handleToggleCategory = (category: FilterCategoryKey) => {
    setConfig((prev) => {
      const nextVal = !(prev.categoryToggles[category] !== false);
      const nextToggles = { ...prev.categoryToggles, [category]: nextVal };
      return {
        ...prev,
        blockFarLeftExtremists: nextToggles.farLeft,
        categoryToggles: nextToggles,
      };
    });
  };

  const handleSetAllCategories = (enabled: boolean) => {
    const prevToggles = { ...config.categoryToggles };
    const nextToggles: Record<FilterCategoryKey, boolean> = {
      commentary: enabled,
      rageBait: enabled,
      farRight: enabled,
      farLeft: enabled,
      manosphere: enabled,
    };
    setConfig((prev) => ({
      ...prev,
      blockFarLeftExtremists: enabled,
      categoryToggles: nextToggles,
    }));
    showToast(enabled ? 'Enabled all categories' : 'Disabled starter categories', () => {
      setConfig((prev) => ({
        ...prev,
        blockFarLeftExtremists: prevToggles.farLeft !== false,
        categoryToggles: prevToggles,
      }));
    });
  };

  const handleApplyCategoryPreset = (preset: 'all' | 'extremists') => {
    const prevToggles = { ...config.categoryToggles };
    const nextToggles: Record<FilterCategoryKey, boolean> =
      preset === 'all'
        ? {
            commentary: true,
            rageBait: true,
            farRight: true,
            farLeft: true,
            manosphere: true,
          }
        : {
            commentary: false,
            rageBait: false,
            farRight: true,
            farLeft: true,
            manosphere: false,
          };
    setConfig((prev) => ({
      ...prev,
      blockFarLeftExtremists: nextToggles.farLeft,
      categoryToggles: nextToggles,
    }));
    showToast(
      preset === 'all' ? 'All categories enabled' : 'Extremists only preset active',
      () => {
        setConfig((prev) => ({
          ...prev,
          blockFarLeftExtremists: prevToggles.farLeft !== false,
          categoryToggles: prevToggles,
        }));
      }
    );
  };

  const handleAddCustomUrlItem = (item: FeedItem) => {
    setCustomItems((prev) => [item, ...prev]);
    setActivePlatform(item.platform);
    showToast(`Added ${item.authorName} from URL`, () => {
      setCustomItems((prev) => prev.filter((x) => x.id !== item.id));
    });
  };

  const handleRemoveCustomItem = (id: string) => {
    const target = customItems.find((x) => x.id === id);
    if (!target) return;
    setCustomItems((prev) => prev.filter((x) => x.id !== id));
    showToast(`Removed "${target.title}"`, () => {
      setCustomItems((prev) => [target, ...prev]);
    });
  };

  const handleBlockCreator = (
    handle: string,
    displayName: string,
    platform: Platform
  ) => {
    const norm = normalizeHandle(handle);
    const existingMuted = baseCreators.find(
      (c) => normalizeHandle(c.handle) === norm && c.muted
    );
    if (existingMuted) {
      setBaseCreators((prev) =>
        prev.map((c) => (c.id === existingMuted.id ? { ...c, muted: false } : c))
      );
      showToast(`Re-enabled ${handle}`);
      return;
    }

    if (activeCreators.some((c) => !c.muted && normalizeHandle(c.handle) === norm)) {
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

    const prevAllow = allowlist.find((a) => normalizeHandle(a.handle) === norm);
    if (prevAllow) {
      setAllowlist((prev) => prev.filter((a) => a.id !== prevAllow.id));
    }

    setBaseCreators((prev) => [newEntry, ...prev]);
    pushNotification({
      kind: 'rule',
      title: `Blocked ${handle}`,
      detail: `Added ${displayName} to your local blocklist on ${platform}.`,
      targetView: 'settings',
    });
    showToast(`Blocked ${handle}`, () => {
      setBaseCreators((prev) => prev.filter((c) => c.id !== newEntry.id));
      if (prevAllow) {
        setAllowlist((prev) => [prevAllow, ...prev]);
      }
    });
  };

  const handleUnblockCreator = (handle: string) => {
    const norm = normalizeHandle(handle);
    const removed = baseCreators.find((c) => normalizeHandle(c.handle) === norm);
    if (removed) {
      setBaseCreators((prev) => prev.filter((c) => c.id !== removed.id));
      pushNotification({
        kind: 'rule',
        title: `Unblocked ${handle}`,
        detail: `${removed.displayName} was removed from your active blocklist.`,
        targetView: 'settings',
      });
      showToast(`Unblocked ${handle}`, () => {
        setBaseCreators((prev) => [removed, ...prev]);
      });
      return;
    }

    const fromSub = subscriptions.find(
      (s) => s.enabled && s.creators.some((c) => normalizeHandle(c.handle) === norm)
    );
    if (fromSub) {
      setSubscriptions((prev) =>
        prev.map((s) => (s.id === fromSub.id ? { ...s, enabled: false } : s))
      );
      pushNotification({
        kind: 'subscription',
        title: `Disabled "${fromSub.name}"`,
        detail: `Paused subscription containing ${handle}.`,
        targetView: 'settings',
      });
      showToast(`Disabled "${fromSub.name}"`, () => {
        setSubscriptions((prev) =>
          prev.map((s) => (s.id === fromSub.id ? { ...s, enabled: true } : s))
        );
      });
    }
  };

  const handleAllowChannel = (
    handle: string,
    displayName: string,
    platform: Platform | 'all'
  ) => {
    const clean = handle.trim();
    if (!clean) return;
    const norm = normalizeHandle(clean);
    if (allowlist.some((a) => normalizeHandle(a.handle) === norm)) {
      showToast(`${clean} is already allowlisted.`);
      return;
    }

    const entry: AllowlistedChannel = {
      id: `allow-${Date.now()}`,
      handle: clean,
      displayName: displayName || clean.replace(/^(@|u\/)/, ''),
      platforms: platform === 'all' ? [] : [platform],
      addedAt: new Date().toISOString().split('T')[0],
    };

    setAllowlist((prev) => [entry, ...prev]);
    pushNotification({
      kind: 'rule',
      title: `Allowlisted ${clean}`,
      detail: 'Protected from keyword and starter blocklist rules.',
      targetView: 'settings',
    });
    showToast(`Allowlisted ${clean}`, () => {
      setAllowlist((prev) => prev.filter((a) => a.id !== entry.id));
    });
  };

  const handleRemoveAllowlist = (id: string) => {
    const target = allowlist.find((a) => a.id === id);
    if (!target) return;
    setAllowlist((prev) => prev.filter((a) => a.id !== id));
    showToast(`Removed ${target.handle} from allowlist`, () => {
      setAllowlist((prev) => [target, ...prev]);
    });
  };

  const handleToggleMuteCreator = (id: string) => {
    const target = baseCreators.find((c) => c.id === id);
    if (!target) return;
    const nextMuted = !target.muted;
    setBaseCreators((prev) =>
      prev.map((c) => (c.id === id ? { ...c, muted: nextMuted } : c))
    );
    showToast(
      nextMuted ? `Muted ${target.handle}` : `Unmuted ${target.handle}`,
      () => {
        setBaseCreators((prev) =>
          prev.map((c) => (c.id === id ? { ...c, muted: !nextMuted } : c))
        );
      }
    );
  };

  const handleBulkMuteCreators = (ids: string[], muted: boolean) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const snapshot = baseCreators.map((c) => ({ ...c }));
    const changed = baseCreators.filter(
      (c) => idSet.has(c.id) && Boolean(c.muted) !== muted
    ).length;
    if (changed === 0) {
      showToast(muted ? 'Already muted.' : 'Already active.');
      return;
    }
    setBaseCreators((prev) =>
      prev.map((c) => (idSet.has(c.id) ? { ...c, muted } : c))
    );
    showToast(
      muted
        ? `Muted ${changed} ${changed === 1 ? 'creator' : 'creators'}`
        : `Unmuted ${changed} ${changed === 1 ? 'creator' : 'creators'}`,
      () => setBaseCreators(snapshot)
    );
  };

  const handleToggleMuteKeyword = (id: string) => {
    const target = baseKeywords.find((k) => k.id === id);
    if (!target) return;
    const nextMuted = !target.muted;
    setBaseKeywords((prev) =>
      prev.map((k) => (k.id === id ? { ...k, muted: nextMuted } : k))
    );
    showToast(
      nextMuted ? `Muted "${target.phrase}"` : `Unmuted "${target.phrase}"`,
      () => {
        setBaseKeywords((prev) =>
          prev.map((k) => (k.id === id ? { ...k, muted: !nextMuted } : k))
        );
      }
    );
  };

  const handleBulkMuteKeywords = (ids: string[], muted: boolean) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const snapshot = baseKeywords.map((k) => ({ ...k }));
    const changed = baseKeywords.filter(
      (k) => idSet.has(k.id) && Boolean(k.muted) !== muted
    ).length;
    if (changed === 0) {
      showToast(muted ? 'Already muted.' : 'Already active.');
      return;
    }
    setBaseKeywords((prev) =>
      prev.map((k) => (idSet.has(k.id) ? { ...k, muted } : k))
    );
    showToast(
      muted
        ? `Muted ${changed} ${changed === 1 ? 'keyword' : 'keywords'}`
        : `Unmuted ${changed} ${changed === 1 ? 'keyword' : 'keywords'}`,
      () => setBaseKeywords(snapshot)
    );
  };

  const handleUnmuteAll = () => {
    const prevCreators = baseCreators.map((c) => ({ ...c }));
    const prevKeywords = baseKeywords.map((k) => ({ ...k }));
    const totalMuted =
      prevCreators.filter((c) => c.muted).length +
      prevKeywords.filter((k) => k.muted).length;
    if (totalMuted === 0) return;

    setBaseCreators((prev) => prev.map((c) => ({ ...c, muted: false })));
    setBaseKeywords((prev) => prev.map((k) => ({ ...k, muted: false })));
    showToast(`Unmuted ${totalMuted} rules`, () => {
      setBaseCreators(prevCreators);
      setBaseKeywords(prevKeywords);
    });
  };

  const handleAddKeyword = (
    phrase: string,
    weight = 2,
    category = 'User Added'
  ) => {
    const clean = phrase.trim();
    if (!clean) return;
    if (activeKeywords.some((k) => k.phrase.toLowerCase() === clean.toLowerCase())) {
      showToast(`"${clean}" is already listed.`);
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
    pushNotification({
      kind: 'rule',
      title: `Added keyword "${clean}"`,
      detail: `Active across enabled feeds (weight ${weight}).`,
      targetView: 'settings',
    });
    showToast(`Added "${clean}"`, () => {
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
      showToast('Disable its subscription to remove this rule.');
    }
  };

  const handleRemoveKeywordById = (id: string) => {
    const inBase = baseKeywords.find((k) => k.id === id);
    if (inBase) {
      setBaseKeywords((prev) => prev.filter((k) => k.id !== id));
      showToast(`Removed "${inBase.phrase}"`, () => {
        setBaseKeywords((prev) => [inBase, ...prev]);
      });
    } else {
      showToast('Disable its subscription to remove this rule.');
    }
  };

  const handleToggleSubscription = (id: string) => {
    const target = subscriptions.find((s) => s.id === id);
    setSubscriptions((prev) =>
      prev.map((sub) => (sub.id === id ? { ...sub, enabled: !sub.enabled } : sub))
    );
    if (target) {
      pushNotification({
        kind: 'subscription',
        title: !target.enabled ? `Enabled "${target.name}"` : `Paused "${target.name}"`,
        detail: `${target.creators.length} creators and ${target.keywords.length} keywords.`,
        targetView: 'settings',
      });
    }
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
    pushNotification({
      kind: 'subscription',
      title: `Subscribed to "${name}"`,
      detail: `Added ${parsedCreators.length} creators and ${parsedKeywords.length} keywords.`,
      targetView: 'settings',
    });
    showToast(`Subscribed to "${name}"`);
  };

  const handleRestoreBackup = (rawJson: string): { ok: boolean; error?: string } => {
    const result = parseProfileBackup(rawJson, DEFAULT_CONFIG, COMMUNITY_SUBSCRIPTIONS);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    const prevSnapshot: PersistedState = {
      config,
      creators: baseCreators,
      keywords: baseKeywords,
      allowlist,
      subscriptions,
      customItems,
    };

    setConfig(result.data.config);
    setBaseCreators(result.data.creators);
    setBaseKeywords(result.data.keywords);
    setAllowlist(result.data.allowlist);
    setSubscriptions(result.data.subscriptions);

    pushNotification({
      kind: 'update',
      title: 'Profile backup restored',
      detail: `Loaded ${result.data.creators.length} creators and ${result.data.keywords.length} keywords from JSON.`,
      targetView: 'settings',
    });

    showToast(
      `Restored ${result.data.creators.length} creators and ${result.data.keywords.length} keywords`,
      () => {
        setConfig(prevSnapshot.config);
        setBaseCreators(prevSnapshot.creators);
        setBaseKeywords(prevSnapshot.keywords);
        setAllowlist(prevSnapshot.allowlist);
        setSubscriptions(prevSnapshot.subscriptions);
      }
    );
    return { ok: true };
  };

  const handleResetDefaults = () => {
    const prevSnapshot: PersistedState = {
      config,
      creators: baseCreators,
      keywords: baseKeywords,
      allowlist,
      subscriptions,
      customItems,
    };
    setConfig(DEFAULT_CONFIG);
    setBaseCreators(STARTER_CREATORS);
    setBaseKeywords(STARTER_KEYWORDS);
    setAllowlist(STARTER_ALLOWLIST);
    setSubscriptions(COMMUNITY_SUBSCRIPTIONS);
    setCustomItems([]);
    pushNotification({
      kind: 'update',
      title: 'Restored default settings',
      detail: 'Reset categories, starter blocklists, and update preferences.',
      targetView: 'settings',
      bypassMute: true,
    });
    showToast('Restored default settings', () => {
      setConfig(prevSnapshot.config);
      setBaseCreators(prevSnapshot.creators);
      setBaseKeywords(prevSnapshot.keywords);
      setAllowlist(prevSnapshot.allowlist);
      setSubscriptions(prevSnapshot.subscriptions);
      setCustomItems(prevSnapshot.customItems || []);
    });
  };

  const handleOpenInFeed = (platform: Platform) => {
    setActivePlatform(platform);
    setActiveView('feed');
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  const navItems: { id: AppView; label: string }[] = [
    { id: 'feed', label: 'Feed' },
    { id: 'media', label: 'Media' },
    { id: 'activity', label: 'Activity' },
    { id: 'settings', label: 'Settings' },
  ];

  const viewTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.16, ease: TACTICAL_EASE };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#09090B] text-zinc-100 flex flex-col">
        <header className="sticky top-0 z-40 w-full max-w-full border-b border-white/[0.08] bg-[#09090B]/80 backdrop-blur-md">
          <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setActiveView('feed')}
              className="text-left whitespace-nowrap shrink-0"
            >
              <span className="font-display text-[17px] font-semibold tracking-tight text-white">
                ChudBlock
              </span>
            </button>

            <nav
              aria-label="Primary sections"
              className="hidden md:flex items-center gap-7 text-[13px] font-medium h-full"
            >
              {navItems.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`relative h-full inline-flex items-center transition-colors whitespace-nowrap shrink-0 ${
                      active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    {active && (
                      <motion.span
                        layoutId="top-nav-active-bar"
                        transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
                        className="absolute bottom-0 inset-x-0 h-[1.5px] bg-white"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-3 shrink-0">
              <NotificationCenter
                notifications={notifications}
                notificationsEnabled={config.notificationsEnabled}
                liveUpdatesEnabled={config.liveUpdatesEnabled}
                checkingUpdates={checkingUpdates}
                lastCheckedAt={lastCheckedAt}
                onCheckNow={() => void handleCheckLiveUpdates('manual')}
                onMarkRead={handleMarkNotificationRead}
                onMarkAllRead={handleMarkAllNotificationsRead}
                onClearAll={handleClearNotifications}
                onSelectNotification={handleSelectNotification}
                onOpenSettings={() => setActiveView('settings')}
              />

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`hidden sm:inline text-xs font-medium transition-colors ${
                    config.enabled ? 'text-emerald-400' : 'text-zinc-500'
                  }`}
                >
                  {config.enabled ? 'Active' : 'Paused'}
                </span>
                <TactileSwitch
                  checked={config.enabled}
                  onChange={handleToggleMasterPower}
                  ariaLabel={config.enabled ? 'Pause ChudBlock' : 'Enable ChudBlock'}
                  size="md"
                />
              </div>
            </div>
          </div>

          <nav
            aria-label="Mobile sections"
            className="md:hidden w-full border-t border-white/[0.06] grid grid-cols-4 text-xs font-medium"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`relative py-2.5 text-center transition-colors ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="mobile-nav-active-bar"
                      transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
                      className="absolute bottom-0 inset-x-3 h-[1.5px] bg-white"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 max-w-[1200px] w-full max-w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            {activeView === 'feed' && (
              <motion.div
                key="view-feed"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={viewTransition}
                className="flex flex-col lg:flex-row gap-8 items-start w-full max-w-full min-w-0"
              >
                <FeedSimulator
                  activePlatform={activePlatform}
                  onSelectPlatform={setActivePlatform}
                  feedItems={allFeedItems}
                  config={config}
                  creators={activeCreators}
                  keywords={activeKeywords}
                  allowlist={allowlist}
                  onAddCustomItem={handleAddCustomUrlItem}
                  onRemoveCustomItem={handleRemoveCustomItem}
                  onBlockCreator={handleBlockCreator}
                  onUnblockCreator={handleUnblockCreator}
                  onAllowChannel={handleAllowChannel}
                  onAddKeyword={(phrase) => handleAddKeyword(phrase, 2, 'Context Menu')}
                  onSetDisplayMode={(displayMode) => handleUpdateConfig({ displayMode })}
                  onNotify={(msg) => showToast(msg)}
                />

                <ExtensionPopup
                  config={config}
                  activePlatform={activePlatform}
                  blockedOnPlatform={platformStats.blocked}
                  totalRulesCount={activeNonMutedRuleCount}
                  allowlistCount={allowlist.length}
                  onUpdateConfig={handleUpdateConfig}
                  onTogglePlatform={handleTogglePlatform}
                  onToggleCategory={handleToggleCategory}
                  onApplyCategoryPreset={handleApplyCategoryPreset}
                  onQuickAdd={handleQuickAdd}
                  onOpenBlocklists={() => setActiveView('settings')}
                  onOpenDonate={() => setDonateOpen(true)}
                />
              </motion.div>
            )}

            {activeView === 'media' && (
              <motion.div
                key="view-media"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={viewTransition}
                className="w-full max-w-full min-w-0"
              >
                <BlockedMediaPanel
                  blockedEntries={blockedMediaEntries}
                  activePlatform={activePlatform}
                  onOpenInFeed={handleOpenInFeed}
                  onUnblockCreator={handleUnblockCreator}
                  onAllowChannel={handleAllowChannel}
                  onAddCustomItem={handleAddCustomUrlItem}
                  onRemoveCustomItem={handleRemoveCustomItem}
                  onNotify={(msg) => showToast(msg)}
                />
              </motion.div>
            )}

            {activeView === 'activity' && (
              <motion.div
                key="view-activity"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={viewTransition}
                className="w-full max-w-full min-w-0"
              >
                <FilteredBreakdownChart
                  liveTodayCounts={liveTodayCounts}
                  extensionEnabled={config.enabled}
                  categoryToggles={config.categoryToggles}
                  platformSummary={platformSummaryList}
                  onOpenPlatform={handleOpenInFeed}
                />
              </motion.div>
            )}

            {activeView === 'settings' && (
              <motion.div
                key="view-settings"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={viewTransition}
                className="w-full max-w-full min-w-0"
              >
                <BlocklistStudio
                  config={config}
                  creators={activeCreators}
                  keywords={activeKeywords}
                  allowlist={allowlist}
                  subscriptions={subscriptions}
                  checkingUpdates={checkingUpdates}
                  lastCheckedAt={lastCheckedAt}
                  lastUpdateSummary={lastUpdateSummary}
                  onCheckLiveUpdates={() => void handleCheckLiveUpdates('manual')}
                  onUpdateConfig={handleUpdateConfig}
                  onAddCreator={handleBlockCreator}
                  onRemoveCreator={handleRemoveCreatorById}
                  onToggleMuteCreator={handleToggleMuteCreator}
                  onBulkMuteCreators={handleBulkMuteCreators}
                  onAddKeyword={handleAddKeyword}
                  onRemoveKeyword={handleRemoveKeywordById}
                  onToggleMuteKeyword={handleToggleMuteKeyword}
                  onBulkMuteKeywords={handleBulkMuteKeywords}
                  onUnmuteAll={handleUnmuteAll}
                  onAddAllowlist={handleAllowChannel}
                  onRemoveAllowlist={handleRemoveAllowlist}
                  onToggleCategory={handleToggleCategory}
                  onSetAllCategories={handleSetAllCategories}
                  onToggleSubscription={handleToggleSubscription}
                  onAddCustomSubscription={handleAddCustomSubscription}
                  onRestoreBackup={handleRestoreBackup}
                  onResetDefaults={handleResetDefaults}
                  onNotify={(msg) => showToast(msg)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        <footer className="border-t border-white/[0.06] mt-12 w-full">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
            <div className="tabular-nums">
              ChudBlock · {activeNonMutedRuleCount} rules
              {allowlist.length > 0 ? ` · ${allowlist.length} allowed` : ''}
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setActiveView('settings')}
                className="hover:text-zinc-200 transition-colors"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={() => setDonateOpen(true)}
                className="text-zinc-400 hover:text-zinc-100 transition-colors whitespace-nowrap"
              >
                Donate (XMR)
              </button>
            </div>
          </div>
        </footer>

        <MoneroDonateModal open={donateOpen} onClose={() => setDonateOpen(false)} />

        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              role="status"
              aria-live="polite"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              transition={prefersReducedMotion ? { duration: 0.01 } : TACTICAL_SPRING}
              className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 rounded-lg border border-white/[0.1] bg-[#141417] text-xs text-zinc-100 shadow-2xl sm:max-w-sm overflow-hidden"
            >
              <div className="flex items-center gap-3 px-3.5 py-2.5">
                <span className="flex-1 min-w-0 truncate">{toast.message}</span>
                {toast.onUndo && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onUndo?.();
                      setToast(null);
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-white hover:text-emerald-400 shrink-0 transition-colors"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>{toast.undoLabel}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="text-zinc-500 hover:text-white shrink-0 transition-colors"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {!prefersReducedMotion && (
                <motion.div
                  aria-hidden="true"
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 5, ease: 'linear' }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-[1.5px] bg-white/70"
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
