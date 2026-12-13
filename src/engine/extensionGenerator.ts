import JSZip from 'jszip';
import {
  BANNER_PATH,
  CONTEXT_EXEMPTION_PHRASES,
  ICON_PATH,
} from '../data/starterData';
import {
  BlockedCreator,
  ChudBlockConfig,
  CommunitySubscription,
  KeywordRule,
} from '../types/chudblock';

export interface GeneratedExtensionFile {
  path: string;
  language: string;
  summary: string;
  content: string;
}

export function generateShortReadme(
  creatorCount: number,
  keywordCount: number
): string {
  return `![ChudBlock Banner](./assets/banner.jpg)

# ChudBlock

A lightweight, privacy-first Manifest V3 browser extension that filters far-right and far-left extremists, toxic creators, hate speech, and rage-bait across YouTube, X, Reddit, and TikTok locally in your browser.

## Features
- **Ready on Install**: Ships with a built-in starter blocklist (${creatorCount} creators and ${keywordCount} phrases) covering right-wing commentary, anti-woke rage-bait, far-right extremists, far-left extremists, tankie clip channels, and violent rhetoric, with an independent toggle for far-left rules.
- **One-Click Blocking**: Adds compact block buttons to cards and comments plus a right-click context menu action.
- **Context Shield**: Local keyword matching that blocks hate speech and rage-bait while sparing journalism, research, and critique.
- **Options, Subscriptions & Export**: Manage blocked creators, keywords, the far-left filter toggle, and community URLs in Options, and export to JSON, plain text, or uBlock Origin.
- **Clean Feed Replacement**: Smoothly collapses blocked items into a subtle bar with one-click Peek, or switches to full removal or blur.
- **Cross-Browser Sync**: Syncs rules via your browser profile across Chrome, Edge, Brave, Firefox, and Firefox for Android.

## Install (Unpacked)
1. Download and unzip this extension folder.
2. **Chrome / Edge / Brave**: Open \`chrome://extensions\`, enable **Developer mode**, and click **Load unpacked**.
3. **Firefox**: Open \`about:debugging#/runtime/this-firefox\`, click **Load Temporary Add-on**, and select \`manifest.json\`.

## Privacy
All page scanning and text matching run strictly on your device. Browsing history and watch habits are never sent to external servers.

## Support
Free and open source: [buymeacoffee.com/zhmurki](https://buymeacoffee.com/zhmurki)
`;
}

