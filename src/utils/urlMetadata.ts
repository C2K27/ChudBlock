import { FeedItem, Platform } from '../types/chudblock';

export function extractYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (
        (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') &&
        parts[1] &&
        /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function detectPlatformFromUrl(parsed: URL): Platform | null {
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    return 'youtube';
  }
  if (host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com') {
    return 'x';
  }
  if (host === 'reddit.com' || host === 'old.reddit.com') {
    return 'reddit';
  }
  if (host === 'tiktok.com' || host === 'm.tiktok.com' || host === 'vm.tiktok.com') {
    return 'tiktok';
  }
  return null;
}

function deriveHandleFromAuthor(
  authorName: string,
  authorUrl: string | undefined,
  platform: Platform
): string {
  if (authorUrl) {
    try {
      const u = new URL(authorUrl);
      const segments = u.pathname.split('/').filter(Boolean);
      const atSeg = segments.find((s) => s.startsWith('@'));
      if (atSeg) return atSeg.toLowerCase();
      if (platform === 'reddit' && segments[0] === 'user' && segments[1]) {
        return `u/${segments[1].toLowerCase()}`;
      }
    } catch {
      // Fallback below
    }
  }

  const slug = authorName.toLowerCase().replace(/[^a-z0-9_]/g, '');
  if (!slug) return platform === 'reddit' ? 'u/unknown' : '@unknown';
  return platform === 'reddit' ? `u/${slug}` : `@${slug}`;
}

export async function buildFeedItemFromUrl(
  rawInput: string
): Promise<{ ok: true; item: FeedItem } | { ok: false; error: string }> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste a YouTube, X, Reddit, or TikTok link.' };
  }

  const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(normalizedUrl);
  } catch {
    return { ok: false, error: 'Enter a valid URL.' };
  }

  const platform = detectPlatformFromUrl(parsed);
  if (!platform) {
    return {
      ok: false,
      error: 'Supported links: YouTube, X, Reddit, and TikTok.',
    };
  }

  const videoId = platform === 'youtube' ? extractYouTubeVideoId(normalizedUrl) : null;
  let title = '';
  let authorName = '';
  let authorUrl: string | undefined;
  let thumbnailUrl = videoId
    ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    : undefined;

  // Attempt live public oEmbed lookup to retrieve actual content title, channel, and thumbnail
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://noembed.com/embed?url=${encodeURIComponent(normalizedUrl)}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        author_url?: string;
        thumbnail_url?: string;
        error?: string;
      };
      if (!data.error) {
        if (data.title) title = data.title;
        if (data.author_name) authorName = data.author_name;
        if (data.author_url) authorUrl = data.author_url;
        if (data.thumbnail_url) thumbnailUrl = data.thumbnail_url;
      }
    }
  } catch {
    // Keep extracted URL metadata cleanly when oEmbed is unavailable
  }

  const parts = parsed.pathname.split('/').filter(Boolean);
  let subreddit: string | undefined;
  let authorHandle = '';

  if (platform === 'x') {
    const handleSeg = parts[0] && parts[0] !== 'i' ? parts[0] : 'unknown';
    authorHandle = `@${handleSeg.replace(/^@/, '')}`;
    if (!authorName) authorName = handleSeg.replace(/^@/, '');
    if (!title) title = `Post from ${authorHandle}`;
  } else if (platform === 'reddit') {
    if (parts[0] === 'r' && parts[1]) {
      subreddit = `r/${parts[1]}`;
    }
    const slugTitle = parts[4]
      ? decodeURIComponent(parts[4]).replace(/_/g, ' ')
      : '';
    if (!title) title = slugTitle || `Post in ${subreddit || 'Reddit'}`;
    if (!authorName) authorName = subreddit || 'Reddit user';
    authorHandle = deriveHandleFromAuthor(authorName, authorUrl, 'reddit');
  } else if (platform === 'tiktok') {
    const handleSeg = parts.find((p) => p.startsWith('@'));
    authorHandle = handleSeg || deriveHandleFromAuthor(authorName || 'creator', authorUrl, 'tiktok');
    if (!authorName) authorName = authorHandle.replace(/^@/, '');
    if (!title) title = `TikTok clip from ${authorHandle}`;
  } else {
    if (!authorName) authorName = 'YouTube Channel';
    authorHandle = deriveHandleFromAuthor(authorName, authorUrl, 'youtube');
    if (!title) title = videoId ? `YouTube Video (${videoId})` : 'YouTube Link';
  }

  const isShort =
    platform === 'tiktok' ||
    (platform === 'youtube' && parsed.pathname.includes('/shorts/'));

  const item: FeedItem = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    platform,
    authorName,
    authorHandle,
    subreddit,
    title,
    thumbnailUrl,
    videoId: videoId || undefined,
    sourceUrl: normalizedUrl,
    custom: true,
    mediaType: isShort ? 'short' : platform === 'youtube' ? 'video' : 'clip',
    thumbnailTone: 'slate',
    timestamp: 'Just now',
    metrics: 'Added from URL',
    comments: [],
  };

  return { ok: true, item };
}
