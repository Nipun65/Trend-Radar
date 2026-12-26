'use client';
import { useState } from 'react';
import { PLATFORMS, type Report } from '@/lib/types';
import { download, toCsv } from '@/lib/export';
import { AiButton, Bar, Link, fmt, post } from './ui';

export function Overview({ r }: { r: Report }) {
  const stats = PLATFORMS.map((p) => {
    const list = r.items.filter((i) => i.platform === p);
    return { p, count: list.length, engagement: list.reduce((n, i) => n + i.score, 0) };
  });
  return (
    <>
      <article><p>{r.summary || 'AI analysis is not available for this search.'}</p></article>
      <h2>Sentiment in comments (AI estimate)</h2>
      {Object.entries(r.sentiment).map(([k, v]) => <Bar key={k} label={k} value={v} max={100} note={`${v}%`} />)}
      <h2>Results by platform</h2>
      {stats.map((s) => <Bar key={s.p} label={s.p} value={s.count} max={Math.max(...stats.map((x) => x.count))} />)}
      <h2>Engagement by platform</h2>
      <p className="muted">Reddit counts points and video platforms count views or likes, so compare with care.</p>
      {stats.map((s) => <Bar key={s.p} label={s.p} value={s.engagement} max={Math.max(...stats.map((x) => x.engagement))} />)}
      <h2>Themes</h2>
      {r.themes.map((t, i) => <article key={i}><b>{t.name}</b><div>{t.detail}</div></article>)}
    </>
  );
}

export function PainPoints({ r }: { r: Report }) {
  const rank = [...r.painPoints].sort((a, b) => b.severity * b.evidence.length - a.severity * a.evidence.length);
  return (
    <>
      <p className="muted">Ranked by severity × number of supporting comments.</p>
      {rank.map((p, n) => {
        const evidence = r.quotes.filter((q) => p.evidence.includes(q.id));
        return (
          <article key={p.title}>
            <b>{n + 1}. {p.title}</b> <span className="tag">severity {p.severity}/5</span> <span className="tag">{evidence.length} comment(s)</span>
            <div>{p.detail}</div>
            <div><em>Opportunity:</em> {p.opportunity}</div>
            <details><summary>Evidence</summary>{evidence.map((q) => <blockquote key={q.id}>{q.text} <Link url={q.url}>↗</Link></blockquote>)}</details>
            <AiButton label="Draft a PRD" kind="prd" data={{ topic: r.topic, painPoint: p, evidence: evidence.map((q) => q.text) }} />
          </article>
        );
      })}
      {!rank.length && <p className="muted">No pain points found.</p>}
    </>
  );
}

const videoId = (url: string) => url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})/)?.[1];

