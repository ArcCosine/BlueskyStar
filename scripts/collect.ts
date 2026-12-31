import fs from 'fs';
import path from 'path';
import type { ArchiveEntry, PostCategory, RankingSnapshot } from '../src/types/ranking';
import { validateRankingSnapshot } from '../src/utils/format';
import { fetchFeed, fetchPostsByUris } from './lib/bsky';
import { applyLocalSensitiveImageDetection } from './lib/nsfw';
import {
  buildRankingSnapshot,
  formatDateKeyJST,
  formatDateLabelJP,
  type OptOutConfig,
  type RawCandidate,
} from './lib/transform';

interface FeedConfigItem {
  name: string;
  uri: string;
  maxPages: number;
  categoryHint: PostCategory | null;
}

interface FeedsConfig {
  maxPostsPerRanking: number;
  maxPostsPerAuthor: number;
  archiveRetentionDays: number;
  feeds: FeedConfigItem[];
}

const ROOT = process.cwd();
const FEEDS_CONFIG_PATH = path.resolve(ROOT, 'scripts/config/feeds.json');
const OPTOUT_CONFIG_PATH = path.resolve(ROOT, 'scripts/config/opt-out.json');
const DATA_DIR = path.resolve(ROOT, 'public/data');
const ARCHIVE_DIR = path.resolve(DATA_DIR, 'archive');

function readJsonSafe<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function buildPreviousRankMap(filePath: string): Map<string, number> {
  const snapshot = readJsonSafe<RankingSnapshot>(filePath);
  const map = new Map<string, number>();
  if (!snapshot || snapshot.meta?.isSampleData) {
    return map;
  }
  for (const post of snapshot.posts ?? []) {
    if (post?.uri && typeof post.rank === 'number') {
      map.set(post.uri, post.rank);
    }
  }
  return map;
}

