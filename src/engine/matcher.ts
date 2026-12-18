import { CONTEXT_EXEMPTION_PHRASES } from '../data/starterData';
import {
  AllowlistedChannel,
  BlockedCreator,
  ChudBlockConfig,
  CommunitySubscription,
  FilterCategoryKey,
  KeywordRule,
  MatchEvaluation,
  Platform,
} from '../types/chudblock';

export function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '');
}

export function isFarLeftCategory(category?: string): boolean {
  const cat = (category || '').toLowerCase();
  return cat.includes('far-left') || cat.includes('tankie') || cat.includes('authoritarian');
}

export function classifyCategory(category?: string): FilterCategoryKey {
  const cat = (category || '').toLowerCase();
  if (isFarLeftCategory(cat)) {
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
    cat.includes('grift') ||
    cat.includes('red-pill')
  ) {
    return 'manosphere';
  }
  if (
    cat.includes('rage-bait') ||
    cat.includes('gaming') ||
    cat.includes('outrage') ||
    cat.includes('anti-woke') ||
    cat.includes('culture war') ||
    cat.includes('clickbait')
  ) {
    return 'rageBait';
  }
  return 'commentary';
}

function isCustomUserCategory(category?: string): boolean {
  const cat = (category || '').toLowerCase();
  return (
    cat === 'user blocked' ||
    cat === 'user added' ||
    cat === 'quick block' ||
    cat === 'quick add' ||
    cat === 'context menu' ||
    cat === 'custom rage-bait' ||
    cat === 'hard block'
  );
}

export function isCategoryToggleEnabled(
  category: string | undefined,
  config: ChudBlockConfig
): boolean {
  if (isCustomUserCategory(category)) {
    return true;
  }
  const key = classifyCategory(category);
  if (key === 'farLeft') {
    const toggleVal = config.categoryToggles?.farLeft;
    if (typeof toggleVal === 'boolean') return toggleVal && config.blockFarLeftExtremists !== false;
    return config.blockFarLeftExtremists !== false;
  }
  if (!config.categoryToggles) return true;
  return config.categoryToggles[key] !== false;
}

export interface EvaluableContent {
  platform: Platform;
  authorHandle: string;
  authorName: string;
  text: string;
  isJournalism?: boolean;
}

/**
 * Local deterministic context-aware matching engine.
 * Runs 100% client-side with sub-millisecond evaluation and transparent reasoning.
 */
