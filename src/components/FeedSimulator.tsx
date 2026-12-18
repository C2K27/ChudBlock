import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Link2,
  MessageSquare,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { evaluateContent } from '../engine/matcher';
import {
  AllowlistedChannel,
  BlockedCreator,
  ChudBlockConfig,
  ContextMenuState,
  DisplayMode,
  FeedComment,
  FeedItem,
  KeywordRule,
  MatchEvaluation,
  Platform,
} from '../types/chudblock';
import { buildFeedItemFromUrl } from '../utils/urlMetadata';
import { SegmentedControl, TACTICAL_EASE } from './MotionControls';

type FeedStatusFilter = 'all' | 'blocked' | 'spared' | 'visible';

interface FeedSimulatorProps {
  activePlatform: Platform;
  onSelectPlatform: (platform: Platform) => void;
  feedItems: FeedItem[];
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  allowlist: AllowlistedChannel[];
  onAddCustomItem: (item: FeedItem) => void;
  onRemoveCustomItem: (id: string) => void;
  onBlockCreator: (handle: string, displayName: string, platform: Platform) => void;
  onUnblockCreator: (handle: string) => void;
  onAllowChannel: (handle: string, displayName: string, platform: Platform) => void;
  onAddKeyword: (phrase: string) => void;
  onSetDisplayMode: (mode: DisplayMode) => void;
  onNotify: (message: string) => void;
}

const PLATFORMS: { id: Platform; label: string }[] = [
  { id: 'youtube', label: 'YouTube' },
  { id: 'x', label: 'X' },
  { id: 'reddit', label: 'Reddit' },
  { id: 'tiktok', label: 'TikTok' },
];

const PLATFORM_NAMES: Record<Platform, string> = {
  youtube: 'YouTube',
  x: 'X',
  reddit: 'Reddit',
  tiktok: 'TikTok',
};

const COLLAPSE_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function extractSuggestedPhrase(text: string): string {
  const words = text
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3);
  return words.slice(0, 3).join(' ').toLowerCase();
}

