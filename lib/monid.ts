import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = process.env.MONID_BASE_URL || 'https://api.monid.ai';
// Successful results are kept on disk, so a retry (even after a restart) only repeats what failed
const FILE = '.cache/monid.json';
const TTL = 48 * 60 * 60 * 1000;
type Entry = { at: number; data: unknown; error?: string };
const cache = new Map<string, Entry>(load());

function load(): [string, Entry][] {
  try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return []; }
}
function save() {
  try { mkdirSync('.cache', { recursive: true }); writeFileSync(FILE, JSON.stringify([...cache].filter(([, v]) => Date.now() - v.at < TTL))); } catch {} // read-only hosts keep memory cache only
}

/** A failure worth trying again later. `retryAt` is a timestamp in milliseconds. */
export class RetryLater extends Error {
  constructor(message: string, public retryAt: number) { super(message); }
}
export let sent = 0; // requests that really went to Monid
let blockedUntil = 0; // set by a long rate limit, so we stop calling until it lifts
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let nextSlot = 0;
const GAP = 3000; // space out calls to avoid the burst limit

function limitEnds(res: Response, json: unknown) {
  const text = JSON.stringify(json);
  const seconds = Number(res.headers.get('retry-after')) || Number(text.match(/retry after (\d+)/i)?.[1]);
  if (seconds) return Date.now() + (seconds + 2) * 1000;
  if (/daily|per day/i.test(text)) return new Date().setUTCHours(24, 1, 0, 0); // daily quota resets at 00:00 UTC
  return Date.now() + 60 * 60 * 1000;
}

async function post(headers: Record<string, string>, body: string) {
  for (let attempt = 0; ; attempt++) {
    const wait = Math.max(0, nextSlot - Date.now());
    nextSlot = Date.now() + wait + GAP;
    await sleep(wait);
    sent++;
    const res = await fetch(`${BASE}/v1/run`, { method: 'POST', headers, body, cache: 'no-store', signal: AbortSignal.timeout(60000) });
    const json: any = await res.json().catch(() => ({}));
    const limited = res.status === 429 || json.providerResponse?.httpStatus === 429;
    if (!limited) return { res, json };
    const until = limitEnds(res, json);
    // Short waits happen here; long ones go back to the browser to retry later
    if (attempt >= 1 || until - Date.now() > 100_000) {
      blockedUntil = until;
      throw new RetryLater('Monid rate limit', until);
    }
    nextSlot = until;
  }
}

/** Runs one free endpoint. Only /free/ routes are allowed, so it can't spend credit by accident. */
export async function run(endpoint: string, input: Record<string, unknown>): Promise<unknown> {
  if (!endpoint.startsWith('/free/')) throw new Error('Only free endpoints are allowed');
  const key = endpoint + JSON.stringify(input);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) {
    if (hit.error) throw new Error(hit.error); // failed for good last time, so don't spend another call
    return hit.data;
  }
  const giveUp = (message: string): never => {
    cache.set(key, { at: Date.now(), data: null, error: message });
    save();
    throw new Error(message);
  };

  const headers = { Authorization: `Bearer ${process.env.MONID_API_KEY}`, 'Content-Type': 'application/json' };
  if (Date.now() < blockedUntil) throw new RetryLater('Waiting for the Monid rate limit', blockedUntil);
  const soon = () => Date.now() + 60_000;
  const first = await post(headers, JSON.stringify({ provider: 'sft', endpoint, input })).catch((e) => {
    throw e instanceof RetryLater ? e : new RetryLater(e.message, soon()); // timeouts and network errors
  });
  const { res } = first;
  let body: any = first.json;
  if (res.status >= 500) throw new RetryLater(`Monid HTTP ${res.status}`, soon());
  if (!res.ok) {
    const message = `Monid HTTP ${res.status}: ${body?.message || body?.error?.message || JSON.stringify(body).slice(0, 200)}`;
    if (res.status === 404) giveUp(message);
    throw new Error(message);
  }

  // Async runs answer 202 and have to be polled
  for (let i = 0; res.status === 202 && i < 30 && !['COMPLETED', 'FAILED', 'BLOCKED', 'STOPPED', 'TIMED_OUT'].includes(body.status); i++) {
    await sleep(2000);
    const poll = await fetch(`${BASE}/v1/runs/${body.runId}`, { headers, cache: 'no-store' });
    body = { ...body, ...(await poll.json()) };
  }
  if (body.status !== 'COMPLETED') throw new RetryLater(`Run ${body.status || 'did not finish'}`, soon());
  const providerStatus = body.providerResponse?.httpStatus;
  if (providerStatus >= 500) throw new RetryLater(`Provider HTTP ${providerStatus}`, soon());
  if (providerStatus === 404) giveUp('Provider HTTP 404');
  if (providerStatus && providerStatus >= 400) throw new Error(`Provider HTTP ${providerStatus}`);
  cache.set(key, { at: Date.now(), data: body.output });
  save();
  return body.output;
}