export function evaluateContent(
  input: EvaluableContent,
  config: ChudBlockConfig,
  creators: BlockedCreator[],
  keywords: KeywordRule[],
  allowlist: AllowlistedChannel[] = []
): MatchEvaluation {
  if (!config.enabled || !config.platforms[input.platform]) {
    return {
      blocked: false,
      sparedByContext: false,
      sparedByAllowlist: false,
      reason: !config.enabled ? 'ChudBlock paused globally' : `Paused on ${input.platform}`,
      matchType: 'paused',
      matchedKeywords: [],
      exemptionSignals: [],
      rawScore: 0,
      adjustedScore: 0,
    };
  }

  const normalizedAuthor = normalizeHandle(input.authorHandle);
  const normalizedName = normalizeHandle(input.authorName);

  // 0. Allowlist (Whitelist) override: always spare explicitly trusted channels
  const allowHit = allowlist.find((entry) => {
    const targetHandle = normalizeHandle(entry.handle);
    const targetName = normalizeHandle(entry.displayName);
    const platformMatches =
      entry.platforms.length === 0 || entry.platforms.includes(input.platform);
    return (
      platformMatches &&
      ((targetHandle.length > 1 &&
        (normalizedAuthor === targetHandle || normalizedAuthor.includes(targetHandle))) ||
        (targetName.length > 2 && normalizedName === targetName))
    );
  });

  if (allowHit) {
    return {
      blocked: false,
      sparedByContext: false,
      sparedByAllowlist: true,
      reason: `Allowlisted channel (${allowHit.handle})`,
      matchType: 'allowlisted',
      matchedKeywords: [],
      exemptionSignals: ['allowlisted channel'],
      rawScore: 0,
      adjustedScore: 0,
    };
  }

  // 1. Direct Creator / Channel match (respects per-rule mute & category toggles)
  const creatorHit = creators.find((creator) => {
    if (creator.muted) return false;
    if (creator.source !== 'user' && !isCategoryToggleEnabled(creator.category, config)) {
      return false;
    }
    const targetHandle = normalizeHandle(creator.handle);
    const targetName = normalizeHandle(creator.displayName);
    const platformMatches =
      creator.platforms.length === 0 || creator.platforms.includes(input.platform);
    return (
      platformMatches &&
      (normalizedAuthor === targetHandle ||
        normalizedAuthor.includes(targetHandle) ||
        (targetName.length > 2 && normalizedName === targetName))
    );
  });

  if (creatorHit) {
    return {
      blocked: true,
      sparedByContext: false,
      sparedByAllowlist: false,
      reason: `Blocked creator (${creatorHit.handle})`,
      matchType: 'creator',
      matchedCreator: creatorHit.handle,
      matchedCategory: classifyCategory(creatorHit.category),
      matchedKeywords: [],
      exemptionSignals: [],
      rawScore: 10,
      adjustedScore: 10,
    };
  }

  // 2. Keyword & Phrase scoring (respects per-rule mute & category toggles)
  const haystack = input.text.toLowerCase();
  const matchedKeywords: string[] = [];
  let matchedCategory: FilterCategoryKey | undefined;
  let rawScore = 0;
  let hasHardBlock = false;

  for (const rule of keywords) {
    if (rule.muted) continue;
    if (rule.source !== 'user' && !isCategoryToggleEnabled(rule.category, config)) {
      continue;
    }
    const needle = rule.phrase.trim().toLowerCase();
    if (!needle) continue;
    if (haystack.includes(needle)) {
      matchedKeywords.push(rule.phrase);
      if (!matchedCategory) {
        matchedCategory = classifyCategory(rule.category);
      }
      rawScore += rule.weight;
      if (rule.weight >= 3) {
        hasHardBlock = true;
      }
    }
  }

  if (matchedKeywords.length === 0) {
    return {
      blocked: false,
      sparedByContext: false,
      sparedByAllowlist: false,
      reason: 'No matching block rules',
      matchType: 'clean',
      matchedKeywords: [],
      exemptionSignals: [],
      rawScore: 0,
      adjustedScore: 0,
    };
  }

  // 3. Context Shield: spare legitimate news, research, documentaries, and critique
  const exemptionSignals: string[] = [];
  if (config.contextShieldEnabled && !hasHardBlock) {
    for (const marker of CONTEXT_EXEMPTION_PHRASES) {
      if (haystack.includes(marker)) {
        exemptionSignals.push(marker);
      }
    }
    if (input.isJournalism) {
      exemptionSignals.push('verified journalism context');
    }
  }

  // Each critique/journalism context signal reduces soft outrage weight by 2
  const exemptionReduction = exemptionSignals.length * 2;
  const adjustedScore = Math.max(0, rawScore - exemptionReduction);

  // Threshold: score >= 2 triggers a block (or single strong phrase weight 2)
  if (rawScore >= 2 && adjustedScore < 2 && exemptionSignals.length > 0) {
    return {
      blocked: false,
      sparedByContext: true,
      sparedByAllowlist: false,
      reason: `Spared by Context Shield (${exemptionSignals.slice(0, 2).join(', ')})`,
      matchType: 'context-exempt',
      matchedKeywords,
      exemptionSignals,
      rawScore,
      adjustedScore,
    };
  }

  if (adjustedScore >= 2 || hasHardBlock) {
    return {
      blocked: true,
      sparedByContext: false,
      sparedByAllowlist: false,
      reason: `Matched keyword "${matchedKeywords[0]}"`,
      matchType: 'keyword',
      matchedCategory: matchedCategory || 'rageBait',
      matchedKeywords,
      exemptionSignals,
      rawScore,
      adjustedScore,
    };
  }

  return {
    blocked: false,
    sparedByContext: false,
    sparedByAllowlist: false,
    reason: 'Below block threshold (soft single term)',
    matchType: 'clean',
    matchedKeywords,
    exemptionSignals,
    rawScore,
    adjustedScore,
  };
}

