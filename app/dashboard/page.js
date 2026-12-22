'use client';
import { useEffect, useState } from 'react';
const SIZE = 5;

function Provider({ p, q, service }) {
  const [page, setPage] = useState(0);
  const found = p.leads.filter((l) =>
    (!service || l.service_id === Number(service)) &&
    `${l.name} ${l.mobile} ${l.city} ${l.description}`.toLowerCase().includes(q.toLowerCase()));
  const pages = Math.max(1, Math.ceil(found.length / SIZE));
  const current = Math.min(page, pages - 1);
  return (
    <section className="card">
      <h2>{p.name}{!p.active && ' (inactive)'}</h2>
      <p>Services: {p.services.join(', ')}<br />
        Monthly quota: {p.quota}, remaining: {Math.max(0, p.quota - p.used)}<br />
        Total leads received: {p.leads.length}<br />
        Subscription: {p.sub_status}</p>
      {found.slice(current * SIZE, (current + 1) * SIZE).map((l) => (
        <div className="lead" key={l.id}>
          <b>{l.name}</b>, {l.mobile}, {l.city}<br />
          Service {l.service_id}: {l.description}<br />
          <small>{new Date(l.created_at).toLocaleString()}</small>
        </div>
      ))}
      {!found.length && <p>No leads to show.</p>}
      <div className="row">
        <button disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
        <span>{current + 1} / {pages}</span>
        <button disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
      </div>
    </section>
  );
}

export default function Dashboard() {
  const [providers, setProviders] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [service, setService] = useState('');

  useEffect(() => {
    let timer, stopped = false;
    async function load() {
      try {
        const res = await fetch('/api/dashboard', { cache: 'no-store' });
        if (!res.ok) throw new Error();
        setProviders(await res.json()); setError('');
      } catch {
        setError('Could not refresh. Retrying…');
      }
      if (!stopped) timer = setTimeout(load, 3000);
    }
    load();
    return () => { stopped = true; clearTimeout(timer); };
  }, []);

  return (
    <>
      <h1>Provider dashboard</h1>
      <div className="row">
        <input placeholder="Search leads" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={service} onChange={(e) => setService(e.target.value)}>
          <option value="">All services</option>
          {[1, 2, 3].map((n) => <option key={n} value={n}>Service {n}</option>)}
        </select>
      </div>
      <p role="status">{error || (!providers && 'Loading…')}</p>
      <div className="grid">{providers?.map((p) => <Provider key={p.id} p={p} q={q} service={service} />)}</div>
    </>
  );
}
