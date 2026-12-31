import { useState } from 'react';
import type { PostAuthor, PostMedia, RankingPost } from '../types/ranking';
import { formatNumber, formatTimeJST, getRankDelta } from '../utils/format';
import { Eye, EyeOff, Heart, ImageOff, MessageSquare, Play, Repeat2 } from 'lucide-react';

const LABEL_TEXT_MAP: Record<string, string> = {
  porn: '成人向けコンテンツ',
  sexual: '性的な表現',
  'sexual-figurative': 'きわどい表現',
  nudity: 'ヌード表現',
  'graphic-media': '刺激の強い画像',
  suggestive: 'きわどい表現',
  spoiler: 'ネタバレ注意',
  'sensitive-content': 'センシティブな画像',
  'auto-sexual': '性的な表現（自動判定）',
  'auto-suggestive': 'きわどい表現（自動判定）',
};

function formatModerationLabels(labels: string[]): string {
  const unique = Array.from(
    new Set(labels.map((l) => LABEL_TEXT_MAP[l.toLowerCase()] ?? l))
  );
  return unique.join('・');
}

interface AuthorAvatarProps {
  author: PostAuthor;
  sizeClass: string;
  textClass: string;
}

function AuthorAvatar({ author, sizeClass, textClass }: AuthorAvatarProps) {
  const [failed, setFailed] = useState(false);

  if (author.avatar && !failed) {
    return (
      <img
        src={author.avatar}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`shrink-0 rounded-full border border-slate-200/80 bg-slate-100 object-cover dark:border-slate-700 dark:bg-slate-800 ${sizeClass}`}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${sizeClass} ${textClass} ${author.avatarTone}`}
      aria-hidden="true"
    >
      {author.initials}
    </div>
  );
}

interface PostMediaFrameProps {
  media: PostMedia;
  href: string;
  aspectClass: string;
  sensitiveLabels?: string[];
  compact?: boolean;
}

function PostMediaFrame({
  media,
  href,
  aspectClass,
  sensitiveLabels = [],
  compact = false,
}: PostMediaFrameProps) {
  const { url, alt, imageCount, type } = media;
  const [failed, setFailed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const hasMultiple = typeof imageCount === 'number' && imageCount > 1;
  const isVideo = type === 'video';
  const isSensitive = sensitiveLabels.length > 0;
  const isBlurred = isSensitive && !revealed;
  const labelSummary = formatModerationLabels(sensitiveLabels);

  if (failed) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={`relative flex w-full items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500 dark:hover:border-slate-700 ${aspectClass}`}
      >
        <div className="flex flex-col items-center gap-1.5 px-4 text-center">
          <ImageOff className="h-5 w-5" aria-hidden="true" />
          <span className="text-xs">画像を読み込めませんでした</span>
        </div>
        {hasMultiple && (
          <span className="absolute right-2 bottom-2 rounded bg-slate-900/75 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums backdrop-blur-[2px]">
            1 / {imageCount}
          </span>
        )}
      </a>
    );
  }

  if (isBlurred) {
    return (
      <div
        className={`relative overflow-hidden rounded-lg border border-slate-200/80 bg-slate-900 dark:border-slate-800 ${aspectClass}`}
      >
        <img
          src={url}
          alt=""
          aria-hidden="true"
          loading={compact ? 'lazy' : undefined}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="pointer-events-none h-full w-full scale-110 object-cover object-top brightness-75 blur-2xl select-none"
        />
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center bg-slate-950/50 text-center text-white ${
            compact ? 'gap-1.5 p-2' : 'gap-2.5 p-4'
          }`}
        >
          <EyeOff
            className={compact ? 'h-4 w-4 text-white/90' : 'h-5 w-5 text-white/90'}
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className={compact ? 'text-[11px] font-semibold leading-tight' : 'text-xs font-semibold sm:text-sm'}>
              {compact ? 'センシティブ' : 'センシティブな画像'}
            </p>
            {!compact && (
              <p className="text-[11px] text-white/80">{labelSummary}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className={`inline-flex cursor-pointer items-center gap-1 rounded border border-white/40 bg-slate-900/75 font-medium text-white backdrop-blur-xs transition-colors hover:border-white/70 hover:bg-slate-900/90 ${
              compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1.5 text-xs'
            }`}
          >
            <Eye className={compact ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5'} aria-hidden="true" />
            表示する
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-slate-200/80 bg-slate-100 dark:border-slate-800 dark:bg-slate-900 ${aspectClass}`}
    >
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={
          isVideo
            ? `${alt}（動画・Blueskyで開く）`
            : hasMultiple
              ? `${alt}（全${imageCount}枚・Blueskyで開く）`
              : `${alt}（Blueskyで開く）`
        }
        className="block h-full w-full"
      >
        <img
          src={url}
          alt={alt}
          loading={compact ? 'lazy' : undefined}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.015]"
        />
      </a>
      {isSensitive && (
        <button
          type="button"
          onClick={() => setRevealed(false)}
          className={`absolute top-1.5 right-1.5 inline-flex cursor-pointer items-center gap-1 rounded bg-slate-900/75 font-medium text-white backdrop-blur-[2px] transition-colors hover:bg-slate-900/95 ${
            compact ? 'px-1.5 py-0.5 text-[10px]' : 'top-2.5 right-2.5 px-2 py-1 text-[11px]'
          }`}
        >
          <EyeOff className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} aria-hidden="true" />
          隠す
        </button>
      )}
      {isVideo && (
        <span
          className={`pointer-events-none absolute inline-flex items-center gap-1 rounded bg-slate-900/75 font-medium text-white backdrop-blur-[2px] ${
            compact
              ? 'left-1.5 bottom-1.5 px-1.5 py-0.5 text-[10px] leading-none'
              : 'left-2.5 bottom-2.5 px-2 py-0.5 text-[11px] leading-tight'
          }`}
        >
          <Play className={compact ? 'h-2.5 w-2.5 fill-white' : 'h-3 w-3 fill-white'} aria-hidden="true" />
          動画
        </span>
      )}
      {hasMultiple && (
        <span
          className={`pointer-events-none absolute rounded bg-slate-900/75 font-mono font-medium text-white tabular-nums backdrop-blur-[2px] ${
            compact
              ? 'right-1.5 bottom-1.5 px-1.5 py-0.5 text-[10px] leading-none'
              : 'right-2.5 bottom-2.5 px-2 py-0.5 text-[11px] leading-tight'
          }`}
        >
          1 / {imageCount}
        </span>
      )}
    </div>
  );
}

function getRankAccent(rank: number) {
  if (rank === 1) {
    return {
      label: '1位',
      numClass: 'text-red-600 dark:text-red-400',
      badgeTextClass: 'text-red-700 dark:text-red-300',
      borderTopClass:
        'border-t-[3px] border-t-red-600 border-x border-b border-red-200/80 dark:border-t-red-500 dark:border-x-red-900/60 dark:border-b-red-900/60',
      surfaceClass:
        'bg-red-50/35 hover:border-red-300 dark:bg-red-950/20 dark:hover:border-red-800/80',
      heartClass: 'fill-red-600 text-red-600 dark:fill-red-400 dark:text-red-400',
    };
  }
  if (rank === 2) {
    return {
      label: '2位',
      numClass: 'text-orange-600 dark:text-orange-400',
      badgeTextClass: 'text-orange-700 dark:text-orange-300',
      borderTopClass:
        'border-t-[3px] border-t-orange-600 border-x border-b border-orange-200/80 dark:border-t-orange-500 dark:border-x-orange-900/60 dark:border-b-orange-900/60',
      surfaceClass:
        'bg-orange-50/30 hover:border-orange-300 dark:bg-orange-950/15 dark:hover:border-orange-800/80',
      heartClass: 'fill-red-500 text-red-500 dark:fill-red-400 dark:text-red-400',
    };
  }
  if (rank === 3) {
    return {
      label: '3位',
      numClass: 'text-amber-700 dark:text-amber-400',
      badgeTextClass: 'text-amber-800 dark:text-amber-300',
      borderTopClass:
        'border-t-[3px] border-t-amber-600 border-x border-b border-amber-200/80 dark:border-t-amber-500 dark:border-x-amber-900/60 dark:border-b-amber-900/60',
      surfaceClass:
        'bg-amber-50/30 hover:border-amber-300 dark:bg-amber-950/15 dark:hover:border-amber-800/80',
      heartClass: 'fill-red-500 text-red-500 dark:fill-red-400 dark:text-red-400',
    };
  }
  return {
    label: `${rank}位`,
    numClass: 'text-slate-900 dark:text-slate-100',
    badgeTextClass: 'text-slate-600 dark:text-slate-400',
    borderTopClass: 'border border-slate-200 dark:border-slate-800',
    surfaceClass: 'bg-white hover:border-slate-300 dark:bg-slate-950 dark:hover:border-slate-700',
    heartClass: 'fill-red-500 text-red-500 dark:fill-red-400 dark:text-red-400',
  };
}

interface PostCardProps {
  post: RankingPost;
  variant: 'lead' | 'featured' | 'row';
}

export function PostCard({ post, variant }: PostCardProps) {
  const hasLabels = post.labels.length > 0;
  const hasSpoilerLabel = post.labels.some((l) => l.toLowerCase() === 'spoiler');
  const shouldHideText = hasLabels && (hasSpoilerLabel || !post.media);
  const [textRevealed, setTextRevealed] = useState(false);
  const delta = getRankDelta(post.rank, post.previousRank);
  const accent = getRankAccent(post.rank);
  const labelSummary = formatModerationLabels(post.labels);

  const deltaClass =
    delta.tone === 'up'
      ? 'text-[#0B5FD9] dark:text-sky-400'
      : delta.tone === 'new'
        ? 'text-emerald-700 dark:text-emerald-400'
        : delta.tone === 'down'
          ? 'text-slate-500 dark:text-slate-400'
          : 'text-slate-400 dark:text-slate-500';

  const isTextObscured = shouldHideText && !textRevealed;

  if (variant === 'lead') {
    return (
      <article className={`group p-6 transition-colors sm:p-8 ${accent.borderTopClass} ${accent.surfaceClass}`}>
        <div className={`grid items-stretch gap-8 ${post.media ? 'lg:grid-cols-12' : ''}`}>
          <div className={`flex flex-col justify-between gap-6 ${post.media ? 'lg:col-span-6' : 'max-w-3xl'}`}>
            <div className="space-y-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className={`font-display-num text-5xl font-bold tracking-tight sm:text-6xl ${accent.numClass}`}>
                  {String(post.rank).padStart(2, '0')}
                </span>
                <span className={`text-sm font-bold ${accent.badgeTextClass}`}>
                  {accent.label}
                </span>
                <span className={`font-mono text-xs font-medium ${deltaClass}`}>
                  {delta.label}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-400">{post.category}</span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {formatTimeJST(post.createdAt)}
                </span>
                {hasLabels && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                      {labelSummary}
                    </span>
                  </>
                )}
              </div>

              <div className="border-y border-red-200/70 py-3.5 dark:border-red-900/50">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    <Heart className={`h-6 w-6 translate-y-0.5 ${accent.heartClass}`} aria-hidden="true" />
                    <span className="font-display-num text-3xl font-bold tracking-tight text-red-600 sm:text-4xl dark:text-red-400">
                      {formatNumber(post.metrics.likeCount)}
                    </span>
                    <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                      いいね
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                    <span className="inline-flex items-center gap-1" title="リポスト">
                      <Repeat2 className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                      {formatNumber(post.metrics.repostCount)}
                    </span>
                    <span className="inline-flex items-center gap-1" title="リプライ">
                      <MessageSquare className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                      {formatNumber(post.metrics.replyCount)}
                    </span>
                  </div>
                </div>
              </div>

              {isTextObscured ? (
                <div className="flex flex-col items-start gap-3 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    モデレーションラベル（{labelSummary}）が付いているため本文を折りたたんでいます。
                  </p>
                  <button
                    type="button"
                    onClick={() => setTextRevealed(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-slate-600 dark:hover:bg-slate-700"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    本文を表示する
                  </button>
                </div>
              ) : (
                <a
                  href={post.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-lg leading-[1.75] font-normal text-slate-900 decoration-slate-300 underline-offset-4 transition-colors hover:text-[#0B5FD9] hover:underline sm:text-[1.15rem] dark:text-slate-100 dark:decoration-slate-600 dark:hover:text-sky-400"
                >
                  {post.text}
                </a>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <AuthorAvatar author={post.author} sizeClass="h-9 w-9" textClass="text-sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {post.author.displayName}
                </p>
                <p className="truncate font-mono text-xs text-slate-500 dark:text-slate-400">
                  @{post.author.handle}
                </p>
              </div>
            </div>
          </div>

          {post.media && (
            <div className="flex flex-col justify-start lg:col-span-6">
              <PostMediaFrame
                media={post.media}
                href={post.url}
                sensitiveLabels={post.labels}
                aspectClass="aspect-[16/10] lg:h-full"
              />
            </div>
          )}
        </div>
      </article>
    );
  }

  if (variant === 'featured') {
    const subDivider =
      post.rank === 2
        ? 'border-orange-200/70 dark:border-orange-900/50'
        : post.rank === 3
          ? 'border-amber-200/70 dark:border-amber-900/50'
          : 'border-slate-100 dark:border-slate-800';
    const likeTextColor =
      post.rank === 2
        ? 'text-orange-700 dark:text-orange-400'
        : post.rank === 3
          ? 'text-amber-800 dark:text-amber-400'
          : 'text-red-600 dark:text-red-400';

    return (
      <article className={`group flex h-full flex-col justify-between p-6 transition-colors ${accent.borderTopClass} ${accent.surfaceClass}`}>
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className={`font-display-num text-4xl font-bold tracking-tight ${accent.numClass}`}>
                {String(post.rank).padStart(2, '0')}
              </span>
              <span className={`text-xs font-bold ${accent.badgeTextClass}`}>
                {accent.label}
              </span>
              <span className={`font-mono text-xs font-medium ${deltaClass}`}>
                {delta.label}
              </span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">{post.category}</span>
              {hasLabels && (
                <>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs font-medium text-amber-800 dark:text-amber-300">
                    {labelSummary}
                  </span>
                </>
              )}
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap dark:text-slate-400">
              {formatTimeJST(post.createdAt)}
            </span>
          </div>

          <div className={`border-y py-2.5 ${subDivider}`}>
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <Heart className={`h-4 w-4 translate-y-0.5 ${accent.heartClass}`} aria-hidden="true" />
                <span className={`font-display-num text-2xl font-bold tracking-tight ${likeTextColor}`}>
                  {formatNumber(post.metrics.likeCount)}
                </span>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">いいね</span>
              </div>
              <div className="flex items-center gap-3 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Repeat2 className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  {formatNumber(post.metrics.repostCount)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                  {formatNumber(post.metrics.replyCount)}
                </span>
              </div>
            </div>
          </div>

          {post.media && (
            <PostMediaFrame
              media={post.media}
              href={post.url}
              sensitiveLabels={post.labels}
              aspectClass="aspect-[4/3]"
            />
          )}

          {isTextObscured ? (
            <div className="flex flex-col items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                ラベル（{labelSummary}）のため非表示中
              </p>
              <button
                type="button"
                onClick={() => setTextRevealed(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                表示する
              </button>
            </div>
          ) : (
            <a
              href={post.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-[0.95rem] leading-[1.7] text-slate-800 decoration-slate-300 underline-offset-4 transition-colors hover:text-[#0B5FD9] hover:underline dark:text-slate-200 dark:decoration-slate-600 dark:hover:text-sky-400"
            >
              {post.text}
            </a>
          )}
        </div>

        <div className="mt-6 flex items-center gap-2.5 border-t border-slate-200/70 pt-3.5 dark:border-slate-800/80">
          <AuthorAvatar author={post.author} sizeClass="h-7 w-7" textClass="text-xs" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {post.author.displayName}
            </p>
            <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              @{post.author.handle}
            </p>
          </div>
        </div>
      </article>
    );
  }

  const isTop3 = post.rank <= 3;
  const rowHighlightClass =
    post.rank === 1
      ? 'bg-red-50/40 hover:bg-red-50/70 dark:bg-red-950/20 dark:hover:bg-red-950/35'
      : post.rank === 2
        ? 'bg-orange-50/35 hover:bg-orange-50/60 dark:bg-orange-950/15 dark:hover:bg-orange-950/30'
        : post.rank === 3
          ? 'bg-amber-50/30 hover:bg-amber-50/55 dark:bg-amber-950/15 dark:hover:bg-amber-950/30'
          : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/60';

  return (
    <article className={`group border-b border-slate-200 py-5 transition-colors sm:px-3 dark:border-slate-800 ${rowHighlightClass}`}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-start md:gap-6">
        <div className="flex items-baseline gap-2.5 md:col-span-1 md:flex-col md:items-center md:gap-0.5 md:pt-0.5">
          <span className={`font-display-num font-bold tracking-tight ${isTop3 ? 'text-3xl' : 'text-2xl'} ${accent.numClass}`}>
            {String(post.rank).padStart(2, '0')}
          </span>
          <span className={`font-mono text-[11px] font-medium whitespace-nowrap ${deltaClass}`}>
            {delta.label}
          </span>
        </div>

        <div className={`space-y-2 ${post.media ? 'md:col-span-6' : 'md:col-span-8'}`}>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {post.author.displayName}
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              @{post.author.handle}
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>{post.category}</span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">{formatTimeJST(post.createdAt)}</span>
            {hasLabels && (
              <>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium text-amber-800 dark:text-amber-300">
                  {labelSummary}
                </span>
              </>
            )}
          </div>

          {isTextObscured ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-xs text-slate-600 dark:text-slate-300">
                モデレーションラベル（{labelSummary}）のため本文を折りたたんでいます。
              </span>
              <button
                type="button"
                onClick={() => setTextRevealed(true)}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Eye className="h-3 w-3" aria-hidden="true" />
                表示
              </button>
            </div>
          ) : (
            <a
              href={post.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-[0.94rem] leading-[1.7] text-slate-800 decoration-slate-300 underline-offset-4 transition-colors hover:text-[#0B5FD9] hover:underline dark:text-slate-200 dark:decoration-slate-600 dark:hover:text-sky-400"
            >
              {post.text}
            </a>
          )}
        </div>

        {post.media && (
          <div className="md:col-span-2">
            <PostMediaFrame
              media={post.media}
              href={post.url}
              sensitiveLabels={post.labels}
              aspectClass="aspect-[4/3]"
              compact
            />
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 md:col-span-3 md:items-end md:border-t-0 md:pt-0.5 dark:border-slate-800">
          <div className="flex items-baseline justify-between gap-2 md:flex-col md:items-end md:gap-0.5">
            <div className="inline-flex items-baseline gap-1.5">
              <Heart className={`h-4 w-4 translate-y-0.5 ${accent.heartClass}`} aria-hidden="true" />
              <span
                className={`font-display-num text-xl font-bold tracking-tight ${
                  post.rank === 1
                    ? 'text-red-600 dark:text-red-400'
                    : post.rank === 2
                      ? 'text-orange-700 dark:text-orange-400'
                      : post.rank === 3
                        ? 'text-amber-800 dark:text-amber-400'
                        : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatNumber(post.metrics.likeCount)}
              </span>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">いいね</span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              <span className="inline-flex items-center gap-1" title="リポスト数">
                <Repeat2 className="h-3 w-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                {formatNumber(post.metrics.repostCount)}
              </span>
              <span className="inline-flex items-center gap-1" title="リプライ数">
                <MessageSquare className="h-3 w-3 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                {formatNumber(post.metrics.replyCount)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