export function exportToChudBlockJson(
  creators: BlockedCreator[],
  keywords: KeywordRule[],
  allowlist: AllowlistedChannel[] = []
): string {
  const payload = {
    schema: 'chudblock-list/v1',
    exportedAt: new Date().toISOString().split('T')[0],
    privacy: 'local-only',
    allowlist: allowlist.map((a) => ({
      handle: a.handle,
      displayName: a.displayName,
      platforms: a.platforms,
    })),
    creators: creators
      .filter((c) => !c.muted)
      .map((c) => ({
        handle: c.handle,
        displayName: c.displayName,
        platforms: c.platforms,
        category: c.category,
      })),
    keywords: keywords
      .filter((k) => !k.muted)
      .map((k) => ({
        phrase: k.phrase,
        weight: k.weight,
        category: k.category,
      })),
  };
  return JSON.stringify(payload, null, 2);
}

function escapeUBlockText(value: string): string {
  return value.replace(/[/"\\()]/g, '\\$&');
}

export function exportToUBlockOrigin(
  creators: BlockedCreator[],
  keywords: KeywordRule[]
): string {
  const activeCreators = creators.filter((c) => !c.muted);
  const activeKeywords = keywords.filter((k) => !k.muted);
  const lines: string[] = [
    '! Title: ChudBlock Export for uBlock Origin',
    `! Updated: ${new Date().toISOString().split('T')[0]}`,
    '! Description: Cosmetic procedural filters exported from ChudBlock',
    '',
    '! --- Blocked Creators & Channels ---',
  ];

  for (const c of activeCreators) {
    const safeHandle = escapeUBlockText(c.handle);
    const safeName = escapeUBlockText(c.displayName);
    if (c.platforms.includes('youtube')) {
      lines.push(
        `youtube.com##ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer:has-text(/${safeHandle}|${safeName}/i)`
      );
    }
    if (c.platforms.includes('x')) {
      lines.push(`x.com,twitter.com##article[data-testid="tweet"]:has-text(/${safeHandle}/i)`);
    }
    if (c.platforms.includes('reddit')) {
      lines.push(`reddit.com##shreddit-post,div.thing:has-text(/${safeHandle}/i)`);
    }
    if (c.platforms.includes('tiktok')) {
      lines.push(
        `tiktok.com##[data-e2e="recommend-list-item-container"]:has-text(/${safeHandle}/i)`
      );
    }
  }

  lines.push('', '! --- Rage-Bait & Harassment Keywords ---');
  for (const k of activeKeywords) {
    const safePhrase = escapeUBlockText(k.phrase);
    lines.push(
      `youtube.com##ytd-rich-item-renderer,ytd-video-renderer,ytd-comment-thread-renderer:has-text(/${safePhrase}/i)`
    );
    lines.push(`x.com,twitter.com##article[data-testid="tweet"]:has-text(/${safePhrase}/i)`);
    lines.push(`reddit.com##shreddit-post,shreddit-comment:has-text(/${safePhrase}/i)`);
  }

  return lines.join('\n');
}

export function exportToPlainText(
  creators: BlockedCreator[],
  keywords: KeywordRule[]
): string {
  const activeCreators = creators.filter((c) => !c.muted);
  const activeKeywords = keywords.filter((k) => !k.muted);
  const lines: string[] = [
    '# ChudBlock Plain Text Blocklist',
    `# Exported ${new Date().toISOString().split('T')[0]}`,
    '',
    '# Creators (prefix with @ or u/)',
    ...activeCreators.map((c) => c.handle),
    '',
    '# Keywords',
    ...activeKeywords.map((k) => k.phrase),
  ];
  return lines.join('\n');
}

export function parseImportedList(rawText: string): {
  creators: Omit<BlockedCreator, 'id' | 'source' | 'subscriptionId' | 'addedAt'>[];
  keywords: Omit<KeywordRule, 'id' | 'source' | 'subscriptionId'>[];
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { creators: [], keywords: [] };

  // Attempt JSON first
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const creators = Array.isArray(parsed.creators)
        ? parsed.creators
            .filter((c: { handle?: string }) => typeof c?.handle === 'string')
            .map((c: { handle: string; displayName?: string; platforms?: Platform[]; category?: string }) => ({
              handle: c.handle.trim(),
              displayName: (c.displayName || c.handle).trim(),
              platforms:
                Array.isArray(c.platforms) && c.platforms.length > 0
                  ? c.platforms
                  : (['youtube', 'x', 'reddit', 'tiktok'] as Platform[]),
              category: c.category || 'Imported List',
            }))
        : [];
      const keywords = Array.isArray(parsed.keywords)
        ? parsed.keywords
            .filter((k: { phrase?: string } | string) =>
              typeof k === 'string' ? k.trim().length > 0 : typeof k?.phrase === 'string'
            )
            .map((k: { phrase?: string; weight?: number; category?: string } | string) =>
              typeof k === 'string'
                ? { phrase: k.trim(), weight: 2, category: 'Imported List' }
                : {
                    phrase: (k.phrase || '').trim(),
                    weight: typeof k.weight === 'number' ? k.weight : 2,
                    category: k.category || 'Imported List',
                  }
            )
        : [];
      return { creators, keywords };
    } catch {
      // fall through to line-based parser
    }
  }

  // Parse plain text or uBlock cosmetic lines
  const creators: Omit<BlockedCreator, 'id' | 'source' | 'subscriptionId' | 'addedAt'>[] = [];
  const keywords: Omit<KeywordRule, 'id' | 'source' | 'subscriptionId'>[] = [];
  const lines = trimmed.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('!')) continue;

    // uBlock procedural :has-text(/.../) extraction
    const ublockMatch = line.match(/:has-text\(\/?([^/)]+)\/?i?\)/i);
    if (ublockMatch) {
      const token = ublockMatch[1].split('|')[0].replace(/\\/g, '').trim();
      if (token.startsWith('@') || token.startsWith('u/')) {
        creators.push({
          handle: token,
          displayName: token.replace(/^(@|u\/)/, ''),
          platforms: ['youtube', 'x', 'reddit', 'tiktok'],
          category: 'Imported uBlock',
        });
      } else if (token.length >= 2) {
        keywords.push({ phrase: token, weight: 2, category: 'Imported uBlock' });
      }
      continue;
    }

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

