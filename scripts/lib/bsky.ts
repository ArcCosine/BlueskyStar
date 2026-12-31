export interface BskyLabel {
  val: string;
  src?: string;
  neg?: boolean;
}

export interface BskyAuthor {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  labels?: BskyLabel[];
}

export interface BskyFacetFeature {
  $type?: string;
  tag?: string;
  uri?: string;
}

export interface BskyFacet {
  features?: BskyFacetFeature[];
}

export interface BskyPostRecord {
  text?: string;
  createdAt?: string;
  langs?: string[];
  facets?: BskyFacet[];
  labels?: {
    $type?: string;
    values?: Array<{ val: string }>;
  };
}

export interface BskyAspectRatio {
  width?: number;
  height?: number;
}

export interface BskyImageView {
  thumb?: string;
  fullsize?: string;
  alt?: string;
  aspectRatio?: BskyAspectRatio;
}

export interface BskyEmbedView {
  $type?: string;
  images?: BskyImageView[];
  thumbnail?: string;
  alt?: string;
  aspectRatio?: BskyAspectRatio;
  external?: {
    uri?: string;
    title?: string;
    description?: string;
    thumb?: string;
  };
  media?: BskyEmbedView;
}

export interface BskyPostView {
  uri: string;
  cid: string;
  author: BskyAuthor;
  record: BskyPostRecord;
  embed?: BskyEmbedView;
  replyCount?: number;
  repostCount?: number;
  likeCount?: number;
  quoteCount?: number;
  indexedAt: string;
  labels?: BskyLabel[];
}

export interface BskyFeedItem {
  post: BskyPostView;
  reason?: {
    $type?: string;
  };
}

interface GetFeedResponse {
  cursor?: string;
  feed?: BskyFeedItem[];
}

interface GetPostsResponse {
  posts?: BskyPostView[];
}

const PUBLIC_API_BASE = 'https://public.api.bsky.app';
const BSKY_OFFICIAL_LABELER_DID = 'did:plc:ar7c4by46qjdydhdevvrndac';
const USER_AGENT = 'BskyStar-Collector/1.0 (+https://github.com/ArcCosine/BlueskyStar)';
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RETRIES = 3;
const PAGE_DELAY_MS = 250;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry<T>(url: string, headers: Record<string, string> = {}): Promise<T | null> {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
          'atproto-accept-labelers': BSKY_OFFICIAL_LABELER_DID,
          ...headers,
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (res.ok) {
        return (await res.json()) as T;
      }

      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === MAX_RETRIES) {
        console.warn(`[bsky] HTTP ${res.status} for ${url}`);
        return null;
      }

      const retryAfterSec = Number(res.headers.get('retry-after') ?? '0');
      const backoffMs =
        retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 10_000)
          : 500 * Math.pow(2, attempt - 1);
      await sleep(backoffMs);
    } catch (err) {
      if (attempt === MAX_RETRIES) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`[bsky] Request failed for ${url}: ${message}`);
        return null;
      }
      await sleep(500 * Math.pow(2, attempt - 1));
    }
  }
  return null;
}

export async function fetchFeed(
  feedUri: string,
  maxPages = 3,
  limit = 100
): Promise<BskyPostView[]> {
  const posts: BskyPostView[] = [];
  const seenUris = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      feed: feedUri,
      limit: String(limit),
    });
    if (cursor) {
      params.set('cursor', cursor);
    }

    const url = `${PUBLIC_API_BASE}/xrpc/app.bsky.feed.getFeed?${params.toString()}`;
    const data = await fetchJsonWithRetry<GetFeedResponse>(url, {
      'Accept-Language': 'ja',
    });

    if (!data || !Array.isArray(data.feed) || data.feed.length === 0) {
      break;
    }

    for (const item of data.feed) {
      if (item?.post?.uri && !seenUris.has(item.post.uri)) {
        seenUris.add(item.post.uri);
        posts.push(item.post);
      }
    }

    if (!data.cursor || data.cursor === cursor) {
      break;
    }
    cursor = data.cursor;

    if (page + 1 < maxPages) {
      await sleep(PAGE_DELAY_MS);
    }
  }

  return posts;
}

export async function fetchPostsByUris(uris: string[]): Promise<Map<string, BskyPostView>> {
  const uniqueUris = Array.from(new Set(uris.filter(Boolean)));
  const result = new Map<string, BskyPostView>();
  const chunkSize = 25;

  for (let i = 0; i < uniqueUris.length; i += chunkSize) {
    const chunk = uniqueUris.slice(i, i + chunkSize);
    const params = new URLSearchParams();
    for (const uri of chunk) {
      params.append('uris', uri);
    }

    const url = `${PUBLIC_API_BASE}/xrpc/app.bsky.feed.getPosts?${params.toString()}`;
    const data = await fetchJsonWithRetry<GetPostsResponse>(url);

    if (data && Array.isArray(data.posts)) {
      for (const post of data.posts) {
        if (post?.uri) {
          result.set(post.uri, post);
        }
      }
    }

    if (i + chunkSize < uniqueUris.length) {
      await sleep(PAGE_DELAY_MS);
    }
  }

  return result;
}
