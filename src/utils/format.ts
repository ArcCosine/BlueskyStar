import type { RankingSnapshot } from '../types/ranking';

export function formatNumber(n: number): string {
  return n.toLocaleString('ja-JP');
}

export function formatDateJP(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return isoDate;
  return `${year}年${month}月${day}日`;
}

export function formatTimeJST(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Tokyo',
  }).format(d);
}

export function formatDateTimeFullJST(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return (
    new Intl.DateTimeFormat('ja-JP', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Tokyo',
    }).format(d) + ' JST'
  );
}

export function getRankDelta(rank: number, previousRank: number | null): {
  label: string;
  tone: 'up' | 'down' | 'new' | 'same';
} {
  if (previousRank === null) {
    return { label: '初登場', tone: 'new' };
  }
  const diff = previousRank - rank;
  if (diff > 0) {
    return { label: `↑ ${diff}`, tone: 'up' };
  }
  if (diff < 0) {
    return { label: `↓ ${Math.abs(diff)}`, tone: 'down' };
  }
  return { label: '—', tone: 'same' };
}

export function downloadJson(data: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateRankingSnapshot(raw: unknown): {
  ok: true;
  data: RankingSnapshot;
} | {
  ok: false;
  error: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'ルート要素はJSONオブジェクトである必要があります。' };
  }
  const obj = raw as Record<string, unknown>;
  if (!obj.meta || typeof obj.meta !== 'object') {
    return { ok: false, error: 'meta オブジェクトが見つかりません。' };
  }
  if (!Array.isArray(obj.posts) || obj.posts.length === 0) {
    return { ok: false, error: 'posts は1件以上の投稿を含む配列である必要があります。' };
  }

  for (let i = 0; i < obj.posts.length; i++) {
    const p = obj.posts[i] as Record<string, unknown>;
    if (
      typeof p.text !== 'string' ||
      !p.author ||
      typeof p.author !== 'object' ||
      !p.metrics ||
      typeof p.metrics !== 'object'
    ) {
      return {
        ok: false,
        error: `posts[${i}] に必須項目（text, author, metrics）が不足しています。`,
      };
    }
  }

  return { ok: true, data: raw as RankingSnapshot };
}

export function calcBreakdown(metrics: {
  likeCount: number;
  repostCount: number;
  replyCount: number;
  quoteCount: number;
}) {
  const like = metrics.likeCount * 1;
  const repost = metrics.repostCount * 2;
  const reply = metrics.replyCount * 1.5;
  const quote = metrics.quoteCount * 2.5;
  return {
    like,
    repost,
    reply,
    quote,
    total: Math.round(like + repost + reply + quote),
  };
}
