const hits = new Map<string, number[]>();

/** Simple per-visitor limit so one person can't drain the quota. Resets when the server restarts. */
export function limited(req: Request, bucket: string, max: number): boolean {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
  const key = `${bucket}:${ip}`;
  const recent = (hits.get(key) || []).filter((t) => Date.now() - t < 3600_000);
  if (recent.length >= max) return true;
  hits.set(key, [...recent, Date.now()]);
  return false;
}

export const missingKeys = () => ['MONID_API_KEY', 'GEMINI_API_KEY'].filter((k) => !process.env[k]);
