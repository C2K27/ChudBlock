export type Platform = 'youtube' | 'x' | 'reddit' | 'tiktok';

export type DisplayMode = 'collapsed' | 'remove' | 'blur';

export type RuleSource = 'starter' | 'user' | 'subscription';

export type AppView = 'feed' | 'media' | 'activity' | 'settings';

export type FilterCategoryKey =
  | 'commentary'
  | 'rageBait'
  | 'farRight'
  | 'farLeft'
  | 'manosphere';

export type LiveUpdateIntervalMinutes = 0 | 15 | 60 | 360 | 1440;

export type NotificationKind = 'update' | 'subscription' | 'rule' | 'warning';

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  detail: string;
  timestamp: string;
  read: boolean;
  targetView?: AppView;
}

export interface ChudBlockConfig {
  enabled: boolean;
  platforms: Record<Platform, boolean>;
  displayMode: DisplayMode;
  contextShieldEnabled: boolean;
  blockFarLeftExtremists: boolean;
  categoryToggles: Record<FilterCategoryKey, boolean>;
  showInlineButtons: boolean;
  filterComments: boolean;
  syncProfileEnabled: boolean;
  soundEnabled: boolean;
  liveUpdatesEnabled: boolean;
  liveUpdateIntervalMinutes: LiveUpdateIntervalMinutes;
  liveFeedUrl: string;
  notificationsEnabled: boolean;
  notifyOnRuleUpdates: boolean;
  notifyOnSubscriptionSync: boolean;
  showToastNotifications: boolean;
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
  muted?: boolean;
}

export interface KeywordRule {
  id: string;
  phrase: string;
  weight: number;
  category: string;
  source: RuleSource;
  subscriptionId?: string;
  muted?: boolean;
}

export interface AllowlistedChannel {
  id: string;
  handle: string;
  displayName: string;
  platforms: Platform[];
  addedAt: string;
  note?: string;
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
  videoId?: string;
  sourceUrl?: string;
  custom?: boolean;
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
  sparedByAllowlist?: boolean;
  reason: string;
  matchType:
    | 'creator'
    | 'keyword'
    | 'context-exempt'
    | 'allowlisted'
    | 'clean'
    | 'paused';
  matchedCreator?: string;
  matchedCategory?: FilterCategoryKey;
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

export interface ChudBlockBackupPayload {
  schema: 'chudblock-backup/v1';
  exportedAt: string;
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  allowlist: AllowlistedChannel[];
  subscriptions: CommunitySubscription[];
}