export function generateExtensionFiles(
  config: ChudBlockConfig,
  creators: BlockedCreator[],
  keywords: KeywordRule[],
  subscriptions: CommunitySubscription[]
): GeneratedExtensionFile[] {
  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'ChudBlock',
      version: '1.0.0',
      description:
        'Privacy-first Manifest V3 browser extension that filters far-right and far-left extremists, toxic creators, harassment, and rage-bait locally on YouTube, X, Reddit, and TikTok.',
      icons: {
        '48': 'icons/icon128.png',
        '128': 'icons/icon128.png',
      },
      action: {
        default_popup: 'popup.html',
        default_icon: {
          '48': 'icons/icon128.png',
          '128': 'icons/icon128.png',
        },
        default_title: 'ChudBlock',
      },
      options_ui: {
        page: 'options.html',
        open_in_tab: true,
      },
      permissions: ['storage', 'contextMenus', 'alarms'],
      host_permissions: [
        'https://www.youtube.com/*',
        'https://m.youtube.com/*',
        'https://x.com/*',
        'https://twitter.com/*',
        'https://www.reddit.com/*',
        'https://old.reddit.com/*',
        'https://www.tiktok.com/*',
      ],
      background: {
        service_worker: 'background.js',
        scripts: ['background.js'],
      },
      content_scripts: [
        {
          matches: [
            'https://www.youtube.com/*',
            'https://m.youtube.com/*',
            'https://x.com/*',
            'https://twitter.com/*',
            'https://www.reddit.com/*',
            'https://old.reddit.com/*',
            'https://www.tiktok.com/*',
          ],
          js: ['context-matcher.js', 'content.js'],
          css: ['styles.css'],
          run_at: 'document_idle',
        },
      ],
      web_accessible_resources: [
        {
          resources: ['starter-blocklist.json'],
          matches: [
            'https://www.youtube.com/*',
            'https://m.youtube.com/*',
            'https://x.com/*',
            'https://twitter.com/*',
            'https://www.reddit.com/*',
            'https://old.reddit.com/*',
            'https://www.tiktok.com/*',
          ],
        },
      ],
      browser_specific_settings: {
        gecko: {
          id: 'chudblock@privacy-tools.org',
          strict_min_version: '121.0',
        },
        gecko_android: {
          strict_min_version: '121.0',
        },
      },
    },
    null,
    2
  );

  const cleanCreators = creators.filter(
    (c) => !c.handle.toLowerCase().includes('sigmatruthbomb') && !c.handle.toLowerCase().includes('asmongoldclipsdaily')
  );

  const starterBlocklistJson = JSON.stringify(
    {
      schema: 'chudblock-list/v1',
      defaults: config,
      creators: cleanCreators.map((c) => ({
        handle: c.handle,
        displayName: c.displayName,
        platforms: c.platforms,
        category: c.category,
      })),
      keywords: keywords.map((k) => ({
        phrase: k.phrase,
        weight: k.weight,
        category: k.category,
      })),
      exemptions: CONTEXT_EXEMPTION_PHRASES,
      subscriptions: subscriptions
        .filter((s) => s.url && !s.url.startsWith('local://'))
        .map((s) => ({
          id: s.id,
          name: s.name,
          url: s.url,
          enabled: s.enabled,
        })),
    },
    null,
    2
  );

  const backgroundJs = `// ChudBlock Manifest V3 Service Worker (Chrome, Edge, Brave, Firefox, Firefox Android)
const api = typeof browser !== 'undefined' ? browser : chrome;
const SYNC_CHUNK_SIZE = 7000; // Stays safely under the 8 KB per-key storage.sync limit

async function writeChunkedSync(prefix, data) {
  const raw = JSON.stringify(data);
  const chunks = {};
  const total = Math.ceil(raw.length / SYNC_CHUNK_SIZE);
  chunks[\`\${prefix}_count\`] = total;
  for (let i = 0; i < total; i++) {
    chunks[\`\${prefix}_\${i}\`] = raw.slice(i * SYNC_CHUNK_SIZE, (i + 1) * SYNC_CHUNK_SIZE);
  }
  await api.storage.sync.set(chunks);
}

async function readChunkedSync(prefix) {
  const meta = await api.storage.sync.get(\`\${prefix}_count\`);
  const count = meta[\`\${prefix}_count\`] || 0;
  if (!count) return [];
  const keys = Array.from({ length: count }, (_, i) => \`\${prefix}_\${i}\`);
  const items = await api.storage.sync.get(keys);
  const joined = keys.map((k) => items[k] || '').join('');
  try {
    return JSON.parse(joined);
  } catch {
    return [];
  }
}

async function bootstrapDefaults() {
  const existing = await api.storage.sync.get('chudblock_config');
  if (!existing.chudblock_config) {
    const res = await fetch(api.runtime.getURL('starter-blocklist.json'));
    const starter = await res.json();
    await api.storage.sync.set({ chudblock_config: starter.defaults });
    await writeChunkedSync('cb_creators', starter.creators);
    await writeChunkedSync('cb_keywords', starter.keywords);
    await api.storage.local.set({
      chudblock_exemptions: starter.exemptions,
      chudblock_subscriptions: starter.subscriptions,
    });
  }
}

async function refreshRemoteSubscriptions() {
  const { chudblock_subscriptions = [] } = await api.storage.local.get('chudblock_subscriptions');
  const cachedCreators = [];
  const cachedKeywords = [];

  for (const sub of chudblock_subscriptions) {
    if (!sub.enabled || !sub.url) continue;
    try {
      const response = await fetch(sub.url, { cache: 'no-store' });
      if (!response.ok) continue;
      const text = await response.text();
      if (text.trim().startsWith('{')) {
        const payload = JSON.parse(text);
        if (Array.isArray(payload.creators)) cachedCreators.push(...payload.creators);
        if (Array.isArray(payload.keywords)) cachedKeywords.push(...payload.keywords);
      } else {
        for (const rawLine of text.split(/\\r?\\n/)) {
          const line = rawLine.trim();
          if (!line || line.startsWith('#') || line.startsWith('!')) continue;
          if (line.startsWith('@') || line.startsWith('u/')) {
            cachedCreators.push({ handle: line, displayName: line, platforms: ['youtube', 'x', 'reddit', 'tiktok'] });
          } else {
            cachedKeywords.push({ phrase: line, weight: 2, category: 'Subscribed List' });
          }
        }
      }
    } catch {
      // Keep previous local cache if offline
    }
  }

  await api.storage.local.set({
    chudblock_remote_creators: cachedCreators,
    chudblock_remote_keywords: cachedKeywords,
    chudblock_last_sync: Date.now(),
  });
}

api.runtime.onInstalled.addListener(async () => {
  await bootstrapDefaults();
  api.contextMenus.removeAll(() => {
    api.contextMenus.create({
      id: 'chudblock-block-creator',
      title: 'Block creator with ChudBlock',
      contexts: ['page', 'link', 'selection', 'image', 'video'],
      documentUrlPatterns: [
        'https://www.youtube.com/*',
        'https://m.youtube.com/*',
        'https://x.com/*',
        'https://twitter.com/*',
        'https://www.reddit.com/*',
        'https://old.reddit.com/*',
        'https://www.tiktok.com/*',
      ],
    });
  });
  api.alarms.create('chudblock-refresh-lists', { periodInMinutes: 1440 });
});

api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'chudblock-block-creator' && tab && tab.id) {
    api.tabs.sendMessage(tab.id, { type: 'BLOCK_LAST_CONTEXT_TARGET' });
  }
});

api.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'chudblock-refresh-lists') {
    refreshRemoteSubscriptions();
  }
});

api.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'UPDATE_BADGE' && sender.tab && sender.tab.id) {
    const tabId = sender.tab.id;
    const nextCount = Number(message.count) || 0;
    const key = \`tab_count_\${tabId}\`;
    const badgeText = nextCount > 0 ? String(nextCount) : '';
    api.action.setBadgeText({ tabId, text: badgeText });
    api.action.setBadgeBackgroundColor({ tabId, color: '#7E9A4E' });
    api.storage.local.get(key).then((prev) => {
      const prevCount = Number(prev[key]) || 0;
      const delta = nextCount - prevCount;
      api.storage.local.set({ [key]: nextCount });
      if (delta > 0) {
        api.runtime.sendMessage({
          type: 'ITEM_BLOCKED_COUNT',
          tabId,
          count: nextCount,
          delta,
        }).catch(() => {
          // Popup may be closed; ignore receiving-end error
        });
      }
    });
    return;
  }

  if (message.type === 'ADD_CREATOR') {
    readChunkedSync('cb_creators').then(async (list) => {
      const next = Array.isArray(list) ? list : [];
      const target = String(message.creator.handle || '').toLowerCase();
      if (target && !next.some((c) => String(c.handle || '').toLowerCase() === target)) {
        next.unshift(message.creator);
        await writeChunkedSync('cb_creators', next);
      }
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'ADD_KEYWORD') {
    readChunkedSync('cb_keywords').then(async (list) => {
      const next = Array.isArray(list) ? list : [];
      const phrase = String(message.keyword.phrase || '').trim();
      if (phrase && !next.some((k) => String(k.phrase || '').toLowerCase() === phrase.toLowerCase())) {
        next.unshift(message.keyword);
        await writeChunkedSync('cb_keywords', next);
      }
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'REMOVE_CREATOR') {
    readChunkedSync('cb_creators').then(async (list) => {
      const target = String(message.handle || '').toLowerCase();
      const next = (Array.isArray(list) ? list : []).filter(
        (c) => String(c.handle || '').toLowerCase() !== target
      );
      await writeChunkedSync('cb_creators', next);
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'REMOVE_KEYWORD') {
    readChunkedSync('cb_keywords').then(async (list) => {
      const target = String(message.phrase || '').trim().toLowerCase();
      const next = (Array.isArray(list) ? list : []).filter(
        (k) => String(k.phrase || '').trim().toLowerCase() !== target
      );
      await writeChunkedSync('cb_keywords', next);
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'REFRESH_SUBSCRIPTIONS') {
    refreshRemoteSubscriptions().then(() => sendResponse({ ok: true }));
    return true;
  }
});
`;

  const contextMatcherJs = `// ChudBlock Local Context-Aware Matching Engine (Zero external calls)
window.ChudBlockMatcher = (() => {
  function normalize(str) {
    return String(str || '').trim().toLowerCase();
  }

  function isFarLeftCategory(category) {
    const cat = normalize(category);
    return cat.includes('far-left') || cat.includes('tankie') || cat.includes('authoritarian');
  }

  function evaluate({ platform, authorHandle, authorName, text }, state) {
    const { config, creators, keywords, exemptions } = state;
    if (!config || !config.enabled || !config.platforms[platform]) {
      return { blocked: false, reason: 'Paused' };
    }

    const normHandle = normalize(authorHandle);
    const normName = normalize(authorName);

    // 1. Direct creator match
    const creatorHit = creators.find((c) => {
      if (config.blockFarLeftExtremists === false && isFarLeftCategory(c.category)) {
        return false;
      }
      const target = normalize(c.handle);
      const targetName = normalize(c.displayName);
      const onPlatform = !c.platforms || c.platforms.length === 0 || c.platforms.includes(platform);
      return (
        onPlatform &&
        (normHandle === target ||
          (target.length > 2 && normHandle.includes(target)) ||
          (targetName.length > 2 && normName === targetName))
      );
    });

    if (creatorHit) {
      return {
        blocked: true,
        type: 'creator',
        matchedCreator: creatorHit.handle,
        reason: \`Blocked creator (\${creatorHit.handle})\`,
      };
    }

    // 2. Weighted keyword scan
    const haystack = normalize(text);
    let score = 0;
    let hardBlock = false;
    const hits = [];

    for (const rule of keywords) {
      if (config.blockFarLeftExtremists === false && isFarLeftCategory(rule.category)) {
        continue;
      }
      const phrase = normalize(rule.phrase);
      if (phrase && haystack.includes(phrase)) {
        hits.push(rule.phrase);
        score += Number(rule.weight || 2);
        if (rule.weight >= 3) hardBlock = true;
      }
    }

    if (hits.length === 0) {
      return { blocked: false, reason: 'Clean' };
    }

    // 3. Local critique and journalism context exemption
    if (config.contextShieldEnabled && !hardBlock) {
      let exemptionHits = 0;
      for (const marker of exemptions) {
        if (haystack.includes(marker)) exemptionHits += 1;
      }
      if (exemptionHits > 0 && score - exemptionHits * 2 < 2) {
        return {
          blocked: false,
          sparedByContext: true,
          reason: 'Spared by Context Shield',
        };
      }
    }

    if (score >= 2 || hardBlock) {
      return {
        blocked: true,
        type: 'keyword',
        reason: \`Matched keyword "\${hits[0]}"\`,
      };
    }

    return { blocked: false, reason: 'Below threshold' };
  }

  return { evaluate };
})();
`;

  const contentJs = `// ChudBlock Dynamic Feed Observer & Smooth Non-Destructive Replacer
(() => {
  const api = typeof browser !== 'undefined' ? browser : chrome;
  let processedNodes = new WeakSet();
  const pendingNodes = new Set();
  let rafScheduled = false;
  let lastRightClickedAuthor = null;
  let blockedCount = 0;

  const ADAPTERS = {
    youtube: {
      match: () => location.hostname.includes('youtube.com'),
      itemSelector:
        'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-comment-thread-renderer',
      extract(el) {
        const authorEl = el.querySelector('#channel-name a, #author-text, ytd-channel-name a');
        const titleEl = el.querySelector('#video-title, #content-text');
        const isComment = el.tagName.toLowerCase().includes('comment');
        return {
          isComment,
          authorName: authorEl ? authorEl.textContent.trim() : '',
          authorHandle: authorEl ? authorEl.getAttribute('href') || authorEl.textContent.trim() : '',
          text: \`\${titleEl ? titleEl.textContent : ''} \${el.getAttribute('aria-label') || ''}\`,
          actionAnchor: el.querySelector('#meta, #header-author') || el,
        };
      },
    },
    x: {
      match: () => location.hostname.includes('x.com') || location.hostname.includes('twitter.com'),
      itemSelector: 'article[data-testid="tweet"]',
      extract(el) {
        const handleEl = el.querySelector('a[href^="/"][role="link"] span');
        const textEl = el.querySelector('[data-testid="tweetText"]');
        return {
          isComment: false,
          authorName: handleEl ? handleEl.textContent.trim() : '',
          authorHandle: handleEl ? handleEl.textContent.trim() : '',
          text: textEl ? textEl.textContent.trim() : el.textContent.slice(0, 280),
          actionAnchor: el.querySelector('[data-testid="User-Name"]') || el,
        };
      },
    },
    reddit: {
      match: () => location.hostname.includes('reddit.com'),
      itemSelector: 'shreddit-post, shreddit-comment, div.thing',
      extract(el) {
        const author = el.getAttribute('author') || '';
        const title = el.getAttribute('post-title') || el.textContent.slice(0, 240);
        const isComment = el.tagName.toLowerCase() === 'shreddit-comment';
        return {
          isComment,
          authorName: author,
          authorHandle: author ? \`u/\${author}\` : '',
          text: title,
          actionAnchor: el,
        };
      },
    },
    tiktok: {
      match: () => location.hostname.includes('tiktok.com'),
      itemSelector: '[data-e2e="recommend-list-item-container"], [data-e2e="comment-item"]',
      extract(el) {
        const authorEl = el.querySelector('[data-e2e="video-author-uniqueid"], [data-e2e="comment-username-1"]');
        const descEl = el.querySelector('[data-e2e="video-desc"], [data-e2e="comment-level-1"]');
        const isComment = el.getAttribute('data-e2e') === 'comment-item';
        return {
          isComment,
          authorName: authorEl ? authorEl.textContent.trim() : '',
          authorHandle: authorEl ? \`@\${authorEl.textContent.trim().replace(/^@/, '')}\` : '',
          text: descEl ? descEl.textContent.trim() : '',
          actionAnchor: authorEl ? authorEl.parentElement : el,
        };
      },
    },
  };

  const activeEntry = Object.entries(ADAPTERS).find(([, adapter]) => adapter.match());
  if (!activeEntry) return;
  const [platform, adapter] = activeEntry;

  let runtimeState = {
    config: {
      enabled: true,
      displayMode: 'collapsed',
      contextShieldEnabled: true,
      showInlineButtons: true,
      filterComments: true,
      platforms: { youtube: true, x: true, reddit: true, tiktok: true },
    },
    creators: [],
    keywords: [],
    exemptions: [],
  };

  async function loadState() {
    const syncData = await api.storage.sync.get(null);
    const localData = await api.storage.local.get([
      'chudblock_exemptions',
      'chudblock_remote_creators',
      'chudblock_remote_keywords',
    ]);
    const readChunks = (prefix) => {
      const count = syncData[\`\${prefix}_count\`] || 0;
      if (!count) return [];
      let raw = '';
      for (let i = 0; i < count; i++) raw += syncData[\`\${prefix}_\${i}\`] || '';
      try { return JSON.parse(raw); } catch { return []; }
    };
    runtimeState = {
      config: syncData.chudblock_config || runtimeState.config,
      creators: [...readChunks('cb_creators'), ...(localData.chudblock_remote_creators || [])],
      keywords: [...readChunks('cb_keywords'), ...(localData.chudblock_remote_keywords || [])],
      exemptions: localData.chudblock_exemptions || [],
    };
  }

  function injectInlineButton(el, meta) {
    const existing = el.querySelector('.chudblock-inline-btn');
    if (!runtimeState.config.showInlineButtons || !meta.authorHandle) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    const btn = document.createElement('button');
    btn.className = 'chudblock-inline-btn';
    btn.type = 'button';
    btn.title = \`Block \${meta.authorHandle} with ChudBlock\`;
    btn.textContent = 'Block';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      blockAuthor(meta.authorHandle, meta.authorName || meta.authorHandle);
    });
    meta.actionAnchor.appendChild(btn);
  }

  function clearReplacement(el) {
    delete el.dataset.chudblockState;
    delete el.dataset.chudblockPeek;
    if (el.previousElementSibling?.classList.contains('chudblock-bar')) {
      el.previousElementSibling.remove();
    }
  }

  function applyReplacement(el, evaluation) {
    const mode = runtimeState.config.displayMode || 'collapsed';
    el.dataset.chudblockState = mode;

    // Pause and mute embedded media so blocked TikTok or YouTube previews stay silent
    el.querySelectorAll('video, audio').forEach((media) => {
      try {
        media.pause();
        media.muted = true;
      } catch {
        // Ignore media state errors
      }
    });

    const existingBar = el.previousElementSibling?.classList.contains('chudblock-bar')
      ? el.previousElementSibling
      : null;

    if (mode !== 'collapsed') {
      if (existingBar) existingBar.remove();
      return;
    }

    if (!existingBar) {
      const bar = document.createElement('div');
      bar.className = 'chudblock-bar';
      const label = document.createElement('span');
      label.textContent = \`Hidden by ChudBlock · \${evaluation.reason}\`;

      const actions = document.createElement('div');
      actions.className = 'chudblock-bar-actions';

      const peekBtn = document.createElement('button');
      peekBtn.type = 'button';
      peekBtn.className = 'chudblock-peek';
      peekBtn.textContent = 'Peek';
      peekBtn.addEventListener('click', () => {
        const revealed = el.dataset.chudblockPeek === 'true';
        el.dataset.chudblockPeek = revealed ? 'false' : 'true';
        peekBtn.textContent = revealed ? 'Peek' : 'Re-hide';
      });
      actions.appendChild(peekBtn);

      if (evaluation.matchedCreator) {
        const unblockBtn = document.createElement('button');
        unblockBtn.type = 'button';
        unblockBtn.className = 'chudblock-unblock';
        unblockBtn.textContent = 'Unblock';
        unblockBtn.addEventListener('click', async () => {
          await api.runtime.sendMessage({
            type: 'REMOVE_CREATOR',
            handle: evaluation.matchedCreator,
          });
          rescanAll();
        });
        actions.appendChild(unblockBtn);
      }

      bar.appendChild(label);
      bar.appendChild(actions);
      el.parentNode?.insertBefore(bar, el);
    }
  }

  function scanNode(el) {
    if (processedNodes.has(el)) return;
    processedNodes.add(el);
    const meta = adapter.extract(el);
    injectInlineButton(el, meta);

    if (meta.isComment && !runtimeState.config.filterComments) {
      clearReplacement(el);
      return;
    }

    const result = window.ChudBlockMatcher.evaluate({ platform, ...meta }, runtimeState);
    if (result.blocked) {
      applyReplacement(el, result);
      blockedCount += 1;
    } else {
      clearReplacement(el);
    }
  }

  function flushQueue() {
    rafScheduled = false;
    pendingNodes.forEach((node) => scanNode(node));
    pendingNodes.clear();
    api.runtime.sendMessage({ type: 'UPDATE_BADGE', count: blockedCount });
  }

  function enqueueSubtree(root) {
    if (!(root instanceof Element)) return;
    if (root.matches(adapter.itemSelector)) pendingNodes.add(root);
    root.querySelectorAll(adapter.itemSelector).forEach((el) => pendingNodes.add(el));
    if (!rafScheduled && pendingNodes.size > 0) {
      rafScheduled = true;
      requestAnimationFrame(flushQueue);
    }
  }

  async function rescanAll() {
    await loadState();
    processedNodes = new WeakSet();
    blockedCount = 0;
    document.querySelectorAll(adapter.itemSelector).forEach((el) => pendingNodes.add(el));
    flushQueue();
  }

  async function blockAuthor(handle, displayName) {
    await api.runtime.sendMessage({
      type: 'ADD_CREATOR',
      creator: { handle, displayName, platforms: [platform], category: 'User Blocked' },
    });
    rescanAll();
  }

  document.addEventListener('contextmenu', (event) => {
    const card = event.target instanceof Element ? event.target.closest(adapter.itemSelector) : null;
    if (card) {
      const meta = adapter.extract(card);
      lastRightClickedAuthor = meta.authorHandle ? meta : null;
    }
  });

  api.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'BLOCK_LAST_CONTEXT_TARGET' && lastRightClickedAuthor) {
      blockAuthor(lastRightClickedAuthor.authorHandle, lastRightClickedAuthor.authorName);
    }
  });

  api.storage.onChanged.addListener(() => {
    rescanAll();
  });

  // Boot observer + SPA navigation listeners
  loadState().then(() => {
    enqueueSubtree(document.body);
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => enqueueSubtree(node));
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('yt-navigate-finish', () => enqueueSubtree(document.body));
    window.addEventListener('popstate', () => enqueueSubtree(document.body));
  });
})();
`;

  const stylesCss = `/* ChudBlock non-destructive smooth height collapse & replacement styles */
[data-chudblock-state="collapsed"],
[data-chudblock-state="remove"] {
  display: grid !important;
  grid-template-rows: 0fr;
  opacity: 0;
  overflow: hidden;
  max-height: 0 !important;
  margin-top: 0 !important;
  margin-bottom: 0 !important;
  padding-top: 0 !important;
  padding-bottom: 0 !important;
  pointer-events: none;
  transition:
    grid-template-rows 220ms cubic-bezier(0.16, 1, 0.3, 1),
    max-height 220ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 180ms ease;
}

[data-chudblock-state="collapsed"][data-chudblock-peek="true"] {
  grid-template-rows: 1fr;
  opacity: 1;
  max-height: 1600px !important;
  pointer-events: auto;
}

[data-chudblock-state="blur"]:not([data-chudblock-peek="true"]) {
  filter: blur(12px) grayscale(0.4);
  opacity: 0.45;
  transition: filter 160ms ease, opacity 160ms ease;
}

[data-chudblock-state="blur"]:hover {
  filter: blur(0);
  opacity: 1;
}

@media (prefers-reduced-motion: reduce) {
  [data-chudblock-state="collapsed"],
  [data-chudblock-state="remove"],
  [data-chudblock-state="blur"] {
    transition: none !important;
  }
}

.chudblock-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 12px;
  margin: 6px 0;
  border-radius: 6px;
  background: #141715;
  border: 1px solid #282E29;
  color: #A9B2A7;
  font: 500 12px/1.4 system-ui, -apple-system, sans-serif;
}

.chudblock-bar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.chudblock-peek {
  background: #1E241F;
  border: 1px solid #39443B;
  color: #E6EAE4;
  border-radius: 4px;
  padding: 3px 10px;
  font-size: 11px;
  cursor: pointer;
}

.chudblock-unblock {
  background: transparent;
  border: 0;
  color: #95B55E;
  padding: 3px 4px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.chudblock-inline-btn {
  margin-left: 8px;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid #353D36;
  background: #141715;
  color: #C7D0C5;
  font-size: 11px;
  cursor: pointer;
}

.chudblock-inline-btn:hover {
  border-color: #D44B4B;
  color: #F4A3A3;
}
`;

  const popupHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>ChudBlock</title>
    <link rel="stylesheet" href="popup.css" />
  </head>
  <body>
    <header class="cb-header">
      <div class="cb-brand">
        <h1>ChudBlock</h1>
        <span id="site-label" class="cb-sub">Local filter active</span>
      </div>
      <div class="cb-header-right">
        <div id="header-counter" class="cb-header-counter" aria-live="polite" title="Blocked on active tab">
          <span class="cb-counter-label">BLK</span>
          <span id="header-block-count" class="cb-counter-num">0</span>
          <span id="header-block-delta" class="cb-counter-delta" aria-hidden="true"></span>
        </div>
        <button id="toggle-global" class="cb-switch is-on" role="switch" aria-checked="true" aria-label="Toggle ChudBlock">
          <span class="cb-switch-label on">ON</span>
          <span class="cb-switch-label off">OFF</span>
          <span class="cb-switch-thumb" aria-hidden="true"><i></i><i></i></span>
        </button>
      </div>
    </header>

    <div class="cb-stats">
      <div><strong id="tab-count">0</strong><span>Hidden on tab</span></div>
      <div><strong id="rule-count">0</strong><span>Active rules</span></div>
    </div>

    <main class="cb-body">
      <div class="cb-mode">
        <label for="display-mode">Feed replacement</label>
        <select id="display-mode">
          <option value="collapsed">Collapsed bar + Peek</option>
          <option value="remove">Complete removal</option>
          <option value="blur">Blurred overlay</option>
        </select>
      </div>

      <div class="cb-platforms">
        <label><input type="checkbox" data-platform="youtube" checked /> YouTube</label>
        <label><input type="checkbox" data-platform="x" checked /> X</label>
        <label><input type="checkbox" data-platform="reddit" checked /> Reddit</label>
        <label><input type="checkbox" data-platform="tiktok" checked /> TikTok</label>
      </div>

      <div class="cb-checks">
        <label class="cb-check">
          <input id="context-shield" type="checkbox" checked />
          <span>Context Shield (spare news & critique)</span>
        </label>
        <label class="cb-check">
          <input id="far-left-extremists" type="checkbox" checked />
          <span>Block far-left extremists & tankie clips</span>
        </label>
        <label class="cb-check">
          <input id="inline-buttons" type="checkbox" checked />
          <span>Inline Block buttons on cards</span>
        </label>
        <label class="cb-check">
          <input id="filter-comments" type="checkbox" checked />
          <span>Filter comment threads</span>
        </label>
      </div>

      <form id="quick-add" class="cb-form">
        <input id="quick-input" type="text" placeholder="@handle, u/user, or keyword" />
        <button type="submit">Add</button>
      </form>

      <div class="cb-footer">
        <span id="status" class="cb-status">100% local</span>
        <div class="cb-footer-links">
          <a href="https://buymeacoffee.com/zhmurki" target="_blank" rel="noopener noreferrer" class="cb-donate">Donate</a>
          <button id="open-options" type="button" class="cb-link">Settings</button>
        </div>
      </div>
    </main>
    <script src="popup.js"></script>
  </body>
