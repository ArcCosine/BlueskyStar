import type {
  PostCategory,
  PostMedia,
  RankingExclusionSummary,
  RankingPost,
  RankingSnapshot,
} from '../../src/types/ranking';
import type { BskyAspectRatio, BskyEmbedView, BskyPostView } from './bsky';
import { classifyPost } from './classify';

export interface OptOutConfig {
  dids: string[];
  handles: string[];
}

export interface RawCandidate {
  post: BskyPostView;
  sourceFeed: string;
  categoryHint: PostCategory | null;
}

// Hard-exclude policy/safety/spam labels from appearing in rankings at all.
// Sensitive media labels (porn, sexual, sexual-figurative, nudity, graphic-media, suggestive, spoiler)
// are retained in `post.labels` so the frontend blurs the media with a warning overlay.
const HARD_EXCLUDE_LABELS = new Set([
  'gore',
  'spam',
  'intolerant',
  'self-harm',
  'illicit',
  'misleading',
  '!hide',
  '!takedown',
  '!no-unauthenticated',
]);

const SENSITIVE_TEXT_PATTERNS: RegExp[] = [
  /(?:^|[^a-z0-9])r-?18g?(?:$|[^a-z0-9])/i,
  /(?:^|[^a-z0-9])nsfw(?:$|[^a-z0-9])/i,
  /閲覧注意/,
  /センシティブ/,
  /微エロ/,
  /エロ絵/,
  /逆バニー/,
];

const AVATAR_TONES = [
  'bg-slate-800 text-white',
  'bg-stone-700 text-white',
  'bg-sky-900 text-white',
  'bg-emerald-800 text-white',
  'bg-indigo-900 text-white',
  'bg-teal-900 text-white',
  'bg-amber-900 text-white',
  'bg-zinc-700 text-white',
  'bg-[#0B5FD9] text-white',
];

const HIRAGANA_KATAKANA_RE = /[\u3040-\u309F\u30A0-\u30FF]/;
const CJK_RE = /[\u4E00-\u9FFF]/;
const LATIN_LETTERS_RE = /[A-Za-z]/g;

