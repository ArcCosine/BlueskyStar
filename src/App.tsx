import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ListFilter,
  PeriodKey,
  PostCategory,
  RankingSnapshot,
  SortKey,
} from './types/ranking';
import { formatDateTimeFullJST, formatNumber } from './utils/format';
import { Header } from './components/Header';
import { PostCard } from './components/PostCard';

const BASE_URL = import.meta.env.BASE_URL;

const PERIODS: Array<{ id: PeriodKey; label: string; title: string; url: string }> = [
  { id: 'daily', label: '日次', title: '今日の人気ポスト', url: `${BASE_URL}data/ranking.json` },
  { id: 'weekly', label: '週次', title: '今週の人気ポスト', url: `${BASE_URL}data/ranking-weekly.json` },
  { id: 'monthly', label: '月次', title: '今月の人気ポスト', url: `${BASE_URL}data/ranking-monthly.json` },
];

const CATEGORIES: Array<'all' | PostCategory> = [
  'all',
  '暮らし',
  '写真',
  'エンタメ',
];

export default function App() {
  const [period, setPeriod] = useState<PeriodKey>('daily');
  const [snapshot, setSnapshot] = useState<RankingSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PostCategory>('all');
  const [sortKey, setSortKey] = useState<SortKey>('likes');

  const activePeriod = PERIODS.find((p) => p.id === period) ?? PERIODS[0];

  const loadSnapshot = useCallback(async (url: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as RankingSnapshot;
      setSnapshot(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? `ランキングデータの読み込みに失敗しました（${err.message}）`
          : 'ランキングデータの読み込みに失敗しました'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot(activePeriod.url);
  }, [activePeriod.url, loadSnapshot]);

  const resetFilters = () => {
    setListFilter('all');
    setCategoryFilter('all');
    setSortKey('likes');
  };

  const hasActiveFilter =
    listFilter !== 'all' || categoryFilter !== 'all' || sortKey !== 'likes';

  const filteredPosts = useMemo(() => {
    if (!snapshot) return [];

    const list = snapshot.posts.filter((post) => {
      if (
        listFilter === 'rising' &&
        !(post.previousRank === null || post.previousRank > post.rank)
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && post.category !== categoryFilter) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortKey === 'reposts') {
      sorted.sort((a, b) => b.metrics.repostCount - a.metrics.repostCount);
    } else if (sortKey === 'latest') {
      sorted.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    } else {
      sorted.sort((a, b) => b.metrics.likeCount - a.metrics.likeCount);
    }
    return sorted;
  }, [snapshot, listFilter, categoryFilter, sortKey]);

  const summary = useMemo(() => {
    if (!snapshot) return null;
    const totalLikes = snapshot.posts.reduce(
      (sum, p) => sum + p.metrics.likeCount,
      0
    );
    const topLikes = snapshot.posts.reduce(
      (max, p) => Math.max(max, p.metrics.likeCount),
      0
    );
    return {
      count: snapshot.posts.length,
      totalLikes,
      topLikes,
      feedCount: snapshot.meta.sourceFeeds.length,
    };
  }, [snapshot]);

  const leadPost =
    !hasActiveFilter && filteredPosts.length > 0 ? filteredPosts[0] : null;
  const featuredPosts =
    !hasActiveFilter && filteredPosts.length > 1
      ? filteredPosts.slice(1, 3)
      : [];
  const listPosts = !hasActiveFilter ? filteredPosts.slice(3) : filteredPosts;

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <Header />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
        {loading && (
          <div className="space-y-6 py-8">
            <div className="h-4 w-48 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-10 w-80 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-64 w-full animate-pulse rounded border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900" />
          </div>
        )}

        {!loading && loadError && (
          <div className="border border-slate-200 bg-slate-50 p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-medium text-rose-700 dark:text-rose-400">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadSnapshot(activePeriod.url)}
              className="mt-4 cursor-pointer rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-[#0B5FD9] dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-sky-400"
            >
              再読み込み
            </button>
          </div>
        )}

        {!loading && !loadError && snapshot && (
          <div className="space-y-10">
            <section className="space-y-6 border-b border-slate-200 pb-8 dark:border-slate-800">
              <div className="flex flex-wrap items-end justify-between gap-6">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>日本語圏（lang: ja）</span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatDateTimeFullJST(snapshot.meta.generatedAt)} 集計
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {snapshot.meta.isSampleData ? 'サンプルデータ' : 'いいね数順'}
                    </span>
                  </div>
                  <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-50">
                    {activePeriod.title}
                  </h1>
                </div>

                {/* Daily / Weekly / Monthly switcher */}
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
                  {PERIODS.map((p) => {
                    const active = period === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPeriod(p.id)}
                        className={`cursor-pointer whitespace-nowrap rounded-md px-4 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-white text-[#0B5FD9] shadow-xs dark:bg-slate-800 dark:text-sky-400'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {summary && (
                <dl className="grid grid-cols-2 gap-6 border-t border-slate-100 pt-6 sm:grid-cols-4 dark:border-slate-800/80">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">収録件数</dt>
                    <dd className="font-display-num mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {summary.count}
                      <span className="ml-1 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                        件
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">最多いいね</dt>
                    <dd className="font-display-num mt-1 text-2xl font-bold text-red-600 dark:text-red-400">
                      {formatNumber(summary.topLikes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">合計いいね数</dt>
                    <dd className="font-display-num mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {formatNumber(summary.totalLikes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">参照フィード数</dt>
                    <dd className="font-display-num mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
                      {summary.feedCount}
                      <span className="ml-1 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                        種
                      </span>
                    </dd>
                  </div>
                </dl>
              )}
            </section>

            {/* Streamlined filter & sort controls */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
                  {(
                    [
                      { id: 'all', label: 'すべて' },
                      { id: 'rising', label: '急上昇・初登場' },
                    ] as Array<{ id: ListFilter; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setListFilter(item.id)}
                      className={`shrink-0 cursor-pointer whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        listFilter === item.id
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 dark:text-slate-400">並び順</span>
                  <select
                    value={sortKey}
                    onChange={(e) => setSortKey(e.target.value as SortKey)}
                    aria-label="並び替え"
                    className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-[#0B5FD9] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:focus:border-sky-400"
                  >
                    <option value="likes">いいね順</option>
                    <option value="reposts">リポスト順</option>
                    <option value="latest">新着順</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 text-xs dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-4">
                  {CATEGORIES.map((cat) => {
                    const active = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`cursor-pointer whitespace-nowrap py-0.5 transition-colors ${
                          active
                            ? 'font-semibold text-[#0B5FD9] underline decoration-[#0B5FD9] underline-offset-8 dark:text-sky-400 dark:decoration-sky-400'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        {cat === 'all' ? '全カテゴリ' : cat}
                      </button>
                    );
                  })}
                </div>

                {hasActiveFilter && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="cursor-pointer whitespace-nowrap font-medium text-[#0B5FD9] hover:text-[#084CB0] dark:text-sky-400 dark:hover:text-sky-300"
                  >
                    条件をリセット
                  </button>
                )}
              </div>
            </section>

            {filteredPosts.length === 0 ? (
              <div className="border border-slate-200 bg-slate-50/40 px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900/50">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  条件に一致する投稿がありませんでした。
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 cursor-pointer rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  絞り込みを解除
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {leadPost && (
                  <PostCard post={leadPost} variant="lead" />
                )}

                {featuredPosts.length > 0 && (
                  <div className="grid items-stretch gap-6 md:grid-cols-2">
                    {featuredPosts.map((post) => (
                      <PostCard
                        key={post.uri}
                        post={post}
                        variant="featured"
                      />
                    ))}
                  </div>
                )}

                {listPosts.length > 0 && (
                  <section aria-label="ランキング一覧">
                    <div className="flex items-center justify-between border-b border-slate-900 pb-2 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {hasActiveFilter
                          ? `絞り込み結果（${filteredPosts.length}件）`
                          : '4位以下のランキング'}
                      </span>
                    </div>
                    <div>
                      {listPosts.map((post) => (
                        <PostCard
                          key={post.uri}
                          post={post}
                          variant="row"
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="mt-16 border-t border-slate-200 bg-slate-50/50 transition-colors dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mx-auto flex max-w-6xl items-center justify-center px-4 py-6 text-xs text-slate-500 sm:px-6 dark:text-slate-400">
          <p>
            &copy; 2027{' '}
            <a
              href="https://bsky.app/profile/tunsns.net"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-4 transition-colors hover:text-[#0B5FD9] hover:decoration-[#0B5FD9] dark:text-slate-200 dark:decoration-slate-600 dark:hover:text-sky-400 dark:hover:decoration-sky-400"
            >
              ArcCosine
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
