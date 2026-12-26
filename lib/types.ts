export type Platform = 'reddit' | 'youtube' | 'tiktok';
export const PLATFORMS: Platform[] = ['reddit', 'youtube', 'tiktok'];
export type Item = { platform: Platform; title: string; url: string; author: string; score: number; comments: number };
export type Hook = { platform: Platform; title: string; url: string; hook: string };
export type Comment = { id: number; platform: Platform; text: string; url: string };
export type Creator = { platform: Platform; name: string; posts: number; engagement: number; url: string };
export type Theme = { name: string; detail: string };
export type PainPoint = { title: string; detail: string; severity: number; opportunity: string; evidence: number[] };
export type Idea = { title: string; platform: string; format: string; hook: string; outline: string };
export type Day = { day: number; title: string; platform: string; goal: string };
export type Analysis = {
  summary: string;
  sentiment: { positive: number; neutral: number; negative: number };
  themes: Theme[]; painPoints: PainPoint[]; questions: number[]; ideas: Idea[]; calendar: Day[];
};
export type Report = Analysis & {
  topic: string; createdAt: string; calls: number;
  pending: string[]; retryAt: number | null; // failed calls waiting to be retried
  items: Item[]; hooks: Hook[]; creators: Creator[]; quotes: Comment[]; warnings: string[];
};
export const emptyAnalysis = (): Analysis => ({ summary: '', sentiment: { positive: 0, neutral: 0, negative: 0 }, themes: [], painPoints: [], questions: [], ideas: [], calendar: [] });
