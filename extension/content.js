(() => {
  const ext = globalThis.browser || globalThis.chrome;
  const host = location.hostname.replace(/^www\./, '').toLowerCase();

  function detectPlatform() {
    if (host.includes('youtube.com')) return 'youtube';
    if (host === 'x.com' || host.endsWith('.x.com') || host.includes('twitter.com')) return 'x';
    if (host.includes('reddit.com')) return 'reddit';
    if (host.includes('tiktok.com')) return 'tiktok';
    return null;
  }

  const platform = detectPlatform();
  if (!platform) return;

  const SELECTORS = {
    youtube:
      'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-comment-thread-renderer',
    x: 'article[data-testid="tweet"]',
    reddit: 'shreddit-post, div.thing, shreddit-comment',
    tiktok: '[data-e2e="recommend-list-item-container"], [data-e2e="search_video-item"]',
  };

  let state = {
    config: null,
    creators: [],
    keywords: [],
    allowlist: [],
    subscriptions: [],
    exemptionPhrases: [],
  };

  let hiddenCount = 0;

  function normalize(val) {
    return String(val || '').trim().toLowerCase();
  }

  function classifyCategory(category) {
    const cat = normalize(category);
    if (cat.includes('far-left') || cat.includes('tankie') || cat.includes('authoritarian')) {
      return 'farLeft';
    }
    if (
      cat.includes('far-right') ||
      cat.includes('extremist') ||
      cat.includes('hate') ||
      cat.includes('harassment') ||
      cat.includes('hard block')
    ) {
      return 'farRight';
    }
    if (
      cat.includes('manosphere') ||
      cat.includes('hustle') ||
      cat.includes('streamer') ||
      cat.includes('grift')
    ) {
      return 'manosphere';
    }
    if (
      cat.includes('rage-bait') ||
      cat.includes('gaming') ||
      cat.includes('outrage') ||
      cat.includes('anti-woke')
    ) {
      return 'rageBait';
    }
    return 'commentary';
  }

  function categoryEnabled(category, source) {
    if (source === 'user') return true;
    const toggles = state.config?.categoryToggles;
    if (!toggles) return true;
    const key = classifyCategory(category);
    return toggles[key] !== false;
  }

  function mergedRules() {
    const creators = [...state.creators];
    const keywords = [...state.keywords];
    for (const sub of state.subscriptions) {
      if (!sub.enabled) continue;
      for (const c of sub.creators || []) {
        creators.push({ ...c, source: 'subscription' });
      }
      for (const k of sub.keywords || []) {
        keywords.push({ ...k, source: 'subscription' });
      }
    }
    return { creators, keywords };
  }

  function evaluateText(rawText) {
    const cfg = state.config;
    if (!cfg || !cfg.enabled || !cfg.platforms?.[platform]) {
      return { blocked: false };
    }

    const haystack = normalize(rawText);
    if (!haystack) return { blocked: false };

    for (const entry of state.allowlist) {
      const h = normalize(entry.handle);
      const n = normalize(entry.displayName);
      const platOk = !entry.platforms?.length || entry.platforms.includes(platform);
      if (platOk && ((h.length > 1 && haystack.includes(h)) || (n.length > 2 && haystack.includes(n)))) {
        return { blocked: false };
      }
    }

    const { creators, keywords } = mergedRules();

    for (const creator of creators) {
      if (creator.muted) continue;
      if (!categoryEnabled(creator.category, creator.source)) continue;
      const platOk = !creator.platforms?.length || creator.platforms.includes(platform);
      if (!platOk) continue;

      const h = normalize(creator.handle);
      const n = normalize(creator.displayName);
      if ((h.length > 2 && haystack.includes(h)) || (n.length > 3 && haystack.includes(n))) {
        return {
          blocked: true,
          reason: `Blocked creator (${creator.handle})`,
          handle: creator.handle,
        };
      }
    }

    let rawScore = 0;
    let hardBlock = false;
    let matchedPhrase = '';
    for (const rule of keywords) {
      if (rule.muted) continue;
      if (!categoryEnabled(rule.category, rule.source)) continue;
      const needle = normalize(rule.phrase);
      if (!needle) continue;
      if (haystack.includes(needle)) {
        if (!matchedPhrase) matchedPhrase = rule.phrase;
        rawScore += Number(rule.weight) || 2;
        if (Number(rule.weight) >= 3) hardBlock = true;
      }
    }

    if (!matchedPhrase) return { blocked: false };

    let exemptions = 0;
    if (cfg.contextShieldEnabled && !hardBlock) {
      for (const phrase of state.exemptionPhrases || []) {
        if (haystack.includes(normalize(phrase))) {
          exemptions += 1;
        }
      }
    }

    const adjusted = Math.max(0, rawScore - exemptions * 2);
    if (adjusted >= 2 || hardBlock) {
      return {
        blocked: true,
        reason: `Matched keyword "${matchedPhrase}"`,
      };
    }

    return { blocked: false };
  }

  function clearNodeState(el) {
    el.style.display = '';
    el.style.filter = '';
    el.style.opacity = '';
    const existingBar = el.previousElementSibling;
    if (existingBar && existingBar.classList.contains('chudblock-collapsed-bar')) {
      existingBar.remove();
    }
    delete el.dataset.chudblockState;
  }

  function applyBlock(el, result) {
    const mode = state.config?.displayMode || 'collapsed';
    clearNodeState(el);

    if (mode === 'remove') {
      el.style.display = 'none';
      el.dataset.chudblockState = 'removed';
      return;
    }

    if (mode === 'blur') {
      el.style.filter = 'blur(8px)';
      el.style.opacity = '0.35';
      el.dataset.chudblockState = 'blurred';
      return;
    }

    // Collapsed mode: crisp neutral-carbon bar with one-click Peek
    el.style.display = 'none';
    el.dataset.chudblockState = 'collapsed';

    const bar = document.createElement('div');
    bar.className = 'chudblock-collapsed-bar';
    bar.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;margin:6px 0;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:#111113;color:#A1A1AA;font:500 12px/1.4 system-ui,-apple-system,sans-serif;';

    const label = document.createElement('span');
    label.textContent = `Hidden by ChudBlock · ${result.reason}`;
    label.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;align-items:center;gap:12px;flex-shrink:0;';

    const peekBtn = document.createElement('button');
    peekBtn.type = 'button';
    peekBtn.textContent = 'Peek';
    peekBtn.style.cssText =
      'background:none;border:0;color:#E4E4E7;font:600 12px system-ui,sans-serif;cursor:pointer;padding:0;';
    peekBtn.addEventListener('click', () => {
      const showing = el.style.display !== 'none';
      el.style.display = showing ? 'none' : '';
      peekBtn.textContent = showing ? 'Peek' : 'Hide';
    });

    actions.appendChild(peekBtn);
    bar.appendChild(label);
    bar.appendChild(actions);
    el.parentNode?.insertBefore(bar, el);
  }

  function scanFeed() {
    const selector = SELECTORS[platform];
    if (!selector) return;

    const nodes = document.querySelectorAll(selector);
    let count = 0;

    for (const el of nodes) {
      if (!(el instanceof HTMLElement)) continue;
      if (
        !state.config?.filterComments &&
        (el.tagName === 'YTD-COMMENT-THREAD-RENDERER' || el.tagName === 'SHREDDIT-COMMENT')
      ) {
        clearNodeState(el);
        continue;
      }

      const result = evaluateText(el.innerText || el.textContent || '');
      if (result.blocked) {
        count += 1;
        if (!el.dataset.chudblockState) {
          applyBlock(el, result);
        }
      } else if (el.dataset.chudblockState) {
        clearNodeState(el);
      }
    }

    hiddenCount = count;
  }

  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanFeed();
    }, 180);
  }

  async function loadAndRun() {
    const stored = await ext.storage.local.get([
      'config',
      'creators',
      'keywords',
      'allowlist',
      'subscriptions',
      'exemptionPhrases',
    ]);
    state = {
      config: stored.config || null,
      creators: Array.isArray(stored.creators) ? stored.creators : [],
      keywords: Array.isArray(stored.keywords) ? stored.keywords : [],
      allowlist: Array.isArray(stored.allowlist) ? stored.allowlist : [],
      subscriptions: Array.isArray(stored.subscriptions) ? stored.subscriptions : [],
      exemptionPhrases: Array.isArray(stored.exemptionPhrases)
        ? stored.exemptionPhrases
        : [],
    };
    document.querySelectorAll('.chudblock-collapsed-bar').forEach((n) => n.remove());
    document
      .querySelectorAll('[data-chudblock-state]')
      .forEach((n) => n instanceof HTMLElement && clearNodeState(n));
    scanFeed();
  }

  const observer = new MutationObserver(() => scheduleScan());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  ext.storage.onChanged.addListener((changes, area) => {
    if (area === 'local') {
      void loadAndRun();
    }
  });

  ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'GET_TAB_STATS') {
      sendResponse({ platform, hiddenCount });
      return true;
    }
    return false;
  });

  void loadAndRun();
})();
