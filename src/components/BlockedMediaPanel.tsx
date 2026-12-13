import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Film, Image as ImageIcon, Play, Undo2 } from 'lucide-react';
import { FeedItem, MatchEvaluation, Platform } from '../types/chudblock';

export interface BlockedMediaEntry {
  item: FeedItem;
  evaluation: MatchEvaluation;
}

interface BlockedMediaPanelProps {
  blockedEntries: BlockedMediaEntry[];
  activePlatform: Platform;
  onSelectPlatform: (platform: Platform) => void;
  onUnblockCreator: (handle: string) => void;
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
  onSelectPlatform,
  onUnblockCreator,
}) => {
  const [scope, setScope] = useState<'all' | 'tab'>('all');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const visibleEntries = useMemo(() => {
    if (scope === 'tab') {
      return blockedEntries.filter((entry) => entry.item.platform === activePlatform);
    }
    return blockedEntries;
  }, [blockedEntries, scope, activePlatform]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderMediaIcon = (mediaType?: FeedItem['mediaType']) => {
    if (mediaType === 'image') return <ImageIcon className="w-3 h-3 shrink-0" />;
    if (mediaType === 'clip' || mediaType === 'short') return <Film className="w-3 h-3 shrink-0" />;
    return <Play className="w-3 h-3 shrink-0" />;
  };

  return (
    <section
      aria-label="Blocked videos, images, and clips"
      className="rounded-lg border border-[#262C27] bg-[#141715] overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-[#242A25] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#F1F5EF]">
            Blocked Videos, Images & Clips
          </h2>
          <p className="text-xs text-[#8D988C] mt-0.5 tabular-nums">
            {visibleEntries.length}{' '}
            {visibleEntries.length === 1 ? 'media item' : 'media items'} currently filtered locally · Click any thumbnail to reveal or jump to its feed
          </p>
        </div>

        <div className="inline-flex items-center p-0.5 rounded bg-[#0C0E0D] border border-[#242A25] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              scope === 'all'
                ? 'bg-[#232A24] text-[#F1F5EF]'
                : 'text-[#8E998D] hover:text-[#DDE3DB]'
            }`}
          >
            All Platforms ({blockedEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('tab')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              scope === 'tab'
                ? 'bg-[#232A24] text-[#F1F5EF]'
                : 'text-[#8E998D] hover:text-[#DDE3DB]'
            }`}
          >
            {PLATFORM_NAMES[activePlatform]} Only
          </button>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-[#8D988C]">
          No videos, images, or clips are currently blocked in this view.
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleEntries.map(({ item, evaluation }) => {
            const isRevealed = Boolean(revealedIds[item.id]);
            const mediaLabel = item.mediaType ? MEDIA_LABELS[item.mediaType] : 'Post';
            const imgBroken = Boolean(failedImages[item.id]);

            return (
              <div
                key={item.id}
                className="rounded-md border border-[#242A25] bg-[#101311] overflow-hidden flex flex-col"
              >
                {/* Thumbnail Frame */}
                <div className="relative aspect-video bg-[#0B0D0C] overflow-hidden border-b border-[#222823]">
                  {item.thumbnailUrl && !imgBroken ? (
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
                          : 'opacity-55 grayscale-[40%] blur-[2px] scale-[1.02]'
                      }`}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#7E897D] px-4 text-center">
                      {renderMediaIcon(item.mediaType)}
                      <span className="text-[11px] font-mono uppercase tracking-wider">
                        {mediaLabel}
                      </span>
                    </div>
                  )}

                  {/* Measured Contrast Scrim */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 transition-opacity duration-200 ${
                      isRevealed
                        ? 'bg-gradient-to-t from-black/75 via-black/15 to-transparent'
                        : 'bg-gradient-to-t from-black/85 via-black/45 to-black/30'
                    }`}
                  />

                  {/* Top-Left Platform & Media Type Text */}
                  <div className="absolute top-2 left-2.5 flex items-center gap-1.5 text-[10px] font-mono text-[#E6EAE4] bg-[#0C0E0D]/80 border border-white/10 px-1.5 py-0.5 rounded">
                    {renderMediaIcon(item.mediaType)}
                    <span>{PLATFORM_NAMES[item.platform]}</span>
                    <span className="text-[#7E897D]" aria-hidden="true">·</span>
                    <span>{mediaLabel}</span>
                  </div>

                  {/* Bottom-Right Duration or Redacted Indicator */}
                  <div className="absolute bottom-2 right-2.5 flex items-center gap-1.5">
                    {item.duration && (
                      <span className="font-mono tabular-nums text-[10px] text-[#F1F5EF] bg-[#0C0E0D]/85 px-1.5 py-0.5 rounded">
                        {item.duration}
                      </span>
                    )}
                  </div>

                  {/* Subtle Bottom-Left Reveal Toggle on Thumbnail */}
                  <button
                    type="button"
                    onClick={() => toggleReveal(item.id)}
                    className="absolute bottom-2 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-[#141715]/90 border border-[#343E35] text-[#E6EAE4] hover:border-[#95B55E] transition-colors"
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
                  </button>
                </div>

                {/* Metadata & Actions */}
                <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <div className="text-[11px] text-[#8E998D] flex items-center gap-1.5 truncate">
                      <span className="font-medium text-[#D8E0D7] truncate">
                        {item.authorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono truncate">{item.authorHandle}</span>
                    </div>
                    <div className="text-xs font-medium text-[#EEF2EC] leading-snug line-clamp-2">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[#D99B26] truncate">
                      {evaluation.reason}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#1E241F] flex items-center justify-between gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => onSelectPlatform(item.platform)}
                      className="text-[#9FA99E] hover:text-white transition-colors font-medium"
                    >
                      View in {PLATFORM_NAMES[item.platform]}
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
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