export const FeedSimulator: React.FC<FeedSimulatorProps> = ({
  activePlatform,
  onSelectPlatform,
  feedItems,
  config,
  creators,
  keywords,
  allowlist,
  onAddCustomItem,
  onRemoveCustomItem,
  onBlockCreator,
  onUnblockCreator,
  onAllowChannel,
  onAddKeyword,
  onSetDisplayMode,
  onNotify,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const heightTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.22, ease: COLLAPSE_EASE };

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FeedStatusFilter>('all');
  const [peekedIds, setPeekedIds] = useState<Record<string, boolean>>({});
  const [playingIds, setPlayingIds] = useState<Record<string, boolean>>({});
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
  const [urlBarOpen, setUrlBarOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({
    'yt-2': true,
    'rd-asmon': true,
  });
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    platform: 'youtube',
    authorHandle: '',
    authorName: '',
    targetType: 'post',
  });

  useEffect(() => {
    if (!contextMenu.visible) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu((prev) => ({ ...prev, visible: false }));
      }
    };
    const handleDismiss = () => {
      setContextMenu((prev) => ({ ...prev, visible: false }));
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [contextMenu.visible]);

  const evaluatedPlatformItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return feedItems
      .filter((item) => item.platform === activePlatform)
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q) ||
          item.authorHandle.toLowerCase().includes(q) ||
          (item.body && item.body.toLowerCase().includes(q))
        );
      })
      .map((item) => {
        const evalResult = evaluateContent(
          {
            platform: item.platform,
            authorHandle: item.authorHandle,
            authorName: item.authorName,
            text: `${item.title} ${item.body || ''} ${item.thumbnailCaption || ''}`,
            isJournalism: item.isJournalism,
          },
          config,
          creators,
          keywords,
          allowlist
        );
        return { item, evaluation: evalResult };
      });
  }, [feedItems, activePlatform, searchQuery, config, creators, keywords, allowlist]);

  const statusCounts = useMemo(() => {
    let blocked = 0;
    let spared = 0;
    let visible = 0;
    for (const { evaluation } of evaluatedPlatformItems) {
      if (evaluation.blocked) {
        blocked += 1;
      } else {
        visible += 1;
        if (evaluation.sparedByContext || evaluation.sparedByAllowlist) {
          spared += 1;
        }
      }
    }
    return {
      all: evaluatedPlatformItems.length,
      blocked,
      spared,
      visible,
    };
  }, [evaluatedPlatformItems]);

  const platformItems = useMemo(() => {
    return evaluatedPlatformItems.filter(({ evaluation }) => {
      if (statusFilter === 'blocked') return evaluation.blocked;
      if (statusFilter === 'spared') {
        return !evaluation.blocked && Boolean(evaluation.sparedByContext || evaluation.sparedByAllowlist);
      }
      if (statusFilter === 'visible') return !evaluation.blocked;
      return true;
    });
  }, [evaluatedPlatformItems, statusFilter]);

  const removedCount = useMemo(
    () =>
      config.displayMode === 'remove'
        ? platformItems.filter((entry) => entry.evaluation.blocked).length
        : 0,
    [config.displayMode, platformItems]
  );

  const visibleRenderedCount = useMemo(
    () =>
      platformItems.filter(
        (entry) => !(entry.evaluation.blocked && config.displayMode === 'remove')
      ).length,
    [platformItems, config.displayMode]
  );

  const hasLocalViewFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'all' ||
    Object.values(peekedIds).some(Boolean);

  const togglePeek = (id: string) => {
    setPeekedIds((prev) => {
      const next = !prev[id];
      if (!next) {
        setPlayingIds((p) => ({ ...p, [id]: false }));
      }
      return { ...prev, [id]: next };
    });
  };

  const toggleComments = (id: string) => {
    setExpandedComments((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleTestUrlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (urlBusy) return;
    setUrlBusy(true);
    setUrlError(null);
    try {
      const result = await buildFeedItemFromUrl(urlInput);
      if (result.ok) {
        onAddCustomItem(result.item);
        setUrlInput('');
        setUrlBarOpen(false);
      } else {
        setUrlError(result.error);
      }
    } finally {
      setUrlBusy(false);
    }
  };

  const handleOpenContextMenu = (
    e: React.MouseEvent,
    platform: Platform,
    authorHandle: string,
    authorName: string,
    sampleText: string,
    targetType: 'post' | 'comment'
  ) => {
    e.preventDefault();
    const clampedX = Math.min(e.clientX, window.innerWidth - 260);
    const clampedY = Math.min(e.clientY, window.innerHeight - 200);
    setContextMenu({
      visible: true,
      x: Math.max(12, clampedX),
      y: Math.max(12, clampedY),
      platform,
      authorHandle,
      authorName,
      suggestedKeyword: extractSuggestedPhrase(sampleText),
      targetType,
    });
  };

  const closeContextMenu = () => {
    if (contextMenu.visible) {
      setContextMenu((prev) => ({ ...prev, visible: false }));
    }
  };

  const renderComment = (comment: FeedComment, platform: Platform) => {
    const commentEval: MatchEvaluation = config.filterComments
      ? evaluateContent(
          {
            platform,
            authorHandle: comment.authorHandle,
            authorName: comment.authorName,
            text: comment.body,
          },
          config,
          creators,
          keywords,
          allowlist
        )
      : {
          blocked: false,
          sparedByContext: false,
          reason: 'Comment filtering off',
          matchType: 'paused',
          matchedKeywords: [],
          exemptionSignals: [],
          rawScore: 0,
          adjustedScore: 0,
        };

    const isPeeked = Boolean(peekedIds[comment.id]);
    const isRemoved = commentEval.blocked && config.displayMode === 'remove';
    const isCollapsedMode = commentEval.blocked && config.displayMode === 'collapsed';
    const showBody = !isCollapsedMode || isPeeked;
    const isBlurred = commentEval.blocked && config.displayMode === 'blur' && !isPeeked;

    return (
      <AnimatePresence key={comment.id} initial={false}>
        {!isRemoved && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={heightTransition}
            className="overflow-hidden w-full min-w-0"
          >
            <div
              onContextMenu={(e) =>
                handleOpenContextMenu(
                  e,
                  platform,
                  comment.authorHandle,
                  comment.authorName,
                  comment.body,
                  'comment'
                )
              }
              className="relative py-2.5 pl-3 border-l border-white/[0.08] min-w-0"
            >
              <AnimatePresence initial={false}>
                {isCollapsedMode && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={heightTransition}
                    className="overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 min-w-0">
                      <span className="truncate min-w-0 flex-1">
                        {isPeeked ? 'Peeking reply' : 'Hidden reply'} · {commentEval.reason}
                      </span>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePeek(comment.id)}
                          className="text-zinc-300 hover:text-white font-medium transition-colors"
                        >
                          {isPeeked ? 'Hide' : 'Peek'}
                        </button>
                        {commentEval.matchedCreator ? (
                          <button
                            type="button"
                            onClick={() => onUnblockCreator(commentEval.matchedCreator!)}
                            className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                          >
                            Unblock
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onAllowChannel(
                                comment.authorHandle,
                                comment.authorName,
                                platform
                              )
                            }
                            className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                          >
                            Allow
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence initial={false}>
                {showBody && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={heightTransition}
                    className="overflow-hidden"
                  >
                    <div
                      className={`${isCollapsedMode ? 'mt-1.5' : ''} ${
                        isBlurred ? 'blur-sm select-none opacity-60' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="text-xs text-zinc-500 truncate min-w-0">
                          <span className="font-medium text-zinc-200">
                            {comment.authorName}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono text-[11px]">{comment.authorHandle}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{comment.timestamp}</span>
                        </div>

                        {config.showInlineButtons && !commentEval.blocked && (
                          <button
                            type="button"
                            onClick={() =>
                              onBlockCreator(
                                comment.authorHandle,
                                comment.authorName,
                                platform
                              )
                            }
                            className="text-[11px] font-medium text-zinc-500 hover:text-rose-400 transition-colors shrink-0"
                            title={`Block ${comment.authorHandle}`}
                          >
                            Block
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-zinc-300 mt-1 leading-relaxed break-words">
                        {comment.body}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {isBlurred && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#09090B]/60">
                  <button
                    type="button"
                    onClick={() => togglePeek(comment.id)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#18181B] border border-white/[0.12] text-zinc-100 hover:border-white/30 transition-colors"
                  >
                    Reveal reply
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  };

  const renderMediaIcon = (mediaType?: FeedItem['mediaType']) => {
    if (mediaType === 'image') return <ImageIcon className="w-4 h-4 text-zinc-500" />;
    if (mediaType === 'clip' || mediaType === 'short') {
      return <Film className="w-4 h-4 text-zinc-500" />;
    }
    return <Play className="w-4 h-4 text-zinc-500" />;
  };

  return (
    <div className="flex-1 w-full max-w-full min-w-0 space-y-4" onClick={closeContextMenu}>
      {/* Streamlined Top Bar: Platforms + Search + Test Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full max-w-full min-w-0">
        <SegmentedControl
          layoutId="feed-platform-tab"
          ariaLabel="Social platforms"
          size="md"
          options={PLATFORMS}
          value={activePlatform}
          onChange={onSelectPlatform}
          className="self-start max-w-full"
        />

        <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
          <div className="relative flex-1 sm:w-48 min-w-0">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search feed..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none transition-colors"
            />
          </div>

          <motion.button
            type="button"
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            onClick={() => {
              setUrlBarOpen((prev) => !prev);
              setUrlError(null);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              urlBarOpen
                ? 'bg-zinc-100 border-zinc-100 text-zinc-950'
                : 'bg-[#111113] border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/20'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Test URL</span>
          </motion.button>

          {hasLocalViewFilters && (
            <motion.button
              type="button"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              transition={{ duration: 0.14, ease: TACTICAL_EASE }}
              onClick={() => {
                setPeekedIds({});
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-zinc-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
              title="Reset search, filter, and peeks"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Collapsible Live URL Tester (Fetches Real Thumbnails & Playable YouTube Embeds) */}
      <AnimatePresence initial={false}>
        {urlBarOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={heightTransition}
            className="overflow-hidden w-full"
          >
            <form
              onSubmit={handleTestUrlSubmit}
              className="p-3 rounded-lg border border-white/[0.08] bg-[#111113] space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                <span>Paste a YouTube, X, Reddit, or TikTok URL to test live thumbnail and rules</span>
                <button
                  type="button"
                  onClick={() => setUrlBarOpen(false)}
                  className="text-zinc-500 hover:text-white shrink-0"
                  aria-label="Close URL tester"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (urlError) setUrlError(null);
                  }}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs font-mono rounded-md bg-[#09090B] border border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus:border-white/25 focus:outline-none"
                />
                <motion.button
                  type="submit"
                  disabled={urlBusy}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-zinc-100 text-zinc-950 hover:bg-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {urlBusy ? 'Loading...' : 'Add to feed'}
                </motion.button>
              </div>
              {urlError && <div className="text-xs text-rose-400">{urlError}</div>}
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quiet Hairline Filter Tabs */}
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] w-full max-w-full min-w-0">
        <SegmentedControl
          layoutId="feed-status-filter"
          ariaLabel="Filter feed by status"
          variant="underline"
          options={[
            { id: 'all', label: 'All', count: statusCounts.all },
            { id: 'blocked', label: 'Blocked', count: statusCounts.blocked },
            { id: 'spared', label: 'Spared', count: statusCounts.spared },
            { id: 'visible', label: 'Visible', count: statusCounts.visible },
          ]}
          value={statusFilter}
          onChange={setStatusFilter}
          className="min-w-0"
        />

        {removedCount > 0 && (
          <span className="pb-2 text-xs font-mono text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
            {removedCount} removed
          </span>
        )}
      </div>

      {/* Open Hairline-Divided Feed Stream */}
      <LayoutGroup id={`feed-cards-${activePlatform}`}>
        <div className="divide-y divide-white/[0.06] w-full max-w-full min-w-0">
          {visibleRenderedCount === 0 && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: TACTICAL_EASE }}
              className="py-14 px-4 text-center space-y-3"
            >
              {statusFilter === 'blocked' &&
              removedCount > 0 &&
              config.displayMode === 'remove' ? (
                <>
                  <p className="text-sm text-zinc-400">
                    {removedCount} blocked {removedCount === 1 ? 'item is' : 'items are'} removed in current mode.
                  </p>
                  <button
                    type="button"
                    onClick={() => onSetDisplayMode('collapsed')}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-zinc-100 text-zinc-950 hover:bg-white transition-colors"
                  >
                    Switch to Collapsed
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-zinc-400">
                    {searchQuery.trim()
                      ? `No results for "${searchQuery}".`
                      : `No ${statusFilter} items right now.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    className="px-3 py-1.5 text-xs font-medium rounded-md border border-white/[0.12] text-zinc-200 hover:border-white/30 transition-colors"
                  >
                    Show all
                  </button>
                </>
              )}
            </motion.div>
          )}

          <AnimatePresence initial={false} mode="popLayout">
            {platformItems.map(({ item, evaluation }, index) => {
              const isPeeked = Boolean(peekedIds[item.id]);
              const isPlaying = Boolean(playingIds[item.id]);
              const isRemoved = evaluation.blocked && config.displayMode === 'remove';
              const isCollapsedMode =
                evaluation.blocked && config.displayMode === 'collapsed';
              const isBlurMode = evaluation.blocked && config.displayMode === 'blur';
              const showCardBody = !isCollapsedMode || isPeeked;
              const isBlurred = isBlurMode && !isPeeked;
              const commentsOpen = Boolean(expandedComments[item.id]);
              const hasRealThumb = Boolean(item.thumbnailUrl && !failedThumbIds[item.id]);
              const hasMediaSlot =
                Boolean(item.videoId) ||
                hasRealThumb ||
                item.platform === 'youtube' ||
                item.platform === 'tiktok';

              if (isRemoved) {
                return null;
              }

              const staggerDelay = prefersReducedMotion ? 0 : Math.min(index * 0.015, 0.08);

              return (
                <motion.article
                  key={item.id}
                  layout="position"
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { height: 0, opacity: 0, marginTop: 0, marginBottom: 0 }
                  }
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.18,
                    delay: staggerDelay,
                    ease: TACTICAL_EASE,
                    layout: { duration: prefersReducedMotion ? 0.01 : 0.18, ease: TACTICAL_EASE },
                  }}
                  onContextMenu={(e) =>
                    handleOpenContextMenu(
                      e,
                      item.platform,
                      item.authorHandle,
                      item.authorName,
                      item.title,
                      'post'
                    )
                  }
                  className="relative overflow-hidden w-full max-w-full min-w-0"
                >
                  {/* Razor-Slim Collapsed Row (Mobile-Safe Wrap/Truncate) */}
                  <AnimatePresence initial={false}>
                    {(isCollapsedMode || (isBlurMode && isPeeked)) && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={heightTransition}
                        className="overflow-hidden w-full min-w-0"
                      >
                        <div
                          className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-3 gap-y-1.5 py-3 text-xs transition-colors w-full min-w-0 ${
                            isPeeked ? 'text-amber-400' : 'text-zinc-500'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            {isPeeked ? (
                              <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-zinc-600 shrink-0" />
                            )}
                            <span className="truncate min-w-0">
                              <span>{isPeeked ? 'Peeking' : 'Hidden'}</span>
                              <span className="mx-1.5 text-zinc-700" aria-hidden="true">·</span>
                              <span className={isPeeked ? 'text-amber-200' : 'text-zinc-400'}>
                                {evaluation.reason}
                              </span>
                            </span>
                          </div>

                          <div className="flex items-center gap-3.5 shrink-0 ml-auto">
                            <button
                              type="button"
                              onClick={() => togglePeek(item.id)}
                              className="font-medium text-zinc-300 hover:text-white transition-colors"
                            >
                              {isPeeked ? 'Hide' : 'Peek'}
                            </button>
                            {evaluation.matchedCreator ? (
                              <button
                                type="button"
                                onClick={() => onUnblockCreator(evaluation.matchedCreator!)}
                                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                              >
                                <Undo2 className="w-3 h-3" />
                                <span>Unblock</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onAllowChannel(
                                    item.authorHandle,
                                    item.authorName,
                                    item.platform
                                  )
                                }
                                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>Allow</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Clean Open Feed Entry */}
                  <AnimatePresence initial={false}>
                    {showCardBody && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={heightTransition}
                        className="overflow-hidden w-full min-w-0"
                      >
                        <div
                          className={`py-4 transition-[filter,opacity] duration-200 w-full min-w-0 ${
                            isBlurred ? 'blur-md select-none opacity-40' : ''
                          }`}
                        >
                          <div
                            className={
                              hasMediaSlot
                                ? 'flex flex-col sm:flex-row gap-4 min-w-0'
                                : 'space-y-2 min-w-0'
                            }
                          >
                            {/* Honest Media Slot: Real Video/Thumbnail or Clean Native Frame */}
                            {hasMediaSlot && (
                              <div
                                className={`relative shrink-0 rounded-lg border border-white/[0.08] bg-[#111113] overflow-hidden ${
                                  item.platform === 'tiktok'
                                    ? 'w-full sm:w-28 h-40'
                                    : isPlaying
                                      ? 'w-full sm:w-72 aspect-video'
                                      : 'w-full sm:w-44 aspect-video'
                                }`}
                              >
                                {isPlaying && item.videoId ? (
                                  <iframe
                                    src={`https://www.youtube-nocookie.com/embed/${item.videoId}?autoplay=1`}
                                    title={item.title}
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                    className="w-full h-full border-0"
                                  />
                                ) : hasRealThumb ? (
                                  <>
                                    <img
                                      src={item.thumbnailUrl}
                                      alt={`${item.authorName} thumbnail`}
                                      referrerPolicy="no-referrer"
                                      onError={() =>
                                        setFailedThumbIds((prev) => ({
                                          ...prev,
                                          [item.id]: true,
                                        }))
                                      }
                                      className="w-full h-full object-cover"
                                    />
                                    {item.videoId && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPlayingIds((prev) => ({
                                            ...prev,
                                            [item.id]: true,
                                          }))
                                        }
                                        aria-label={`Play ${item.title}`}
                                        className="absolute inset-0 flex items-center justify-center bg-black/30 hover:bg-black/45 transition-colors group"
                                      >
                                        <span className="w-9 h-9 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white group-hover:scale-105 transition-transform">
                                          <Play className="w-4 h-4 fill-white ml-0.5" />
                                        </span>
                                      </button>
                                    )}
                                    {item.duration && (
                                      <span className="absolute bottom-1.5 right-1.5 font-mono tabular-nums text-[10px] text-zinc-100 bg-black/80 px-1.5 py-0.5 rounded">
                                        {item.duration}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <div className="w-full h-full p-3 flex flex-col justify-between bg-[#111113]">
                                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-500">
                                      <span>{PLATFORM_NAMES[item.platform]}</span>
                                      {item.duration && (
                                        <span className="tabular-nums text-zinc-400">
                                          {item.duration}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-col items-start gap-1 min-w-0">
                                      {renderMediaIcon(item.mediaType)}
                                      <span className="font-mono text-[11px] text-zinc-400 truncate max-w-full">
                                        {item.authorHandle}
                                      </span>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Entry Content */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-3 min-w-0">
                                <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                                  {item.subreddit && (
                                    <>
                                      <span className="font-medium text-zinc-300">
                                        {item.subreddit}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                    </>
                                  )}
                                  <span className="font-medium text-zinc-200 truncate">
                                    {item.authorName}
                                  </span>
                                  {item.verified && (
                                    <CheckCircle2
                                      className="w-3.5 h-3.5 text-zinc-400 inline shrink-0"
                                      aria-label="Verified"
                                    />
                                  )}
                                  <span className="font-mono text-[11px] text-zinc-500 truncate">
                                    {item.authorHandle}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.timestamp}</span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {item.custom && (
                                    <button
                                      type="button"
                                      onClick={() => onRemoveCustomItem(item.id)}
                                      className="p-1 text-zinc-500 hover:text-rose-400 transition-colors"
                                      title="Remove tested URL"
                                      aria-label="Remove tested URL"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                  {config.showInlineButtons && !evaluation.blocked && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onBlockCreator(
                                          item.authorHandle,
                                          item.authorName,
                                          item.platform
                                        )
                                      }
                                      className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-rose-400 transition-colors whitespace-nowrap"
                                      title={`Block ${item.authorHandle}`}
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>Block</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              <h3 className="text-[15px] font-semibold text-zinc-100 leading-snug mt-1 break-words">
                                {item.title}
                              </h3>

                              {item.body && (
                                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed line-clamp-3 break-words">
                                  {item.body}
                                </p>
                              )}

                              {evaluation.sparedByAllowlist && (
                                <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span>Allowlisted</span>
                                </div>
                              )}

                              {evaluation.sparedByContext && (
                                <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    Context Shield · spared ({evaluation.exemptionSignals[0] || 'editorial'})
                                  </span>
                                </div>
                              )}

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="tabular-nums truncate">{item.metrics}</span>
                                  {item.sourceUrl && (
                                    <a
                                      href={item.sourceUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-0.5 text-zinc-400 hover:text-white transition-colors shrink-0"
                                    >
                                      <span>Source</span>
                                      <ArrowUpRight className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>

                                {item.comments.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleComments(item.id)}
                                    className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors shrink-0"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    <span>
                                      {commentsOpen ? 'Hide' : item.comments.length}{' '}
                                      {item.comments.length === 1 ? 'reply' : 'replies'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Clean Threaded Replies */}
                          <AnimatePresence initial={false}>
                            {commentsOpen && item.comments.length > 0 && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={heightTransition}
                                className="overflow-hidden"
                              >
                                <div className="mt-3 pt-2 space-y-1">
                                  {item.comments.map((comment) =>
                                    renderComment(comment, item.platform)
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Blur Mode Overlay */}
                        {isBlurred && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#09090B]/60 px-4 text-center">
                            <div className="text-xs text-zinc-300">
                              Hidden · {evaluation.reason}
                            </div>
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => togglePeek(item.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#18181B] border border-white/[0.12] text-xs font-medium text-zinc-100 hover:border-white/30 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Reveal</span>
                              </button>
                              {evaluation.matchedCreator ? (
                                <button
                                  type="button"
                                  onClick={() => onUnblockCreator(evaluation.matchedCreator!)}
                                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                                >
                                  Unblock
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onAllowChannel(
                                      item.authorHandle,
                                      item.authorName,
                                      item.platform
                                    )
                                  }
                                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors"
                                >
                                  Allow
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      </LayoutGroup>

      {/* Right-Click Context Menu */}
      <AnimatePresence>
        {contextMenu.visible && (
          <motion.div
            role="menu"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -2 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.13, ease: TACTICAL_EASE }}
            style={{ left: contextMenu.x, top: contextMenu.y, transformOrigin: 'top left' }}
            className="fixed z-50 w-60 rounded-lg border border-white/[0.1] bg-[#141417] py-1 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-1.5 border-b border-white/[0.06] text-[11px] font-mono text-zinc-500 truncate">
              {contextMenu.authorHandle}
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onBlockCreator(
                  contextMenu.authorHandle,
                  contextMenu.authorName,
                  contextMenu.platform
                );
                closeContextMenu();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-100 hover:bg-white/[0.06] transition-colors"
            >
              <Ban className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="truncate">Block {contextMenu.authorHandle}</span>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onAllowChannel(
                  contextMenu.authorHandle,
                  contextMenu.authorName,
                  contextMenu.platform
                );
                closeContextMenu();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-emerald-400 hover:bg-white/[0.06] transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Allow {contextMenu.authorHandle}</span>
            </button>

            {contextMenu.suggestedKeyword && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onAddKeyword(contextMenu.suggestedKeyword!);
                  closeContextMenu();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-200 hover:bg-white/[0.06] transition-colors"
              >
                <Ban className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">Filter "{contextMenu.suggestedKeyword}"</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                navigator.clipboard?.writeText(contextMenu.authorHandle);
                onNotify(`Copied ${contextMenu.authorHandle}`);
                closeContextMenu();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              <span>Copy handle</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
