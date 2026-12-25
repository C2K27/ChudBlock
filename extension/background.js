const ext = globalThis.browser || globalThis.chrome;
const ALARM_NAME = 'chudblock-live-updates';
const MAX_NOTIFICATIONS = 40;

async function getBundleDefaults() {
  const url = ext.runtime.getURL('rules.json');
  const res = await fetch(url);
  return res.json();
}

async function ensureInitialized() {
  const existing = await ext.storage.local.get([
    'config',
    'creators',
    'keywords',
    'allowlist',
    'subscriptions',
    'exemptionPhrases',
    'notifications',
    'lastCheckedAt',
    'lastUpdateSummary',
  ]);

  if (existing.config && Array.isArray(existing.creators)) {
    await syncUpdateAlarm(existing.config);
    return;
  }

  const defaults = await getBundleDefaults();
  const nowIso = new Date().toISOString();

  await ext.storage.local.set({
    config: defaults.config,
    creators: defaults.creators || [],
    keywords: defaults.keywords || [],
    allowlist: [],
    subscriptions: defaults.subscriptions || [],
    exemptionPhrases: defaults.exemptionPhrases || [],
    notifications: [
      {
        id: 'notif-install',
        kind: 'update',
        title: 'ChudBlock installed',
        detail: `${(defaults.creators || []).length} creators and ${(defaults.keywords || []).length} keyword rules active locally.`,
        timestamp: nowIso,
        read: false,
      },
    ],
    lastCheckedAt: nowIso,
    lastUpdateSummary: 'All local blocklists are up to date.',
  });

  await syncUpdateAlarm(defaults.config);
}

async function syncUpdateAlarm(config) {
  if (!ext.alarms) return;
  await ext.alarms.clear(ALARM_NAME);
  if (config && config.liveUpdatesEnabled && Number(config.liveUpdateIntervalMinutes) > 0) {
    ext.alarms.create(ALARM_NAME, {
      periodInMinutes: Number(config.liveUpdateIntervalMinutes),
    });
  }
}

function parseSimpleImportedList(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return { creators: [], keywords: [] };

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const creators = Array.isArray(parsed.creators)
        ? parsed.creators
            .filter((c) => c && typeof c.handle === 'string')
            .map((c) => ({
              handle: c.handle.trim(),
              displayName: (c.displayName || c.handle).trim(),
              platforms:
                Array.isArray(c.platforms) && c.platforms.length > 0
                  ? c.platforms
                  : ['youtube', 'x', 'reddit', 'tiktok'],
              category: c.category || 'Imported List',
            }))
        : [];
      const keywords = Array.isArray(parsed.keywords)
        ? parsed.keywords
            .map((k) =>
              typeof k === 'string'
                ? { phrase: k.trim(), weight: 2, category: 'Imported List' }
                : k && typeof k.phrase === 'string'
                  ? {
                      phrase: k.phrase.trim(),
                      weight: typeof k.weight === 'number' ? k.weight : 2,
                      category: k.category || 'Imported List',
                    }
                  : null
            )
            .filter((k) => k && k.phrase)
        : [];
      return { creators, keywords };
    } catch {
    }
  }

  const creators = [];
  const keywords = [];
  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;
    if (line.startsWith('@') || line.startsWith('u/')) {
      creators.push({
        handle: line,
        displayName: line.replace(/^(@|u\/)/, ''),
        platforms: ['youtube', 'x', 'reddit', 'tiktok'],
        category: 'Imported List',
      });
    } else if (line.length >= 2) {
      keywords.push({ phrase: line, weight: 2, category: 'Imported List' });
    }
  }
  return { creators, keywords };
}

async function appendNotification(entry, showNative) {
  const data = await ext.storage.local.get(['notifications', 'config']);
  const cfg = data.config || {};
  if (!cfg.notificationsEnabled && !entry.bypassMute) return;

  const list = Array.isArray(data.notifications) ? data.notifications : [];
  const next = [
    {
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: entry.kind || 'update',
      title: entry.title,
      detail: entry.detail,
      timestamp: new Date().toISOString(),
      read: false,
    },
    ...list,
  ].slice(0, MAX_NOTIFICATIONS);

  await ext.storage.local.set({ notifications: next });

  if (showNative && cfg.showToastNotifications !== false && ext.notifications) {
    try {
      ext.notifications.create(`chudblock-${Date.now()}`, {
        type: 'basic',
        iconUrl: ext.runtime.getURL('icons/icon-128.png'),
        title: `ChudBlock: ${entry.title}`,
        message: entry.detail,
      });
    } catch {
    }
  }
}

