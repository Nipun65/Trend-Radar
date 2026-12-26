import { RetryLater, run, sent } from './monid';
import { toItems, toTexts, toTranscript } from './normalize';
import { analyze } from './ai';
import { PLATFORMS, emptyAnalysis, type Comment, type Creator, type Hook, type Item, type Platform, type Report } from './types';

const profile: Record<Platform, (n: string) => string> = {
  reddit: (n) => `https://www.reddit.com/user/${encodeURIComponent(n.replace(/^u\//, ''))}`,
  youtube: (n) => `https://www.youtube.com/results?search_query=${encodeURIComponent(n)}`,
  // tiktok: (n) => `https://www.tiktok.com/@${encodeURIComponent(n.replace(/^@/, ''))}`,
};

export async function research(topic: string): Promise<Report> {
  const warnings: string[] = [];
  const sentBefore = sent;
  const pending: string[] = [];
  let retryAt: number | null = null;
  // Calls run one at a time: the free tier dislikes bursts
  const attempt = async <T>(label: string, fn: () => Promise<T>, fallback: T) => {
    try { return await fn(); } catch (e) {
      warnings.push(`${label}: ${(e as Error).message}`);
      if (e instanceof RetryLater) { pending.push(label); retryAt = Math.max(retryAt ?? 0, e.retryAt); }
      return fallback;
    }
  };
  const call = run;

  const items: Item[] = [];
  for (const p of PLATFORMS) {
    items.push(...await attempt(`${p} search`, async () => toItems(p, await call(`/free/${p}/search`, { query: topic, limit: p === 'youtube' ? 10 : 10 })), []));
  }
  if (!items.length && !pending.length) throw new Error(warnings[0] || 'No results found. Try a broader topic.');

  const top = (p: Platform, n: number) => items.filter((i) => i.platform === p && i.url).sort((a, b) => b.score - a.score).slice(0, n);
  const quotes: Comment[] = [];
  const hooks: Hook[] = [];
  const seen = new Set<string>();

  for (const [p, n] of [['reddit', 3], ['youtube', 2], ['tiktok', 1]] as [Platform, number][]) {
    let done = 0;
    // If a post can't be read at all (deleted, private), the next one takes its place
    for (const item of top(p, n + 2)) {
      if (done >= n) break;
      const before = pending.length;
      const input = p === 'reddit' ? { post: item.url } : { video: item.url };
      const texts = await attempt<string[] | null>(`${p} comments`, async () => toTexts(await call(`/free/${p}/comments`, input)), null);
      if (texts || pending.length > before) done++; // a temporary failure keeps its place for the retry
      for (const raw of texts ?? []) {
        const text = raw.slice(0, 500);
        if (seen.has(text)) continue;
        seen.add(text);
        quotes.push({ id: quotes.length + 1, platform: p, text, url: item.url });
      }
      if (p === 'youtube') {
        const t = await attempt(`${p} transcript`, async () => toTranscript(await call(`/free/${p}/transcript`, { video: item.url })), '');
        const hook = t.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').slice(0, 220);
        if (hook) hooks.push({ platform: p, title: item.title, url: item.url, hook });
      }
    }
  }

  const byCreator = new Map<string, Creator>();
  for (const i of items.filter((x) => x.author)) {
    const key = `${i.platform}:${i.author}`;
    const c = byCreator.get(key) || { platform: i.platform, name: i.author, posts: 0, engagement: 0, url: profile[i.platform](i.author) };
    c.posts++; c.engagement += i.score;
    byCreator.set(key, c);
  }
  const creators = [...byCreator.values()].sort((a, b) => b.posts - a.posts || b.engagement - a.engagement).slice(0, 15);

  const analysis = items.length
    ? await attempt('AI analysis', () => analyze(topic, items, quotes, hooks.map((h) => h.hook)), emptyAnalysis())
    : emptyAnalysis();
  return { ...analysis, topic, createdAt: new Date().toISOString(), calls: sent - sentBefore, pending, retryAt, items, hooks, creators, quotes, warnings };
}