function writeSnapshotValidated(filePath: string, snapshot: RankingSnapshot): void {
  const validation = validateRankingSnapshot(snapshot);
  if (!validation.ok) {
    throw new Error(`Invalid snapshot for ${path.basename(filePath)}: ${validation.error}`);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf-8');
}

function loadRealArchives(): Array<{ dateKey: string; filePath: string; snapshot: RankingSnapshot }> {
  if (!fs.existsSync(ARCHIVE_DIR)) return [];
  const entries = fs.readdirSync(ARCHIVE_DIR).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
  const realArchives: Array<{ dateKey: string; filePath: string; snapshot: RankingSnapshot }> = [];

  for (const filename of entries) {
    const filePath = path.join(ARCHIVE_DIR, filename);
    const snapshot = readJsonSafe<RankingSnapshot>(filePath);
    if (!snapshot || snapshot.meta?.isSampleData) {
      // Remove legacy dummy archive files
      fs.rmSync(filePath, { force: true });
      console.log(`[archive] Removed sample/invalid archive: ${filename}`);
      continue;
    }
    realArchives.push({
      dateKey: filename.replace(/\.json$/, ''),
      filePath,
      snapshot,
    });
  }

  realArchives.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  return realArchives;
}

function buildArchiveEntry(dateKey: string, snapshot: RankingSnapshot, isLatest: boolean): ArchiveEntry {
  const totalLikes = snapshot.posts.reduce((sum, p) => sum + p.metrics.likeCount, 0);
  const totalReposts = snapshot.posts.reduce((sum, p) => sum + p.metrics.repostCount, 0);
  const topPost = snapshot.posts[0];

  return {
    date: dateKey,
    label: formatDateLabelJP(dateKey),
    path: isLatest ? 'data/ranking.json' : `data/archive/${dateKey}.json`,
    postCount: snapshot.posts.length,
    totalLikes,
    totalReposts,
    topLikes: topPost?.metrics.likeCount ?? 0,
    topPostExcerpt: (topPost?.text ?? '').replace(/\s+/g, ' ').slice(0, 80),
    topAuthorHandle: topPost?.author.handle ?? '',
  };
}

function printSummary(label: string, snapshot: RankingSnapshot): void {
  const categoryCounts: Record<string, number> = {};
  for (const p of snapshot.posts) {
    categoryCounts[p.category] = (categoryCounts[p.category] ?? 0) + 1;
  }
  const topLikes = snapshot.posts[0]?.metrics.likeCount ?? 0;
  console.log(
    `[summary] ${label}: ${snapshot.posts.length} posts | topLikes=${topLikes} | scanned=${snapshot.meta.exclusions.totalScanned} | categories=${JSON.stringify(categoryCounts)}`
  );
}

async function main(): Promise<void> {
  const feedsConfig = JSON.parse(fs.readFileSync(FEEDS_CONFIG_PATH, 'utf-8')) as FeedsConfig;
  const optOut = readJsonSafe<OptOutConfig>(OPTOUT_CONFIG_PATH) ?? { dids: [], handles: [] };

  const now = new Date();
  const todayKey = formatDateKeyJST(now);
  const monthKey = todayKey.slice(0, 7);

  console.log(`[collect] Starting Bluesky public API collection at ${now.toISOString()} (JST date: ${todayKey})`);

  // 1. Collect candidates from all active Japanese feeds
  const liveCandidates: RawCandidate[] = [];
  const activeFeedNames: string[] = [];

  for (const feed of feedsConfig.feeds) {
    const posts = await fetchFeed(feed.uri, feed.maxPages, 100);
    console.log(`[feed] ${feed.name}: fetched ${posts.length} posts`);
    if (posts.length > 0) {
      activeFeedNames.push(feed.name);
      for (const post of posts) {
        liveCandidates.push({
          post,
          sourceFeed: feed.name,
          categoryHint: feed.categoryHint,
        });
      }
    }
  }

  if (liveCandidates.length === 0) {
    throw new Error('No posts could be fetched from any configured Bluesky feed.');
  }

  // 2. Build Daily snapshot (past 24h)
  const dailyPath = path.join(DATA_DIR, 'ranking.json');
  const weeklyPath = path.join(DATA_DIR, 'ranking-weekly.json');
  const monthlyPath = path.join(DATA_DIR, 'ranking-monthly.json');

  const dailyWindowStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const dailyPrevMap = buildPreviousRankMap(dailyPath);

  const dailySnapshot = buildRankingSnapshot({
    dateKey: todayKey,
    generatedAt: now,
    windowStart: dailyWindowStart,
    windowEnd: now,
    sourceFeeds: activeFeedNames,
    candidates: liveCandidates,
    optOut,
    previousRankMap: dailyPrevMap,
    maxPosts: feedsConfig.maxPostsPerRanking,
    maxPostsPerAuthor: feedsConfig.maxPostsPerAuthor,
  });

  if (dailySnapshot.posts.length === 0) {
    throw new Error('Daily ranking produced 0 eligible posts.');
  }

  // 3. Load existing real archives (before adding today's archive) for weekly/monthly lookup
  const existingArchives = loadRealArchives().filter((arc) => arc.dateKey !== todayKey);

  // 4. Collect historical URIs from past 7d / 30d archives and refresh live metrics via getPosts
  const weeklyWindowStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthlyWindowStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const weeklyCutoffKey = formatDateKeyJST(weeklyWindowStart);
  const monthlyCutoffKey = formatDateKeyJST(monthlyWindowStart);

  const archivedMetaByUri = new Map<string, { sourceFeed: string; categoryHint: PostCategory | null }>();
  const feedHintByName = new Map(feedsConfig.feeds.map((f) => [f.name, f.categoryHint]));

  const weeklyUris = new Set<string>();
  const monthlyUris = new Set<string>();

  for (const arc of existingArchives) {
    if (arc.dateKey >= monthlyCutoffKey) {
      for (const p of arc.snapshot.posts) {
        monthlyUris.add(p.uri);
        if (arc.dateKey >= weeklyCutoffKey) {
          weeklyUris.add(p.uri);
        }
        if (!archivedMetaByUri.has(p.uri)) {
          archivedMetaByUri.set(p.uri, {
            sourceFeed: p.sourceFeed,
            categoryHint: feedHintByName.get(p.sourceFeed) ?? null,
          });
        }
      }
    }
  }

  // Only fetch archived URIs that are not already in liveCandidates
  const liveUriSet = new Set(liveCandidates.map((c) => c.post.uri));
  const urisToRefresh = Array.from(monthlyUris).filter((uri) => !liveUriSet.has(uri));

  const refreshedMap =
    urisToRefresh.length > 0 ? await fetchPostsByUris(urisToRefresh) : new Map();

  if (urisToRefresh.length > 0) {
    console.log(
      `[refresh] Refreshed ${refreshedMap.size}/${urisToRefresh.length} archived posts via getPosts`
    );
  }

  const buildPeriodCandidates = (periodUris: Set<string>): RawCandidate[] => {
    const combined: RawCandidate[] = [...liveCandidates];
    for (const uri of periodUris) {
      if (liveUriSet.has(uri)) continue;
      const post = refreshedMap.get(uri);
      if (!post) continue;
      const meta = archivedMetaByUri.get(uri);
      combined.push({
        post,
        sourceFeed: meta?.sourceFeed ?? 'Archive',
        categoryHint: meta?.categoryHint ?? null,
      });
    }
    return combined;
  };

  // 5. Build Weekly & Monthly snapshots
  const weeklySnapshot = buildRankingSnapshot({
    dateKey: todayKey,
    generatedAt: now,
    windowStart: weeklyWindowStart,
    windowEnd: now,
    sourceFeeds: activeFeedNames,
    candidates: buildPeriodCandidates(weeklyUris),
    optOut,
    previousRankMap: buildPreviousRankMap(weeklyPath),
    maxPosts: feedsConfig.maxPostsPerRanking,
    maxPostsPerAuthor: feedsConfig.maxPostsPerAuthor,
  });

  const monthlySnapshot = buildRankingSnapshot({
    dateKey: monthKey,
    generatedAt: now,
    windowStart: monthlyWindowStart,
    windowEnd: now,
    sourceFeeds: activeFeedNames,
    candidates: buildPeriodCandidates(monthlyUris),
    optOut,
    previousRankMap: buildPreviousRankMap(monthlyPath),
    maxPosts: feedsConfig.maxPostsPerRanking,
    maxPostsPerAuthor: feedsConfig.maxPostsPerAuthor,
  });

  // 6. Run local ONNX sensitive image detection across all unlabeled top images (deduplicated)
  await applyLocalSensitiveImageDetection([dailySnapshot, weeklySnapshot, monthlySnapshot]);

  // 7. Write validated snapshots and update archive index
  writeSnapshotValidated(dailyPath, dailySnapshot);
  const todayArchivePath = path.join(ARCHIVE_DIR, `${todayKey}.json`);
  writeSnapshotValidated(todayArchivePath, dailySnapshot);
  printSummary('daily', dailySnapshot);

  writeSnapshotValidated(weeklyPath, weeklySnapshot);
  printSummary('weekly', weeklySnapshot);

  writeSnapshotValidated(monthlyPath, monthlySnapshot);
  printSummary('monthly', monthlySnapshot);

  const allArchives = loadRealArchives();
  const cutoffDate = new Date(now.getTime() - feedsConfig.archiveRetentionDays * 24 * 60 * 60 * 1000);
  const cutoffKey = formatDateKeyJST(cutoffDate);

  const retainedArchives: Array<{ dateKey: string; filePath: string; snapshot: RankingSnapshot }> = [];
  for (const arc of allArchives) {
    if (arc.dateKey < cutoffKey) {
      fs.rmSync(arc.filePath, { force: true });
      console.log(`[archive] Pruned old archive: ${arc.dateKey}`);
      continue;
    }
    retainedArchives.push(arc);
  }

  const archiveIndex: ArchiveEntry[] = retainedArchives.map((arc, idx) =>
    buildArchiveEntry(arc.dateKey, arc.snapshot, idx === 0 && arc.dateKey === todayKey)
  );
  fs.writeFileSync(
    path.join(ARCHIVE_DIR, 'index.json'),
    `${JSON.stringify(archiveIndex, null, 2)}\n`,
    'utf-8'
  );

  console.log('[collect] All ranking snapshots generated and validated successfully.');
}

main().catch((err) => {
  console.error('[collect] Fatal error:', err);
  process.exit(1);
});