async function runLiveUpdateCheck(trigger = 'manual') {
  const data = await ext.storage.local.get([
    'config',
    'creators',
    'keywords',
    'subscriptions',
    'exemptionPhrases',
  ]);
  const cfg = data.config || {};
  const subs = Array.isArray(data.subscriptions) ? data.subscriptions : [];
  let creators = Array.isArray(data.creators) ? [...data.creators] : [];
  let keywords = Array.isArray(data.keywords) ? [...data.keywords] : [];
  let exemptionPhrases = Array.isArray(data.exemptionPhrases)
    ? [...data.exemptionPhrases]
    : [];
  const today = new Date().toISOString().split('T')[0];

  let addedCreators = 0;
  let addedKeywords = 0;
  let feedVersion = '';
  let feedFailed = false;

  const feedUrl = String(cfg.liveFeedUrl || '').trim();
  if (/^https?:\/\//i.test(feedUrl)) {
    try {
      const res = await fetch(feedUrl, { cache: 'no-store' });
      if (res.ok) {
        const payload = await res.json();
        if (typeof payload.version === 'string') {
          feedVersion = payload.version;
        }
        if (Array.isArray(payload.creators)) {
          const existingHandles = new Set(
            creators.map((c) => String(c.handle || '').trim().toLowerCase())
          );
          const incoming = payload.creators
            .filter(
              (c) =>
                c &&
                typeof c.handle === 'string' &&
                !existingHandles.has(c.handle.trim().toLowerCase())
            )
            .map((c, idx) => ({
              id: c.id || `live-c-${Date.now()}-${idx}`,
              handle: c.handle,
              displayName: c.displayName || c.handle.replace(/^(@|u\/)/, ''),
              platforms:
                Array.isArray(c.platforms) && c.platforms.length > 0
                  ? c.platforms
                  : ['youtube', 'x', 'reddit', 'tiktok'],
              category: c.category || 'Live Feed',
              source: 'starter',
              addedAt: c.addedAt || today,
            }));
          if (incoming.length > 0) {
            addedCreators = incoming.length;
            creators = [...incoming, ...creators];
          }
        }
        if (Array.isArray(payload.keywords)) {
          const existingPhrases = new Set(
            keywords.map((k) => String(k.phrase || '').trim().toLowerCase())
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
              source: 'starter',
            }));
          if (incoming.length > 0) {
            addedKeywords = incoming.length;
            keywords = [...incoming, ...keywords];
          }
        }
        if (Array.isArray(payload.exemptionPhrases)) {
          const existingExemptions = new Set(
            exemptionPhrases.map((p) => String(p).trim().toLowerCase())
          );
          for (const phrase of payload.exemptionPhrases) {
            if (typeof phrase === 'string' && !existingExemptions.has(phrase.trim().toLowerCase())) {
              exemptionPhrases.push(phrase.trim());
            }
          }
        }
      } else {
        feedFailed = true;
      }
    } catch {
      feedFailed = true;
    }
  }

  let syncedRemote = 0;
  let failedRemote = 0;

  const nextSubs = await Promise.all(
    subs.map(async (sub) => {
      if (!sub.enabled) return sub;
      const fetchable =
        /^https?:\/\//i.test(sub.url || '') && !sub.url.includes('lists.chudblock.org');
      if (!fetchable) {
        return { ...sub, lastUpdated: today };
      }

      try {
        const res = await fetch(sub.url, { cache: 'no-store' });
        if (res.ok) {
          const text = await res.text();
          const parsed = parseSimpleImportedList(text);
          if (parsed.creators.length > 0 || parsed.keywords.length > 0) {
            syncedRemote += 1;
            return {
              ...sub,
              creators: parsed.creators,
              keywords: parsed.keywords,
              lastUpdated: today,
            };
          }
        }
        failedRemote += 1;
      } catch {
        failedRemote += 1;
      }
      return { ...sub, lastUpdated: today };
    })
  );

  const enabledSubs = nextSubs.filter((s) => s.enabled).length;
  const activeCreators = creators.filter((c) => !c.muted).length;
  const activeKeywords = keywords.filter((k) => !k.muted).length;
  const feedAddedTotal = addedCreators + addedKeywords;

  let title = feedVersion ? `Rules v${feedVersion} verified` : 'Blocklists verified';
  let detail = `${activeCreators} creators, ${activeKeywords} keywords, and ${enabledSubs} active lists up to date.`;
  let kind = 'update';

  if (feedAddedTotal > 0) {
    title = `Applied ${feedAddedTotal} live ${feedAddedTotal === 1 ? 'rule' : 'rules'}`;
    detail = `Added ${addedCreators} creators and ${addedKeywords} keywords${
      feedVersion ? ` from rules v${feedVersion}` : ''
    }.`;
    kind = 'update';
  } else if (syncedRemote > 0) {
    title = 'Community lists synced';
    detail = `Refreshed ${syncedRemote} remote list${syncedRemote === 1 ? '' : 's'} and local blocklists.`;
    kind = 'subscription';
  } else if (feedFailed || failedRemote > 0) {
    title = 'Local lists active (remote unreachable)';
    detail = 'Could not reach the configured live feed URL. Local rules remain active.';
    kind = 'warning';
  }

  const nowIso = new Date().toISOString();
  await ext.storage.local.set({
    creators,
    keywords,
    exemptionPhrases,
    subscriptions: nextSubs,
    lastCheckedAt: nowIso,
    lastUpdateSummary: detail,
  });

  await appendNotification(
    { kind, title, detail, bypassMute: trigger === 'manual' },
    trigger === 'scheduled'
  );

  return { ok: true, title, detail, lastCheckedAt: nowIso };
}