export function exportProfileBackup(payload: {
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  allowlist: AllowlistedChannel[];
  subscriptions: CommunitySubscription[];
}): string {
  return JSON.stringify(
    {
      schema: 'chudblock-backup/v1',
      exportedAt: new Date().toISOString(),
      privacy: 'local-only',
      config: payload.config,
      creators: payload.creators.filter((c) => c.source !== 'subscription'),
      keywords: payload.keywords.filter((k) => k.source !== 'subscription'),
      allowlist: payload.allowlist,
      subscriptions: payload.subscriptions,
    },
    null,
    2
  );
}

export function parseProfileBackup(
  rawText: string,
  fallbackConfig: ChudBlockConfig,
  fallbackSubscriptions: CommunitySubscription[]
): {
  ok: true;
  data: {
    config: ChudBlockConfig;
    creators: BlockedCreator[];
    keywords: KeywordRule[];
    allowlist: AllowlistedChannel[];
    subscriptions: CommunitySubscription[];
  };
} | {
  ok: false;
  error: string;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'Backup payload is empty.' };
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    return { ok: false, error: 'Invalid JSON file. Check formatting and try again.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup JSON must be an object.' };
  }

  const hasRules =
    Array.isArray(parsed.creators) ||
    Array.isArray(parsed.keywords) ||
    Array.isArray(parsed.allowlist) ||
    (parsed.config && typeof parsed.config === 'object');

  if (!hasRules) {
    return {
      ok: false,
      error: 'No ChudBlock settings, creators, keywords, or allowlist entries found in this file.',
    };
  }

  const rawCfg = (parsed.config && typeof parsed.config === 'object'
    ? parsed.config
    : {}) as Partial<ChudBlockConfig>;

  const mergedCategoryToggles: Record<FilterCategoryKey, boolean> = {
    ...fallbackConfig.categoryToggles,
    ...(rawCfg.categoryToggles || {}),
  };
  if (
    rawCfg.categoryToggles?.farLeft === undefined &&
    typeof rawCfg.blockFarLeftExtremists === 'boolean'
  ) {
    mergedCategoryToggles.farLeft = rawCfg.blockFarLeftExtremists;
  }

  const validMode =
    rawCfg.displayMode === 'collapsed' ||
    rawCfg.displayMode === 'remove' ||
    rawCfg.displayMode === 'blur'
      ? rawCfg.displayMode
      : fallbackConfig.displayMode;

  const config: ChudBlockConfig = {
    ...fallbackConfig,
    enabled: typeof rawCfg.enabled === 'boolean' ? rawCfg.enabled : fallbackConfig.enabled,
    displayMode: validMode,
    contextShieldEnabled:
      typeof rawCfg.contextShieldEnabled === 'boolean'
        ? rawCfg.contextShieldEnabled
        : fallbackConfig.contextShieldEnabled,
    blockFarLeftExtremists: mergedCategoryToggles.farLeft !== false,
    categoryToggles: mergedCategoryToggles,
    showInlineButtons:
      typeof rawCfg.showInlineButtons === 'boolean'
        ? rawCfg.showInlineButtons
        : fallbackConfig.showInlineButtons,
    filterComments:
      typeof rawCfg.filterComments === 'boolean'
        ? rawCfg.filterComments
        : fallbackConfig.filterComments,
    syncProfileEnabled:
      typeof rawCfg.syncProfileEnabled === 'boolean'
        ? rawCfg.syncProfileEnabled
        : fallbackConfig.syncProfileEnabled,
    soundEnabled:
      typeof rawCfg.soundEnabled === 'boolean'
        ? rawCfg.soundEnabled
        : fallbackConfig.soundEnabled,
    liveUpdatesEnabled:
      typeof rawCfg.liveUpdatesEnabled === 'boolean'
        ? rawCfg.liveUpdatesEnabled
        : fallbackConfig.liveUpdatesEnabled,
    liveUpdateIntervalMinutes:
      rawCfg.liveUpdateIntervalMinutes === 0 ||
      rawCfg.liveUpdateIntervalMinutes === 15 ||
      rawCfg.liveUpdateIntervalMinutes === 60 ||
      rawCfg.liveUpdateIntervalMinutes === 360 ||
      rawCfg.liveUpdateIntervalMinutes === 1440
        ? rawCfg.liveUpdateIntervalMinutes
        : fallbackConfig.liveUpdateIntervalMinutes,
    notificationsEnabled:
      typeof rawCfg.notificationsEnabled === 'boolean'
        ? rawCfg.notificationsEnabled
        : fallbackConfig.notificationsEnabled,
    notifyOnRuleUpdates:
      typeof rawCfg.notifyOnRuleUpdates === 'boolean'
        ? rawCfg.notifyOnRuleUpdates
        : fallbackConfig.notifyOnRuleUpdates,
    notifyOnSubscriptionSync:
      typeof rawCfg.notifyOnSubscriptionSync === 'boolean'
        ? rawCfg.notifyOnSubscriptionSync
        : fallbackConfig.notifyOnSubscriptionSync,
    showToastNotifications:
      typeof rawCfg.showToastNotifications === 'boolean'
        ? rawCfg.showToastNotifications
        : fallbackConfig.showToastNotifications,
    platforms: {
      youtube:
        typeof rawCfg.platforms?.youtube === 'boolean'
          ? rawCfg.platforms.youtube
          : fallbackConfig.platforms.youtube,
      x:
        typeof rawCfg.platforms?.x === 'boolean'
          ? rawCfg.platforms.x
          : fallbackConfig.platforms.x,
      reddit:
        typeof rawCfg.platforms?.reddit === 'boolean'
          ? rawCfg.platforms.reddit
          : fallbackConfig.platforms.reddit,
      tiktok:
        typeof rawCfg.platforms?.tiktok === 'boolean'
          ? rawCfg.platforms.tiktok
          : fallbackConfig.platforms.tiktok,
    },
  };

  const today = new Date().toISOString().split('T')[0];

  const creators: BlockedCreator[] = Array.isArray(parsed.creators)
    ? parsed.creators
        .filter(
          (c): c is Partial<BlockedCreator> & { handle: string } =>
            Boolean(c && typeof c === 'object' && typeof (c as BlockedCreator).handle === 'string')
        )
        .map((c, idx) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `restored-c-${Date.now()}-${idx}`,
          handle: c.handle.trim(),
          displayName:
            typeof c.displayName === 'string' && c.displayName.trim()
              ? c.displayName.trim()
              : c.handle.trim().replace(/^(@|u\/)/, ''),
          platforms:
            Array.isArray(c.platforms) && c.platforms.length > 0
              ? (c.platforms.filter((p) =>
                  ['youtube', 'x', 'reddit', 'tiktok'].includes(String(p))
                ) as Platform[])
              : (['youtube', 'x', 'reddit', 'tiktok'] as Platform[]),
          category: typeof c.category === 'string' && c.category ? c.category : 'User Blocked',
          source: (c.source === 'starter' ? 'starter' : 'user') as 'starter' | 'user',
          addedAt: typeof c.addedAt === 'string' && c.addedAt ? c.addedAt : today,
          muted: Boolean(c.muted),
        }))
    : [];

  const keywords: KeywordRule[] = Array.isArray(parsed.keywords)
    ? parsed.keywords
        .filter(
          (k): k is Partial<KeywordRule> & { phrase: string } =>
            Boolean(k && typeof k === 'object' && typeof (k as KeywordRule).phrase === 'string')
        )
        .map((k, idx) => ({
          id: typeof k.id === 'string' && k.id ? k.id : `restored-k-${Date.now()}-${idx}`,
          phrase: k.phrase.trim(),
          weight: typeof k.weight === 'number' && k.weight >= 1 && k.weight <= 3 ? k.weight : 2,
          category: typeof k.category === 'string' && k.category ? k.category : 'User Added',
          source: (k.source === 'starter' ? 'starter' : 'user') as 'starter' | 'user',
          muted: Boolean(k.muted),
        }))
        .filter((k) => k.phrase.length > 0)
    : [];

  const allowlist: AllowlistedChannel[] = Array.isArray(parsed.allowlist)
    ? parsed.allowlist
        .filter(
          (a): a is Partial<AllowlistedChannel> & { handle: string } =>
            Boolean(
              a && typeof a === 'object' && typeof (a as AllowlistedChannel).handle === 'string'
            )
        )
        .map((a, idx) => ({
          id: typeof a.id === 'string' && a.id ? a.id : `restored-a-${Date.now()}-${idx}`,
          handle: a.handle.trim(),
          displayName:
            typeof a.displayName === 'string' && a.displayName.trim()
              ? a.displayName.trim()
              : a.handle.trim().replace(/^(@|u\/)/, ''),
          platforms: Array.isArray(a.platforms)
            ? (a.platforms.filter((p) =>
                ['youtube', 'x', 'reddit', 'tiktok'].includes(String(p))
              ) as Platform[])
            : [],
          addedAt: typeof a.addedAt === 'string' && a.addedAt ? a.addedAt : today,
        }))
    : [];

  const subscriptions: CommunitySubscription[] = Array.isArray(parsed.subscriptions)
    ? parsed.subscriptions.filter(
        (s): s is CommunitySubscription =>
          Boolean(
            s &&
              typeof s === 'object' &&
              typeof (s as CommunitySubscription).id === 'string' &&
              typeof (s as CommunitySubscription).name === 'string' &&
              Array.isArray((s as CommunitySubscription).creators) &&
              Array.isArray((s as CommunitySubscription).keywords)
          )
      )
    : fallbackSubscriptions;

  return {
    ok: true,
    data: {
      config,
      creators,
      keywords,
      allowlist,
      subscriptions,
    },
  };
}
