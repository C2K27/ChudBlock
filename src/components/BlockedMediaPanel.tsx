import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Link2,
  Play,
  ShieldCheck,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { FILTER_CATEGORY_META } from '../data/starterData';
import {
  FeedItem,
  FilterCategoryKey,
  MatchEvaluation,
  Platform,
} from '../types/chudblock';
import { buildFeedItemFromUrl } from '../utils/urlMetadata';
import { SegmentedControl, TACTICAL_EASE } from './MotionControls';

export interface BlockedMediaEntry {
  item: FeedItem;
  evaluation: MatchEvaluation;
}

interface BlockedMediaPanelProps {
  blockedEntries: BlockedMediaEntry[];
  activePlatform: Platform;
  onOpenInFeed: (platform: Platform) => void;
  onUnblockCreator: (handle: string) => void;
  onAllowChannel: (handle: string, displayName: string, platform: Platform) => void;
  onAddCustomItem: (item: FeedItem) => void;
  onRemoveCustomItem: (id: string) => void;
  onNotify: (message: string) => void;
}

const PLATFORM_NAMES: Record<Platform, string> = {
  youtube: 'YouTube',
  x: 'X',
  reddit: 'Reddit',
  tiktok: 'TikTok',
};

const MEDIA_LABELS: Record<NonNullable<FeedItem['mediaType']>, string> = {
  video: 'Video',
  image: 'Image',
  clip: 'Clip',
  short: 'Short',
};