ext.runtime.onInstalled.addListener(() => {
  void ensureInitialized();
  if (ext.contextMenus) {
    ext.contextMenus.removeAll(() => {
      ext.contextMenus.create({
        id: 'chudblock-quick-block',
        title: 'Block "%s" with ChudBlock',
        contexts: ['selection'],
      });
    });
  }
});

ext.runtime.onStartup?.addListener(() => {
  void ensureInitialized();
});

ext.contextMenus?.onClicked.addListener(async (info) => {
  if (info.menuItemId !== 'chudblock-quick-block' || !info.selectionText) return;
  const text = info.selectionText.trim();
  if (!text) return;

  const data = await ext.storage.local.get(['creators', 'keywords']);
  const creators = Array.isArray(data.creators) ? data.creators : [];
  const keywords = Array.isArray(data.keywords) ? data.keywords : [];

  if (text.startsWith('@') || text.startsWith('u/')) {
    const exists = creators.some(
      (c) => String(c.handle || '').toLowerCase() === text.toLowerCase()
    );
    if (!exists) {
      creators.unshift({
        id: `user-c-${Date.now()}`,
        handle: text,
        displayName: text.replace(/^(@|u\/)/, ''),
        platforms: ['youtube', 'x', 'reddit', 'tiktok'],
        category: 'User Blocked',
        source: 'user',
        addedAt: new Date().toISOString().split('T')[0],
      });
      await ext.storage.local.set({ creators });
      await appendNotification(
        {
          kind: 'rule',
          title: `Blocked ${text}`,
          detail: 'Added from right-click context menu.',
        },
        true
      );
    }
  } else {
    const exists = keywords.some(
      (k) => String(k.phrase || '').toLowerCase() === text.toLowerCase()
    );
    if (!exists) {
      keywords.unshift({
        id: `user-k-${Date.now()}`,
        phrase: text,
        weight: 2,
        category: 'Context Menu',
        source: 'user',
      });
      await ext.storage.local.set({ keywords });
      await appendNotification(
        {
          kind: 'rule',
          title: `Filtered "${text}"`,
          detail: 'Added from right-click context menu.',
        },
        true
      );
    }
  }
});

ext.alarms?.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    void runLiveUpdateCheck('scheduled');
  }
});

ext.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.config?.newValue) {
    void syncUpdateAlarm(changes.config.newValue);
  }
});

ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'CHECK_UPDATES') {
    runLiveUpdateCheck('manual')
      .then((result) => sendResponse(result))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }
  return false;
});
