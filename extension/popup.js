(() => {
  const ext = globalThis.browser || globalThis.chrome;

  const CATEGORIES = [
    { key: 'commentary', label: 'Right-Wing Commentary' },
    { key: 'rageBait', label: 'Anti-Woke Rage-Bait' },
    { key: 'farRight', label: 'Far-Right & Extremists' },
    { key: 'farLeft', label: 'Far-Left / Tankie' },
    { key: 'manosphere', label: 'Manosphere & Hustle' },
  ];

  let state = {
    config: null,
    creators: [],
    keywords: [],
    notifications: [],
  };

  const els = {
    statusSubtitle: document.getElementById('statusSubtitle'),
    masterToggle: document.getElementById('masterToggle'),
    masterLabel: document.getElementById('masterLabel'),
    hiddenCount: document.getElementById('hiddenCount'),
    rulesCount: document.getElementById('rulesCount'),
    tabBtns: Array.from(document.querySelectorAll('.tab-btn')),
    panelControls: document.getElementById('panel-controls'),
    panelCategories: document.getElementById('panel-categories'),
    modeBtns: Array.from(document.querySelectorAll('[data-mode]')),
    siteBtns: Array.from(document.querySelectorAll('[data-platform]')),
    quickBlockForm: document.getElementById('quickBlockForm'),
    quickBlockInput: document.getElementById('quickBlockInput'),
    quickFeedback: document.getElementById('quickFeedback'),
    categoryList: document.getElementById('categoryList'),
    presetAll: document.getElementById('presetAll'),
    presetExtremists: document.getElementById('presetExtremists'),
    openOptionsBtn: document.getElementById('openOptionsBtn'),
    unreadBadge: document.getElementById('unreadBadge'),
  };

  async function ensureData() {
    const stored = await ext.storage.local.get([
      'config',
      'creators',
      'keywords',
      'notifications',
    ]);

    if (stored.config) {
      state = {
        config: stored.config,
        creators: Array.isArray(stored.creators) ? stored.creators : [],
        keywords: Array.isArray(stored.keywords) ? stored.keywords : [],
        notifications: Array.isArray(stored.notifications) ? stored.notifications : [],
      };
      return;
    }

    const res = await fetch(ext.runtime.getURL('rules.json'));
    const defaults = await res.json();
    await ext.storage.local.set({
      config: defaults.config,
      creators: defaults.creators || [],
      keywords: defaults.keywords || [],
      allowlist: [],
      subscriptions: defaults.subscriptions || [],
      exemptionPhrases: defaults.exemptionPhrases || [],
      notifications: [],
    });
    state = {
      config: defaults.config,
      creators: defaults.creators || [],
      keywords: defaults.keywords || [],
      notifications: [],
    };
  }

  async function saveConfig(nextConfig) {
    state.config = nextConfig;
    await ext.storage.local.set({ config: nextConfig });
    render();
  }

  function render() {
    const cfg = state.config;
    if (!cfg) return;

    const enabled = cfg.enabled !== false;
    els.masterToggle.classList.toggle('is-on', enabled);
    els.masterToggle.setAttribute('aria-pressed', String(enabled));
    els.masterLabel.textContent = enabled ? 'ON' : 'OFF';

    const activeRules =
      state.creators.filter((c) => !c.muted).length +
      state.keywords.filter((k) => !k.muted).length;
    els.rulesCount.textContent = String(activeRules);

    const unread = state.notifications.filter((n) => !n.read).length;
    if (unread > 0) {
      els.unreadBadge.hidden = false;
      els.unreadBadge.textContent = unread > 9 ? '9+' : String(unread);
    } else {
      els.unreadBadge.hidden = true;
    }

    const mode = cfg.displayMode || 'collapsed';
    for (const btn of els.modeBtns) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    }

    const platforms = cfg.platforms || {};
    for (const btn of els.siteBtns) {
      const key = btn.dataset.platform;
      btn.classList.toggle('active', platforms[key] !== false);
    }

    const toggles = cfg.categoryToggles || {};
    els.categoryList.innerHTML = '';
    for (const cat of CATEGORIES) {
      const isOn = toggles[cat.key] !== false;
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `cat-row${isOn ? ' is-on' : ''}`;
      row.setAttribute('aria-pressed', String(isOn));

      const name = document.createElement('span');
      name.className = 'cat-name';
      name.textContent = cat.label;

      const sw = document.createElement('span');
      sw.className = 'switch';

      row.appendChild(name);
      row.appendChild(sw);
      row.addEventListener('click', () => {
        const nextToggles = {
          ...(state.config.categoryToggles || {}),
          [cat.key]: !isOn,
        };
        void saveConfig({
          ...state.config,
          categoryToggles: nextToggles,
          blockFarLeftExtremists: nextToggles.farLeft !== false,
        });
      });

      els.categoryList.appendChild(row);
    }
  }

  async function refreshActiveTabStats() {
    try {
      const tabs = await ext.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs[0];
      if (!activeTab?.id) return;

      const response = await ext.tabs.sendMessage(activeTab.id, { type: 'GET_TAB_STATS' });
      if (response && typeof response.hiddenCount === 'number') {
        els.hiddenCount.textContent = String(response.hiddenCount);
        const labels = {
          youtube: 'Active on YouTube',
          x: 'Active on X',
          reddit: 'Active on Reddit',
          tiktok: 'Active on TikTok',
        };
        els.statusSubtitle.textContent =
          state.config?.enabled === false
            ? 'Protection paused'
            : labels[response.platform] || 'Active locally';
      }
    } catch {
      els.statusSubtitle.textContent =
        state.config?.enabled === false ? 'Protection paused' : 'Ready on supported feeds';
    }
  }

  els.masterToggle.addEventListener('click', () => {
    if (!state.config) return;
    const nextEnabled = state.config.enabled === false;
    void saveConfig({ ...state.config, enabled: nextEnabled }).then(() => {
      void refreshActiveTabStats();
    });
  });

  for (const tabBtn of els.tabBtns) {
    tabBtn.addEventListener('click', () => {
      const target = tabBtn.dataset.tab;
      for (const btn of els.tabBtns) {
        const active = btn.dataset.tab === target;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      }
      els.panelControls.hidden = target !== 'controls';
      els.panelCategories.hidden = target !== 'categories';
    });
  }

  for (const btn of els.modeBtns) {
    btn.addEventListener('click', () => {
      if (!state.config) return;
      void saveConfig({ ...state.config, displayMode: btn.dataset.mode });
    });
  }

  for (const btn of els.siteBtns) {
    btn.addEventListener('click', () => {
      if (!state.config) return;
      const key = btn.dataset.platform;
      const current = state.config.platforms?.[key] !== false;
      void saveConfig({
        ...state.config,
        platforms: {
          ...(state.config.platforms || {}),
          [key]: !current,
        },
      });
    });
  }

  els.presetAll.addEventListener('click', () => {
    if (!state.config) return;
    void saveConfig({
      ...state.config,
      blockFarLeftExtremists: true,
      categoryToggles: {
        commentary: true,
        rageBait: true,
        farRight: true,
        farLeft: true,
        manosphere: true,
      },
    });
  });

  els.presetExtremists.addEventListener('click', () => {
    if (!state.config) return;
    void saveConfig({
      ...state.config,
      blockFarLeftExtremists: true,
      categoryToggles: {
        commentary: false,
        rageBait: false,
        farRight: true,
        farLeft: true,
        manosphere: false,
      },
    });
  });

  els.quickBlockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = els.quickBlockInput.value.trim();
    if (!raw) return;

    if (raw.startsWith('@') || raw.startsWith('u/')) {
      const exists = state.creators.some(
        (c) => String(c.handle || '').toLowerCase() === raw.toLowerCase()
      );
      if (exists) {
        els.quickFeedback.textContent = `${raw} is already blocked.`;
        return;
      }
      const nextCreators = [
        {
          id: `user-c-${Date.now()}`,
          handle: raw,
          displayName: raw.replace(/^(@|u\/)/, ''),
          platforms: ['youtube', 'x', 'reddit', 'tiktok'],
          category: 'User Blocked',
          source: 'user',
          addedAt: new Date().toISOString().split('T')[0],
        },
        ...state.creators,
      ];
      state.creators = nextCreators;
      await ext.storage.local.set({ creators: nextCreators });
      els.quickFeedback.textContent = `Blocked creator ${raw}.`;
    } else {
      const exists = state.keywords.some(
        (k) => String(k.phrase || '').toLowerCase() === raw.toLowerCase()
      );
      if (exists) {
        els.quickFeedback.textContent = `"${raw}" is already filtered.`;
        return;
      }
      const nextKeywords = [
        {
          id: `user-k-${Date.now()}`,
          phrase: raw,
          weight: 2,
          category: 'User Rule',
          source: 'user',
        },
        ...state.keywords,
      ];
      state.keywords = nextKeywords;
      await ext.storage.local.set({ keywords: nextKeywords });
      els.quickFeedback.textContent = `Added filter for "${raw}".`;
    }

    els.quickBlockInput.value = '';
    render();
    setTimeout(() => {
      els.quickFeedback.textContent = '';
    }, 2400);
  });

  const XMR_ADDRESS =
    '84mcKLoCHRAjUugKx7Ru5vQFkU671xZYac8qczU6BLtH4HRsp6JgcE5Zri1YEDgyRo2B2ex739BupUsG5jgdbyVdJt8eCVd';
  const donatePanel = document.getElementById('donatePanel');
  const toggleDonateBtn = document.getElementById('toggleDonateBtn');
  const closeDonateBtn = document.getElementById('closeDonateBtn');
  const toggleAddrBtn = document.getElementById('toggleAddrBtn');
  const xmrAddressBox = document.getElementById('xmrAddressBox');
  const copyXmrBtn = document.getElementById('copyXmrBtn');
  let xmrAddressVisible = true;

  toggleDonateBtn.addEventListener('click', () => {
    donatePanel.hidden = !donatePanel.hidden;
  });

  closeDonateBtn.addEventListener('click', () => {
    donatePanel.hidden = true;
  });

  toggleAddrBtn.addEventListener('click', () => {
    xmrAddressVisible = !xmrAddressVisible;
    toggleAddrBtn.textContent = xmrAddressVisible ? 'Hide' : 'Show';
    xmrAddressBox.classList.toggle('is-hidden', !xmrAddressVisible);
    xmrAddressBox.textContent = xmrAddressVisible
      ? XMR_ADDRESS
      : 'Address hidden · Click Show or Copy below';
  });

  copyXmrBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(XMR_ADDRESS);
    } catch {
      const area = document.createElement('textarea');
      area.value = XMR_ADDRESS;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    copyXmrBtn.classList.add('is-copied');
    copyXmrBtn.textContent = 'Address copied';
    setTimeout(() => {
      copyXmrBtn.classList.remove('is-copied');
      copyXmrBtn.textContent = 'Copy Monero address';
    }, 2000);
  });

  els.openOptionsBtn.addEventListener('click', () => {
    ext.runtime.openOptionsPage();
  });

  void ensureData().then(() => {
    render();
    void refreshActiveTabStats();
  });
})();