export const BlockedMediaPanel: React.FC<BlockedMediaPanelProps> = ({
  blockedEntries,
  activePlatform,
  onOpenInFeed,
  onUnblockCreator,
  onAllowChannel,
  onAddCustomItem,
  onRemoveCustomItem,
  onNotify,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [scope, setScope] = useState<'all' | 'tab'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FilterCategoryKey>('all');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [playingIds, setPlayingIds] = useState<Record<string, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const [urlBarOpen, setUrlBarOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const visibleEntries = useMemo(() => {
    return blockedEntries.filter((entry) => {
      if (scope === 'tab' && entry.item.platform !== activePlatform) return false;
      if (categoryFilter !== 'all' && entry.evaluation.matchedCategory !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [blockedEntries, scope, activePlatform, categoryFilter]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = !prev[id];
      if (!next) {
        setPlayingIds((p) => ({ ...p, [id]: false }));
      }
      return { ...prev, [id]: next };
    });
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
        onNotify('Link added. If matched by your rules, it appears in Blocked Media.');
      } else {
        setUrlError(result.error);
      }
    } finally {
      setUrlBusy(false);
    }
  };

  const renderMediaIcon = (mediaType?: FeedItem['mediaType']) => {
    if (mediaType === 'image') return <ImageIcon className="w-4 h-4 shrink-0" />;
    if (mediaType === 'clip' || mediaType === 'short') return <Film className="w-4 h-4 shrink-0" />;
    return <Play className="w-4 h-4 shrink-0" />;
  };

  return (
    <section aria-label="Blocked media" className="space-y-6 w-full max-w-full min-w-0">
      <div className="pb-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-white tracking-tight">
            Blocked Media
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
            {visibleEntries.length}{' '}
            {visibleEntries.length === 1 ? 'item' : 'items'} filtered
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto max-w-full">
          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'all' | FilterCategoryKey)
            }
            aria-label="Filter blocked media by category"
            className="px-2.5 py-1.5 text-xs rounded-md bg-[#111113] border border-white/[0.08] text-zinc-200 focus:border-white/25 focus:outline-none transition-colors"
          >
            <option value="all">All categories</option>
            {FILTER_CATEGORY_META.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.label}
              </option>
            ))}
          </select>

          <SegmentedControl
            layoutId="blocked-media-scope"
            ariaLabel="Blocked media platform scope"
            options={[
              { id: 'all', label: 'All sites', count: blockedEntries.length },
              { id: 'tab', label: PLATFORM_NAMES[activePlatform] },
            ]}
            value={scope}
            onChange={setScope}
          />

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
        </div>
      </div>

      {/* Collapsible Live URL Tester */}
      <AnimatePresence initial={false}>
        {urlBarOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.2, ease: TACTICAL_EASE }}
            className="overflow-hidden"
          >
            <form
              onSubmit={handleTestUrlSubmit}
              className="p-3.5 rounded-lg border border-white/[0.08] bg-[#111113] space-y-2 max-w-2xl"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                <span>Paste any YouTube, X, Reddit, or TikTok link to inspect its real thumbnail and video</span>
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
                  {urlBusy ? 'Loading...' : 'Add link'}
                </motion.button>
              </div>
              {urlError && <div className="text-xs text-rose-400">{urlError}</div>}
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {visibleEntries.length === 0 ? (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: TACTICAL_EASE }}
          className="py-16 text-center space-y-3"
        >
          <p className="text-sm text-zinc-400">No blocked media in this view.</p>
          {(scope !== 'all' || categoryFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setCategoryFilter('all');
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-md border border-white/[0.12] text-zinc-200 hover:border-white/30 transition-colors"
            >
              Reset filters
            </button>
          )}
        </motion.div>
      ) : (
        <LayoutGroup id="blocked-media-grid">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-7">
            <AnimatePresence mode="popLayout" initial={false}>
              {visibleEntries.map(({ item, evaluation }, index) => {
                const isRevealed = Boolean(revealedIds[item.id]);
                const isPlaying = Boolean(playingIds[item.id]);
                const mediaLabel = item.mediaType ? MEDIA_LABELS[item.mediaType] : 'Post';
                const imgBroken = Boolean(failedImages[item.id]);
                const hasRealThumb = Boolean(item.thumbnailUrl && !imgBroken);

                return (
                  <motion.article
                    key={item.id}
                    layout="position"
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.01 : 0.18,
                      delay: prefersReducedMotion ? 0 : Math.min(index * 0.018, 0.09),
                      ease: TACTICAL_EASE,
                    }}
                    className="flex flex-col gap-2.5 min-w-0"
                  >
                    {/* Authentic Media Frame: Real Embed / Real Thumbnail / Honest Native Preview */}
                    <div className="relative aspect-video rounded-lg bg-[#111113] overflow-hidden border border-white/[0.08]">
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
                            alt={`${mediaLabel} thumbnail for ${item.authorName}`}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className={`w-full h-full object-cover transition-all duration-200 ${
                              isRevealed
                                ? 'opacity-100 scale-100 filter-none'
                                : 'opacity-40 grayscale-[50%] blur-[3px] scale-[1.02]'
                            }`}
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent"
                          />
                        </>
                      ) : (
                        <div className="w-full h-full p-4 flex flex-col justify-between bg-[#111113]">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                            <span className="inline-flex items-center gap-1.5 text-zinc-400">
                              {renderMediaIcon(item.mediaType)}
                              <span>{PLATFORM_NAMES[item.platform]} · {mediaLabel}</span>
                            </span>
                            {item.duration && (
                              <span className="tabular-nums text-zinc-400">
                                {item.duration}
                              </span>
                            )}
                          </div>

                          <div
                            className={`transition-opacity duration-200 ${
                              isRevealed ? 'opacity-100' : 'opacity-55'
                            }`}
                          >
                            <div className="font-mono text-xs text-zinc-300 truncate">
                              {item.authorHandle}
                            </div>
                            <div className="text-[11px] text-zinc-500 mt-1 line-clamp-2 leading-relaxed">
                              {isRevealed
                                ? item.title
                                : 'Preview muted until inspected'}
                            </div>
                          </div>

                          <div className="h-5" aria-hidden="true" />
                        </div>
                      )}

                      {!isPlaying && item.duration && hasRealThumb && (
                        <span className="absolute bottom-2 right-2 font-mono tabular-nums text-[10px] text-zinc-100 bg-black/80 px-1.5 py-0.5 rounded">
                          {item.duration}
                        </span>
                      )}

                      {!isPlaying && (
                        <div className="absolute bottom-2 left-2 flex items-center gap-1.5">
                          <motion.button
                            type="button"
                            whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                            transition={{ duration: 0.08 }}
                            onClick={() => toggleReveal(item.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#09090B]/90 border border-white/[0.14] text-zinc-100 hover:border-white/30 transition-colors"
                          >
                            {isRevealed ? (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>Dim</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3 h-3" />
                                <span>Inspect</span>
                              </>
                            )}
                          </motion.button>

                          {isRevealed && item.videoId && (
                            <motion.button
                              type="button"
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                              onClick={() =>
                                setPlayingIds((prev) => ({ ...prev, [item.id]: true }))
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-zinc-100 text-zinc-950 hover:bg-white transition-colors"
                            >
                              <Play className="w-3 h-3 fill-zinc-950" />
                              <span>Play video</span>
                            </motion.button>
                          )}

                          {isRevealed && !item.videoId && item.sourceUrl && (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#18181B]/95 border border-white/[0.14] text-zinc-200 hover:text-white transition-colors"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Source</span>
                            </a>
                          )}
                        </div>
                      )}

                      {isPlaying && (
                        <button
                          type="button"
                          onClick={() =>
                            setPlayingIds((prev) => ({ ...prev, [item.id]: false }))
                          }
                          className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-black/85 border border-white/20 text-zinc-100 hover:bg-black transition-colors"
                        >
                          <Square className="w-2.5 h-2.5 fill-zinc-100" />
                          <span>Close</span>
                        </button>
                      )}
                    </div>

                    {/* Clean Metadata */}
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="text-[11px] text-zinc-500 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 truncate min-w-0">
                          <span>{PLATFORM_NAMES[item.platform]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-zinc-300 truncate">
                            {item.authorName}
                          </span>
                        </div>
                        {item.custom && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustomItem(item.id)}
                            className="text-zinc-500 hover:text-rose-400 transition-colors shrink-0"
                            aria-label="Remove tested link"
                            title="Remove tested link"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="text-xs font-medium text-zinc-100 leading-snug line-clamp-2 break-words">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-amber-400/90 truncate">
                        {evaluation.reason}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenInFeed(item.platform)}
                          className="inline-flex items-center gap-1 text-zinc-400 hover:text-white transition-colors truncate"
                        >
                          <span>Open in {PLATFORM_NAMES[item.platform]}</span>
                          <ArrowUpRight className="w-3 h-3 shrink-0" />
                        </button>
                      </div>

                      {evaluation.matchedCreator ? (
                        <button
                          type="button"
                          onClick={() => onUnblockCreator(evaluation.matchedCreator!)}
                          className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition-colors shrink-0"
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
                          className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-medium transition-colors shrink-0"
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>Allow</span>
                        </button>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        </LayoutGroup>
      )}
    </section>
  );
};
