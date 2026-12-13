export type Platform = 'youtube' | 'x' | 'reddit' | 'tiktok';

export type DisplayMode = 'collapsed' | 'remove' | 'blur';

export type RuleSource = 'starter' | 'user' | 'subscription';

export type AppView = 'dashboard' | 'settings';

export interface ChudBlockConfig {
  enabled: boolean;
  platforms: Record<Platform, boolean>;
  displayMode: DisplayMode;
  contextShieldEnabled: boolean;
  blockFarLeftExtremists: boolean;
  showInlineButtons: boolean;
  filterComments: boolean;
  syncProfileEnabled: boolean;
}

export interface BlockedCreator {
  id: string;
  handle: string;
  displayName: string;
  platforms: Platform[];
  category: string;
  source: RuleSource;
  subscriptionId?: string;
  addedAt: string;
}

export interface KeywordRule {
  id: string;
  phrase: string;
  weight: number; // 1 = soft rage-bait, 2 = strong outrage pattern, 3 = hard harassment/slur (never exempted)
  category: string;
  source: RuleSource;
  subscriptionId?: string;
}

export interface CommunitySubscription {
  id: string;
  name: string;
  description: string;
  url: string;
  enabled: boolean;
  lastUpdated: string;
  format: 'chudblock-json' | 'ublock' | 'plaintext';
  creators: Omit<BlockedCreator, 'id' | 'source' | 'subscriptionId' | 'addedAt'>[];
  keywords: Omit<KeywordRule, 'id' | 'source' | 'subscriptionId'>[];
}

export interface FeedComment {
  id: string;
  authorName: string;
  authorHandle: string;
  body: string;
  timestamp: string;
  likes: string;
}

export interface FeedItem {
  id: string;
  platform: Platform;
  authorName: string;
  authorHandle: string;
  verified?: boolean;
  isJournalism?: boolean;
  subreddit?: string;
  title: string;
  body?: string;
  thumbnailUrl?: string;
  mediaType?: 'video' | 'image' | 'clip' | 'short';
  thumbnailCaption?: string;
  thumbnailTone: 'olive' | 'amber' | 'crimson' | 'slate' | 'steel' | 'indigo';
  thumbnailLabel?: string;
  duration?: string;
  timestamp: string;
  metrics: string;
  comments: FeedComment[];
}

export interface MatchEvaluation {
  blocked: boolean;
  sparedByContext: boolean;
  reason: string;
  matchType: 'creator' | 'keyword' | 'context-exempt' | 'clean' | 'paused';
  matchedCreator?: string;
  matchedKeywords: string[];
  exemptionSignals: string[];
  rawScore: number;
  adjustedScore: number;
}

export interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  platform: Platform;
  authorHandle: string;
  authorName: string;
  suggestedKeyword?: string;
  targetType: 'post' | 'comment';
}

export interface UndoToast {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}
