import { CONTEXT_EXEMPTION_PHRASES } from '../data/starterData';
import {
  BlockedCreator,
  ChudBlockConfig,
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
  keywords: KeywordRule[]
): MatchEvaluation {
  if (!config.enabled || !config.platforms[input.platform]) {
    return {
      blocked: false,
      sparedByContext: false,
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

  // 1. Direct Creator / Channel match (always enforced regardless of context shield)
  const creatorHit = creators.find((creator) => {
    if (config.blockFarLeftExtremists === false && isFarLeftCategory(creator.category)) {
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
      reason: `Blocked creator (${creatorHit.handle})`,
      matchType: 'creator',
      matchedCreator: creatorHit.handle,
      matchedKeywords: [],
      exemptionSignals: [],
      rawScore: 10,
      adjustedScore: 10,
    };
  }

  // 2. Keyword & Phrase scoring
  const haystack = input.text.toLowerCase();
  const matchedKeywords: string[] = [];
  let rawScore = 0;
  let hasHardBlock = false;

  for (const rule of keywords) {
    if (config.blockFarLeftExtremists === false && isFarLeftCategory(rule.category)) {
      continue;
    }
    const needle = rule.phrase.trim().toLowerCase();
    if (!needle) continue;
    if (haystack.includes(needle)) {
      matchedKeywords.push(rule.phrase);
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
      reason: `Matched keyword "${matchedKeywords[0]}"`,
      matchType: 'keyword',
      matchedKeywords,
      exemptionSignals,
      rawScore,
      adjustedScore,
    };
  }

  return {
    blocked: false,
    sparedByContext: false,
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
  keywords: KeywordRule[]
): string {
  const payload = {
    schema: 'chudblock-list/v1',
    exportedAt: new Date().toISOString().split('T')[0],
    privacy: 'local-only',
    creators: creators.map((c) => ({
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
  const lines: string[] = [
    '! Title: ChudBlock Export for uBlock Origin',
    `! Updated: ${new Date().toISOString().split('T')[0]}`,
    '! Description: Cosmetic procedural filters exported from ChudBlock',
    '',
    '! --- Blocked Creators & Channels ---',
  ];

  for (const c of creators) {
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
  for (const k of keywords) {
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
  const lines: string[] = [
    '# ChudBlock Plain Text Blocklist',
    `# Exported ${new Date().toISOString().split('T')[0]}`,
    '',
    '# Creators (prefix with @ or u/)',
    ...creators.map((c) => c.handle),
    '',
    '# Keywords',
    ...keywords.map((k) => k.phrase),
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
