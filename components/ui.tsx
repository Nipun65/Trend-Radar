'use client';
import { useState } from 'react';

export const fmt = (n: number) => Intl.NumberFormat('en', { notation: 'compact' }).format(n);

export function Link({ url, children }: { url: string; children: React.ReactNode }) {
  return url ? <a href={url} target="_blank" rel="noreferrer">{children}</a> : <>{children}</>;
}

export function Bar({ label, value, max, note }: { label: string; value: number; max: number; note?: string }) {
  return (
    <div className="bar"><span>{label}</span><i><b style={{ width: `${max ? (value / max) * 100 : 0}%` }} /></i><span>{note ?? fmt(value)}</span></div>
  );
}

export async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'The server did not answer properly.' }));
  if (!res.ok || data.error) throw new Error(data.error);
  return data;
}

/** A button that asks the AI for something and shows the answer under it. */
export function AiButton({ label, kind, data }: { label: string; kind: 'script' | 'prd'; data: unknown }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { setText((await post('/api/action', { kind, data })).text); } catch (e) { setText((e as Error).message); }
    setBusy(false);
  }
  return (
    <div>
      <button onClick={go} disabled={busy}>{busy ? 'Writing…' : label}</button>
      {text && <><pre>{text}</pre><button onClick={() => navigator.clipboard.writeText(text)}>Copy</button></>}
    </div>
  );
}