</html>
`;

  const popupCss = `body {
  width: 350px;
  margin: 0;
  background: #0C0E0D;
  color: #E6EAE4;
  font: 13px/1.45 system-ui, -apple-system, sans-serif;
}
.cb-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px;
  border-bottom: 1px solid #262C27;
  background: linear-gradient(180deg, rgba(12, 14, 13, 0.78), rgba(12, 14, 13, 0.86)), url('icons/icon128.png') center / cover no-repeat;
}
.cb-brand { display: flex; flex-direction: column; gap: 1px; }
.cb-brand h1 { margin: 0; font-size: 14px; line-height: 1.2; color: #FFFFFF; }
.cb-sub { font-size: 11px; color: #C5CEC3; }
.cb-header-right { display: flex; align-items: center; gap: 8px; }
.cb-header-counter {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 5px;
  background: #101311;
  border: 1px solid #282F29;
  font: 600 12px/1 ui-monospace, SFMono-Regular, monospace;
  font-variant-numeric: tabular-nums;
  color: #CFD8CE;
  transition: border-color 180ms ease, background-color 180ms ease;
}
.cb-header-counter.is-bumped {
  border-color: #7E9A4E;
  background: #1D2618;
  color: #E8F1E1;
}
.cb-counter-label { font-size: 10px; color: #848F83; }
.cb-counter-num { display: inline-block; }
.cb-counter-num.is-rolling {
  animation: cb-digit-roll 180ms cubic-bezier(0.16, 1, 0.3, 1);
}
.cb-counter-delta {
  position: absolute;
  top: -11px;
  right: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #95B55E;
  opacity: 0;
  pointer-events: none;
}
.cb-counter-delta.is-rising {
  animation: cb-delta-rise 850ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
@keyframes cb-digit-roll {
  from { transform: translateY(8px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
@keyframes cb-delta-rise {
  0% { transform: translateY(4px); opacity: 0; }
  25% { transform: translateY(-4px); opacity: 1; }
  100% { transform: translateY(-12px); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .cb-counter-num.is-rolling,
  .cb-counter-delta.is-rising {
    animation: none !important;
  }
}
.cb-switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 68px;
  height: 30px;
  padding: 3px;
  border-radius: 6px;
  border: 1px solid #2E352F;
  background: #101311;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, transform 90ms ease;
}
.cb-switch:active { transform: scale(0.95); }
.cb-switch.is-on {
  background: #212B19;
  border-color: #667F3C;
}
.cb-switch-label {
  position: absolute;
  font: 700 9px/1 ui-monospace, SFMono-Regular, monospace;
  transition: opacity 150ms ease;
}
.cb-switch-label.on { left: 8px; color: #B9DC7D; opacity: 0; }
.cb-switch-label.off { right: 7px; color: #8C968B; opacity: 1; }
.cb-switch.is-on .cb-switch-label.on { opacity: 1; }
.cb-switch.is-on .cb-switch-label.off { opacity: 0; }
.cb-switch-thumb {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 26px;
  height: 22px;
  border-radius: 4px;
  background: #2A302B;
  border: 1px solid #3F4840;
  transform: translateX(0);
  transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), background-color 150ms ease, border-color 150ms ease;
}
.cb-switch.is-on .cb-switch-thumb {
  transform: translateX(34px);
  background: #86A453;
  border-color: #A7C76F;
}
.cb-switch-thumb i {
  display: block;
  width: 1.5px;
  height: 9px;
  border-radius: 1px;
  background: rgba(12, 14, 13, 0.55);
}
@media (prefers-reduced-motion: reduce) {
  .cb-switch, .cb-switch-thumb { transition: none !important; }
}
.cb-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-bottom: 1px solid #262C27;
  background: #101311;
}
.cb-stats > div {
  padding: 9px 14px;
  display: flex;
  flex-direction: column;
}
.cb-stats > div + div { border-left: 1px solid #242A25; }
.cb-stats strong { font-size: 16px; font-variant-numeric: tabular-nums; }
.cb-stats span { font-size: 11px; color: #8E998D; }
.cb-body { padding: 14px; display: flex; flex-direction: column; gap: 12px; }
.cb-mode { display: flex; flex-direction: column; gap: 5px; }
.cb-mode label { font-size: 12px; color: #C5CEC3; }
.cb-mode select, .cb-form input {
  background: #141715;
  color: #E6EAE4;
  border: 1px solid #2E362F;
  border-radius: 5px;
  padding: 7px 9px;
  font-size: 12px;
}
.cb-platforms {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  font-size: 12px;
  color: #D2DBD1;
}
.cb-checks {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 8px;
  border-top: 1px solid #222823;
}
.cb-check { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #C5CEC3; }
.cb-form { display: flex; gap: 6px; padding-top: 8px; border-top: 1px solid #222823; }
.cb-form input { flex: 1; }
.cb-form button {
  background: #D99B26;
  color: #0C0E0D;
  border: 0;
  border-radius: 5px;
  padding: 7px 12px;
  font-weight: 600;
  font-size: 12px;
  cursor: pointer;
}
.cb-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px solid #222823;
}
.cb-status { font-size: 11px; color: #8F998E; }
.cb-footer-links { display: flex; align-items: center; gap: 10px; }
.cb-donate { font-size: 11px; color: #8E998D; text-decoration: none; }
.cb-donate:hover { color: #EAB348; }
.cb-link {
  background: none;
  border: 0;
  color: #95B55E;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
}
`;

  const popupJs = `const api = typeof browser !== 'undefined' ? browser : chrome;

async function readChunkCount(prefix) {
  const meta = await api.storage.sync.get(\`\${prefix}_count\`);
  const count = meta[\`\${prefix}_count\`] || 0;
  if (!count) return 0;
  const keys = Array.from({ length: count }, (_, i) => \`\${prefix}_\${i}\`);
  const items = await api.storage.sync.get(keys);
  try {
    return JSON.parse(keys.map((k) => items[k] || '').join('')).length;
  } catch {
    return 0;
  }
}

async function initPopup() {
  const { chudblock_config: cfg } = await api.storage.sync.get('chudblock_config');
  if (!cfg) return;

  const powerBtn = document.getElementById('toggle-global');
  const modeSelect = document.getElementById('display-mode');
  const shieldBox = document.getElementById('context-shield');
  const farLeftBox = document.getElementById('far-left-extremists');
  const inlineBox = document.getElementById('inline-buttons');
  const commentsBox = document.getElementById('filter-comments');
  const status = document.getElementById('status');
  const tabCountEl = document.getElementById('tab-count');
  const headerCounterBox = document.getElementById('header-counter');
  const headerCountEl = document.getElementById('header-block-count');
  const headerDeltaEl = document.getElementById('header-block-delta');
  const ruleCountEl = document.getElementById('rule-count');
  const platformBoxes = document.querySelectorAll('[data-platform]');

  let activeTabId = null;

  function applyBlockedCount(nextCount, delta = 0) {
    const val = String(nextCount);
    tabCountEl.textContent = val;
    headerCountEl.textContent = val;
    if (delta > 0) {
      headerCounterBox.classList.remove('is-bumped');
      headerCountEl.classList.remove('is-rolling');
      headerDeltaEl.classList.remove('is-rising');
      void headerCountEl.offsetWidth;
      headerDeltaEl.textContent = \`+\${delta}\`;
      headerCounterBox.classList.add('is-bumped');
      headerCountEl.classList.add('is-rolling');
      headerDeltaEl.classList.add('is-rising');
      setTimeout(() => headerCounterBox.classList.remove('is-bumped'), 450);
    }
  }

  const [cLen, kLen] = await Promise.all([
    readChunkCount('cb_creators'),
    readChunkCount('cb_keywords'),
  ]);
  ruleCountEl.textContent = String(cLen + kLen);

  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      activeTabId = tab.id;
      const local = await api.storage.local.get(\`tab_count_\${tab.id}\`);
      applyBlockedCount(Number(local[\`tab_count_\${tab.id}\`]) || 0, 0);
    }
  } catch {
    // Active tab query optional on mobile
  }

  api.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'ITEM_BLOCKED_COUNT' && (activeTabId === null || msg.tabId === activeTabId)) {
      applyBlockedCount(msg.count, msg.delta || 1);
    }
  });

  let audioCtx = null;
  function playClick(turningOn) {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(turningOn ? 520 : 340, now);
      osc.frequency.exponentialRampToValueAtTime(turningOn ? 180 : 120, now + 0.032);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch {
      // Ignore audio restrictions
    }
  }

  const render = () => {
    powerBtn.classList.toggle('is-on', Boolean(cfg.enabled));
    powerBtn.setAttribute('aria-checked', String(Boolean(cfg.enabled)));
    modeSelect.value = cfg.displayMode || 'collapsed';
    shieldBox.checked = Boolean(cfg.contextShieldEnabled);
    farLeftBox.checked = cfg.blockFarLeftExtremists !== false;
    inlineBox.checked = Boolean(cfg.showInlineButtons);
    commentsBox.checked = Boolean(cfg.filterComments);
    platformBoxes.forEach((box) => {
      const key = box.getAttribute('data-platform');
      box.checked = Boolean(cfg.platforms && cfg.platforms[key]);
    });
  };
  render();

  const save = () => api.storage.sync.set({ chudblock_config: cfg });
  powerBtn.addEventListener('click', () => {
    cfg.enabled = !cfg.enabled;
    playClick(cfg.enabled);
    render();
    save();
  });
  modeSelect.addEventListener('change', () => { cfg.displayMode = modeSelect.value; save(); });
  shieldBox.addEventListener('change', () => { cfg.contextShieldEnabled = shieldBox.checked; save(); });
  farLeftBox.addEventListener('change', () => { cfg.blockFarLeftExtremists = farLeftBox.checked; save(); });
  inlineBox.addEventListener('change', () => { cfg.showInlineButtons = inlineBox.checked; save(); });
  commentsBox.addEventListener('change', () => { cfg.filterComments = commentsBox.checked; save(); });

  platformBoxes.forEach((box) => {
    box.addEventListener('change', () => {
      const key = box.getAttribute('data-platform');
      cfg.platforms = { ...(cfg.platforms || {}), [key]: box.checked };
      save();
    });
  });

  document.getElementById('open-options').addEventListener('click', () => {
    api.runtime.openOptionsPage();
  });

  document.getElementById('quick-add').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('quick-input');
    const val = input.value.trim();
    if (!val) return;
    if (val.startsWith('@') || val.startsWith('u/')) {
      await api.runtime.sendMessage({
        type: 'ADD_CREATOR',
        creator: {
          handle: val,
          displayName: val.replace(/^(@|u\\/)/, ''),
          platforms: ['youtube', 'x', 'reddit', 'tiktok'],
          category: 'Quick Add',
        },
      });
      status.textContent = \`Blocked \${val} locally.\`;
    } else {
      await api.runtime.sendMessage({
        type: 'ADD_KEYWORD',
        keyword: { phrase: val, weight: 2, category: 'Quick Add' },
      });
      status.textContent = \`Added keyword "\${val}".\`;
    }
    input.value = '';
    const [nextC, nextK] = await Promise.all([
      readChunkCount('cb_creators'),
      readChunkCount('cb_keywords'),
    ]);
    ruleCountEl.textContent = String(nextC + nextK);
  });
}

initPopup();
`;

  const optionsHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>ChudBlock Options</title>
    <link rel="stylesheet" href="options.css" />
  </head>
  <body>
    <div class="wrap">
      <header class="top">
        <div class="brand">
          <h1>ChudBlock Settings</h1>
        </div>
        <div class="actions">
          <button id="export-json" type="button">Export JSON</button>
          <button id="export-ublock" type="button" class="primary">Export uBlock Origin</button>
        </div>
      </header>

      <section class="panel">
        <h2>Filter Preferences</h2>
        <label class="pref-row">
          <div>
            <strong>Block far-left extremists &amp; tankie clips</strong>
            <div class="meta">Filters authoritarian commentators, tankie clip channels, and violent rhetoric phrases.</div>
          </div>
          <input id="opt-far-left" type="checkbox" />
        </label>
      </section>

      <section class="panel">
        <h2>Blocked Creators (<span id="creator-count">0</span>)</h2>
        <div id="creator-list" class="list"></div>
      </section>

      <section class="panel">
        <h2>Filtered Keywords (<span id="keyword-count">0</span>)</h2>
        <div id="keyword-list" class="list"></div>
      </section>

      <section class="panel">
        <h2>Subscribable Community Blocklists</h2>
        <form id="sub-form" class="row">
          <input id="sub-url" type="url" placeholder="https://example.org/list.json" required />
          <button type="submit" class="primary">Subscribe URL</button>
        </form>
        <div id="sub-list" class="list"></div>
      </section>
    </div>
    <script src="options.js"></script>
  </body>
</html>
`;

  const optionsCss = `body {
  margin: 0;
  background: #0C0E0D;
  color: #E6EAE4;
  font: 13px/1.5 system-ui, -apple-system, sans-serif;
}
.wrap { max-width: 860px; margin: 0 auto; padding: 24px 20px; display: flex; flex-direction: column; gap: 20px; }
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 92px;
  border: 1px solid #262C27;
  border-radius: 6px;
  padding: 24px 20px;
  box-sizing: border-box;
  background: linear-gradient(180deg, rgba(12, 14, 13, 0.72), rgba(12, 14, 13, 0.88)), url('assets/banner.jpg') center 35% / cover no-repeat;
}
.brand h1 { margin: 0; font-size: 20px; color: #FFFFFF; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9); }
.actions { display: flex; gap: 8px; }
button {
  background: #1B201C;
  color: #E6EAE4;
  border: 1px solid #313A32;
  border-radius: 5px;
  padding: 7px 12px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
button.primary { background: #7E9A4E; color: #0C0E0D; border-color: #7E9A4E; }
.panel { background: #141715; border: 1px solid #262C27; border-radius: 6px; padding: 16px; }
.panel h2 { margin: 0 0 12px; font-size: 14px; }
.pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 10px;
  background: #101311;
  border: 1px solid #222823;
  border-radius: 4px;
  cursor: pointer;
}
.pref-row input { accent-color: #7E9A4E; width: 16px; height: 16px; flex-shrink: 0; }
.row { display: flex; gap: 8px; margin-bottom: 12px; }
.row input {
  flex: 1;
  background: #0C0E0D;
  color: #E6EAE4;
  border: 1px solid #2C332D;
  border-radius: 5px;
  padding: 7px 10px;
}
.list { display: flex; flex-direction: column; gap: 6px; max-height: 360px; overflow-y: auto; }
.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px;
  background: #101311;
  border: 1px solid #222823;
  border-radius: 4px;
}
.meta { font-size: 11px; color: #8E998D; }
`;

  const optionsJs = `const api = typeof browser !== 'undefined' ? browser : chrome;

async function readChunks(prefix) {
  const meta = await api.storage.sync.get(\`\${prefix}_count\`);
  const count = meta[\`\${prefix}_count\`] || 0;
  if (!count) return [];
  const keys = Array.from({ length: count }, (_, i) => \`\${prefix}_\${i}\`);
  const items = await api.storage.sync.get(keys);
  try { return JSON.parse(keys.map((k) => items[k] || '').join('')); } catch { return []; }
}

function downloadFile(name, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function renderOptions() {
  const [syncCfg, creators, keywords, local] = await Promise.all([
    api.storage.sync.get('chudblock_config'),
    readChunks('cb_creators'),
    readChunks('cb_keywords'),
    api.storage.local.get('chudblock_subscriptions'),
  ]);
  const config = syncCfg.chudblock_config || { blockFarLeftExtremists: true };
  const subs = local.chudblock_subscriptions || [];

  const farLeftToggle = document.getElementById('opt-far-left');
  farLeftToggle.checked = config.blockFarLeftExtremists !== false;
  farLeftToggle.onchange = async () => {
    config.blockFarLeftExtremists = farLeftToggle.checked;
    await api.storage.sync.set({ chudblock_config: config });
  };

  document.getElementById('creator-count').textContent = String(creators.length);
  const listEl = document.getElementById('creator-list');
  listEl.innerHTML = '';
  creators.forEach((c) => {
    const row = document.createElement('div');
    row.className = 'item';
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = c.displayName || c.handle;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = \` \${c.handle} · \${c.category || 'Blocked'}\`;
    info.appendChild(title);
    info.appendChild(meta);
    const btn = document.createElement('button');
    btn.textContent = 'Remove';
    btn.addEventListener('click', async () => {
      await api.runtime.sendMessage({ type: 'REMOVE_CREATOR', handle: c.handle });
      renderOptions();
    });
    row.appendChild(info);
    row.appendChild(btn);
    listEl.appendChild(row);
  });

  document.getElementById('keyword-count').textContent = String(keywords.length);
  const kwListEl = document.getElementById('keyword-list');
  kwListEl.innerHTML = '';
  keywords.forEach((k) => {
    const row = document.createElement('div');
    row.className = 'item';
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = \`"\${k.phrase}"\`;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = \` Weight \${k.weight || 2} · \${k.category || 'Keyword'}\`;
    info.appendChild(title);
    info.appendChild(meta);
    const btn = document.createElement('button');
    btn.textContent = 'Remove';
    btn.addEventListener('click', async () => {
      await api.runtime.sendMessage({ type: 'REMOVE_KEYWORD', phrase: k.phrase });
      renderOptions();
    });
    row.appendChild(info);
    row.appendChild(btn);
    kwListEl.appendChild(row);
  });

  const subListEl = document.getElementById('sub-list');
  subListEl.innerHTML = '';
  subs.forEach((s) => {
    const row = document.createElement('div');
    row.className = 'item';
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = s.name || s.url;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = s.url || '';
    info.appendChild(title);
    info.appendChild(meta);
    row.appendChild(info);
    subListEl.appendChild(row);
  });

  document.getElementById('export-json').onclick = () => {
    downloadFile('chudblock-list.json', JSON.stringify({ schema: 'chudblock-list/v1', creators, keywords }, null, 2));
  };

  document.getElementById('export-ublock').onclick = () => {
    const lines = [
      '! Title: ChudBlock Export for uBlock Origin',
      ...creators.map((c) => \`youtube.com##ytd-rich-item-renderer,ytd-video-renderer:has-text(/\${c.handle}/i)\`),
      ...keywords.map((k) => \`x.com##article[data-testid="tweet"]:has-text(/\${k.phrase}/i)\`),
    ];
    downloadFile('chudblock-ublock-filters.txt', lines.join('\\n'));
  };
}

document.getElementById('sub-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('sub-url');
  const url = input.value.trim();
  if (!url) return;
  const { chudblock_subscriptions = [] } = await api.storage.local.get('chudblock_subscriptions');
  chudblock_subscriptions.unshift({ id: String(Date.now()), name: url, url, enabled: true });
  await api.storage.local.set({ chudblock_subscriptions });
  await api.runtime.sendMessage({ type: 'REFRESH_SUBSCRIPTIONS' });
  input.value = '';
  renderOptions();
});

renderOptions();
`;

  const readmeMd = generateShortReadme(cleanCreators.length, keywords.length);

  return [
    {
      path: 'README.md',
      language: 'markdown',
      summary: 'Short, direct README featuring your banner, icon, install steps, and privacy note.',
      content: readmeMd,
    },
    {
      path: 'manifest.json',
      language: 'json',
      summary: 'Cross-browser Manifest V3 configuration for Chrome, Edge, Brave, Firefox, and Firefox Android.',
      content: manifestJson,
    },
    {
      path: 'background.js',
      language: 'javascript',
      summary: 'MV3 service worker with chunked storage.sync, right-click context menu, and 24h list refresh alarm.',
      content: backgroundJs,
    },
    {
      path: 'content.js',
      language: 'javascript',
      summary: 'Scoped MutationObserver, WeakSet deduplication, SPA hooks, inline block buttons, and smooth feed replacement.',
      content: contentJs,
    },
    {
      path: 'context-matcher.js',
      language: 'javascript',
      summary: 'Local deterministic keyword scorer with journalism and critique Context Shield exemptions.',
      content: contextMatcherJs,
    },
    {
      path: 'starter-blocklist.json',
      language: 'json',
      summary: 'Built-in starter creators, rage-bait phrases, and active settings bundled for zero-setup install.',
      content: starterBlocklistJson,
    },
    {
      path: 'styles.css',
      language: 'css',
      summary: 'Non-destructive smooth height transition collapse bar, blur overlay, and inline block button styling.',
      content: stylesCss,
    },
    {
      path: 'popup.html',
      language: 'html',
      summary: 'Extension action popup with platform toggles, replacement mode, live tab count, and quick block form.',
      content: popupHtml,
    },
    {
      path: 'popup.css',
      language: 'css',
      summary: 'Tactical dark olive-and-amber styling for the browser extension popup.',
      content: popupCss,
    },
    {
      path: 'popup.js',
      language: 'javascript',
      summary: 'Popup controller synced to chrome.storage.sync, active tab badge count, and service worker messages.',
      content: popupJs,
    },
    {
      path: 'options.html',
      language: 'html',
      summary: 'Extension options page for managing creators, community URL subscriptions, and uBlock Origin export.',
      content: optionsHtml,
    },
    {
      path: 'options.css',
      language: 'css',
      summary: 'Clean dark utility styling for the browser extension options page.',
      content: optionsCss,
    },
    {
      path: 'options.js',
      language: 'javascript',
      summary: 'Extension options controller reading chunked storage.sync lists and exporting JSON / uBlock Origin.',
      content: optionsJs,
    },
  ];
}

export async function downloadExtensionZip(
  config: ChudBlockConfig,
  creators: BlockedCreator[],
  keywords: KeywordRule[],
  subscriptions: CommunitySubscription[]
): Promise<void> {
  const zip = new JSZip();
  const files = generateExtensionFiles(config, creators, keywords, subscriptions);

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  // Bundle user's banner and icon assets into the archive
  try {
    const [bannerRes, iconRes] = await Promise.all([
      fetch(BANNER_PATH),
      fetch(ICON_PATH),
    ]);
    if (bannerRes.ok) {
      zip.file('assets/banner.jpg', await bannerRes.blob());
    }
    if (iconRes.ok) {
      zip.file('icons/icon128.png', await iconRes.blob());
    }
  } catch {
    // Continue zipping source files even if asset fetch fails
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'chudblock-mv3-extension.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