function Video({ url }: { url: string }) {
  const [playing, setPlaying] = useState(false);
  const id = videoId(url);
  if (!id) return null;
  return playing
    ? <iframe className="video" src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1`} title="YouTube video" allow="autoplay; encrypted-media; fullscreen" allowFullScreen />
    : <button className="video" onClick={() => setPlaying(true)} aria-label="Play video" style={{ backgroundImage: `url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)` }}>▶</button>;
}

export function Trends({ r }: { r: Report }) {
  const [platform, setPlatform] = useState('all');
  const [by, setBy] = useState<'score' | 'comments'>('score');
  const [text, setText] = useState('');
  const list = r.items
    .filter((i) => (platform === 'all' || i.platform === platform) && i.title.toLowerCase().includes(text.toLowerCase()))
    .sort((a, b) => b[by] - a[by]);
  // With "All", take turns between platforms so large view counts don't bury the others
  const queues = PLATFORMS.map((p) => list.filter((i) => i.platform === p));
  const shown = platform === 'all'
    ? Array.from({ length: Math.max(0, ...queues.map((q) => q.length)) }, (_, n) => queues.flatMap((q) => q[n] ?? [])).flat()
    : list;
  return (
    <>
      <div className="controls">
        <select value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Platform"><option value="all">All platforms</option>{PLATFORMS.map((p) => <option key={p} value={p}>{p} ({r.items.filter((i) => i.platform === p).length})</option>)}</select>
        <select value={by} onChange={(e) => setBy(e.target.value as 'score')} aria-label="Sort by"><option value="score">Most engagement</option><option value="comments">Most comments</option></select>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Filter titles" />
      </div>
      {shown.map((i) => <article key={`${i.platform}:${i.url}:${i.title}`}><span className="tag">{i.platform}</span> <Link url={i.url}>{i.title}</Link><div className="muted">{i.author} · {fmt(i.score)} engagement · {fmt(i.comments)} comments</div><Video url={i.url} /></article>)}
    </>
  );
}

export function Audience({ r }: { r: Report }) {
  const [text, setText] = useState('');
  const questions = r.quotes.filter((q) => r.questions.includes(q.id));
  const matches = r.quotes.filter((q) => q.text.toLowerCase().includes(text.toLowerCase()));
  return (
    <>
      <h2>Questions people ask</h2>
      {questions.map((q) => <article key={q.id}>{q.text} <Link url={q.url}>↗</Link></article>)}
      <h2>All comments ({r.quotes.length})</h2>
      <div className="controls"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Search comments" /></div>
      {matches.slice(0, 50).map((q) => <article key={q.id}><span className="tag">{q.platform}</span> {q.text} <Link url={q.url}>↗</Link></article>)}
    </>
  );
}

export function Studio({ r }: { r: Report }) {
  return (
    <>
      <h2>Ideas</h2>
      {r.ideas.map((d, i) => <article key={i}><b>{d.title}</b> <span className="tag">{d.platform}</span> <span className="tag">{d.format}</span><blockquote>{d.hook}</blockquote><p>{d.outline}</p><AiButton label="Write the script" kind="script" data={{ topic: r.topic, idea: d }} /></article>)}
      <h2>Hooks heard in popular videos</h2>
      {r.hooks.map((h, i) => <article key={i}><blockquote>{h.hook}</blockquote><Link url={h.url}>{h.title}</Link></article>)}
    </>
  );
}

// export function Calendar({ r }: { r: Report }) {
//   return (
//     <>
//       <button onClick={() => download('content-calendar.csv', toCsv(r), 'text/csv')}>Download CSV</button>
//       {r.calendar.map((d, i) => <article key={i}><span className="tag">Day {d.day}</span> <span className="tag">{d.platform}</span> <b>{d.title}</b><div className="muted">{d.goal}</div></article>)}
//     </>
//   );
// }

export function Creators({ r }: { r: Report }) {
  return <>{r.creators.map((c, i) => <article key={i}><span className="tag">{c.platform}</span> <Link url={c.url}>{c.name}</Link><div className="muted">{c.posts} result(s) · {fmt(c.engagement)} engagement</div></article>)}</>;
}

// export function Ask({ r }: { r: Report }) {
//   const [q, setQ] = useState('');
//   const [log, setLog] = useState<{ q: string; a: string }[]>([]);
//   const [busy, setBusy] = useState(false);
//   async function ask(e: React.FormEvent) {
//     e.preventDefault();
//     if (!q.trim()) return;
//     setBusy(true);
//     let a: string;
//     try {
//       const data = { question: q, topic: r.topic, summary: r.summary, painPoints: r.painPoints, themes: r.themes, comments: r.quotes.slice(0, 60).map((c) => c.text.slice(0, 200)) };
//       a = (await post('/api/action', { kind: 'ask', data })).text;
//     } catch (err) { a = (err as Error).message; }
//     setLog([...log, { q, a }]); setQ(''); setBusy(false);
//   }
//   return (
//     <>
//       {log.map((m, i) => <article key={i}><b>{m.q}</b><pre>{m.a}</pre></article>)}
//       {/* <form onSubmit={ask}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="What would people pay to fix?" maxLength={300} /><button disabled={busy}>{busy ? 'Thinking…' : 'Ask'}</button></form> */}
//     </>
//   );
// }

export function Saved({ saved, onOpen, onDelete }: { saved: Report[]; onOpen: (r: Report) => void; onDelete: (r: Report) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const compare = saved.filter((s) => picked.includes(s.createdAt));
  const rows: [string, (r: Report) => string | number][] = [
    ['Topic', (r) => r.topic], ['Saved', (r) => new Date(r.createdAt).toLocaleDateString()], ['Results', (r) => r.items.length],
    ['Comments', (r) => r.quotes.length], ['Positive', (r) => `${r.sentiment.positive}%`], ['Negative', (r) => `${r.sentiment.negative}%`],
    ['Top pain point', (r) => r.painPoints[0]?.title || '–'],
  ];
  return (
    <>
      {!saved.length && <p className="muted">No saved research yet.</p>}
      {saved.length > 1 && <p className="muted">Tick two to compare them.</p>}
      {saved.map((s) => (
        <article key={s.createdAt} className="row">
          <label><input type="checkbox" checked={picked.includes(s.createdAt)} onChange={() => setPicked(picked.includes(s.createdAt) ? picked.filter((x) => x !== s.createdAt) : [...picked, s.createdAt].slice(-2))} /> {s.topic} · {new Date(s.createdAt).toLocaleString()}</label>
          <span><button onClick={() => onOpen(s)}>Open</button> <button onClick={() => onDelete(s)}>Delete</button></span>
        </article>
      ))}
      {compare.length === 2 && <table><tbody>{rows.map(([label, f]) => <tr key={label}><th>{label}</th>{compare.map((r) => <td key={r.createdAt}>{f(r)}</td>)}</tr>)}</tbody></table>}
    </>
  );
}
