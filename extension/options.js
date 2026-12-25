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
    allowlist: [],
    subscriptions: [],
    notifications: [],
    lastCheckedAt: null,
    lastUpdateSummary: '',
  };

  let activeRuleTab = 'creators';
  let ruleQuery = '';
  let confirmResetArmed = false;

  const $ = (id) => document.getElementById(id);

  function formatTime(iso) {
    if (!iso) return 'Never';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Never';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function loadDefaults() {
    const res = await fetch(ext.runtime.getURL('rules.json'));
    return res.json();
  }

  async function loadState() {
    const stored = await ext.storage.local.get([
      'config',
      'creators',
      'keywords',
      'allowlist',
      'subscriptions',
      'notifications',
      'lastCheckedAt',
      'lastUpdateSummary',
    ]);

    if (!stored.config) {
      const defaults = await loadDefaults();
      const nowIso = new Date().toISOString();
      await ext.storage.local.set({
        config: defaults.config,
        creators: defaults.creators || [],
        keywords: defaults.keywords || [],
        allowlist: [],
        subscriptions: defaults.subscriptions || [],
        exemptionPhrases: defaults.exemptionPhrases || [],
        notifications: [],
        lastCheckedAt: nowIso,
        lastUpdateSummary: 'All local blocklists are up to date.',
      });
      state = {
        config: defaults.config,
        creators: defaults.creators || [],
        keywords: defaults.keywords || [],
        allowlist: [],
        subscriptions: defaults.subscriptions || [],
        notifications: [],
        lastCheckedAt: nowIso,
        lastUpdateSummary: 'All local blocklists are up to date.',
      };
    } else {
      state = {
        config: stored.config,
        creators: Array.isArray(stored.creators) ? stored.creators : [],
        keywords: Array.isArray(stored.keywords) ? stored.keywords : [],
        allowlist: Array.isArray(stored.allowlist) ? stored.allowlist : [],
        subscriptions: Array.isArray(stored.subscriptions) ? stored.subscriptions : [],
        notifications: Array.isArray(stored.notifications) ? stored.notifications : [],
        lastCheckedAt: stored.lastCheckedAt || null,
        lastUpdateSummary: stored.lastUpdateSummary || 'All local blocklists are up to date.',
      };
    }

    renderAll();
  }

  async function updateConfig(patch) {
    state.config = { ...state.config, ...patch };
    await ext.storage.local.set({ config: state.config });
    renderGeneral();
  }

  function setToggle(el, value) {
    el.classList.toggle('is-on', Boolean(value));
    el.setAttribute('aria-pressed', String(Boolean(value)));
  }

  function renderGeneral() {
    const cfg = state.config;
    if (!cfg) return;

    setToggle($('toggleLiveUpdates'), cfg.liveUpdatesEnabled !== false);
    setToggle($('toggleNotifications'), cfg.notificationsEnabled !== false);
    setToggle($('toggleToastAlerts'), cfg.showToastNotifications !== false);
    setToggle($('toggleContextShield'), cfg.contextShieldEnabled !== false);
    setToggle($('toggleComments'), cfg.filterComments !== false);

    const lastTime = state.lastCheckedAt ? `Last checked ${formatTime(state.lastCheckedAt)}` : 'Not checked yet';
    $('lastCheckedMeta').textContent = `${lastTime} · ${state.lastUpdateSummary || 'Up to date.'}`;

    const interval = Number(cfg.liveUpdateIntervalMinutes ?? 60);
    document.querySelectorAll('#intervalGroup [data-interval]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.interval) === interval);
    });

    const feedInput = $('liveFeedUrlInput');
    if (feedInput && document.activeElement !== feedInput) {
      feedInput.value = cfg.liveFeedUrl || '';
    }

    const mode = cfg.displayMode || 'collapsed';
    document.querySelectorAll('#optionsModeGroup [data-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    const catContainer = $('optionsCategoryList');
    catContainer.innerHTML = '';
    const toggles = cfg.categoryToggles || {};
    for (const cat of CATEGORIES) {
      const isOn = toggles[cat.key] !== false;
      const card = document.createElement('div');
      card.className = 'cat-card';

      const label = document.createElement('span');
      label.className = 'row-title';
      label.textContent = cat.label;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `toggle${isOn ? ' is-on' : ''}`;
      btn.setAttribute('aria-pressed', String(isOn));
      btn.addEventListener('click', () => {
        const nextToggles = {
          ...(state.config.categoryToggles || {}),
          [cat.key]: !isOn,
        };
        void updateConfig({
          categoryToggles: nextToggles,
          blockFarLeftExtremists: nextToggles.farLeft !== false,
        });
      });

      card.appendChild(label);
      card.appendChild(btn);
      catContainer.appendChild(card);
    }
  }

  function renderRules() {
    $('countCreators').textContent = String(state.creators.length);
    $('countKeywords').textContent = String(state.keywords.length);
    $('countAllowlist').textContent = String(state.allowlist.length);

    const container = $('ruleListContainer');
    container.innerHTML = '';
    const q = ruleQuery.trim().toLowerCase();

    if (activeRuleTab === 'creators') {
      const filtered = state.creators.filter((c) => {
        if (!q) return true;
        return (
          String(c.handle || '').toLowerCase().includes(q) ||
          String(c.displayName || '').toLowerCase().includes(q) ||
          String(c.category || '').toLowerCase().includes(q)
        );
      });

      if (filtered.length === 0) {
        container.innerHTML = '<div class="empty-state">No matching creators found.</div>';
        return;
      }

      for (const creator of filtered) {
        const row = document.createElement('div');
        row.className = `rule-item${creator.muted ? ' is-muted' : ''}`;

        const main = document.createElement('div');
        main.className = 'rule-main';
        main.innerHTML = `<div class="rule-title"></div><div class="rule-meta"></div>`;
        main.querySelector('.rule-title').textContent = `${creator.displayName || creator.handle} (${creator.handle})`;
        main.querySelector('.rule-meta').textContent = creator.category || 'Creator';

        const actions = document.createElement('div');
        actions.className = 'rule-actions';

        const muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'mini-btn';
        muteBtn.textContent = creator.muted ? 'Unmute' : 'Mute';
        muteBtn.addEventListener('click', async () => {
          state.creators = state.creators.map((c) =>
            c.id === creator.id ? { ...c, muted: !c.muted } : c
          );
          await ext.storage.local.set({ creators: state.creators });
          renderRules();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'mini-btn';
        delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', async () => {
          state.creators = state.creators.filter((c) => c.id !== creator.id);
          await ext.storage.local.set({ creators: state.creators });
          renderRules();
        });

        actions.appendChild(muteBtn);
        actions.appendChild(delBtn);
        row.appendChild(main);
        row.appendChild(actions);
        container.appendChild(row);
      }
      return;
    }

    if (activeRuleTab === 'keywords') {
      const filtered = state.keywords.filter((k) => {
        if (!q) return true;
        return (
          String(k.phrase || '').toLowerCase().includes(q) ||
          String(k.category || '').toLowerCase().includes(q)
        );
      });

      if (filtered.length === 0) {
        container.innerHTML = '<div class="empty-state">No matching keyword rules found.</div>';
        return;
      }

      for (const kw of filtered) {
        const row = document.createElement('div');
        row.className = `rule-item${kw.muted ? ' is-muted' : ''}`;

        const main = document.createElement('div');
        main.className = 'rule-main';
        main.innerHTML = `<div class="rule-title"></div><div class="rule-meta"></div>`;
        main.querySelector('.rule-title').textContent = kw.phrase;
        main.querySelector('.rule-meta').textContent = `${kw.category || 'Keyword'} · Weight ${kw.weight || 2}`;

        const actions = document.createElement('div');
        actions.className = 'rule-actions';

        const muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'mini-btn';
        muteBtn.textContent = kw.muted ? 'Unmute' : 'Mute';
        muteBtn.addEventListener('click', async () => {
          state.keywords = state.keywords.map((k) =>
            k.id === kw.id ? { ...k, muted: !k.muted } : k
          );
          await ext.storage.local.set({ keywords: state.keywords });
          renderRules();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'mini-btn';
        delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', async () => {
          state.keywords = state.keywords.filter((k) => k.id !== kw.id);
          await ext.storage.local.set({ keywords: state.keywords });
          renderRules();
        });

        actions.appendChild(muteBtn);
        actions.appendChild(delBtn);
        row.appendChild(main);
        row.appendChild(actions);
        container.appendChild(row);
      }
      return;
    }

    const filtered = state.allowlist.filter((a) => {
      if (!q) return true;
      return (
        String(a.handle || '').toLowerCase().includes(q) ||
        String(a.displayName || '').toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      container.innerHTML = '<div class="empty-state">Your allowlist is empty.</div>';
      return;
    }

    for (const entry of filtered) {
      const row = document.createElement('div');
      row.className = 'rule-item';

      const main = document.createElement('div');
      main.className = 'rule-main';
      main.innerHTML = `<div class="rule-title"></div><div class="rule-meta">Always allowed across feeds</div>`;
      main.querySelector('.rule-title').textContent = entry.handle || entry.displayName;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn';
      delBtn.textContent = 'Remove';
      delBtn.addEventListener('click', async () => {
        state.allowlist = state.allowlist.filter((a) => a.id !== entry.id);
        await ext.storage.local.set({ allowlist: state.allowlist });
        renderRules();
      });

      row.appendChild(main);
      row.appendChild(delBtn);
      container.appendChild(row);
    }
  }

  function renderNotifications() {
    const unread = state.notifications.filter((n) => !n.read).length;
    const badge = $('navUnreadBadge');
    if (unread > 0) {
      badge.hidden = false;
      badge.textContent = unread > 9 ? '9+' : String(unread);
    } else {
      badge.hidden = true;
    }

    const list = $('notifList');
    list.innerHTML = '';
    if (state.notifications.length === 0) {
      list.innerHTML = '<div class="empty-state">No notifications yet.</div>';
      return;
    }

    for (const item of state.notifications) {
      const row = document.createElement('div');
      row.className = 'notif-item';

      const left = document.createElement('div');
      left.className = 'notif-left';

      const dot = document.createElement('span');
      dot.className = `notif-dot${item.read ? ' is-read' : ''}`;

      const copy = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'row-title';
      title.textContent = item.title;
      const detail = document.createElement('div');
      detail.className = 'row-desc';
      detail.textContent = item.detail;
      copy.appendChild(title);
      copy.appendChild(detail);

      left.appendChild(dot);
      left.appendChild(copy);

      const time = document.createElement('span');
      time.className = 'notif-time';
      time.textContent = formatTime(item.timestamp);

      row.appendChild(left);
      row.appendChild(time);
      list.appendChild(row);
    }
  }

  function renderAll() {
    renderGeneral();
    renderRules();
    renderNotifications();
  }

  async function triggerCheckUpdates() {
    const btn = $('checkUpdatesBtn');
    const notifBtn = $('notifCheckNowBtn');
    btn.disabled = true;
    notifBtn.disabled = true;
    btn.textContent = 'Checking...';
    try {
      await ext.runtime.sendMessage({ type: 'CHECK_UPDATES' });
      await loadState();
    } finally {
      btn.disabled = false;
      notifBtn.disabled = false;
      btn.textContent = 'Check now';
    }
  }

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      document.querySelectorAll('.nav-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === target);
      });
      document.querySelectorAll('.view').forEach((v) => {
        v.hidden = v.id !== `view-${target}`;
      });
    });
  });

  $('toggleLiveUpdates').addEventListener('click', () => {
    void updateConfig({ liveUpdatesEnabled: state.config.liveUpdatesEnabled === false });
  });
  $('toggleNotifications').addEventListener('click', () => {
    void updateConfig({ notificationsEnabled: state.config.notificationsEnabled === false });
  });
  $('toggleToastAlerts').addEventListener('click', () => {
    void updateConfig({ showToastNotifications: state.config.showToastNotifications === false });
  });
  $('toggleContextShield').addEventListener('click', () => {
    void updateConfig({ contextShieldEnabled: state.config.contextShieldEnabled === false });
  });
  $('toggleComments').addEventListener('click', () => {
    void updateConfig({ filterComments: state.config.filterComments === false });
  });

  document.querySelectorAll('#intervalGroup [data-interval]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const minutes = Number(btn.dataset.interval);
      void updateConfig({
        liveUpdateIntervalMinutes: minutes,
        liveUpdatesEnabled: minutes > 0,
      });
    });
  });

  document.querySelectorAll('#optionsModeGroup [data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void updateConfig({ displayMode: btn.dataset.mode });
    });
  });

  $('optPresetAll').addEventListener('click', () => {
    void updateConfig({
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

  $('optPresetExtremists').addEventListener('click', () => {
    void updateConfig({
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

  $('checkUpdatesBtn').addEventListener('click', () => void triggerCheckUpdates());
  $('notifCheckNowBtn').addEventListener('click', () => void triggerCheckUpdates());

  $('liveFeedForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = $('liveFeedUrlInput').value.trim();
    const btn = $('saveFeedUrlBtn');
    await updateConfig({ liveFeedUrl: val });
    btn.textContent = 'Saved';
    setTimeout(() => {
      btn.textContent = 'Save';
    }, 1800);
  });

  $('resetDefaultsBtn').addEventListener('click', async () => {
    const btn = $('resetDefaultsBtn');
    if (!confirmResetArmed) {
      confirmResetArmed = true;
      btn.textContent = 'Click again to confirm';
      setTimeout(() => {
        confirmResetArmed = false;
        btn.textContent = 'Reset defaults';
      }, 3500);
      return;
    }

    confirmResetArmed = false;
    btn.textContent = 'Reset defaults';
    const defaults = await loadDefaults();
    const nowIso = new Date().toISOString();
    await ext.storage.local.set({
      config: defaults.config,
      creators: defaults.creators || [],
      keywords: defaults.keywords || [],
      allowlist: [],
      subscriptions: defaults.subscriptions || [],
      exemptionPhrases: defaults.exemptionPhrases || [],
      lastCheckedAt: nowIso,
      lastUpdateSummary: 'Restored default starter rules.',
    });
    await loadState();
  });

  document.querySelectorAll('.subtab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRuleTab = btn.dataset.ruletab;
      document.querySelectorAll('.subtab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.ruletab === activeRuleTab);
      });
      renderRules();
    });
  });

  $('ruleSearchInput').addEventListener('input', (e) => {
    ruleQuery = e.target.value;
    renderRules();
  });

  $('addRuleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = $('ruleTypeSelect').value;
    const raw = $('ruleValueInput').value.trim();
    const msg = $('ruleStatusMsg');
    if (!raw) return;

    if (type === 'creator') {
      const handle = raw.startsWith('@') || raw.startsWith('u/') ? raw : `@${raw}`;
      state.creators = [
        {
          id: `user-c-${Date.now()}`,
          handle,
          displayName: handle.replace(/^(@|u\/)/, ''),
          platforms: ['youtube', 'x', 'reddit', 'tiktok'],
          category: 'User Blocked',
          source: 'user',
          addedAt: new Date().toISOString().split('T')[0],
        },
        ...state.creators,
      ];
      await ext.storage.local.set({ creators: state.creators });
      msg.textContent = `Blocked creator ${handle}.`;
    } else if (type === 'keyword') {
      state.keywords = [
        {
          id: `user-k-${Date.now()}`,
          phrase: raw,
          weight: 2,
          category: 'User Rule',
          source: 'user',
        },
        ...state.keywords,
      ];
      await ext.storage.local.set({ keywords: state.keywords });
      msg.textContent = `Added keyword filter "${raw}".`;
    } else {
      const handle = raw.startsWith('@') || raw.startsWith('u/') ? raw : `@${raw}`;
      state.allowlist = [
        {
          id: `allow-${Date.now()}`,
          handle,
          displayName: handle.replace(/^(@|u\/)/, ''),
          platforms: ['youtube', 'x', 'reddit', 'tiktok'],
          addedAt: new Date().toISOString().split('T')[0],
        },
        ...state.allowlist,
      ];
      await ext.storage.local.set({ allowlist: state.allowlist });
      msg.textContent = `Added ${handle} to allowlist.`;
    }

    $('ruleValueInput').value = '';
    renderRules();
    setTimeout(() => {
      msg.textContent = '';
    }, 2600);
  });

  $('markReadBtn').addEventListener('click', async () => {
    state.notifications = state.notifications.map((n) => ({ ...n, read: true }));
    await ext.storage.local.set({ notifications: state.notifications });
    renderNotifications();
  });

  $('clearNotifsBtn').addEventListener('click', async () => {
    state.notifications = [];
    await ext.storage.local.set({ notifications: [] });
    renderNotifications();
  });

  $('exportBackupBtn').addEventListener('click', () => {
    const payload = {
      schema: 'chudblock-backup/v1',
      exportedAt: new Date().toISOString(),
      config: state.config,
      creators: state.creators,
      keywords: state.keywords,
      allowlist: state.allowlist,
      subscriptions: state.subscriptions,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chudblock-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  async function restoreBackupText(raw) {
    const msg = $('backupStatusMsg');
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
      const next = {};
      if (parsed.config && typeof parsed.config === 'object') {
        next.config = { ...state.config, ...parsed.config };
      }
      if (Array.isArray(parsed.creators)) next.creators = parsed.creators;
      if (Array.isArray(parsed.keywords)) next.keywords = parsed.keywords;
      if (Array.isArray(parsed.allowlist)) next.allowlist = parsed.allowlist;
      if (Array.isArray(parsed.subscriptions)) next.subscriptions = parsed.subscriptions;

      if (Object.keys(next).length === 0) {
        msg.textContent = 'No recognizable ChudBlock backup fields found.';
        return;
      }

      await ext.storage.local.set(next);
      await loadState();
      msg.textContent = 'Backup restored successfully.';
    } catch {
      msg.textContent = 'Could not parse JSON backup. Check file formatting.';
    }
  }

  $('restoreJsonBtn').addEventListener('click', () => {
    void restoreBackupText($('importJsonText').value);
  });

  $('importFileInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    $('importJsonText').value = text;
    await restoreBackupText(text);
    e.target.value = '';
  });

  const XMR_ADDRESS =
    '84mcKLoCHRAjUugKx7Ru5vQFkU671xZYac8qczU6BLtH4HRsp6JgcE5Zri1YEDgyRo2B2ex739BupUsG5jgdbyVdJt8eCVd';
  const donateModal = $('donateModal');
  const optToggleAddrBtn = $('optToggleAddrBtn');
  const optXmrAddressBox = $('optXmrAddressBox');
  const optCopyXmrBtn = $('optCopyXmrBtn');
  let optXmrVisible = true;

  $('openDonateModalBtn').addEventListener('click', () => {
    donateModal.hidden = false;
  });

  $('closeDonateModalBtn').addEventListener('click', () => {
    donateModal.hidden = true;
  });

  donateModal.addEventListener('click', (e) => {
    if (e.target === donateModal) donateModal.hidden = true;
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !donateModal.hidden) donateModal.hidden = true;
  });

  optToggleAddrBtn.addEventListener('click', () => {
    optXmrVisible = !optXmrVisible;
    optToggleAddrBtn.textContent = optXmrVisible ? 'Hide' : 'Show';
    optXmrAddressBox.classList.toggle('is-hidden', !optXmrVisible);
    optXmrAddressBox.textContent = optXmrVisible
      ? XMR_ADDRESS
      : 'Address hidden · Click Show or Copy below';
  });

  optCopyXmrBtn.addEventListener('click', async () => {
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
    optCopyXmrBtn.classList.add('is-copied');
    optCopyXmrBtn.textContent = 'Address copied';
    setTimeout(() => {
      optCopyXmrBtn.classList.remove('is-copied');
      optCopyXmrBtn.textContent = 'Copy Monero address';
    }, 2000);
  });

  ext.storage.onChanged.addListener((_changes, area) => {
    if (area === 'local') {
      void loadState();
    }
  });

  void loadState();
})();
