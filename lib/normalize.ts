import type { Item, Platform } from './types';

// Monid's response field names aren't published, so these try the common ones.
// If something shows up blank, log the raw output and add its key here.
type Obj = Record<string, any>;

export function findList(data: any, depth = 0): Obj[] {
  if (Array.isArray(data)) return data.filter((x) => x && typeof x === 'object');
  if (!data || typeof data !== 'object' || depth > 3) return [];
  for (const k of ['items', 'results', 'posts', 'videos', 'comments', 'data']) {
    const found = findList(data[k], depth + 1);
    if (found.length) return found;
  }
  return [];
}

const pick = (o: Obj, keys: string[]): any => keys.map((k) => o?.[k]).find((v) => v !== undefined && v !== null && v !== '');
const str = (v: any): string => (typeof v === 'string' ? v : v && typeof v === 'object' ? str(pick(v, ['name', 'handle', 'username', 'title', 'text'])) : '');
const num = (v: any): number => Number(v) || 0;
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : '');

export function toItems(platform: Platform, data: unknown): Item[] {
  return findList(data).map((o) => {
    // A Reddit link post's `url` points to the linked site, so the thread link has to come first
    const keys = ['url', 'link', 'shareUrl', 'share_url', 'webVideoUrl'];
    let url = str(pick(o, platform === 'reddit' ? ['permalink', 'postUrl', 'post_url', ...keys] : keys));
    if (platform === 'reddit' && url.startsWith('/')) url = 'https://www.reddit.com' + url;
    const id = str(pick(o, ['videoId', 'video_id', 'id']));
    if (!url && platform === 'youtube' && id) url = `https://www.youtube.com/watch?v=${id}`;
    return {
      platform,
      title: str(pick(o, ['title', 'caption', 'description', 'desc', 'text'])).slice(0, 200),
      url: safeUrl(url),
      author: str(pick(o, ['author', 'channel', 'channelTitle', 'creator', 'username', 'handle'])),
      score: num(pick(o, ['score', 'upvotes', 'ups', 'views', 'viewCount', 'playCount', 'likes', 'likeCount'])),
      comments: num(pick(o, ['numComments', 'num_comments', 'commentCount', 'comment_count', 'comments'])),
    };
  }).filter((i) => i.title);
}

export const toTexts = (data: unknown): string[] =>
  findList(data).map((o) => str(pick(o, ['body', 'text', 'content', 'comment']))).filter(Boolean);

export function toTranscript(data: any): string {
  if (typeof data === 'string') return data;
  const direct = data?.transcript ?? data?.text;
  if (typeof direct === 'string') return direct;
  const parts = Array.isArray(direct) ? direct : data?.segments ?? findList(data);
  return (parts || []).map((p: any) => (typeof p === 'string' ? p : p?.text || '')).join(' ').trim();
}