export function formatIsoJST(date: Date): string {
  const jstMs = date.getTime() + 9 * 60 * 60 * 1000;
  const d = new Date(jstMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+09:00`;
}

export function formatDateKeyJST(date: Date): string {
  return formatIsoJST(date).slice(0, 10);
}

export function formatDateLabelJP(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function pickAvatarTone(did: string): string {
  return AVATAR_TONES[hashString(did) % AVATAR_TONES.length];
}

function extractInitials(displayName: string | undefined, handle: string): string {
  const source = (displayName ?? '').trim() || handle.trim();
  const firstChar = Array.from(source)[0];
  return firstChar ? firstChar.toUpperCase() : '?';
}

function buildPostUrl(handle: string, uri: string): string {
  const parts = uri.split('/');
  const rkey = parts[parts.length - 1] ?? '';
  return `https://bsky.app/profile/${handle}/post/${rkey}`;
}

function resolveAspectRatio(ratio?: BskyAspectRatio): '16/9' | '4/3' {
  if (ratio?.width && ratio?.height && ratio.height > 0) {
    return ratio.width / ratio.height >= 1.5 ? '16/9' : '4/3';
  }
  return '4/3';
}

export function extractMedia(embed?: BskyEmbedView): PostMedia | undefined {
  if (!embed) return undefined;

  if (embed.$type === 'app.bsky.embed.images#view' && Array.isArray(embed.images) && embed.images.length > 0) {
    const first = embed.images[0];
    const url = first.thumb || first.fullsize;
    if (!url) return undefined;
    return {
      type: 'image',
      url,
      alt: (first.alt ?? '').trim() || '添付画像',
      aspectRatio: resolveAspectRatio(first.aspectRatio),
      ...(embed.images.length > 1 ? { imageCount: embed.images.length } : {}),
    };
  }

  if (embed.$type === 'app.bsky.embed.video#view' && embed.thumbnail) {
    return {
      type: 'video',
      url: embed.thumbnail,
      alt: (embed.alt ?? '').trim() || '動画サムネイル',
      aspectRatio: resolveAspectRatio(embed.aspectRatio),
    };
  }

  if (embed.$type === 'app.bsky.embed.recordWithMedia#view' && embed.media) {
    return extractMedia(embed.media);
  }

  return undefined;
}

function hasSensitiveTextHint(post: BskyPostView): boolean {
  const parts: string[] = [post.record.text ?? ''];
  for (const facet of post.record.facets ?? []) {
    for (const feature of facet.features ?? []) {
      if (feature.$type === 'app.bsky.richtext.facet#tag' && feature.tag) {
        parts.push(feature.tag);
      }
    }
  }
  const combined = parts.join(' ');
  return SENSITIVE_TEXT_PATTERNS.some((re) => re.test(combined));
}

function collectLabels(post: BskyPostView, hasMedia: boolean): { excluded: boolean; visibleLabels: string[] } {
  const activeLabels = new Set<string>();

  for (const label of [...(post.labels ?? []), ...(post.author.labels ?? [])]) {
    if (!label?.val) continue;
    if (label.neg) {
      activeLabels.delete(label.val.toLowerCase());
    } else {
      activeLabels.add(label.val.toLowerCase());
    }
  }

  for (const selfLabel of post.record.labels?.values ?? []) {
    if (selfLabel?.val) {
      activeLabels.add(selfLabel.val.toLowerCase());
    }
  }

  for (const val of activeLabels) {
    if (HARD_EXCLUDE_LABELS.has(val)) {
      return { excluded: true, visibleLabels: [] };
    }
  }

  const visibleLabels = Array.from(activeLabels).filter((val) => !val.startsWith('!'));
  if (hasMedia && visibleLabels.length === 0 && hasSensitiveTextHint(post)) {
    visibleLabels.push('sensitive-content');
  }
  return { excluded: false, visibleLabels };
}

function isJapanesePost(post: BskyPostView, hasMedia: boolean): boolean {
  const text = (post.record.text ?? '').trim();
  const langs = (post.record.langs ?? []).map((l) => l.toLowerCase());
  const hasJaLang = langs.some((l) => l === 'ja' || l.startsWith('ja-'));
  const hasKana = HIRAGANA_KATAKANA_RE.test(text);
  const hasCjk = CJK_RE.test(text);

  if (hasKana) {
    return true;
  }

  if (hasJaLang) {
    if (hasCjk || hasMedia) {
      const latinCount = (text.match(LATIN_LETTERS_RE) ?? []).length;
      if (latinCount > 40 && !hasCjk) {
        return false;
      }
      return true;
    }
    return false;
  }

  return false;
}

function getEffectiveCreatedAtMs(post: BskyPostView, nowMs: number): number | null {
  const createdMs = Date.parse(post.record.createdAt ?? '');
  const indexedMs = Date.parse(post.indexedAt ?? '');

  if (Number.isNaN(createdMs) && Number.isNaN(indexedMs)) {
    return null;
  }

  // Guard against spoofed future createdAt timestamps
  if (!Number.isNaN(createdMs) && createdMs <= nowMs + 10 * 60 * 1000) {
    return createdMs;
  }
  return Number.isNaN(indexedMs) ? null : indexedMs;
}

export interface BuildSnapshotOptions {
  dateKey: string;
  generatedAt: Date;
  windowStart: Date;
  windowEnd: Date;
  sourceFeeds: string[];
  candidates: RawCandidate[];
  optOut: OptOutConfig;
  previousRankMap: Map<string, number>;
  maxPosts: number;
  maxPostsPerAuthor: number;
}

export function buildRankingSnapshot(options: BuildSnapshotOptions): RankingSnapshot {
  const {
    dateKey,
    generatedAt,
    windowStart,
    windowEnd,
    sourceFeeds,
    candidates,
    optOut,
    previousRankMap,
    maxPosts,
    maxPostsPerAuthor,
  } = options;

  const optOutDids = new Set(optOut.dids.map((d) => d.toLowerCase()));
  const optOutHandles = new Set(optOut.handles.map((h) => h.toLowerCase()));

  const windowStartMs = windowStart.getTime();
  const windowEndMs = windowEnd.getTime();

  const exclusions: RankingExclusionSummary = {
    totalScanned: candidates.length,
    excludedByLabel: 0,
    excludedByLang: 0,
    excludedByDuplicate: 0,
    excludedByOptOut: 0,
  };

  // Deduplicate by URI first (keeping highest observed likeCount)
  const deduped = new Map<string, RawCandidate>();
  for (const cand of candidates) {
    const uri = cand.post?.uri;
    if (!uri) continue;
    const existing = deduped.get(uri);
    if (existing) {
      exclusions.excludedByDuplicate += 1;
      const existingLikes = existing.post.likeCount ?? 0;
      const nextLikes = cand.post.likeCount ?? 0;
      if (nextLikes > existingLikes || (!existing.categoryHint && cand.categoryHint)) {
        deduped.set(uri, {
          post: nextLikes >= existingLikes ? cand.post : existing.post,
          sourceFeed: existing.sourceFeed,
          categoryHint: existing.categoryHint ?? cand.categoryHint,
        });
      }
    } else {
      deduped.set(uri, cand);
    }
  }

  const eligible: Array<{
    cand: RawCandidate;
    media?: PostMedia;
    visibleLabels: string[];
    createdMs: number;
  }> = [];

  for (const cand of deduped.values()) {
    const { post } = cand;

    // 1. Opt-out check
    if (
      optOutDids.has(post.author.did.toLowerCase()) ||
      optOutHandles.has(post.author.handle.toLowerCase())
    ) {
      exclusions.excludedByOptOut += 1;
      continue;
    }

    // 2. Media + Moderation label check
    const media = extractMedia(post.embed);
    const labelCheck = collectLabels(post, Boolean(media));
    if (labelCheck.excluded) {
      exclusions.excludedByLabel += 1;
      continue;
    }

    // 3. Window check
    const createdMs = getEffectiveCreatedAtMs(post, windowEndMs);
    if (createdMs === null || createdMs < windowStartMs || createdMs > windowEndMs) {
      continue;
    }

    // 4. Language check
    if (!isJapanesePost(post, Boolean(media))) {
      exclusions.excludedByLang += 1;
      continue;
    }

    // Skip completely empty posts with no text and no media
    const trimmedText = (post.record.text ?? '').trim();
    if (!trimmedText && !media) {
      continue;
    }

    eligible.push({
      cand,
      media,
      visibleLabels: labelCheck.visibleLabels,
      createdMs,
    });
  }

  // Sort strictly by likeCount descending, tie-break by repostCount desc then createdAt desc
  eligible.sort((a, b) => {
    const likeDiff = (b.cand.post.likeCount ?? 0) - (a.cand.post.likeCount ?? 0);
    if (likeDiff !== 0) return likeDiff;
    const repostDiff = (b.cand.post.repostCount ?? 0) - (a.cand.post.repostCount ?? 0);
    if (repostDiff !== 0) return repostDiff;
    return b.createdMs - a.createdMs;
  });

  // Apply per-author cap and take top N
  const authorCounts = new Map<string, number>();
  const posts: RankingPost[] = [];

  for (const item of eligible) {
    if (posts.length >= maxPosts) break;
    const { post, sourceFeed, categoryHint } = item.cand;
    const count = authorCounts.get(post.author.did) ?? 0;
    if (count >= maxPostsPerAuthor) {
      continue;
    }
    authorCounts.set(post.author.did, count + 1);

    const rank = posts.length + 1;
    const prevRank = previousRankMap.get(post.uri) ?? null;
    const category = classifyPost(post, categoryHint, item.media);
    const trimmedText = (post.record.text ?? '').trim();
    const displayText = trimmedText || (item.media ? `（${item.media.alt}）` : '');

    posts.push({
      rank,
      previousRank: prevRank,
      uri: post.uri,
      cid: post.cid,
      url: buildPostUrl(post.author.handle, post.uri),
      author: {
        did: post.author.did,
        handle: post.author.handle,
        displayName: (post.author.displayName ?? '').trim() || post.author.handle,
        ...(post.author.avatar ? { avatar: post.author.avatar } : {}),
        initials: extractInitials(post.author.displayName, post.author.handle),
        avatarTone: pickAvatarTone(post.author.did),
      },
      text: displayText,
      createdAt: formatIsoJST(new Date(item.createdMs)),
      indexedAt: formatIsoJST(new Date(Date.parse(post.indexedAt) || item.createdMs)),
      langs: post.record.langs && post.record.langs.length > 0 ? post.record.langs : ['ja'],
      category,
      sourceFeed,
      labels: item.visibleLabels,
      metrics: {
        likeCount: post.likeCount ?? 0,
        repostCount: post.repostCount ?? 0,
        replyCount: post.replyCount ?? 0,
        quoteCount: post.quoteCount ?? 0,
      },
      ...(item.media ? { media: item.media } : {}),
    });
  }

  return {
    meta: {
      schemaVersion: '1.1.0',
      date: dateKey,
      generatedAt: formatIsoJST(generatedAt),
      windowStart: formatIsoJST(windowStart),
      windowEnd: formatIsoJST(windowEnd),
      region: 'ja',
      isSampleData: false,
      sourceFeeds,
      exclusions,
    },
    posts,
  };
}
