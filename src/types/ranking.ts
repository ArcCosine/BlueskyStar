export type PostCategory = '日常' | '技術' | '写真' | 'エンタメ' | 'くらし';

export interface PostAuthor {
  did: string;
  handle: string;
  displayName: string;
  initials: string;
  avatarTone: string;
}

export interface PostMedia {
  type: 'image';
  url: string;
  alt: string;
  aspectRatio: '16/9' | '4/3';
  imageCount?: number;
}

export interface PostMetrics {
  likeCount: number;
  repostCount: number;
  replyCount: number;
  quoteCount: number;
}

export interface RankingPost {
  rank: number;
  previousRank: number | null;
  uri: string;
  cid: string;
  url: string;
  author: PostAuthor;
  text: string;
  createdAt: string;
  indexedAt: string;
  langs: string[];
  category: PostCategory;
  sourceFeed: string;
  labels: string[];
  metrics: PostMetrics;
  score: number;
  media?: PostMedia;
}

export interface RankingExclusionSummary {
  totalScanned: number;
  excludedByLabel: number;
  excludedByLang: number;
  excludedByDuplicate: number;
  excludedByOptOut: number;
}

export interface RankingMeta {
  schemaVersion: string;
  date: string;
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  region: string;
  isSampleData: boolean;
  sourceFeeds: string[];
  scoreFormula: string;
  exclusions: RankingExclusionSummary;
}

export interface RankingSnapshot {
  meta: RankingMeta;
  posts: RankingPost[];
}

export interface ArchiveEntry {
  date: string;
  label: string;
  path: string;
  postCount: number;
  totalLikes: number;
  totalReposts: number;
  topLikes: number;
  topPostExcerpt: string;
  topAuthorHandle: string;
}

export type PeriodKey = 'daily' | 'weekly' | 'monthly';
export type ListFilter = 'all' | 'rising';
export type SortKey = 'likes' | 'reposts' | 'latest';
