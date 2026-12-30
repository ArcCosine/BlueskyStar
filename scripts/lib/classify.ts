import fs from 'fs';
import path from 'path';
import type { PostCategory, PostMedia } from '../../src/types/ranking';
import type { BskyEmbedView, BskyPostView } from './bsky';

type RuleCategory = Exclude<PostCategory, '日常'>;

interface CategoryRuleEntry {
  hashtags: string[];
  domains: string[];
  keywords: string[];
}

interface CategoriesConfig {
  threshold: number;
  maxKeywordPointsPerCategory: number;
  weights: {
    hashtag: number;
    domain: number;
    feedHint: number;
    keyword: number;
    photoMedia: number;
  };
  priority: PostCategory[];
  photoHintKeywords: string[];
  categories: Record<RuleCategory, CategoryRuleEntry>;
}

const CONFIG_PATH = path.resolve(process.cwd(), 'scripts/config/categories.json');
const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8')) as CategoriesConfig;

const RULE_CATEGORIES: RuleCategory[] = ['技術', '写真', 'エンタメ', 'くらし'];
const ASCII_WORD_RE = /^[a-z0-9._+-]+$/i;

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesKeyword(normalizedText: string, rawKeyword: string): boolean {
  const kw = rawKeyword.toLowerCase();
  if (ASCII_WORD_RE.test(kw) && kw.length <= 5) {
    const boundaryRe = new RegExp(`(^|[^a-z0-9])${escapeRegExp(kw)}($|[^a-z0-9])`, 'i');
    return boundaryRe.test(normalizedText);
  }
  return normalizedText.includes(kw);
}

function extractHashtags(post: BskyPostView): Set<string> {
  const tags = new Set<string>();

  for (const facet of post.record.facets ?? []) {
    for (const feature of facet.features ?? []) {
      if (feature.$type === 'app.bsky.richtext.facet#tag' && feature.tag) {
        tags.add(feature.tag.toLowerCase());
      }
    }
  }

  const text = post.record.text ?? '';
  const matches = text.matchAll(/[#＃]([^\s#＃、。,.!！?？()（）「」『』[\]]+)/g);
  for (const m of matches) {
    if (m[1]) {
      tags.add(m[1].toLowerCase());
    }
  }

  return tags;
}

function extractHostname(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

function collectEmbedUrls(embed: BskyEmbedView | undefined, urls: string[]): void {
  if (!embed) return;
  if (embed.external?.uri) {
    urls.push(embed.external.uri);
  }
  if (embed.media) {
    collectEmbedUrls(embed.media, urls);
  }
}

function extractDomains(post: BskyPostView): Set<string> {
  const urls: string[] = [];

  for (const facet of post.record.facets ?? []) {
    for (const feature of facet.features ?? []) {
      if (feature.$type === 'app.bsky.richtext.facet#link' && feature.uri) {
        urls.push(feature.uri);
      }
    }
  }

  collectEmbedUrls(post.embed, urls);

  const domains = new Set<string>();
  for (const u of urls) {
    const host = extractHostname(u);
    if (host) {
      domains.add(host);
    }
  }
  return domains;
}

function matchesDomain(postDomains: Set<string>, targetDomain: string): boolean {
  const lower = targetDomain.toLowerCase();
  for (const host of postDomains) {
    if (host === lower || host.endsWith(`.${lower}`)) {
      return true;
    }
  }
  return false;
}

export function classifyPost(
  post: BskyPostView,
  categoryHint: PostCategory | null,
  media?: PostMedia
): PostCategory {
  const text = post.record.text ?? '';
  const altText = media?.alt ?? '';
  const combinedLower = `${text}\n${altText}`.toLowerCase();
  const hashtags = extractHashtags(post);
  const domains = extractDomains(post);

  const points: Record<RuleCategory, number> = {
    技術: 0,
    写真: 0,
    エンタメ: 0,
    くらし: 0,
  };

  // 1. Source feed hint
  if (categoryHint && categoryHint !== '日常') {
    points[categoryHint] += config.weights.feedHint;
  }

  // 2. Hashtags, external link domains, and text/alt keywords
  for (const cat of RULE_CATEGORIES) {
    const rule = config.categories[cat];

    for (const tag of rule.hashtags) {
      if (hashtags.has(tag.toLowerCase())) {
        points[cat] += config.weights.hashtag;
      }
    }

    let domainMatched = false;
    for (const dom of rule.domains) {
      if (matchesDomain(domains, dom)) {
        domainMatched = true;
        break;
      }
    }
    if (domainMatched) {
      points[cat] += config.weights.domain;
    }

    let keywordPoints = 0;
    for (const kw of rule.keywords) {
      if (matchesKeyword(combinedLower, kw)) {
        keywordPoints += config.weights.keyword;
        if (keywordPoints >= config.maxKeywordPointsPerCategory) {
          break;
        }
      }
    }
    points[cat] += keywordPoints;
  }

  // 3. Image media boost for 写真
  if (media?.type === 'image') {
    const hasPhotoHint = config.photoHintKeywords.some((kw) =>
      matchesKeyword(combinedLower, kw)
    );
    const hasOtherTopicSignal =
      points['技術'] > 0 || points['エンタメ'] > 0 || points['くらし'] > 0;
    const hasMeaningfulAlt = altText.trim().length > 0 && altText !== '添付画像';
    const isShortCaption = text.trim().length <= 80;

    if (hasPhotoHint) {
      points['写真'] += config.weights.photoMedia;
    } else if (!hasOtherTopicSignal && (isShortCaption || hasMeaningfulAlt)) {
      points['写真'] += config.weights.photoMedia;
    }
  }

  // 4. Select best category meeting threshold with deterministic tie-breaker
  let bestCategory: PostCategory = '日常';
  let bestPoints = config.threshold - 1;

  for (const cat of config.priority) {
    if (cat === '日常') continue;
    const score = points[cat];
    if (score >= config.threshold && score > bestPoints) {
      bestPoints = score;
      bestCategory = cat;
    }
  }

  return bestCategory;
}
