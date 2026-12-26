'use client';
import { useEffect, useState } from 'react';
import type { Report } from '@/lib/types';
import { download, toMarkdown } from '@/lib/export';
import { post } from '@/components/ui';
import { Ask, Audience, Calendar, Creators, Overview, PainPoints, Saved, Studio, Trends } from '@/components/tabs';

const VIEWS = { Overview, 'Pain points': PainPoints, Trends, Audience, Studio, Calendar, Creators, Ask };
type Tab = keyof typeof VIEWS | 'Saved';
const STORE = 'trend-radar-saved';
const EXAMPLES = ['AI coding tools', 'Job search apps', 'Personal finance', 'React.js'];

export default function Home() {
  const [topic, setTopic] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [saved, setSaved] = useState<Report[]>([]);
  const [tab, setTab] = useState<Tab>('Overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try { setSaved(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch {}
  }, []);

  function persist(next: Report[]) {
    setSaved(next);
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { setError('Browser storage is full. Delete an old search.'); }
  }

  // Retry failed calls once the limit has lifted. Finished calls come from the server cache.
  const [left, setLeft] = useState(0);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!report?.retryAt || loading || tries >= 6) return;
    const tick = () => {
      const ms = report.retryAt! - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms <= 0) { clearInterval(timer); search(report.topic, report); }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [report, loading, tries]); // eslint-disable-line react-hooks/exhaustive-deps

  async function search(value: string, retryOf?: Report) {
    if (loading || !value.trim()) return;
    setTopic(value); setLoading(true); setError('');
    setTries(retryOf ? tries + 1 : 0);
    try {
      const data: Report = await post('/api/research', { topic: value });
      setReport(data);
      if (!retryOf) setTab('Overview');
      // every search is kept automatically; a retry replaces its unfinished version
      persist([data, ...saved.filter((s) => s.createdAt !== retryOf?.createdAt)].slice(0, 12));
    } catch (e) {
      setError((e as Error).message || 'Something went wrong.');
      if (retryOf) setReport({ ...retryOf, retryAt: Date.now() + 120_000 }); // wait before the next try
    }
    setLoading(false);
  }

  const View = tab === 'Saved' ? null : VIEWS[tab];
  return (
    <main>
      <header>
        <h1>Trend Radar</h1>
        <p>Turn Reddit, YouTube and TikTok conversations into pain points, content and product ideas.</p>
        <form onSubmit={(e) => { e.preventDefault(); search(topic); }}>
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="What do you want to research?" maxLength={80} aria-label="Topic" />
          <button disabled={loading}>{loading ? 'Researching…' : 'Research'}</button>
        </form>
        <div className="controls">{EXAMPLES.map((x) => <button key={x} className="tag" disabled={loading} onClick={() => search(x)}>{x}</button>)}</div>
      </header>
      {loading && <p className="pulse">Reading posts, comments and transcripts. This can take a few minutes.</p>}
      {error && <p className="warn">{error}</p>}
      <nav>{[...Object.keys(VIEWS), 'Saved'].map((t) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t as Tab)}>{t}</button>)}</nav>

      {tab === 'Saved' && <Saved saved={saved} onOpen={(r) => { setReport(r); setTopic(r.topic); setTab('Overview'); }} onDelete={(r) => persist(saved.filter((x) => x.createdAt !== r.createdAt))} />}
      {View && !report && <p className="muted">Search a topic to start.</p>}
      {View && report && (
        <>
          <div className="row">
            <h2>{report.topic}</h2>
            <button onClick={() => download('research-report.md', toMarkdown(report), 'text/markdown')}>Export report</button>
          </div>
          <div className="stats">
            <div><b>{report.items.length}</b>Results</div>
            <div><b>{report.quotes.length}</b>Comments</div>
            <div><b>{report.painPoints.length}</b>Pain points</div>
            <div><b>{report.calls}</b>Calls sent</div>
          </div>
          {!!report.pending?.length && (
            <p className="warn">
              {report.pending.length} call(s) waiting: {[...new Set(report.pending)].join(', ')}.{' '}
              {loading ? 'Retrying now…' : tries >= 6 ? 'Automatic retries stopped.' : `Retrying in ${Math.floor(left / 60)}m ${left % 60}s. Keep this tab open.`}{' '}
              <button disabled={loading} onClick={() => search(report.topic, report)}>Retry now</button>
            </p>
          )}
          {report.warnings.length > 0 && <details className="warn"><summary>{report.warnings.length} request(s) failed</summary>{report.warnings.map((w, i) => <div key={i}>{w}</div>)}</details>}
          <View key={report.topic} r={report} />
        </>
      )}
    </main>
  );
}
