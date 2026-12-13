import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { evaluateContent } from '../engine/matcher';
import {
  BlockedCreator,
  ChudBlockConfig,
  ContextMenuState,
  FeedComment,
  FeedItem,
  KeywordRule,
  MatchEvaluation,
  Platform,
} from '../types/chudblock';

interface FeedSimulatorProps {
  activePlatform: Platform;
  onSelectPlatform: (platform: Platform) => void;
  feedItems: FeedItem[];
  config: ChudBlockConfig;
  creators: BlockedCreator[];
  keywords: KeywordRule[];
  onBlockCreator: (handle: string, displayName: string, platform: Platform) => void;
  onUnblockCreator: (handle: string) => void;
  onAddKeyword: (phrase: string) => void;
  onResetDefaults: () => void;
  onNotify: (message: string) => void;
}

const PLATFORMS: { id: Platform; label: string; domain: string }[] = [
  { id: 'youtube', label: 'YouTube', domain: 'youtube.com' },
  { id: 'x', label: 'X', domain: 'x.com' },
  { id: 'reddit', label: 'Reddit', domain: 'reddit.com' },
  { id: 'tiktok', label: 'TikTok', domain: 'tiktok.com' },
];

const TONE_BG: Record<FeedItem['thumbnailTone'], string> = {
  crimson: 'bg-[#0F1210] border-[#2C2424]',
  amber: 'bg-[#0F1210] border-[#2E2A1F]',
  olive: 'bg-[#0F1210] border-[#273024]',
  steel: 'bg-[#0F1210] border-[#252C2E]',
  slate: 'bg-[#0F1210] border-[#262B27]',
  indigo: 'bg-[#0F1210] border-[#262830]',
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
  onBlockCreator,
  onUnblockCreator,
  onAddKeyword,
  onResetDefaults,
  onNotify,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const heightTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.24, ease: COLLAPSE_EASE };

  const [searchQuery, setSearchQuery] = useState('');
  const [peekedIds, setPeekedIds] = useState<Record<string, boolean>>({});
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, boolean>>({});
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

  const platformItems = useMemo(() => {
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
          keywords
        );
        return { item, evaluation: evalResult };
      });
  }, [feedItems, activePlatform, searchQuery, config, creators, keywords]);

  const removedCount = useMemo(
    () =>
      config.displayMode === 'remove'
        ? platformItems.filter((entry) => entry.evaluation.blocked).length
        : 0,
    [config.displayMode, platformItems]
  );

  const togglePeek = (id: string) => {
    setPeekedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleComments = (id: string) => {
    setExpandedComments((prev) => ({ ...prev, [id]: !prev[id] }));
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
    const clampedY = Math.min(e.clientY, window.innerHeight - 170);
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
          keywords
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
            className="overflow-hidden"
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
              className="relative rounded bg-[#101311] border border-[#222823] overflow-hidden"
            >
              {/* Persistent Collapsed Bar for Blocked Comments */}
              <AnimatePresence initial={false}>
                {isCollapsedMode && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={heightTransition}
                    className="overflow-hidden"
                  >
                    <div
                      className={`flex items-center justify-between gap-3 px-3 py-2 text-xs transition-colors ${
                        isPeeked
                          ? 'bg-[#1D1B14] border-b border-[#3B331E] text-[#EAB348]'
                          : 'text-[#8D978C]'
                      }`}
                    >
                      <span className="truncate">
                        {isPeeked ? 'Peeking hidden comment' : 'Comment hidden'} ·{' '}
                        {commentEval.reason}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePeek(comment.id)}
                          className="text-[#E6EAE4] hover:text-white font-medium"
                        >
                          {isPeeked ? 'Hide' : 'Peek'}
                        </button>
                        {commentEval.matchedCreator && (
                          <button
                            type="button"
                            onClick={() => onUnblockCreator(commentEval.matchedCreator!)}
                            className="text-[#95B55E] hover:text-[#B4D67B] font-medium"
                          >
                            Unblock
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Smoothly Expanding / Collapsing Comment Body */}
              <AnimatePresence initial={false}>
                {showBody && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={heightTransition}
                    className="overflow-hidden"
                  >
                    <div className={`px-3 py-2.5 ${isBlurred ? 'blur-sm select-none opacity-65' : ''}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs text-[#9AA499] truncate">
                          <span className="font-medium text-[#DDE3DB]">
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
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-[#A4AEA3] border border-[#2A312B] hover:border-[#D44B4B] hover:text-[#F09A9A] transition-colors shrink-0"
                            title={`Block ${comment.authorHandle}`}
                          >
                            <Ban className="w-3 h-3" />
                            <span>Block</span>
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#C7D0C5] mt-1 leading-relaxed">
                        {comment.body}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {isBlurred && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#0C0E0D]/55 rounded">
                  <button
                    type="button"
                    onClick={() => togglePeek(comment.id)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded bg-[#181C19] border border-[#343E35] text-[#E6EAE4] hover:border-[#95B55E]"
                  >
                    Reveal comment
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  };

  return (
    <div className="flex-1 min-w-0 space-y-4" onClick={closeContextMenu}>
      {/* Platform Switcher & Feed Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#242A25]">
        <div
          role="tablist"
          aria-label="Social platforms"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#141715] border border-[#262C27] self-start"
        >
          {PLATFORMS.map((p) => {
            const isSelected = activePlatform === p.id;
            return (
              <button
                key={p.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => onSelectPlatform(p.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-[#252C26] text-[#F2F5F0] border border-[#3B463C]'
                    : 'text-[#8F9A8E] hover:text-[#DDE3DB] border border-transparent'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-[#747F73] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search feed..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#141715] border border-[#262C27] text-[#E6EAE4] placeholder:text-[#6D776C] focus:border-[#7E9A4E] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setPeekedIds({});
              setSearchQuery('');
              onResetDefaults();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#141715] border border-[#262C27] text-[#B7C1B5] hover:text-[#F2F5F0] hover:border-[#3A443B] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Contextual Instruction Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8D988C]">
        <span>
          Active{' '}
          <span className="font-mono text-[#C7D0C5]">
            {PLATFORMS.find((p) => p.id === activePlatform)?.domain}
          </span>{' '}
          feed · Click Peek, Block, or right-click any item
        </span>
        {removedCount > 0 && (
          <span className="font-mono text-[#95B55E] tabular-nums">
            {removedCount} {removedCount === 1 ? 'item' : 'items'} seamlessly removed
          </span>
        )}
      </div>

      {/* Feed Items with Smooth Height Expand/Collapse Animations */}
      <div className="space-y-3">
        {platformItems.length === 0 && (
          <div className="py-12 px-6 text-center rounded-lg border border-[#242A25] bg-[#131614]">
            <p className="text-sm text-[#C7D0C5]">No feed items match "{searchQuery}".</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-3 px-3 py-1.5 text-xs font-medium rounded-md bg-[#1E241F] border border-[#343F35] text-[#E6EAE4] hover:border-[#7E9A4E]"
            >
              Clear search
            </button>
          </div>
        )}

        <AnimatePresence initial={false}>
          {platformItems.map(({ item, evaluation }) => {
            const isPeeked = Boolean(peekedIds[item.id]);
            const isRemoved = evaluation.blocked && config.displayMode === 'remove';
            const isCollapsedMode =
              evaluation.blocked && config.displayMode === 'collapsed';
            const isBlurMode = evaluation.blocked && config.displayMode === 'blur';
            const showCardBody = !isCollapsedMode || isPeeked;
            const isBlurred = isBlurMode && !isPeeked;
            const commentsOpen = Boolean(expandedComments[item.id]);

            if (isRemoved) {
              return null;
            }

            return (
              <motion.article
                key={item.id}
                layout="position"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0, marginTop: 0, marginBottom: 0 }}
                transition={heightTransition}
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
                className="relative rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden transition-colors hover:border-[#343C35]"
              >
                {/* Smoothly Animated Header Bar for Blocked Items (Collapsed Mode or Peeked Blur Mode) */}
                <AnimatePresence initial={false}>
                  {(isCollapsedMode || (isBlurMode && isPeeked)) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={heightTransition}
                      className="overflow-hidden"
                    >
                      <div
                        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs transition-colors ${
                          isPeeked
                            ? 'bg-[#1D1B14] border-b border-[#3B331E]'
                            : 'bg-[#131614]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {item.thumbnailUrl && !failedThumbIds[item.id] ? (
                            <div className="relative w-14 h-9 rounded border border-[#2C332D] bg-[#0B0D0C] overflow-hidden shrink-0">
                              <img
                                src={item.thumbnailUrl}
                                alt={`${item.thumbnailLabel || 'Blocked media'} thumbnail for ${item.authorName}`}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedThumbIds((prev) => ({ ...prev, [item.id]: true }))
                                }
                                className={`w-full h-full object-cover transition-all duration-200 ${
                                  isPeeked
                                    ? 'opacity-100 filter-none'
                                    : 'opacity-60 grayscale-[35%] blur-[1px]'
                                }`}
                              />
                              <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent"
                              />
                              <span className="absolute bottom-0.5 right-1 font-mono text-[8px] font-semibold text-[#F1F5EF] leading-none">
                                {item.duration || item.thumbnailLabel || 'MEDIA'}
                              </span>
                            </div>
                          ) : isPeeked ? (
                            <Eye className="w-3.5 h-3.5 text-[#EAB348] shrink-0" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-[#8A9589] shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              isPeeked ? 'text-[#EAB348]' : 'text-[#9FA99E]'
                            }`}
                          >
                            {isPeeked ? 'Peeking hidden item' : 'Hidden by ChudBlock'}
                            <span
                              className={`mx-1.5 ${
                                isPeeked ? 'text-[#7A6A3A]' : 'text-[#586257]'
                              }`}
                              aria-hidden="true"
                            >
                              ·
                            </span>
                            <span className={isPeeked ? 'text-[#F3D895]' : 'text-[#D4DCD2]'}>
                              {evaluation.reason}
                            </span>
                          </span>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePeek(item.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-medium transition-colors ${
                              isPeeked
                                ? 'bg-[#2A2517] border border-[#4D4226] text-[#F2D38B] hover:text-white'
                                : 'bg-[#1B201C] border border-[#313A32] text-[#E6EAE4] hover:border-[#7E9A4E]'
                            }`}
                          >
                            {isPeeked ? (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>Re-hide</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>Peek</span>
                              </>
                            )}
                          </button>
                          {evaluation.matchedCreator && (
                            <button
                              type="button"
                              onClick={() => onUnblockCreator(evaluation.matchedCreator!)}
                              className="inline-flex items-center gap-1 text-[#95B55E] hover:text-[#B9DC7D] font-medium transition-colors"
                            >
                              <Undo2 className="w-3 h-3" />
                              <span>Unblock</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Smoothly Expanding / Collapsing Card Body */}
                <AnimatePresence initial={false}>
                  {showCardBody && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={heightTransition}
                      className="overflow-hidden"
                    >
                      <div
                        className={`p-4 transition-[filter,opacity] duration-200 ${
                          isBlurred ? 'blur-md select-none opacity-45' : ''
                        }`}
                      >
                        <div
                          className={
                            item.platform === 'youtube' ||
                            item.platform === 'tiktok' ||
                            Boolean(item.thumbnailUrl)
                              ? 'flex flex-col sm:flex-row gap-4'
                              : 'space-y-2.5'
                          }
                        >
                          {/* Media Thumbnail Frame (Video, Clip, Image, Short) */}
                          {(item.platform === 'youtube' ||
                            item.platform === 'tiktok' ||
                            Boolean(item.thumbnailUrl)) && (
                            <div
                              className={`relative shrink-0 rounded border ${
                                TONE_BG[item.thumbnailTone]
                              } ${
                                item.platform === 'tiktok'
                                  ? 'w-full sm:w-32 h-36 sm:h-44'
                                  : item.platform === 'youtube'
                                    ? 'w-full sm:w-52 aspect-video'
                                    : 'w-full sm:w-44 aspect-video'
                              } overflow-hidden flex flex-col justify-between`}
                            >
                              {item.thumbnailUrl && !failedThumbIds[item.id] ? (
                                <>
                                  <img
                                    src={item.thumbnailUrl}
                                    alt={`${item.thumbnailLabel || 'Media'} thumbnail for ${item.authorName}`}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedThumbIds((prev) => ({
                                        ...prev,
                                        [item.id]: true,
                                      }))
                                    }
                                    className="absolute inset-0 w-full h-full object-cover"
                                  />
                                  <div
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/35"
                                  />
                                  <div className="relative z-10 p-2 flex items-center justify-between text-[10px] font-mono text-[#E6EAE4]">
                                    <span className="bg-[#0C0E0D]/80 px-1.5 py-0.5 rounded border border-white/10">
                                      {item.thumbnailLabel || 'MEDIA'}
                                    </span>
                                    {item.duration && (
                                      <span className="tabular-nums text-[#F1F5EF] bg-[#0C0E0D]/85 px-1.5 py-0.5 rounded">
                                        {item.duration}
                                      </span>
                                    )}
                                  </div>
                                  {item.thumbnailCaption && (
                                    <div className="relative z-10 px-2 pb-2 text-[10px] font-medium tracking-wide text-[#E6EAE4]/90 leading-snug line-clamp-2">
                                      {item.thumbnailCaption}
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="p-3 h-full flex flex-col justify-between">
                                  <div className="flex items-center justify-between text-[10px] font-mono text-[#A6B0A5]">
                                    <span>{item.thumbnailLabel || 'VIDEO'}</span>
                                    {item.duration && (
                                      <span className="tabular-nums text-[#E6EAE4] bg-[#0C0E0D]/80 px-1.5 py-0.5 rounded">
                                        {item.duration}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-semibold tracking-wide text-[#E6EAE4]/90 leading-snug">
                                    {item.thumbnailCaption}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Card Body */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-3">
                              <div className="text-xs text-[#8E998D] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
                                {item.subreddit && (
                                  <>
                                    <span className="font-semibold text-[#D6DED4]">
                                      {item.subreddit}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                  </>
                                )}
                                <span className="font-medium text-[#E0E6DE]">
                                  {item.authorName}
                                </span>
                                {item.verified && (
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 text-[#7E9A4E] inline shrink-0"
                                    aria-label="Verified"
                                  />
                                )}
                                <span className="font-mono text-[11px] text-[#838E82]">
                                  {item.authorHandle}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{item.timestamp}</span>
                              </div>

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
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-[#B3BDB1] bg-[#1A1E1B] border border-[#2D352E] hover:border-[#D44B4B] hover:text-[#F4A1A1] transition-colors whitespace-nowrap shrink-0"
                                  title={`One-click block ${item.authorHandle}`}
                                >
                                  <Ban className="w-3 h-3" />
                                  <span>Block</span>
                                </button>
                              )}
                            </div>

                            <h3 className="text-[15px] font-semibold text-[#F1F5EF] leading-snug mt-1.5">
                              {item.title}
                            </h3>

                            {item.body && (
                              <p className="text-xs text-[#AEB8AC] mt-1.5 leading-relaxed">
                                {item.body}
                              </p>
                            )}

                            {/* Context Shield Explanation Line */}
                            {evaluation.sparedByContext && (
                              <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#95B55E]">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Context Shield spared this post (matched{' '}
                                  <span className="font-mono">
                                    "{evaluation.matchedKeywords[0]}"
                                  </span>{' '}
                                  but detected{' '}
                                  <span className="font-mono">
                                    {evaluation.exemptionSignals.slice(0, 2).join(', ')}
                                  </span>
                                  )
                                </span>
                              </div>
                            )}

                            {/* Metrics & Comments Toggle */}
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#7E897D]">
                              <span className="tabular-nums">{item.metrics}</span>
                              {item.comments.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => toggleComments(item.id)}
                                  className="inline-flex items-center gap-1.5 text-[#A7B2A6] hover:text-[#EEF2EC] font-medium transition-colors"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  <span>
                                    {commentsOpen ? 'Hide' : 'Show'} {item.comments.length}{' '}
                                    {item.comments.length === 1 ? 'reply' : 'replies'}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Smoothly Collapsible Comment Thread */}
                        <AnimatePresence initial={false}>
                          {commentsOpen && item.comments.length > 0 && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={heightTransition}
                              className="overflow-hidden"
                            >
                              <div className="mt-3.5 pt-3 border-t border-[#222823] space-y-2">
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
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0C0E0D]/55 px-4 text-center">
                          <div className="text-xs font-medium text-[#E6EAE4]">
                            Hidden by ChudBlock · {evaluation.reason}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => togglePeek(item.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#191E1A] border border-[#3A453B] text-xs font-medium text-[#EEF2EC] hover:border-[#95B55E]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Reveal card</span>
                            </button>
                            {evaluation.matchedCreator && (
                              <button
                                type="button"
                                onClick={() => onUnblockCreator(evaluation.matchedCreator!)}
                                className="px-3 py-1.5 rounded-md bg-[#141715] border border-[#2C332D] text-xs font-medium text-[#95B55E] hover:border-[#95B55E]"
                              >
                                Unblock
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

      {/* Realistic Browser Right-Click Context Menu */}
      {contextMenu.visible && (
        <div
          role="menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="fixed z-50 w-64 rounded-lg border border-[#343E35] bg-[#161A17] py-1.5 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 border-b border-[#252C26] text-[11px] text-[#8E998D] truncate">
            ChudBlock · {contextMenu.authorHandle}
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
            className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-[#F1F5EF] hover:bg-[#232A24] transition-colors"
          >
            <Ban className="w-3.5 h-3.5 text-[#D44B4B] shrink-0" />
            <span className="truncate">Block {contextMenu.authorHandle}</span>
          </button>

          {contextMenu.suggestedKeyword && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onAddKeyword(contextMenu.suggestedKeyword!);
                closeContextMenu();
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-[#D5DDD3] hover:bg-[#232A24] transition-colors"
            >
              <EyeOff className="w-3.5 h-3.5 text-[#D99B26] shrink-0" />
              <span className="truncate">
                Mute "{contextMenu.suggestedKeyword}"
              </span>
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
            className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs text-[#AEB8AC] hover:bg-[#232A24] transition-colors"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" />
            <span>Copy creator handle</span>
          </button>
        </div>
      )}
    </div>
  );
};
